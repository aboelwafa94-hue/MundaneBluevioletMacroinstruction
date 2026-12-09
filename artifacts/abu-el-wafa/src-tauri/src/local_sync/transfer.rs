use std::{
  fs::File,
  io::{Seek, SeekFrom},
  path::Path,
};

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::Emitter;
use tokio::io::AsyncWriteExt;
use tokio_util::sync::CancellationToken;

use super::{
  models::{ShareLocation, ShareRoot, UploadResult},
  server::{self, MAX_TRANSFER_BYTES},
  state::LocalSyncRuntime,
  storage::{self, NativeUpload},
};

const PROGRESS_EVENT: &str = "local-sync-transfer-progress";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TransferProgress {
  transfer_id: String,
  transferred_bytes: u64,
  total_bytes: u64,
  state: &'static str,
}

pub(super) enum DestinationUpload {
  Native(NativeUpload),
  #[cfg(target_os = "android")]
  Android(storage::AndroidUpload),
}

pub async fn download_remote(
  runtime: &LocalSyncRuntime,
  transfer_id: String,
  peer_id: String,
  share_id: String,
  remote_path: String,
  overwrite: bool,
  destination_share_id: Option<String>,
) -> Result<UploadResult, String> {
  let cancellation = register_transfer(runtime, &transfer_id)?;
  let result = download_remote_inner(
    runtime,
    &transfer_id,
    &peer_id,
    &share_id,
    &remote_path,
    overwrite,
    destination_share_id,
    cancellation,
  )
  .await;
  remove_transfer(runtime, &transfer_id);
  result
}

async fn download_remote_inner(
  runtime: &LocalSyncRuntime,
  transfer_id: &str,
  peer_id: &str,
  share_id: &str,
  remote_path: &str,
  overwrite: bool,
  destination_share_id: Option<String>,
  cancellation: CancellationToken,
) -> Result<UploadResult, String> {
  let (response, expected_sha256, expected_size) =
    server::remote_download(runtime, peer_id, share_id, remote_path).await?;
  if expected_sha256.len() != 64 || !expected_sha256.chars().all(|c| c.is_ascii_hexdigit()) {
    return Err("وصلت بصمة غير صالحة من الجهاز الآخر.".into());
  }
  if storage::relative_segments(remote_path)?.is_empty() {
    return Err("اختر ملفاً لاستلامه.".into());
  }
  let persisted = runtime.state_snapshot()?;
  let destination = match destination_share_id {
    Some(share_id) => persisted
      .shares
      .into_iter()
      .find(|share| share.id == share_id)
      .ok_or_else(|| "مجلد المزامنة المحلي لم يعد مشاركاً.".to_string())?,
    None => persisted
      .selected_destination
      .ok_or_else(|| "اختر مجلد وجهة على هذا الجهاز أولاً.".to_string())?,
  };
  let (upload, file) = begin_destination_upload(
    &runtime.inner.app,
    &destination,
    remote_path,
    expected_size,
    &expected_sha256,
    overwrite,
  )
  .await?;

  let mut output = tokio::fs::File::from_std(file);
  let mut stream = response.bytes_stream();
  let mut hasher = Sha256::new();
  let mut received = 0_u64;
  loop {
    let next = tokio::select! {
      _ = cancellation.cancelled() => {
        drop(output);
        cleanup_destination_upload(&runtime.inner.app, upload).await;
        let _ = emit_progress(&runtime.inner.app, transfer_id, received, expected_size, "cancelled");
        return Err("أُلغيت عملية النقل.".into());
      }
      chunk = stream.next() => chunk,
    };
    let Some(chunk) = next else { break };
    let chunk = match chunk {
      Ok(chunk) => chunk,
      Err(_) => {
        drop(output);
        cleanup_destination_upload(&runtime.inner.app, upload).await;
        let _ = emit_progress(&runtime.inner.app, transfer_id, received, expected_size, "failed");
        return Err("انقطع الاتصال أثناء تنزيل الملف.".into());
      }
    };
    received = received.saturating_add(chunk.len() as u64);
    if received > expected_size || received > MAX_TRANSFER_BYTES {
      drop(output);
      cleanup_destination_upload(&runtime.inner.app, upload).await;
      return Err("تجاوز الملف الحجم الذي أعلنه الجهاز الآخر.".into());
    }
    hasher.update(&chunk);
    if output.write_all(&chunk).await.is_err() {
      drop(output);
      cleanup_destination_upload(&runtime.inner.app, upload).await;
      return Err("تعذر حفظ الملف المؤقت.".into());
    }
    let _ = emit_progress(&runtime.inner.app, transfer_id, received, expected_size, "transferring");
  }

  let actual_sha256 = storage::to_hex(&hasher.finalize());
  if received != expected_size || actual_sha256 != expected_sha256.to_ascii_lowercase() {
    drop(output);
    cleanup_destination_upload(&runtime.inner.app, upload).await;
    return Err("فشل التحقق من حجم الملف أو بصمته؛ لم يُعتمد الملف.".into());
  }
  if output.flush().await.is_err() {
    drop(output);
    cleanup_destination_upload(&runtime.inner.app, upload).await;
    return Err("تعذر إكمال كتابة الملف.".into());
  }
  if output.sync_all().await.is_err() {
    drop(output);
    cleanup_destination_upload(&runtime.inner.app, upload).await;
    return Err("تعذر تثبيت الملف على الجهاز.".into());
  }
  drop(output);

  finish_destination_upload(&runtime.inner.app, upload).await?;
  let _ = emit_progress(&runtime.inner.app, transfer_id, received, expected_size, "complete");
  Ok(UploadResult {
    size: received,
    sha256: actual_sha256,
  })
}

