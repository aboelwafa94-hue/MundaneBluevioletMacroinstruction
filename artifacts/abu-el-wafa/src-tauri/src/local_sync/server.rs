use std::{
  net::{IpAddr, Ipv4Addr, SocketAddr, ToSocketAddrs},
  time::{Duration, SystemTime, UNIX_EPOCH},
};

use axum::{
  body::Body,
  extract::{Path, Query, State},
  http::{header, HeaderMap, HeaderValue, StatusCode},
  response::{IntoResponse, Response},
  routing::{get, put, post},
  Json, Router,
};
use axum_server::{tls_rustls::RustlsConfig, Handle};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use futures_util::StreamExt;
use rand::{rngs::OsRng, RngCore};
use reqwest::{Certificate, Client};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use tauri::{AppHandle, Emitter};
use tokio::{fs::File as AsyncFile, io::AsyncWriteExt, net::TcpStream, time::sleep, time::timeout};
use tokio_util::sync::CancellationToken;
use tokio_util::io::ReaderStream;

use super::{
  discovery,
  models::{
    LocalSyncDevice, LocalSyncSnapshot, PairRequestAccepted, PairRequestBody, PairRequestStatus,
    PairingRequest, PeerPreview, RemoteBrowseResult, RemoteEntry, RemoteIdentity, RemoteShare,
    ShareRoot, TrustedPeer, UploadResult,
  },
  state::{HostRuntime, LocalSyncRuntime, PairingDecision, PendingPairing},
  storage,
};

const TLS_PORT: u16 = 43_872;
const CERT_PORT: u16 = TLS_PORT - 1;
pub(super) const MAX_TRANSFER_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_PAIR_ATTEMPTS: u8 = 5;
const PAIRING_LIFETIME_MS: u64 = 10 * 60 * 1000;
const DISCOVERY_START_TIMEOUT_MS: u64 = 1500;
const HOST_READY_TIMEOUT_MS: u64 = 4000;
const HOST_READY_RETRY_MS: u64 = 100;
const MAX_HOST_ADDRESSES: usize = 8;

