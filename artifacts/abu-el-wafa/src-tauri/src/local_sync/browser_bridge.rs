use std::{
  net::{IpAddr, Ipv4Addr, SocketAddr},
};

use axum::{
  Json, Router,
  extract::{DefaultBodyLimit, State},
  http::{header, HeaderMap, HeaderValue, StatusCode},
  response::{IntoResponse, Response},
  routing::{get, post},
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use rand::{RngCore, rngs::OsRng};
use serde::Deserialize;
use serde_json::{Value, json};
use subtle::ConstantTimeEq;
use tokio::net::TcpListener;

use super::{LocalSyncRuntime, storage};

const BRIDGE_PORT: u16 = 43_874;
const SESSION_LIFETIME_MS: u64 = 8 * 60 * 60 * 1000;
const MAX_FAILED_CODES: u8 = 5;
const CODE_LOCKOUT_MS: u64 = 60 * 1000;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionRequest {
  code: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct InvokeRequest {
  command: String,
  #[serde(default)]
  args: Value,
}

pub fn start(runtime: LocalSyncRuntime) {
  tauri::async_runtime::spawn(async move {
    let address = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), BRIDGE_PORT);
    let listener = match TcpListener::bind(address).await {
      Ok(listener) => listener,
      Err(error) => {
        eprintln!("Local sync browser bridge could not bind to loopback: {error}");
        return;
      }
    };
    let app = Router::new()
      .route("/bridge/v1/status", get(status).options(options))
      .route("/bridge/v1/session", post(create_session).options(options))
      .route("/bridge/v1/invoke", post(invoke).options(options))
      .layer(DefaultBodyLimit::max(64 * 1024))
      .with_state(runtime);
    if let Err(error) = axum::serve(listener, app).await {
      eprintln!("Local sync browser bridge stopped unexpectedly: {error}");
    }
  });
}

async fn status(
  State(runtime): State<LocalSyncRuntime>,
  headers: HeaderMap,
) -> Response {
  let Some(origin) = request_origin(&headers) else {
    return error_response(StatusCode::FORBIDDEN, None, "المصدر غير مسموح.");
  };
  let host_active = runtime.inner.host.lock().ok().is_some_and(|host| host.is_some());
  json_response(StatusCode::OK, Some(&origin), json!({
    "result": {
      "available": true,
      "hostActive": host_active,
    },
  }))
}

async fn create_session(
  State(runtime): State<LocalSyncRuntime>,
  headers: HeaderMap,
  Json(body): Json<SessionRequest>,
) -> Response {
  let Some(origin) = request_origin(&headers) else {
    return error_response(StatusCode::FORBIDDEN, None, "المصدر غير مسموح.");
  };
  let now = now_ms();
  let mut failures = match runtime.inner.browser_bridge_failures.lock() {
    Ok(failures) => failures,
    Err(_) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, Some(&origin), "تعذر قراءة حالة الربط."),
  };
  let attempt = failures.entry(origin.clone()).or_insert((0, 0));
  if attempt.1 > now {
    return error_response(StatusCode::TOO_MANY_REQUESTS, Some(&origin), "توقف إدخال الرمز مؤقتاً. حاول بعد دقيقة.");
  }

  let pairing = match runtime.inner.pairing.lock() {
    Ok(pairing) => pairing,
    Err(_) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, Some(&origin), "تعذر قراءة رمز المضيف."),
  };
  let expected = pairing.code.as_deref();
  let code_is_valid = expected.is_some_and(|expected| {
    pairing.code_expires_at_ms.is_some_and(|expiry| expiry > now)
      && body.code.len() == expected.len()
      && bool::from(body.code.as_bytes().ct_eq(expected.as_bytes()))
  });
  drop(pairing);

  if !code_is_valid {
    attempt.0 = attempt.0.saturating_add(1);
    if attempt.0 >= MAX_FAILED_CODES {
      attempt.1 = now.saturating_add(CODE_LOCKOUT_MS);
      attempt.0 = 0;
    }
    return error_response(StatusCode::UNAUTHORIZED, Some(&origin), "رمز الجهاز غير صحيح أو انتهت صلاحيته.");
  }
  failures.remove(&origin);
  drop(failures);

  let mut token_bytes = [0_u8; 32];
  OsRng.fill_bytes(&mut token_bytes);
  let token = URL_SAFE_NO_PAD.encode(token_bytes);
  let token_hash = storage::sha256_hex(token.as_bytes());
  let expires_at_ms = now.saturating_add(SESSION_LIFETIME_MS);
  let mut sessions = match runtime.inner.browser_bridge_sessions.lock() {
    Ok(sessions) => sessions,
    Err(_) => return error_response(StatusCode::INTERNAL_SERVER_ERROR, Some(&origin), "تعذر حفظ جلسة Chrome."),
  };
  sessions.retain(|_, session| session.expires_at_ms > now);
  sessions.insert(token_hash, super::state::BrowserBridgeSession { origin: origin.clone(), expires_at_ms });
  json_response(StatusCode::OK, Some(&origin), json!({
    "token": token,
    "expiresAtMs": expires_at_ms,
  }))
}