pub async fn pick_and_upload_file(
  runtime: &LocalSyncRuntime,
  transfer_id: String,
  peer_id: String,
  share_id: String,
  remote_directory: String,
  overwrite: bool,
) -> Result<UploadResult, String> {
  let cancellation = register_transfer(runtime, &transfer_id)?;
  let result = pick_and_upload_file_inner(
    runtime,
    &transfer_id,
    &peer_id,
    &share_id,
    &remote_directory,
    overwrite,
    cancellation,
  )
  .await;
  remove_transfer(runtime, &transfer_id);
  result
}

async fn pick_and_upload_file_inner(
  runtime: &LocalSyncRuntime,
  transfer_id: &str,
  peer_id: &str,
  share_id: &str,
  remote_directory: &str,
  overwrite: bool,
  cancellation: CancellationToken,
) -> Result<UploadResult, String> {
  let (file, filename) = pick_local_file(runtime).await?;
  let remote_path = join_remote_path(remote_directory, &filename)?;
  upload_file_to_peer(
    runtime,
    transfer_id,
    peer_id,
    share_id,
    &remote_path,
    overwrite,
    file,
    cancellation,
  )
  .await
}

pub async fn upload_shared_file(
  runtime: &LocalSyncRuntime,
  transfer_id: String,
  peer_id: String,
  local_share_id: String,
  remote_share_id: String,
  path: String,
  overwrite: bool,
) -> Result<UploadResult, String> {
  let cancellation = register_transfer(runtime, &transfer_id)?;
  let result = upload_shared_file_inner(
    runtime,
    &transfer_id,
    &peer_id,
    &local_share_id,
    &remote_share_id,
    &path,
    overwrite,
    cancellation,
  )
  .await;
  remove_transfer(runtime, &transfer_id);
  result
}

async fn upload_shared_file_inner(
  runtime: &LocalSyncRuntime,
  transfer_id: &str,
  peer_id: &str,
  local_share_id: &str,
  remote_share_id: &str,
  path: &str,
  overwrite: bool,
  cancellation: CancellationToken,
) -> Result<UploadResult, String> {
  let local_share = runtime
    .state_snapshot()?
    .shares
    .into_iter()
    .find(|share| share.id == local_share_id)
    .ok_or_else(|| "المجلد المحلي لم يعد مشاركاً.".to_string())?;
  let file = storage::open_share_file(&runtime.inner.app, &local_share, path).await?;
  upload_file_to_peer(
    runtime,
    transfer_id,
    peer_id,
    remote_share_id,
    path,
    overwrite,
    file,
    cancellation,
  )
  .await
}