#[derive(Clone)]
struct ServerContext {
  runtime: LocalSyncRuntime,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BrowseQuery {
  share_id: String,
  #[serde(default)]
  path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestQuery {
  share_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DownloadQuery {
  share_id: String,
  path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UploadQuery {
  share_id: String,
  path: String,
  size: u64,
  sha256: String,
  #[serde(default)]
  overwrite: bool,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ShareListItem {
  id: String,
  name: String,
}

pub async fn start_host(runtime: &LocalSyncRuntime) -> Result<(), String> {
  {
    let host = runtime.inner.host.lock().map_err(|_| "تعذر قراءة حالة الاتصال.".to_string())?;
    if host.is_some() {
      return Ok(());
    }
  }
  let addresses = local_private_addresses()?;
  if addresses.is_empty() {
    return Err("لم يعثر التطبيق على عنوان خاص بهذه الشبكة. تأكد من اتصال الجهاز بـ Wi‑Fi أو نقطة الاتصال.".into());
  }

  let persisted = runtime.state_snapshot()?;
  let certificate = persisted.certificate_der.clone();
  let tls_config = RustlsConfig::from_der(vec![certificate.clone()], persisted.private_key_der.clone())
    .await
    .map_err(|error| format!("تعذر إعداد الاتصال المشفر: {error}"))?;
  let fingerprint = storage::sha256_hex(&certificate);
  let secure_router = secure_router(runtime.clone());
  let certificate_router = certificate_router(runtime.clone());
  let mut handles = Vec::new();
  let mut tasks = Vec::new();
  let mut listener_tasks = Vec::new();
  let listener_errors = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
  let mut published_addresses = Vec::new();

  for ip in addresses.iter().copied() {
    let secure_address = SocketAddr::new(IpAddr::V4(ip), TLS_PORT);
    let certificate_address = SocketAddr::new(IpAddr::V4(ip), CERT_PORT);

    let certificate_handle = Handle::new();
    let certificate_task_handle = certificate_handle.clone();
    let certificate_router = certificate_router.clone();
    let certificate_errors = listener_errors.clone();
    let certificate_task = tokio::spawn(async move {
      if let Err(error) = axum_server::bind(certificate_address)
        .handle(certificate_task_handle)
        .serve(certificate_router.into_make_service())
        .await
      {
        let message = host_listener_error_message("شهادة المزامنة", certificate_address, &error);
        eprintln!("{message}");
        if let Ok(mut errors) = certificate_errors.lock() {
          errors.push(message);
        }
      }
    });

    let secure_handle = Handle::new();
    let secure_task_handle = secure_handle.clone();
    let secure_router = secure_router.clone();
    let tls_config = tls_config.clone();
    let secure_errors = listener_errors.clone();
    let secure_task = tokio::spawn(async move {
      if let Err(error) = axum_server::bind_rustls(secure_address, tls_config)
        .handle(secure_task_handle)
        .serve(secure_router.into_make_service())
        .await
      {
        let message = host_listener_error_message("الاتصال المشفر", secure_address, &error);
        eprintln!("{message}");
        if let Ok(mut errors) = secure_errors.lock() {
          errors.push(message);
        }
      }
    });
    let certificate_task_index = tasks.len();
    handles.push(certificate_handle);
    handles.push(secure_handle);
    tasks.push(certificate_task);
    let secure_task_index = tasks.len();
    tasks.push(secure_task);
    listener_tasks.push((ip, certificate_task_index, secure_task_index));
    published_addresses.push(format!("{ip}:{TLS_PORT}"));
  }

  let code = new_pairing_code();
  let now = now_ms();
  {
    let mut pairing = runtime.inner.pairing.lock().map_err(|_| "تعذر بدء وضع الربط.".to_string())?;
    pairing.code = Some(code);
    pairing.code_expires_at_ms = Some(now.saturating_add(PAIRING_LIFETIME_MS));
    pairing.failed_attempts = 0;
    pairing.requests.clear();
  }

  published_addresses.truncate(MAX_HOST_ADDRESSES);
  let address_label = published_addresses.join("  ·  ");
  let mut advertised_addresses = addresses.clone();
  advertised_addresses.truncate(MAX_HOST_ADDRESSES);
  // Device discovery is optional: a slow or unavailable UDP bind must not prevent
  // the host, QR pairing, or manual IP pairing from becoming available.
  let discovery_error = match timeout(
    Duration::from_millis(DISCOVERY_START_TIMEOUT_MS),
    discovery::start_responder(runtime.clone()),
  )
  .await
  {
    Ok(Ok(task)) => {
      tasks.push(task);
      None
    }
    Ok(Err(error)) => Some(error),
    Err(_) => Some("تأخر بدء اكتشاف الأجهزة. يظل الربط عبر QR أو عنوان IP متاحاً.".to_string()),
  };
  let host = HostRuntime {
    address_label,
    addresses: advertised_addresses,
    fingerprint,
    discovery_error,
    handles,
    tasks,
    listener_errors,
    listener_tasks,
  };
  {
    let mut active = runtime.inner.host.lock().map_err(|_| "تعذر حفظ حالة الاتصال.".to_string())?;
    *active = Some(host);
  }

  // Android can take longer than a single event-loop turn to bind every Wi-Fi interface.
  // Wait for the listeners instead of failing after one fixed, very short delay.
  if let Err(error) = check_host_listeners(runtime).await {
    stop_host(runtime).await;
    return Err(error);
  }
  Ok(())
}

pub async fn stop_host(runtime: &LocalSyncRuntime) {
  let host = runtime.inner.host.lock().ok().and_then(|mut host| host.take());
  if let Some(host) = host {
    for handle in host.handles {
      handle.shutdown();
    }
    for task in host.tasks {
      task.abort();
    }
  }
  if let Ok(mut pairing) = runtime.inner.pairing.lock() {
    pairing.code = None;
    pairing.code_expires_at_ms = None;
    pairing.failed_attempts = 0;
    pairing.requests.clear();
  }
  if let Ok(mut sessions) = runtime.inner.browser_bridge_sessions.lock() {
    sessions.clear();
  }
}

pub fn rotate_pairing_code(runtime: &LocalSyncRuntime) -> Result<(), String> {
  let host = runtime.inner.host.lock().map_err(|_| "ابدأ إتاحة الجهاز أولاً.".to_string())?;
  if host.is_none() {
    return Err("ابدأ إتاحة الجهاز أولاً.".into());
  }
  drop(host);
  let mut pairing = runtime.inner.pairing.lock().map_err(|_| "تعذر تحديث رمز الربط.".to_string())?;
  pairing.code = Some(new_pairing_code());
  pairing.code_expires_at_ms = Some(now_ms().saturating_add(PAIRING_LIFETIME_MS));
  pairing.failed_attempts = 0;
  Ok(())
}

pub fn snapshot(runtime: &LocalSyncRuntime) -> Result<LocalSyncSnapshot, String> {
  let persisted = runtime.state_snapshot()?;
  let host = runtime.inner.host.lock().map_err(|_| "تعذر قراءة حالة المضيف.".to_string())?;
  let pairing = runtime.inner.pairing.lock().map_err(|_| "تعذر قراءة طلبات الربط.".to_string())?;
  let host_active = host.is_some();
  let pairing_requests = pairing
    .requests
    .values()
    .filter(|request| matches!(request.decision, PairingDecision::Pending))
    .map(|request| request.request.clone())
    .collect::<Vec<_>>();
  let now = now_ms();
  let devices = persisted
    .trusted_peers
    .iter()
    .map(|peer| {
      let online = peer.last_seen_ms.is_some_and(|seen| now.saturating_sub(seen) < 60_000);
      LocalSyncDevice {
        id: peer.id.clone(),
        name: peer.name.clone(),
        device_type: peer.device_type.clone(),
        status: if online { "online" } else { "offline" }.to_owned(),
        trusted: true,
        address: peer.address.clone(),
        fingerprint: peer.fingerprint.clone(),
        last_seen_ms: peer.last_seen_ms,
      }
    })
    .collect();
  let active_host = host.as_ref();
  Ok(LocalSyncSnapshot {
    host_active,
    host_address_label: active_host.map(|item| item.address_label.clone()),
    host_addresses: active_host
      .map(|item| item.addresses.iter().map(|ip| format!("{ip}:{TLS_PORT}")).collect())
      .unwrap_or_default(),
    host_device_id: host_active.then(|| persisted.device_id.clone()),
    host_device_name: host_active.then(|| persisted.device_name.clone()),
    discovery_error: active_host.and_then(|item| item.discovery_error.clone()),
    host_pairing_code: if host_active { pairing.code.clone() } else { None },
    host_pairing_code_expires_at_ms: if host_active { pairing.code_expires_at_ms } else { None },
    host_fingerprint_label: active_host.map(|item| item.fingerprint.clone()),
    devices,
    pairing_requests,
    shares: persisted.shares,
    selected_destination_label: persisted.selected_destination.map(|destination| destination.path_label),
    error_message: None,
  })
}

pub fn approve_pairing(runtime: &LocalSyncRuntime, request_id: &str) -> Result<(), String> {
  let mut pairing = runtime.inner.pairing.lock().map_err(|_| "تعذر تحديث طلب الربط.".to_string())?;
  let request = pairing
    .requests
    .get_mut(request_id)
    .ok_or_else(|| "انتهت صلاحية طلب الربط أو لم يعد موجوداً.".to_string())?;
  if !matches!(request.decision, PairingDecision::Pending) {
    return Err("تم اتخاذ قرار بشأن هذا الطلب بالفعل.".into());
  }

  let mut random_token = [0_u8; 32];
  OsRng.fill_bytes(&mut random_token);
  let token = URL_SAFE_NO_PAD.encode(random_token);
  let peer_id = uuid::Uuid::new_v4().to_string();
  let peer_name = request.request.device_name.clone();
  let peer_type = request.request.device_type.clone();
  let address = "لم يسجل عنواناً بعد".to_owned();
  request.decision = PairingDecision::Approved {
    peer_id: peer_id.clone(),
    peer_name: peer_name.clone(),
    access_token: token.clone(),
  };
  drop(pairing);

  let mut state = runtime.inner.state.lock().map_err(|_| "تعذر حفظ الجهاز الموثوق.".to_string())?;
  state.trusted_peers.retain(|peer| peer.name != peer_name);
  state.trusted_peers.push(TrustedPeer {
    id: peer_id,
    name: peer_name,
    device_type: peer_type,
    fingerprint: String::new(),
    address,
    access_token: None,
    token_hash: Some(storage::sha256_hex(token.as_bytes())),
    last_seen_ms: Some(now_ms()),
  });
  drop(state);
  runtime.save_state()
}

pub fn reject_pairing(runtime: &LocalSyncRuntime, request_id: &str) -> Result<(), String> {
  let mut pairing = runtime.inner.pairing.lock().map_err(|_| "تعذر تحديث طلب الربط.".to_string())?;
  let request = pairing
    .requests
    .get_mut(request_id)
    .ok_or_else(|| "انتهت صلاحية طلب الربط أو لم يعد موجوداً.".to_string())?;
  if !matches!(request.decision, PairingDecision::Pending) {
    return Err("تم اتخاذ قرار بشأن هذا الطلب بالفعل.".into());
  }
  request.decision = PairingDecision::Rejected;
  Ok(())
}

pub async fn connect_peer(
  runtime: &LocalSyncRuntime,
  address: String,
  code: String,
  expected_fingerprint: String,
) -> Result<LocalSyncDevice, String> {
  let (ip, port, normalized_address) = parse_address(&address)?;
  let expected_fingerprint = normalize_fingerprint(&expected_fingerprint)?;
  let certificate = fetch_remote_certificate(ip, port).await?;
  let actual_fingerprint = storage::sha256_hex(&certificate);
  if !constant_time_str_eq(&expected_fingerprint, &actual_fingerprint) {
    return Err("بصمة الجهاز لا تطابق القيمة المعروضة عليه. لم يُرسل رمز الربط.".into());
  }

  let client = pinned_client(ip, port, certificate.clone())?;
  let identity = fetch_remote_identity(&client, port).await?;
  if !constant_time_str_eq(&identity.fingerprint, &actual_fingerprint) {
    return Err("هوية الجهاز لا تطابق الشهادة التي تحقّق منها التطبيق.".into());
  }

  let request = PairRequestBody {
    code: code.trim().to_owned(),
    device_name: runtime.state_snapshot()?.device_name,
    device_type: runtime.state_snapshot()?.device_type,
  };
  let accepted: PairRequestAccepted = client
    .post(format!("https://local-sync:{port}/v1/pair/request"))
    .json(&request)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|error| format!("رفض الجهاز طلب الربط: {}", safe_http_error(error)))?
    .json()
    .await
    .map_err(|_| "وصل رد غير صالح من الجهاز الآخر.".to_string())?;

  let address = normalized_address;
  let deadline = tokio::time::Instant::now() + Duration::from_secs(120);
  loop {
    if tokio::time::Instant::now() >= deadline {
      return Err("انتهى انتظار موافقة الجهاز الآخر. أعد طلب الربط إذا كان مناسباً.".into());
    }
    let status: PairRequestStatus = client
      .get(format!(
        "https://local-sync:{port}/v1/pair/status/{}",
        accepted.request_id
      ))
      .send()
      .await
      .map_err(safe_http_error)?
      .error_for_status()
      .map_err(|_| "انتهى طلب الربط على الجهاز الآخر.".to_string())?
      .json()
      .await
      .map_err(|_| "وصل رد غير صالح لحالة الربط.".to_string())?;
    match status.status.as_str() {
      "pending" => sleep(Duration::from_secs(1)).await,
      "rejected" => return Err("رفض الجهاز الآخر طلب الربط.".into()),
      "approved" => {
        let peer_id = status.device_id.ok_or_else(|| "رد الموافقة لا يحتوي على هوية الجهاز.".to_string())?;
        let peer_name = status.device_name.unwrap_or_else(|| identity.device_name.clone());
        let access_token = status.access_token.ok_or_else(|| "رد الموافقة لا يحتوي على مفتاح اتصال.".to_string())?;
        let peer = TrustedPeer {
          id: peer_id,
          name: peer_name,
          device_type: identity.device_type.clone(),
          fingerprint: actual_fingerprint,
          address: address.clone(),
          access_token: Some(access_token),
          token_hash: None,
          last_seen_ms: Some(now_ms()),
        };
        {
          let mut state = runtime.inner.state.lock().map_err(|_| "تعذر حفظ الجهاز الموثوق.".to_string())?;
          state.trusted_peers.retain(|existing| existing.id != peer.id);
          state.trusted_peers.push(peer.clone());
        }
        runtime.save_state()?;
        *runtime.inner.active_peer_id.lock().map_err(|_| "تعذر حفظ الجهاز النشط.".to_string())? = Some(peer.id.clone());
        return Ok(LocalSyncDevice {
          id: peer.id,
          name: peer.name,
          device_type: peer.device_type,
          status: "online".to_owned(),
          trusted: true,
          address: peer.address,
          fingerprint: peer.fingerprint,
          last_seen_ms: peer.last_seen_ms,
        });
      }
      _ => return Err("وصلت حالة ربط غير معروفة من الجهاز الآخر.".into()),
    }
  }
}

pub async fn preview_peer(address: &str) -> Result<PeerPreview, String> {
  let (ip, port, normalized_address) = parse_address(address)?;
  let certificate = fetch_remote_certificate(ip, port).await?;
  let fingerprint = storage::sha256_hex(&certificate);
  let client = pinned_client(ip, port, certificate)?;
  let identity = fetch_remote_identity(&client, port).await?;
  if !constant_time_str_eq(&identity.fingerprint, &fingerprint) {
    return Err("هوية الجهاز لا تطابق الشهادة التي تحقّق منها التطبيق.".into());
  }
  Ok(PeerPreview {
    address: normalized_address,
    device_id: identity.device_id,
    device_name: identity.device_name,
    device_type: identity.device_type,
    fingerprint,
  })
}

pub async fn remote_shares(runtime: &LocalSyncRuntime, peer_id: &str) -> Result<Vec<RemoteShare>, String> {
  let (peer, client, port) = trusted_client(runtime, peer_id).await?;
  let response = client
    .get(format!("https://local-sync:{port}/v1/shares"))
    .bearer_auth(peer.access_token.as_deref().ok_or_else(|| "لا يوجد مفتاح للجهاز المحدد.".to_string())?)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|error| format!("تعذر عرض المجلدات المشتركة: {}", safe_http_error(error)))?;
  response.json().await.map_err(|_| "وصلت قائمة غير صالحة من الجهاز الآخر.".into())
}

pub async fn remote_browse(
  runtime: &LocalSyncRuntime,
  peer_id: &str,
  share_id: &str,
  path: &str,
) -> Result<RemoteBrowseResult, String> {
  let (peer, client, port) = trusted_client(runtime, peer_id).await?;
  let token = peer.access_token.as_deref().ok_or_else(|| "لا يوجد مفتاح للجهاز المحدد.".to_string())?;
  client
    .get(format!("https://local-sync:{port}/v1/browse"))
    .query(&[("shareId", share_id), ("path", path)])
    .bearer_auth(token)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|error| format!("تعذر فتح المجلد المشترك: {}", safe_http_error(error)))?
    .json()
    .await
    .map_err(|_| "وصلت قائمة ملفات غير صالحة من الجهاز الآخر.".into())
}

pub async fn remote_manifest(
  runtime: &LocalSyncRuntime,
  peer_id: &str,
  share_id: &str,
) -> Result<Vec<RemoteEntry>, String> {
  let (peer, client, port) = trusted_client(runtime, peer_id).await?;
  let token = peer.access_token.as_deref().ok_or_else(|| "لا يوجد مفتاح للجهاز المحدد.".to_string())?;
  client
    .get(format!("https://local-sync:{port}/v1/manifest"))
    .query(&[("shareId", share_id)])
    .bearer_auth(token)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|error| format!("تعذر تجهيز معاينة الملفات: {}", safe_http_error(error)))?
    .json()
    .await
    .map_err(|_| "وصلت قائمة غير صالحة من الجهاز الآخر.".into())
}

pub async fn remote_download(
  runtime: &LocalSyncRuntime,
  peer_id: &str,
  share_id: &str,
  path: &str,
) -> Result<(reqwest::Response, String, u64), String> {
  let (peer, client, port) = trusted_client(runtime, peer_id).await?;
  let token = peer.access_token.as_deref().ok_or_else(|| "لا يوجد مفتاح للجهاز المحدد.".to_string())?;
  let response = client
    .get(format!("https://local-sync:{port}/v1/download"))
    .query(&[("shareId", share_id), ("path", path)])
    .bearer_auth(token)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|error| format!("تعذر تنزيل الملف: {}", safe_http_error(error)))?;
  let size = response
    .headers()
    .get("x-local-sync-size")
    .and_then(|value| value.to_str().ok())
    .and_then(|value| value.parse::<u64>().ok())
    .ok_or_else(|| "الجهاز الآخر لم يرسل حجم الملف المتوقع.".to_string())?;
  let sha256 = response
    .headers()
    .get("x-local-sync-sha256")
    .and_then(|value| value.to_str().ok())
    .map(str::to_owned)
    .ok_or_else(|| "الجهاز الآخر لم يرسل بصمة الملف.".to_string())?;
  if size > MAX_TRANSFER_BYTES {
    return Err("حجم الملف أكبر من الحد المسموح للنقل.".into());
  }
  Ok((response, sha256, size))
}

