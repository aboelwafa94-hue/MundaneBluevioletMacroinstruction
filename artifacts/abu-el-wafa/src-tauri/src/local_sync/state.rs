use std::{
  collections::HashMap,
  fs,
  net::Ipv4Addr,
  path::PathBuf,
  sync::{Arc, Mutex},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Wry};
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;

use super::models::{PairingRequest, ShareRoot, TrustedPeer};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedState {
  pub device_id: String,
  pub device_name: String,
  pub device_type: String,
  pub certificate_der: Vec<u8>,
  pub private_key_der: Vec<u8>,
  pub shares: Vec<ShareRoot>,
  #[serde(default)]
  pub selected_destination: Option<ShareRoot>,
  #[serde(default)]
  pub trusted_peers: Vec<TrustedPeer>,
}

impl Default for PersistedState {
  fn default() -> Self {
    Self {
      device_id: uuid::Uuid::new_v4().to_string(),
      device_name: default_device_name(),
      device_type: default_device_type(),
      certificate_der: Vec::new(),
      private_key_der: Vec::new(),
      shares: Vec::new(),
      selected_destination: None,
      trusted_peers: Vec::new(),
    }
  }
}

#[derive(Debug, Clone)]
pub enum PairingDecision {
  Pending,
  Approved {
    peer_id: String,
    peer_name: String,
    access_token: String,
  },
  Rejected,
}

#[derive(Debug, Clone)]
pub struct PendingPairing {
  pub request: PairingRequest,
  pub decision: PairingDecision,
}

#[derive(Default)]
pub struct PairingRuntime {
  pub code: Option<String>,
  pub code_expires_at_ms: Option<u64>,
  pub failed_attempts: u8,
  pub requests: HashMap<String, PendingPairing>,
}

pub struct HostRuntime {
  pub address_label: String,
  pub addresses: Vec<Ipv4Addr>,
  pub fingerprint: String,
  pub discovery_error: Option<String>,
  pub handles: Vec<axum_server::Handle>,
  pub tasks: Vec<JoinHandle<()>>,
  pub listener_errors: std::sync::Arc<Mutex<Vec<String>>>,
  /// Maps each advertised interface to its certificate and secure listener tasks.
  pub listener_tasks: Vec<(Ipv4Addr, usize, usize)>,
}

pub struct LocalSyncInner {
  pub app: AppHandle<Wry>,
  pub data_dir: PathBuf,
  pub state: Mutex<PersistedState>,
  pub pairing: Mutex<PairingRuntime>,
  pub browser_bridge_sessions: Mutex<HashMap<String, BrowserBridgeSession>>,
  pub browser_bridge_failures: Mutex<HashMap<String, (u8, u64)>>,
  pub host: Mutex<Option<HostRuntime>>,
  pub active_peer_id: Mutex<Option<String>>,
  pub transfers: Mutex<HashMap<String, CancellationToken>>,
}

pub struct BrowserBridgeSession {
  pub origin: String,
  pub expires_at_ms: u64,
}

#[derive(Clone)]
pub struct LocalSyncRuntime {
  pub inner: Arc<LocalSyncInner>,
}

impl LocalSyncRuntime {
  pub fn initialize(app: AppHandle<Wry>) -> Result<Self, String> {
    let data_dir = app
      .path()
      .app_data_dir()
      .map_err(|error| format!("تعذر تحديد مجلد بيانات التطبيق: {error}"))?
      .join("local-sync");
    fs::create_dir_all(&data_dir).map_err(|error| format!("تعذر إنشاء مجلد إعدادات المزامنة: {error}"))?;
    let state_path = data_dir.join("state.json");
    let mut persisted = if state_path.exists() {
      let contents = fs::read(&state_path).map_err(|error| format!("تعذر قراءة إعدادات المزامنة: {error}"))?;
      serde_json::from_slice::<PersistedState>(&contents)
        .map_err(|error| format!("ملف إعدادات المزامنة غير صالح: {error}"))?
    } else {
      PersistedState::default()
    };

    if persisted.certificate_der.is_empty() || persisted.private_key_der.is_empty() {
      let certified = rcgen::generate_simple_self_signed(vec!["local-sync".to_owned()])
        .map_err(|error| format!("تعذر إنشاء هوية اتصال محلية: {error}"))?;
      persisted.certificate_der = certified.cert.der().to_vec();
      persisted.private_key_der = certified.key_pair.serialize_der();
    }

    let runtime = Self {
      inner: Arc::new(LocalSyncInner {
        app,
        data_dir,
        state: Mutex::new(persisted),
        pairing: Mutex::new(PairingRuntime::default()),
        browser_bridge_sessions: Mutex::new(HashMap::new()),
        browser_bridge_failures: Mutex::new(HashMap::new()),
        host: Mutex::new(None),
        active_peer_id: Mutex::new(None),
        transfers: Mutex::new(HashMap::new()),
      }),
    };
    runtime.save_state()?;
    Ok(runtime)
  }

  pub fn state_snapshot(&self) -> Result<PersistedState, String> {
    self
      .inner
      .state
      .lock()
      .map(|state| state.clone())
      .map_err(|_| "تعذر قراءة حالة المزامنة المحلية.".to_string())
  }

  pub fn save_state(&self) -> Result<(), String> {
    let state = self.state_snapshot()?;
    let path = self.inner.data_dir.join("state.json");
    let bytes = serde_json::to_vec_pretty(&state).map_err(|error| format!("تعذر تجهيز إعدادات المزامنة: {error}"))?;
    fs::write(&path, bytes).map_err(|error| format!("تعذر حفظ إعدادات المزامنة: {error}"))?;
    #[cfg(unix)]
    {
      use std::os::unix::fs::PermissionsExt;
      let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
  }

}

pub fn default_device_name() -> String {
  #[cfg(target_os = "android")]
  {
    return "جهاز أبو الوفا".to_owned();
  }
  #[cfg(target_os = "windows")]
  {
    if let Ok(name) = std::env::var("COMPUTERNAME") {
      if !name.trim().is_empty() {
        return name;
      }
    }
  }
  #[cfg(not(target_os = "android"))]
  if let Ok(name) = std::env::var("HOSTNAME") {
    if !name.trim().is_empty() {
      return name;
    }
  }
  "Abu El Wafa Studio".to_owned()
}

pub fn default_device_type() -> String {
  if cfg!(target_os = "android") {
    "android-tablet".to_owned()
  } else if cfg!(target_os = "windows") {
    "windows".to_owned()
  } else {
    "desktop".to_owned()
  }
}