async fn upload_file_to_peer(
  runtime: &LocalSyncRuntime,
  transfer_id: &str,
  peer_id: &str,
  share_id: &str,
  remote_path: &str,
  overwrite: bool,
  file: File,
  cancellation: CancellationToken,
) -> Result<UploadResult, String> {
  if cancellation.is_cancelled() {
    return Err("أُلغيت عملية النقل.".into());
  }
  let metadata = file.metadata().map_err(|_| "تعذر قراءة بيانات الملف المحدد.".to_string())?;
  let size = metadata.len();
  if size > MAX_TRANSFER_BYTES {
    return Err("حجم الملف أكبر من الحد المسموح للنقل.".into());
  }
  let (file, sha256) = tokio::task::spawn_blocking(move || {
    let mut file = file;
    let hash = storage::hash_file(&mut file)?;
    file.seek(SeekFrom::Start(0))
      .map_err(|_| "تعذر إعادة فتح الملف المحدد للنقل.".to_string())?;
    Ok::<_, String>((file, hash))
  })
  .await
  .map_err(|_| "تعذر فحص الملف المحدد.".to_string())??;
  let result = server::remote_upload(
    runtime,
    peer_id,
    share_id,
    remote_path,
    overwrite,
    file,
    size,
    sha256,
    &runtime.inner.app,
    transfer_id,
    cancellation,
  )
  .await?;
  Ok(result)
}

async fn pick_local_file(runtime: &LocalSyncRuntime) -> Result<(File, String), String> {
  #[cfg(target_os = "android")]
  {
    use tauri_plugin_android_fs::AndroidFsExt;
    let api = runtime.inner.app.android_fs_async();
    let selected = api
      .picker()
      .pick_file(None, &["*/*"], true)
      .await
      .map_err(|_| "تعذر فتح اختيار الملفات في Android.".to_string())?
      .ok_or_else(|| "لم يتم اختيار ملف للإرسال.".to_string())?;
    // Infallible in tauri-plugin-android-fs 30.x (URI last-segment fallback).
    let filename = api
      .get_name_or_last_path_segment(&selected)
      .await;
    let file = api
      .open_file_readable(&selected)
      .await
      .map_err(|_| "تعذر فتح الملف المختار للقراءة.".to_string())?;
    Ok((file, filename))
  }
  #[cfg(not(target_os = "android"))]
  {
    use tauri_plugin_dialog::DialogExt;
    let app = runtime.inner.app.clone();
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_file(move |selection| {
      let _ = sender.send(selection);
    });
    let selected = receiver
      .await
      .map_err(|_| "أُغلق مربع اختيار الملف قبل إرجاع النتيجة.".to_string())?
      .ok_or_else(|| "لم يتم اختيار ملف للإرسال.".to_string())?;
    let path = selected.into_path().map_err(|_| "تعذر قراءة مسار الملف المحدد.".to_string())?;
    let filename = Path::new(&path)
      .file_name()
      .and_then(|name| name.to_str())
      .filter(|name| !name.is_empty())
      .ok_or_else(|| "اسم الملف المحدد غير صالح.".to_string())?
      .to_owned();
    let file = File::open(path).map_err(|_| "تعذر فتح الملف المحدد.".to_string())?;
    Ok((file, filename))
  }
}

fn join_remote_path(directory: &str, filename: &str) -> Result<String, String> {
  let directory_segments = storage::relative_segments(directory)?;
  let filename_segments = storage::relative_segments(filename)?;
  if filename_segments.len() != 1 {
    return Err("اسم الملف المحدد غير صالح.".into());
  }
  let mut segments = directory_segments;
  segments.extend(filename_segments);
  Ok(segments.join("/"))
}