pub async fn remote_upload(
  runtime: &LocalSyncRuntime,
  peer_id: &str,
  share_id: &str,
  path: &str,
  overwrite: bool,
  file: std::fs::File,
  size: u64,
  sha256: String,
  app: &AppHandle,
  transfer_id: &str,
  cancellation: CancellationToken,
) -> Result<UploadResult, String> {
  if size > MAX_TRANSFER_BYTES {
    return Err("حجم الملف أكبر من الحد المسموح للنقل.".into());
  }
  let (peer, client, port) = trusted_client(runtime, peer_id).await?;
  let token = peer.access_token.as_deref().ok_or_else(|| "لا يوجد مفتاح للجهاز المحدد.".to_string())?;
  let app_for_stream = app.clone();
  let transfer_id_for_stream = transfer_id.to_owned();
  let mut transferred = 0_u64;
  let body_stream = ReaderStream::new(AsyncFile::from_std(file))
    .take_until(cancellation.clone().cancelled_owned())
    .map(move |chunk| {
      if let Ok(bytes) = &chunk {
        transferred = transferred.saturating_add(bytes.len() as u64);
        let _ = app_for_stream.emit(
          "local-sync-transfer-progress",
          serde_json::json!({
            "transferId": transfer_id_for_stream.clone(),
            "transferredBytes": transferred,
            "totalBytes": size,
            "state": "transferring",
          }),
        );
      }
      chunk
    });
  let body = reqwest::Body::wrap_stream(body_stream);
  let response = client
    .put(format!("https://local-sync:{port}/v1/upload"))
    .query(&[
      ("shareId", share_id),
      ("path", path),
      ("size", &size.to_string()),
      ("sha256", &sha256),
      ("overwrite", &overwrite.to_string()),
    ])
    .bearer_auth(token)
    .header(header::CONTENT_LENGTH, size)
    .body(body)
    .send()
    .await
    .map_err(|error| {
      if cancellation.is_cancelled() {
        "أُلغيت عملية النقل.".to_string()
      } else {
        safe_http_error(error)
      }
    })?;
  if cancellation.is_cancelled() {
    return Err("أُلغيت عملية النقل.".into());
  }
  let result = response
    .error_for_status()
    .map_err(|error| format!("رفض الجهاز الآخر الملف: {}", safe_http_error(error)))?
    .json()
    .await
    .map_err(|_| "وصل رد غير صالح بعد رفع الملف.".to_string())?;
  let _ = app.emit(
    "local-sync-transfer-progress",
    serde_json::json!({
      "transferId": transfer_id,
      "transferredBytes": size,
      "totalBytes": size,
      "state": "complete",
    }),
  );
  Ok(result)
}

