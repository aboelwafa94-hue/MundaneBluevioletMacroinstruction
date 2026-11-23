use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShareRoot {
  pub id: String,
  pub name: String,
  pub path_label: String,
  pub location: ShareLocation,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ShareLocation {
  Filesystem { path: String },
  AndroidTree {
    uri: String,
    document_top_tree_uri: Option<String>,
  },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrustedPeer {
  pub id: String,
  pub name: String,
  pub device_type: String,
  pub fingerprint: String,
  pub address: String,
  /// Present on the initiating device only. The listening device stores a hash.
  pub access_token: Option<String>,
  /// SHA-256 of the access token for incoming requests.
  pub token_hash: Option<String>,
  pub last_seen_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingRequest {
  pub id: String,
  pub device_name: String,
  pub device_type: String,
  pub created_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSyncDevice {
  pub id: String,
  pub name: String,
  pub device_type: String,
  pub status: String,
  pub trusted: bool,
  pub address: String,
  pub fingerprint: String,
  pub last_seen_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSyncSnapshot {
  pub host_active: bool,
  pub host_address_label: Option<String>,
  pub host_addresses: Vec<String>,
  pub host_device_id: Option<String>,
  pub host_device_name: Option<String>,
  pub discovery_error: Option<String>,
  pub host_pairing_code: Option<String>,
  pub host_pairing_code_expires_at_ms: Option<u64>,
  pub host_fingerprint_label: Option<String>,
  pub devices: Vec<LocalSyncDevice>,
  pub pairing_requests: Vec<PairingRequest>,
  pub shares: Vec<ShareRoot>,
  pub selected_destination_label: Option<String>,
  pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PeerPreview {
  pub address: String,
  pub device_id: String,
  pub device_name: String,
  pub device_type: String,
  pub fingerprint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredPeer {
  pub device_id: String,
  pub device_name: String,
  pub device_type: String,
  pub addresses: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteIdentity {
  pub device_id: String,
  pub device_name: String,
  pub device_type: String,
  pub fingerprint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteShare {
  pub id: String,
  pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteEntry {
  pub id: String,
  pub name: String,
  pub kind: String,
  pub relative_path: String,
  pub size: Option<u64>,
  pub modified_at_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteBrowseResult {
  pub share_id: String,
  pub share_name: String,
  pub path: String,
  pub entries: Vec<RemoteEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairRequestBody {
  pub code: String,
  pub device_name: String,
  pub device_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairRequestAccepted {
  pub request_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairRequestStatus {
  pub status: String,
  pub device_id: Option<String>,
  pub device_name: Option<String>,
  pub access_token: Option<String>,
  pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadResult {
  pub size: u64,
  pub sha256: String,
}