pub(super) async fn begin_destination_upload(
  app: &tauri::AppHandle,
  destination: &ShareRoot,
  filename: &str,
  size: u64,
  sha256: &str,
  overwrite: bool,
) -> Result<(DestinationUpload, File), String> {
  #[cfg(not(target_os = "android"))]
  let _ = app;
  match &destination.location {
    ShareLocation::Filesystem { .. } => {
      let (upload, file) = storage::begin_native_upload(destination, filename, size, sha256, overwrite)?;
      Ok((DestinationUpload::Native(upload), file))
    }
    #[cfg(target_os = "android")]
    ShareLocation::AndroidTree { .. } => {
      let (upload, file) = storage::begin_android_upload(app, destination, filename, overwrite).await?;
      Ok((DestinationUpload::Android(upload), file))
    }
    #[cfg(not(target_os = "android"))]
    ShareLocation::AndroidTree { .. } => Err("وجهة SAF متاحة على Android فقط.".into()),
  }
}

pub(super) async fn finish_destination_upload(
  app: &tauri::AppHandle,
  upload: DestinationUpload,
) -> Result<(), String> {
  #[cfg(not(target_os = "android"))]
  let _ = app;
  match upload {
    DestinationUpload::Native(upload) => {
      tokio::task::spawn_blocking(move || storage::finish_native_upload(upload))
        .await
        .map_err(|_| "تعذر تثبيت الملف بعد التحقق منه.".to_string())?
    }
    #[cfg(target_os = "android")]
    DestinationUpload::Android(upload) => storage::finish_android_upload(app, upload).await,
  }
}

pub(super) async fn cleanup_destination_upload(app: &tauri::AppHandle, upload: DestinationUpload) {
  match upload {
    DestinationUpload::Native(upload) => {
      let _ = tokio::fs::remove_file(&upload.temporary_path).await;
    }
    #[cfg(target_os = "android")]
    DestinationUpload::Android(upload) => storage::cancel_android_upload(app, upload).await,
  }
  #[cfg(not(target_os = "android"))]
  let _ = app;
}

fn register_transfer(runtime: &LocalSyncRuntime, transfer_id: &str) -> Result<CancellationToken, String> {
  if transfer_id.is_empty()
    || transfer_id.len() > 128
    || !transfer_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
  {
    return Err("معرّف عملية النقل غير صالح.".into());
  }
  let token = CancellationToken::new();
  let mut transfers = runtime.inner.transfers.lock().map_err(|_| "تعذر بدء عملية النقل.".to_string())?;
  if transfers.contains_key(transfer_id) {
    return Err("توجد عملية نقل أخرى بهذا المعرّف.".into());
  }
  transfers.insert(transfer_id.to_owned(), token.clone());
  Ok(token)
}

fn remove_transfer(runtime: &LocalSyncRuntime, transfer_id: &str) {
  if let Ok(mut transfers) = runtime.inner.transfers.lock() {
    transfers.remove(transfer_id);
  }
}

pub fn cancel_transfer(runtime: &LocalSyncRuntime, transfer_id: &str) -> Result<bool, String> {
  let transfers = runtime.inner.transfers.lock().map_err(|_| "تعذر الوصول إلى عمليات النقل.".to_string())?;
  if let Some(token) = transfers.get(transfer_id) {
    token.cancel();
    Ok(true)
  } else {
    Ok(false)
  }
}

fn emit_progress(
  app: &tauri::AppHandle,
  transfer_id: &str,
  transferred_bytes: u64,
  total_bytes: u64,
  state: &'static str,
) -> Result<(), String> {
  app.emit(
    PROGRESS_EVENT,
    TransferProgress {
      transfer_id: transfer_id.to_owned(),
      transferred_bytes,
      total_bytes,
      state,
    },
  )
  .map_err(|_| "تعذر تحديث حالة النقل.".to_string())
}

#[cfg(test)]
mod tests {
  use super::join_remote_path;

  #[test]
  fn remote_upload_path_keeps_only_relative_segments() {
    assert_eq!(join_remote_path("درس/أول", "ملف.pdf").unwrap(), "درس/أول/ملف.pdf");
    assert!(join_remote_path("../outside", "file.pdf").is_err());
    assert!(join_remote_path("", "../outside").is_err());
  }
}