fn secure_router(runtime: LocalSyncRuntime) -> Router {
  Router::new()
    .route("/v1/identity", get(identity))
    .route("/v1/pair/request", post(pair_request))
    .route("/v1/pair/status/{request_id}", get(pair_status))
    .route("/v1/shares", get(list_shares))
    .route("/v1/browse", get(browse))
    .route("/v1/manifest", get(manifest))
    .route("/v1/download", get(download))
    .route("/v1/upload", put(upload))
    .with_state(ServerContext { runtime })
}

fn certificate_router(runtime: LocalSyncRuntime) -> Router {
  Router::new()
    .route("/certificate", get(certificate))
    .with_state(ServerContext { runtime })
}

async fn certificate(State(context): State<ServerContext>) -> Response {
  match context.runtime.state_snapshot() {
    Ok(state) => (
      [(header::CONTENT_TYPE, HeaderValue::from_static("application/pkix-cert"))],
      state.certificate_der,
    )
      .into_response(),
    Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
  }
}

async fn identity(State(context): State<ServerContext>) -> Result<Json<RemoteIdentity>, ApiError> {
  let state = context.runtime.state_snapshot().map_err(ApiError::internal)?;
  Ok(Json(RemoteIdentity {
    device_id: state.device_id,
    device_name: state.device_name,
    device_type: state.device_type,
    fingerprint: storage::sha256_hex(&state.certificate_der),
  }))
}

async fn pair_request(
  State(context): State<ServerContext>,
  Json(body): Json<PairRequestBody>,
) -> Result<Json<PairRequestAccepted>, ApiError> {
  if body.code.len() > 32 || body.device_name.trim().is_empty() || body.device_name.len() > 96 {
    return Err(ApiError::bad_request("بيانات طلب الربط غير صالحة."));
  }
  let mut pairing = context
    .runtime
    .inner
    .pairing
    .lock()
    .map_err(|_| ApiError::internal("تعذر قراءة وضع الربط."))?;
  let code = pairing.code.as_deref().ok_or_else(|| ApiError::unauthorized("الجهاز لا يستقبل طلبات ربط حالياً."))?;
  let expiry = pairing.code_expires_at_ms.unwrap_or_default();
  if now_ms() > expiry || pairing.failed_attempts >= MAX_PAIR_ATTEMPTS {
    return Err(ApiError::unauthorized("انتهت صلاحية رمز الربط أو جرى إيقاف المحاولات."));
  }
  if !constant_time_str_eq(body.code.trim(), code) {
    pairing.failed_attempts = pairing.failed_attempts.saturating_add(1);
    return Err(ApiError::unauthorized("رمز الربط غير صحيح."));
  }

  let id = uuid::Uuid::new_v4().to_string();
  let request = PairingRequest {
    id: id.clone(),
    device_name: body.device_name.trim().to_owned(),
    device_type: body.device_type.chars().take(32).collect(),
    created_at_ms: now_ms(),
  };
  pairing.requests.insert(
    id.clone(),
    PendingPairing {
      request,
      decision: PairingDecision::Pending,
    },
  );
  Ok(Json(PairRequestAccepted { request_id: id }))
}

async fn pair_status(
  State(context): State<ServerContext>,
  Path(request_id): Path<String>,
) -> Result<Json<PairRequestStatus>, ApiError> {
  let pairing = context
    .runtime
    .inner
    .pairing
    .lock()
    .map_err(|_| ApiError::internal("تعذر قراءة حالة طلب الربط."))?;
  let pending = pairing
    .requests
    .get(&request_id)
    .ok_or_else(|| ApiError::not_found("طلب الربط غير موجود أو انتهت صلاحيته."))?;
  let status = match &pending.decision {
    PairingDecision::Pending => PairRequestStatus {
      status: "pending".into(),
      device_id: None,
      device_name: None,
      access_token: None,
      message: None,
    },
    PairingDecision::Approved { peer_id, peer_name, access_token } => PairRequestStatus {
      status: "approved".into(),
      device_id: Some(peer_id.clone()),
      device_name: Some(peer_name.clone()),
      access_token: Some(access_token.clone()),
      message: None,
    },
    PairingDecision::Rejected => PairRequestStatus {
      status: "rejected".into(),
      device_id: None,
      device_name: None,
      access_token: None,
      message: Some("رفض الجهاز الآخر الطلب.".into()),
    },
  };
  Ok(Json(status))
}

async fn list_shares(
  State(context): State<ServerContext>,
  headers: HeaderMap,
) -> Result<Json<Vec<ShareListItem>>, ApiError> {
  authenticate(&context.runtime, &headers)?;
  let state = context.runtime.state_snapshot().map_err(ApiError::internal)?;
  Ok(Json(state.shares.into_iter().map(|share| ShareListItem { id: share.id, name: share.name }).collect()))
}