async fn invoke(
  State(runtime): State<LocalSyncRuntime>,
  headers: HeaderMap,
  Json(body): Json<InvokeRequest>,
) -> Response {
  let Some(origin) = request_origin(&headers) else {
    return error_response(StatusCode::FORBIDDEN, None, "المصدر غير مسموح.");
  };
  let Some(token) = headers
    .get(header::AUTHORIZATION)
    .and_then(|value| value.to_str().ok())
    .and_then(|value| value.strip_prefix("Bearer "))
  else {
    return error_response(StatusCode::UNAUTHORIZED, Some(&origin), "أعد ربط Chrome بالتطبيق المثبّت.");
  };
  let token_hash = storage::sha256_hex(token.as_bytes());
  let now = now_ms();
  let authorized = runtime
    .inner
    .browser_bridge_sessions
    .lock()
    .ok()
    .and_then(|mut sessions| {
      sessions.retain(|_, session| session.expires_at_ms > now);
      sessions.get(&token_hash).is_some_and(|session| session.origin == origin && session.expires_at_ms > now).then_some(())
    })
    .is_some();
  if !authorized {
    return error_response(StatusCode::UNAUTHORIZED, Some(&origin), "انتهت جلسة Chrome. أعد ربطه بالتطبيق المثبّت.");
  }

  match super::browser_command(&runtime, &body.command, body.args).await {
    Ok(value) => json_response(StatusCode::OK, Some(&origin), json!({ "result": value })),
    Err(error) => error_response(StatusCode::BAD_REQUEST, Some(&origin), &error),
  }
}

async fn options(headers: HeaderMap) -> Response {
  let Some(origin) = request_origin(&headers) else {
    return error_response(StatusCode::FORBIDDEN, None, "المصدر غير مسموح.");
  };
  let mut response = StatusCode::NO_CONTENT.into_response();
  add_cors_headers(response.headers_mut(), &origin);
  response
}

fn request_origin(headers: &HeaderMap) -> Option<String> {
  let origin = headers.get(header::ORIGIN)?.to_str().ok()?.trim();
  if !origin.starts_with("https://") || origin.len() > 512 || origin.bytes().any(|byte| byte.is_ascii_control()) {
    return None;
  }
  let authority = origin.strip_prefix("https://")?;
  if authority.is_empty() || authority.chars().any(|character| matches!(character, '/' | '?' | '#' | '@' | ' ')) {
    return None;
  }
  Some(origin.to_owned())
}

fn json_response(status: StatusCode, origin: Option<&str>, value: Value) -> Response {
  let mut response = (status, Json(value)).into_response();
  if let Some(origin) = origin {
    add_cors_headers(response.headers_mut(), origin);
  }
  response
}

fn error_response(status: StatusCode, origin: Option<&str>, message: &str) -> Response {
  json_response(status, origin, json!({ "error": message }))
}

fn add_cors_headers(headers: &mut HeaderMap, origin: &str) {
  if let Ok(value) = HeaderValue::from_str(origin) {
    headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, value);
  }
  headers.insert(header::VARY, HeaderValue::from_static("Origin"));
  headers.insert(header::ACCESS_CONTROL_ALLOW_METHODS, HeaderValue::from_static("GET, POST, OPTIONS"));
  headers.insert(header::ACCESS_CONTROL_ALLOW_HEADERS, HeaderValue::from_static("Authorization, Content-Type"));
  headers.insert(
    header::HeaderName::from_static("access-control-allow-private-network"),
    HeaderValue::from_static("true"),
  );
}

fn now_ms() -> u64 {
  std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|duration| duration.as_millis().min(u64::MAX as u128) as u64)
    .unwrap_or_default()
}

#[cfg(test)]
mod tests {
  use super::{options, request_origin};
  use axum::http::{HeaderMap, HeaderValue, StatusCode, header};

  #[test]
  fn browser_bridge_accepts_only_secure_web_origins() {
    let mut headers = HeaderMap::new();
    headers.insert(header::ORIGIN, HeaderValue::from_static("https://preview.example"));
    assert_eq!(request_origin(&headers).as_deref(), Some("https://preview.example"));
    headers.insert(header::ORIGIN, HeaderValue::from_static("http://preview.example"));
    assert!(request_origin(&headers).is_none());
    headers.insert(header::ORIGIN, HeaderValue::from_static("https://preview.example/path"));
    assert!(request_origin(&headers).is_none());
  }

  #[tokio::test]
  async fn bridge_preflight_allows_local_network_requests_for_secure_origins() {
    let mut headers = HeaderMap::new();
    headers.insert(header::ORIGIN, HeaderValue::from_static("https://preview.example"));
    let response = options(headers).await;
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(
      response.headers().get("access-control-allow-origin").and_then(|value| value.to_str().ok()),
      Some("https://preview.example"),
    );
    assert_eq!(
      response.headers().get("access-control-allow-private-network").and_then(|value| value.to_str().ok()),
      Some("true"),
    );
  }
}