async fn browse(
  State(context): State<ServerContext>,
  headers: HeaderMap,
  Query(query): Query<BrowseQuery>,
) -> Result<Json<RemoteBrowseResult>, ApiError> {
  authenticate(&context.runtime, &headers)?;
  let share = find_share(&context.runtime, &query.share_id)?;
  let entries = storage::list_share_directory(&context.runtime.inner.app, &share, &query.path)
    .await
    .map_err(ApiError::bad_request)?;
  Ok(Json(RemoteBrowseResult {
    share_id: share.id,
    share_name: share.name,
    path: query.path,
    entries,
  }))
}

async fn manifest(
  State(context): State<ServerContext>,
  headers: HeaderMap,
  Query(query): Query<ManifestQuery>,
) -> Result<Json<Vec<RemoteEntry>>, ApiError> {
  authenticate(&context.runtime, &headers)?;
  let share = find_share(&context.runtime, &query.share_id)?;
  let entries = storage::list_share_manifest(&context.runtime.inner.app, &share)
    .await
    .map_err(ApiError::bad_request)?;
  Ok(Json(entries))
}

async fn download(
  State(context): State<ServerContext>,
  headers: HeaderMap,
  Query(query): Query<DownloadQuery>,
) -> Result<Response, ApiError> {
  authenticate(&context.runtime, &headers)?;
  let share = find_share(&context.runtime, &query.share_id)?;
  let mut file = storage::open_share_file(&context.runtime.inner.app, &share, &query.path)
    .await
    .map_err(ApiError::bad_request)?;
  let (size, sha256) = tokio::task::spawn_blocking(move || {
    let size = file.metadata().ok().map(|metadata| metadata.len());
    let sha256 = storage::hash_file(&mut file)?;
    Ok::<_, String>((size, sha256))
  })
  .await
  .map_err(|_| ApiError::internal("تعذر فحص الملف قبل نقله."))?
  .map_err(ApiError::bad_request)?;
  let size = size.ok_or_else(|| ApiError::bad_request("تعذر تحديد حجم الملف."))?;
  if size > MAX_TRANSFER_BYTES {
    return Err(ApiError::bad_request("حجم الملف يتجاوز الحد المسموح للنقل."));
  }
  let file = storage::open_share_file(&context.runtime.inner.app, &share, &query.path)
    .await
    .map_err(ApiError::bad_request)?;
  let body = Body::from_stream(ReaderStream::new(AsyncFile::from_std(file)));
  let mut response = Response::new(body);
  response.headers_mut().insert(
    "x-local-sync-size",
    HeaderValue::from_str(&size.to_string()).map_err(|_| ApiError::internal("تعذر تجهيز بيانات الملف."))?,
  );
  response.headers_mut().insert(
    "x-local-sync-sha256",
    HeaderValue::from_str(&sha256).map_err(|_| ApiError::internal("تعذر تجهيز بصمة الملف."))?,
  );
  response.headers_mut().insert(header::CONTENT_LENGTH, HeaderValue::from_str(&size.to_string()).unwrap());
  Ok(response)
}

async fn upload(
  State(context): State<ServerContext>,
  headers: HeaderMap,
  Query(query): Query<UploadQuery>,
  body: Body,
) -> Result<Json<UploadResult>, ApiError> {
  authenticate(&context.runtime, &headers)?;
  if query.size > MAX_TRANSFER_BYTES || query.sha256.len() != 64 || !query.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
    return Err(ApiError::bad_request("بيانات الملف المرفوع غير صالحة أو تتجاوز الحد المسموح."));
  }
  let content_length = headers
    .get(header::CONTENT_LENGTH)
    .and_then(|value| value.to_str().ok())
    .and_then(|value| value.parse::<u64>().ok());
  if content_length != Some(query.size) {
    return Err(ApiError::bad_request("حجم الطلب لا يطابق حجم الملف المتوقع."));
  }

  let share = find_share(&context.runtime, &query.share_id)?;
  let (upload, file) = super::transfer::begin_destination_upload(
    &context.runtime.inner.app,
    &share,
    &query.path,
    query.size,
    &query.sha256,
    query.overwrite,
  )
  .await
  .map_err(ApiError::conflict)?;

  let mut file = AsyncFile::from_std(file);
  let mut stream = body.into_data_stream();
  let mut hasher = Sha256::new();
  let mut received = 0_u64;
  while let Some(chunk) = stream.next().await {
    let chunk = match chunk {
      Ok(chunk) => chunk,
      Err(_) => {
        drop(file);
        super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
        return Err(ApiError::bad_request("انقطع الملف أثناء النقل."));
      }
    };
    received = received.saturating_add(chunk.len() as u64);
    if received > query.size || received > MAX_TRANSFER_BYTES {
      drop(file);
      super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
      return Err(ApiError::bad_request("تجاوز الملف الحجم المعلن."));
    }
    hasher.update(&chunk);
    if file.write_all(&chunk).await.is_err() {
      drop(file);
      super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
      return Err(ApiError::internal("تعذر حفظ الملف المؤقت."));
    }
  }
  if received != query.size || !constant_time_str_eq(&storage::to_hex(&hasher.finalize()), &query.sha256.to_ascii_lowercase()) {
    drop(file);
    super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
    return Err(ApiError::bad_request("فشل التحقق من حجم الملف أو بصمته."));
  }
  if file.flush().await.is_err() {
    drop(file);
    super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
    return Err(ApiError::internal("تعذر إكمال كتابة الملف المؤقت."));
  }
  if file.sync_all().await.is_err() {
    drop(file);
    super::transfer::cleanup_destination_upload(&context.runtime.inner.app, upload).await;
    return Err(ApiError::internal("تعذر تثبيت الملف المؤقت على الجهاز."));
  }
  drop(file);
  super::transfer::finish_destination_upload(&context.runtime.inner.app, upload)
    .await
    .map_err(ApiError::conflict)?;

  Ok(Json(UploadResult {
    size: received,
    sha256: query.sha256.to_ascii_lowercase(),
  }))
}

fn authenticate(runtime: &LocalSyncRuntime, headers: &HeaderMap) -> Result<TrustedPeer, ApiError> {
  let token = headers
    .get(header::AUTHORIZATION)
    .and_then(|value| value.to_str().ok())
    .and_then(|value| value.strip_prefix("Bearer "))
    .ok_or_else(|| ApiError::unauthorized("يلزم ربط الجهاز قبل الوصول إلى الملفات."))?;
  if token.len() > 256 {
    return Err(ApiError::unauthorized("مفتاح الجهاز غير صالح."));
  }
  let candidate = storage::sha256_hex(token.as_bytes());
  let state = runtime.state_snapshot().map_err(ApiError::internal)?;
  state
    .trusted_peers
    .into_iter()
    .find(|peer| peer.token_hash.as_ref().is_some_and(|expected| constant_time_str_eq(expected, &candidate)))
    .ok_or_else(|| ApiError::unauthorized("هذا الجهاز غير موثوق أو تم إلغاء ربطه."))
}

fn find_share(runtime: &LocalSyncRuntime, share_id: &str) -> Result<ShareRoot, ApiError> {
  runtime
    .state_snapshot()
    .map_err(ApiError::internal)?
    .shares
    .into_iter()
    .find(|share| share.id == share_id)
    .ok_or_else(|| ApiError::not_found("المجلد لم يعد مشتركاً."))
}

fn local_private_addresses() -> Result<Vec<Ipv4Addr>, String> {
  let interfaces = if_addrs::get_if_addrs().map_err(|error| format!("تعذر فحص عناوين الشبكة المحلية: {error}"))?;
  let mut addresses = interfaces
    .into_iter()
    .filter_map(|interface| match interface.ip() {
      IpAddr::V4(ip)
        if !ip.is_loopback()
          && !ip.is_unspecified()
          && (ip.is_private() || ip.is_link_local()) =>
      {
        Some(ip)
      }
      _ => None,
    })
    .collect::<Vec<_>>();
  // A real LAN address is the one to advertise and probe. Link-local survives only when nothing
  // else exists (ad-hoc or hotspot networks); virtual adapter ranges are kept last.
  if addresses.iter().any(|ip| !ip.is_link_local()) {
    addresses.retain(|ip| !ip.is_link_local());
  }
  addresses.sort_by_key(|ip| (is_virtual_adapter_address(*ip), *ip));
  addresses.dedup();
  Ok(addresses)
}

/// Ranges used by Docker, WSL, VirtualBox and similar adapters that are not the machine's LAN.
fn is_virtual_adapter_address(ip: Ipv4Addr) -> bool {
  let octets = ip.octets();
  (octets[0] == 172 && (17..=31).contains(&octets[1]))
    || (octets[0] == 192 && octets[1] == 168 && octets[2] == 56)
    || (octets[0] == 10 && octets[1] == 0 && octets[2] == 2)
    || ip.is_link_local()
}

/// How long a self-probe may take before the address counts as filtered rather than dead.
const HOST_PROBE_TIMEOUT_MS: u64 = 1500;

async fn probe_host_port(addr: SocketAddr) -> Result<(), String> {
  match timeout(Duration::from_millis(HOST_PROBE_TIMEOUT_MS), TcpStream::connect(addr)).await {
    Ok(Ok(_stream)) => Ok(()),
    // The connection was refused: nothing is listening on that port.
    Ok(Err(error)) => Err(host_probe_error_message(addr, &error)),
    // A dropped packet (Windows Firewall) looks like a hang. The listener is bound, so keep going.
    Err(_) => Ok(()),
  }
}

async fn check_host_listeners(runtime: &LocalSyncRuntime) -> Result<(), String> {
  let deadline = tokio::time::Instant::now() + Duration::from_millis(HOST_READY_TIMEOUT_MS);
  loop {
    let (candidates, bind_errors) = {
      let host = runtime.inner.host.lock().map_err(|_| "تعذر فحص حالة الاتصال.".to_string())?;
      let Some(host) = host.as_ref() else {
        return Err("لم يبدأ المضيف المحلي.".into());
      };
      let candidates = host.listener_tasks.iter()
          .filter_map(|(ip, certificate_index, secure_index)| {
            let certificate_task = host.tasks.get(*certificate_index)?;
            let secure_task = host.tasks.get(*secure_index)?;
            (!certificate_task.is_finished() && !secure_task.is_finished()).then_some(*ip)
          })
          .collect::<Vec<_>>();
      let errors = host.listener_errors.lock().map(|errors| errors.clone()).unwrap_or_default();
      (candidates, errors)
    };

    if candidates.is_empty() {
      return Err(host_listener_failure_message(&bind_errors, &[]));
    }

    let probes = futures_util::future::join_all(candidates.iter().copied().map(|ip| async move {
      let secure_addr = SocketAddr::new(IpAddr::V4(ip), TLS_PORT);
      let certificate_addr = SocketAddr::new(IpAddr::V4(ip), CERT_PORT);
      let (secure_result, certificate_result) = tokio::join!(
        probe_host_port(secure_addr),
        probe_host_port(certificate_addr),
      );
      (ip, secure_result, certificate_result)
    })).await;
    let mut ready_addresses = Vec::new();
    let mut probe_errors = Vec::new();
    for (ip, secure, certificate) in probes {
      if listener_probe_succeeded(&secure, &certificate) {
        ready_addresses.push(ip);
      } else {
        probe_errors.extend(secure.err());
        probe_errors.extend(certificate.err());
      }
    }

    if !ready_addresses.is_empty() {
      // Keep all interface listeners active, but bound the address list shown
      // in the pairing QR and discovery packets.
      ready_addresses.truncate(MAX_HOST_ADDRESSES);
      let address_label = ready_addresses.iter()
        .map(|ip| format!("{ip}:{TLS_PORT}"))
        .collect::<Vec<_>>()
        .join("  ·  ");
      let mut host = runtime.inner.host.lock().map_err(|_| "تعذر تحديث حالة المضيف.".to_string())?;
      let Some(host) = host.as_mut() else {
        return Err("توقف المضيف المحلي أثناء التحقق من الاتصال.".into());
      };
      host.addresses = ready_addresses;
      host.address_label = address_label;
      return Ok(());
    }

    if tokio::time::Instant::now() >= deadline {
      return Err(host_listener_failure_message(&bind_errors, &probe_errors));
    }
    sleep(Duration::from_millis(HOST_READY_RETRY_MS)).await;
  }
}

fn host_listener_error_message(role: &str, addr: SocketAddr, error: &std::io::Error) -> String {
  match error.kind() {
    std::io::ErrorKind::AddrInUse => format!(
      "منفذ {role} المحلي ({}) مستخدم بالفعل. أغلق البرنامج الذي يشغله ثم أعد المحاولة.",
      addr.port(),
    ),
    std::io::ErrorKind::PermissionDenied => format!(
      "رفض Windows فتح منفذ {role} المحلي ({}) على {}. تحقق من سياسة أمان الشبكة أو برنامج الحماية؛ لا توقف Windows Defender Firewall.",
      addr.port(),
      addr.ip(),
    ),
    std::io::ErrorKind::AddrNotAvailable => format!(
      "عنوان الشبكة {} لم يعد متاحًا لبدء {role}. تحقق من اتصال Wi‑Fi وأعد المحاولة.",
      addr.ip(),
    ),
    _ => format!("تعذر فتح منفذ {role} المحلي على {addr}: {error}"),
  }
}

fn host_probe_error_message(addr: SocketAddr, error: &std::io::Error) -> String {
  match error.kind() {
    std::io::ErrorKind::ConnectionRefused => {
      format!("لا يوجد مستمع يقبل الاتصال على العنوان {addr}.")
    }
    std::io::ErrorKind::PermissionDenied => {
      format!("رفض النظام اختبار الاتصال على {addr}. تحقق من سياسة أمان الشبكة.")
    }
    std::io::ErrorKind::AddrNotAvailable => {
      format!("عنوان الشبكة {addr} لم يعد متاحًا أثناء فحص المضيف.")
    }
    _ => format!("تعذر اختبار الاتصال المحلي على {addr}: {error}"),
  }
}

fn host_listener_failure_message(bind_errors: &[String], probe_errors: &[String]) -> String {
  if !bind_errors.is_empty() {
    let details = bind_errors.iter().take(3).cloned().collect::<Vec<_>>().join(" ");
    return format!("تعذر تشغيل مستمعي المزامنة المحلية. {details}");
  }
  if !probe_errors.is_empty() {
    let details = probe_errors.iter().take(3).cloned().collect::<Vec<_>>().join(" ");
    return format!("بدأ مستمع الشبكة لكن تعذر الاتصال به محليًا. {details} تحقق من اتصال Wi‑Fi أو VPN.");
  }
  "تعذر بدء خادم الاتصال المحلي على عناوين الشبكة المتاحة. تحقق من اتصال Wi‑Fi أو VPN وأعد المحاولة.".into()
}

fn listener_probe_succeeded(secure: &Result<(), String>, certificate: &Result<(), String>) -> bool {
  secure.is_ok() && certificate.is_ok()
}

async fn trusted_client(
  runtime: &LocalSyncRuntime,
  peer_id: &str,
) -> Result<(TrustedPeer, Client, u16), String> {
  let peer = runtime
    .state_snapshot()?
    .trusted_peers
    .into_iter()
    .find(|peer| peer.id == peer_id && peer.access_token.is_some())
    .ok_or_else(|| "الجهاز غير موثوق أو غير متاح لإرسال الطلبات.".to_string())?;
  let (ip, port, _) = parse_address(&peer.address)?;
  let certificate = fetch_remote_certificate(ip, port).await?;
  if !constant_time_str_eq(&storage::sha256_hex(&certificate), &peer.fingerprint) {
    return Err("تغيّرت شهادة الجهاز البعيد. أعد التحقق من بصمته قبل المتابعة.".into());
  }
  let client = pinned_client(ip, port, certificate)?;
  let identity = fetch_remote_identity(&client, port).await?;
  if !constant_time_str_eq(&identity.fingerprint, &peer.fingerprint) {
    return Err("تعذر تأكيد هوية الجهاز الموثوق.".into());
  }
  *runtime.inner.active_peer_id.lock().map_err(|_| "تعذر تحديث الجهاز النشط.".to_string())? = Some(peer.id.clone());
  Ok((peer, client, port))
}

async fn fetch_remote_certificate(ip: Ipv4Addr, port: u16) -> Result<Vec<u8>, String> {
  let certificate_port = if port == TLS_PORT { CERT_PORT } else { port.saturating_sub(1) };
  let url = format!("http://{ip}:{certificate_port}/certificate");
  let response = reqwest::Client::builder()
    .connect_timeout(Duration::from_secs(5))
    .timeout(Duration::from_secs(10))
    .build()
    .map_err(|error| format!("تعذر إعداد اتصال التحقق: {error}"))?
    .get(url)
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|_| "الجهاز لم يرسل شهادة اتصال صالحة.".to_string())?;
  let bytes = response
    .bytes()
    .await
    .map_err(|_| "تعذر قراءة شهادة الجهاز.")?;
  if bytes.is_empty() || bytes.len() > 16 * 1024 {
    return Err("حجم شهادة الجهاز غير صالح.".into());
  }
  Ok(bytes.to_vec())
}

fn pinned_client(ip: Ipv4Addr, port: u16, certificate_der: Vec<u8>) -> Result<Client, String> {
  let certificate = Certificate::from_der(&certificate_der)
    .map_err(|_| "شهادة الجهاز غير صالحة.".to_string())?;
  Client::builder()
    .add_root_certificate(certificate)
    .resolve("local-sync", SocketAddr::new(IpAddr::V4(ip), port))
    .connect_timeout(Duration::from_secs(5))
    .timeout(Duration::from_secs(120))
    .build()
    .map_err(|error| format!("تعذر إعداد الاتصال المشفر: {error}"))
}

async fn fetch_remote_identity(client: &Client, port: u16) -> Result<RemoteIdentity, String> {
  client
    .get(format!("https://local-sync:{port}/v1/identity"))
    .send()
    .await
    .map_err(safe_http_error)?
    .error_for_status()
    .map_err(|_| "تعذر تأكيد هوية الجهاز.".to_string())?
    .json()
    .await
    .map_err(|_| "وصلت بيانات هوية غير صالحة.".into())
}

fn parse_address(address: &str) -> Result<(Ipv4Addr, u16, String), String> {
  let address = address.trim();
  if address.contains("://") || address.contains('/') || address.contains('\\') {
    return Err("اكتب عنوان IPv4 المحلي فقط، من دون رابط ويب.".into());
  }
  let parsed = if let Ok(socket) = address.parse::<SocketAddr>() {
    socket
  } else if let Ok(ip) = address.parse::<Ipv4Addr>() {
    SocketAddr::new(IpAddr::V4(ip), TLS_PORT)
  } else {
    let (hostname, port) = match address.rsplit_once(':') {
      Some((hostname, port)) if port.parse::<u16>().is_ok() => {
        (hostname, port.parse::<u16>().unwrap_or(TLS_PORT))
      }
      Some(_) => return Err("اكتب عنوان IPv4 أو اسم الجهاز المحلي والمنفذ بشكل صحيح.".into()),
      None => (address, TLS_PORT),
    };
    if hostname.is_empty()
      || !hostname
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '-'))
      || hostname.starts_with('.')
      || hostname.ends_with('.')
      || hostname.contains("..")
    {
      return Err("عنوان الجهاز غير صالح. اكتب IP محلياً أو اسماً مثل laptop.local.".into());
    }
    format!("{hostname}:{port}")
      .to_socket_addrs()
      .map_err(|_| "تعذر العثور على اسم الجهاز. استخدم عنوان IP المحلي بدلاً منه.".to_string())?
      .find(|socket| match socket.ip() {
        IpAddr::V4(ip) => ip.is_private() || ip.is_link_local(),
        IpAddr::V6(_) => false,
      })
      .ok_or_else(|| "اسم الجهاز لا يشير إلى عنوان IPv4 محلي.".to_string())?
  };
  let IpAddr::V4(ip) = parsed.ip() else {
    return Err("يدعم هذا الإصدار عناوين IPv4 المحلية.".into());
  };
  if ip.is_loopback() || !(ip.is_private() || ip.is_link_local()) {
    return Err("يجب استخدام عنوان خاص بالشبكة المحلية، وليس عنوان إنترنت عاماً.".into());
  }
  let port = parsed.port();
  if port < 1024 || port > u16::MAX - 1 {
    return Err("منفذ الجهاز غير صالح.".into());
  }
  Ok((ip, port, format!("{ip}:{port}")))
}

fn normalize_fingerprint(fingerprint: &str) -> Result<String, String> {
  let normalized = fingerprint
    .chars()
    .filter(|character| !matches!(character, ':' | ' ' | '-'))
    .flat_map(char::to_lowercase)
    .collect::<String>();
  if normalized.len() != 64 || !normalized.chars().all(|character| character.is_ascii_hexdigit()) {
    return Err("أدخل بصمة SHA-256 كاملة من 64 خانة سداسية عشرية.".into());
  }
  Ok(normalized)
}

fn new_pairing_code() -> String {
  let mut bytes = [0_u8; 4];
  OsRng.fill_bytes(&mut bytes);
  let value = u32::from_be_bytes(bytes) % 100_000_000;
  format!("{value:08}")
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|duration| duration.as_millis() as u64)
    .unwrap_or_default()
}

fn constant_time_str_eq(left: &str, right: &str) -> bool {
  left.len() == right.len() && bool::from(left.as_bytes().ct_eq(right.as_bytes()))
}

fn safe_http_error(error: reqwest::Error) -> String {
  if error.status().is_some_and(|status| status == StatusCode::CONFLICT) {
    return "يوجد ملف بهذا الاسم؛ أكد الاستبدال أو اختر اسماً آخر.".into();
  }
  if error.status().is_some_and(|status| status == StatusCode::UNAUTHORIZED) {
    return "تعذر التحقق من الجهاز. أعد الربط أو تحقق من الثقة.".into();
  }
  if error.is_timeout() || error.is_connect() {
    let details = format!("{error:#}").to_ascii_lowercase();
    if let Some(message) = network_failure_message(error.is_timeout(), &details) {
      return message.to_owned();
    }
  }
  error
    .status()
    .map(|status| format!("رمز الاستجابة {}", status.as_u16()))
    .unwrap_or_else(|| "تحقق من الشبكة المحلية ثم أعد المحاولة.".into())
}

fn network_failure_message(is_timeout: bool, details: &str) -> Option<&'static str> {
  if is_timeout {
    return Some(
      "انتهت مهلة الاتصال أو نقل البيانات. تحقق من بقاء الجهازين على الشبكة المحلية نفسها. إذا حدث ذلك عند بدء الاتصال وكان المضيف Windows، اسمح للتطبيق عبر Windows Defender Firewall على شبكة خاصة فقط؛ لا توقف الجدار الناري ولا تفتح منفذاً عاماً. عزل الأجهزة في الراوتر قد يمنع الاتصال. لا تحتاج إلى Hotspot إذا كان الجهازان على الراوتر نفسه.",
    );
  }
  if details.contains("certificate")
    || details.contains("invalid peer certificate")
    || details.contains("tls")
  {
    return Some(
      "تعذر التحقق من شهادة الجهاز المشفرة. لا توافق على بصمة مختلفة؛ أعد الربط فقط بعد مقارنة البصمة على الجهازين.",
    );
  }
  if details.contains("connection refused")
    || details.contains("actively refused")
    || details.contains("10061")
  {
    return Some(
      "وصل الطلب إلى عنوان الجهاز لكن منفذ المزامنة رفضه. أعد إتاحة الجهاز وتأكد من أن عنوانه لم يتغير.",
    );
  }
  if details.contains("network is unreachable")
    || details.contains("no route to host")
    || details.contains("host is unreachable")
    || details.contains("unreachable network")
    || details.contains("10051")
    || details.contains("10065")
  {
    return Some(
      "لا يوجد مسار إلى عنوان الجهاز. تأكد من اتصال الجهازين بالشبكة المحلية نفسها، وأوقف VPN مؤقتاً إن كان يغيّر المسار. لا يلزم Hotspot عند وجود راوتر مشترك.",
    );
  }
  if details.contains("permission denied")
    || details.contains("operation not permitted")
    || details.contains("access denied")
    || details.contains("10013")
  {
    return Some(
      "رفض النظام اتصال الشبكة المحلية. امنح إذن الشبكة المحلية إذا طلبه النظام، ثم أعد المحاولة.",
    );
  }
  Some(
    "تعذر الوصول إلى الجهاز على الشبكة المحلية. تحقق من عنوان IP، ومن عزل الأجهزة في الراوتر، ومن سماح Windows Defender Firewall للتطبيق على شبكة خاصة إذا كان Windows هو المضيف.",
  )
}

#[derive(Debug)]
struct ApiError {
  status: StatusCode,
  message: String,
}

impl ApiError {
  fn bad_request(message: impl Into<String>) -> Self {
    Self { status: StatusCode::BAD_REQUEST, message: message.into() }
  }

  fn unauthorized(message: impl Into<String>) -> Self {
    Self { status: StatusCode::UNAUTHORIZED, message: message.into() }
  }

  fn not_found(message: impl Into<String>) -> Self {
    Self { status: StatusCode::NOT_FOUND, message: message.into() }
  }

  fn conflict(message: impl Into<String>) -> Self {
    Self { status: StatusCode::CONFLICT, message: message.into() }
  }

  fn internal(message: impl Into<String>) -> Self {
    Self { status: StatusCode::INTERNAL_SERVER_ERROR, message: message.into() }
  }
}

impl IntoResponse for ApiError {
  fn into_response(self) -> Response {
    (self.status, self.message).into_response()
  }
}

#[cfg(test)]
mod tests {
  use super::{
    constant_time_str_eq, host_listener_error_message, host_listener_failure_message,
    host_probe_error_message, listener_probe_succeeded, network_failure_message,
    normalize_fingerprint, parse_address, TLS_PORT,
  };
  use std::net::{Ipv4Addr, SocketAddr};

  #[test]
  fn local_addresses_require_private_ipv4() {
    assert_eq!(parse_address("192.168.1.25").unwrap().0, Ipv4Addr::new(192, 168, 1, 25));
    assert_eq!(parse_address("10.0.0.2:43872").unwrap().1, TLS_PORT);
    assert!(parse_address("8.8.8.8").is_err());
    assert!(parse_address("https://192.168.1.25").is_err());
    assert!(parse_address("127.0.0.1").is_err());
    assert!(parse_address("localhost").is_err());
    assert!(parse_address("invalid_name").is_err());
  }

  #[test]
  fn fingerprint_is_normalized_and_length_checked() {
    assert_eq!(normalize_fingerprint(&("AB:".repeat(31) + "AB")).unwrap().len(), 64);
    assert!(normalize_fingerprint("bad").is_err());
  }

  #[test]
  fn string_comparison_checks_length_and_value() {
    assert!(constant_time_str_eq("aabb", "aabb"));
    assert!(!constant_time_str_eq("aabb", "aabc"));
    assert!(!constant_time_str_eq("aabb", "aa"));
  }

  #[test]
  fn listener_readiness_requires_both_ports_on_an_interface() {
    assert!(listener_probe_succeeded(&Ok(()), &Ok(())));
    assert!(!listener_probe_succeeded(&Err("secure port unavailable".into()), &Ok(())));
    assert!(!listener_probe_succeeded(&Ok(()), &Err("certificate port unavailable".into())));
  }

  #[test]
  fn network_failures_explain_firewall_routing_and_listener_states() {
    assert!(network_failure_message(true, "").unwrap().contains("Windows Defender Firewall"));
    assert!(network_failure_message(false, "connection refused").unwrap().contains("منفذ المزامنة"));
    assert!(network_failure_message(false, "network is unreachable").unwrap().contains("لا يوجد مسار"));
    assert!(network_failure_message(false, "permission denied").unwrap().contains("إذن الشبكة المحلية"));
    assert!(network_failure_message(false, "invalid peer certificate").unwrap().contains("لا توافق على بصمة مختلفة"));
  }

  #[test]
  fn host_startup_reports_specific_windows_listener_failures() {
    let address = SocketAddr::from(([192, 168, 1, 24], TLS_PORT));
    let occupied = host_listener_error_message(
      "الاتصال المشفر",
      address,
      &std::io::Error::from(std::io::ErrorKind::AddrInUse),
    );
    assert!(occupied.contains("مستخدم بالفعل"));
    assert!(host_listener_failure_message(&[occupied], &[]).contains("أغلق البرنامج"));

    let denied = host_listener_error_message(
      "الاتصال المشفر",
      address,
      &std::io::Error::from(std::io::ErrorKind::PermissionDenied),
    );
    assert!(denied.contains("رفض Windows"));
    assert!(denied.contains("لا توقف Windows Defender Firewall"));
    assert!(host_listener_failure_message(&[denied], &[]).contains("برنامج الحماية"));

    let refused = host_probe_error_message(
      address,
      &std::io::Error::from(std::io::ErrorKind::ConnectionRefused),
    );
    assert!(refused.contains("لا يوجد مستمع"));
    assert!(host_listener_failure_message(&[], &[refused]).contains("تعذر الاتصال به محليًا"));
  }
}
