mod models;
mod discovery;
mod server;
mod state;
mod storage;
mod transfer;

use tauri::{AppHandle, State, Wry};
use uuid::Uuid;

use models::{LocalSyncSnapshot, ShareLocation, ShareRoot};
pub use state::LocalSyncRuntime;

pub fn initialize(app: AppHandle<Wry>) -> Result<LocalSyncRuntime, String> {
  LocalSyncRuntime::initialize(app)
}

#[tauri::command]
pub fn local_sync_get_snapshot(state: State<'_, LocalSyncRuntime>) -> Result<LocalSyncSnapshot, String> {
  server::snapshot(&state)
}

#[tauri::command]
pub async fn local_sync_start_host(state: State<'_, LocalSyncRuntime>) -> Result<LocalSyncSnapshot, String> {
  server::start_host(&state).await?;
  server::snapshot(&state)
}

#[tauri::command]
pub async fn local_sync_stop_host(state: State<'_, LocalSyncRuntime>) -> Result<LocalSyncSnapshot, String> {
  server::stop_host(&state).await;
  server::snapshot(&state)
}

#[tauri::command]
pub fn local_sync_refresh_pairing_code(state: State<'_, LocalSyncRuntime>) -> Result<LocalSyncSnapshot, String> {
  server::rotate_pairing_code(&state)?;
  server::snapshot(&state)
}

#[tauri::command]
pub fn local_sync_approve_pairing(
  state: State<'_, LocalSyncRuntime>,
  request_id: String,
) -> Result<LocalSyncSnapshot, String> {
  server::approve_pairing(&state, &request_id)?;
  server::snapshot(&state)
}

#[tauri::command]
pub fn local_sync_reject_pairing(
  state: State<'_, LocalSyncRuntime>,
  request_id: String,
) -> Result<LocalSyncSnapshot, String> {
  server::reject_pairing(&state, &request_id)?;
  server::snapshot(&state)
}

#[tauri::command]
pub async fn local_sync_connect_peer(
  state: State<'_, LocalSyncRuntime>,
  address: String,
  code: String,
  fingerprint: String,
) -> Result<models::LocalSyncDevice, String> {
  server::connect_peer(&state, address, code, fingerprint).await
}

#[tauri::command]
pub async fn local_sync_preview_peer(address: String) -> Result<models::PeerPreview, String> {
  server::preview_peer(&address).await
}

#[tauri::command]
pub async fn local_sync_discover_peers(
  state: State<'_, LocalSyncRuntime>,
) -> Result<Vec<models::DiscoveredPeer>, String> {
  discovery::discover_peers(&state).await
}

#[tauri::command]
pub async fn local_sync_remote_shares(
  state: State<'_, LocalSyncRuntime>,
  peer_id: String,
) -> Result<Vec<models::RemoteShare>, String> {
  server::remote_shares(&state, &peer_id).await
}

#[tauri::command]
pub async fn local_sync_remote_browse(
  state: State<'_, LocalSyncRuntime>,
  peer_id: String,
  share_id: String,
  path: String,
) -> Result<models::RemoteBrowseResult, String> {
  server::remote_browse(&state, &peer_id, &share_id, &path).await
}

#[tauri::command]
pub async fn local_sync_remote_manifest(
  state: State<'_, LocalSyncRuntime>,
  peer_id: String,
  share_id: String,
) -> Result<Vec<models::RemoteEntry>, String> {
  server::remote_manifest(&state, &peer_id, &share_id).await
}

#[tauri::command]
pub async fn local_sync_local_manifest(
  state: State<'_, LocalSyncRuntime>,
  share_id: String,
) -> Result<Vec<models::RemoteEntry>, String> {
  let share = state
    .state_snapshot()?
    .shares
    .into_iter()
    .find(|share| share.id == share_id)
    .ok_or_else(|| "المجلد المحلي لم يعد مشاركاً.".to_string())?;
  storage::list_share_manifest(&state.inner.app, &share).await
}

#[tauri::command]
pub async fn local_sync_download_remote_file(
  state: State<'_, LocalSyncRuntime>,
  transfer_id: String,
  peer_id: String,
  share_id: String,
  path: String,
  overwrite: bool,
  destination_share_id: Option<String>,
) -> Result<models::UploadResult, String> {
  transfer::download_remote(&state, transfer_id, peer_id, share_id, path, overwrite, destination_share_id).await
}

#[tauri::command]
pub async fn local_sync_pick_file_upload(
  state: State<'_, LocalSyncRuntime>,
  transfer_id: String,
  peer_id: String,
  share_id: String,
  remote_directory: String,
  overwrite: bool,
) -> Result<models::UploadResult, String> {
  transfer::pick_and_upload_file(&state, transfer_id, peer_id, share_id, remote_directory, overwrite).await
}

#[tauri::command]
pub async fn local_sync_upload_shared_file(
  state: State<'_, LocalSyncRuntime>,
  transfer_id: String,
  peer_id: String,
  local_share_id: String,
  remote_share_id: String,
  path: String,
  overwrite: bool,
) -> Result<models::UploadResult, String> {
  transfer::upload_shared_file(
    &state,
    transfer_id,
    peer_id,
    local_share_id,
    remote_share_id,
    path,
    overwrite,
  )
  .await
}

#[tauri::command]
pub fn local_sync_cancel_transfer(
  state: State<'_, LocalSyncRuntime>,
  transfer_id: String,
) -> Result<bool, String> {
  transfer::cancel_transfer(&state, &transfer_id)
}

#[tauri::command]
pub async fn local_sync_remove_share(
  state: State<'_, LocalSyncRuntime>,
  share_id: String,
) -> Result<LocalSyncSnapshot, String> {
  let (removed, destination_uses_uri) = {
    let mut persisted = state.inner.state.lock().map_err(|_| "تعذر تحديث المجلدات المشتركة.".to_string())?;
    let index = persisted
      .shares
      .iter()
      .position(|share| share.id == share_id)
      .ok_or_else(|| "المجلد المشترك لم يعد موجوداً.".to_string())?;
    let removed = persisted.shares.remove(index);
    let destination_uses_uri = match (&removed.location, &persisted.selected_destination) {
      (
        ShareLocation::AndroidTree { uri: share_uri, .. },
        Some(ShareRoot { location: ShareLocation::AndroidTree { uri: destination_uri, .. }, .. }),
      ) => share_uri == destination_uri,
      _ => false,
    };
    (removed, destination_uses_uri)
  };
  state.save_state()?;
  #[cfg(target_os = "android")]
  if !destination_uses_uri {
    if let ShareLocation::AndroidTree { uri, document_top_tree_uri } = removed.location {
      use tauri_plugin_android_fs::{AndroidFsExt, FsUri};
      let api = state.inner.app.android_fs_async();
      let _ = api
        .picker()
        .release_persisted_uri_permission(&FsUri { uri, document_top_tree_uri })
        .await;
    }
  }
  #[cfg(not(target_os = "android"))]
  let _ = (removed, destination_uses_uri);
  server::snapshot(&state)
}

#[tauri::command]
pub fn local_sync_revoke_device(
  state: State<'_, LocalSyncRuntime>,
  device_id: String,
) -> Result<LocalSyncSnapshot, String> {
  {
    let mut persisted = state.inner.state.lock().map_err(|_| "تعذر تحديث الأجهزة الموثوقة.".to_string())?;
    let before = persisted.trusted_peers.len();
    persisted.trusted_peers.retain(|peer| peer.id != device_id);
    if persisted.trusted_peers.len() == before {
      return Err("الجهاز غير موجود في قائمة الثقة.".into());
    }
  }
  if let Ok(mut active_peer) = state.inner.active_peer_id.lock() {
    if active_peer.as_deref() == Some(device_id.as_str()) {
      *active_peer = None;
    }
  }
  state.save_state()?;
  server::snapshot(&state)
}

#[tauri::command]
pub fn local_sync_rename_device(
  state: State<'_, LocalSyncRuntime>,
  device_id: String,
  name: String,
) -> Result<LocalSyncSnapshot, String> {
  let name = name.trim();
  if name.is_empty() || name.chars().count() > 64 || name.chars().any(char::is_control) {
    return Err("اكتب اسماً من حرف إلى 64 حرفاً.".into());
  }
  {
    let mut persisted = state.inner.state.lock().map_err(|_| "تعذر تحديث اسم الجهاز.".to_string())?;
    let peer = persisted
      .trusted_peers
      .iter_mut()
      .find(|peer| peer.id == device_id)
      .ok_or_else(|| "الجهاز غير موجود في قائمة الثقة.".to_string())?;
    peer.name = name.to_owned();
  }
  state.save_state()?;
  server::snapshot(&state)
}

#[tauri::command]
pub async fn local_sync_pick_share(state: State<'_, LocalSyncRuntime>) -> Result<LocalSyncSnapshot, String> {
  #[cfg(target_os = "android")]
  {
    use tauri_plugin_android_fs::AndroidFsExt;
    let api = state.inner.app.android_fs_async();
    let selected = api
      .picker()
      .pick_dir(None, false)
      .await
      .map_err(|_| "تعذر فتح اختيار المجلدات الآمن في Android.".to_string())?;
    if let Some(uri) = selected {
      api.picker()
        .persist_uri_permission(&uri)
        .await
        .map_err(|_| "لم يتمكن النظام من حفظ إذن الوصول للمجلد.".to_string())?;
      // Infallible in tauri-plugin-android-fs 30.x (URI last-segment fallback).
      let name = api
        .get_name_or_last_path_segment(&uri)
        .await;
      let root = ShareRoot {
        id: Uuid::new_v4().to_string(),
        name: name.clone(),
        path_label: name,
        location: ShareLocation::AndroidTree {
          uri: uri.uri,
          document_top_tree_uri: uri.document_top_tree_uri,
        },
      };
      state.inner.state.lock().map_err(|_| "تعذر حفظ المجلد المشترك.".to_string())?.shares.push(root);
      state.save_state()?;
    }
  }
  #[cfg(not(target_os = "android"))]
  {
    use tauri_plugin_dialog::DialogExt;
    let app = state.inner.app.clone();
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |selection| {
      let _ = sender.send(selection);
    });
    let selected = receiver.await.map_err(|_| "أُغلق مربع اختيار المجلد قبل إرجاع النتيجة.".to_string())?;
    if let Some(selection) = selected {
      let path = selection.into_path().map_err(|_| "تعذر قراءة مسار المجلد المختار.".to_string())?;
      add_share_root(&state, path)?;
    }
  }
  server::snapshot(&state)
}

#[tauri::command]
pub async fn local_sync_pick_destination(state: State<'_, LocalSyncRuntime>) -> Result<String, String> {
  #[cfg(target_os = "android")]
  {
    use tauri_plugin_android_fs::AndroidFsExt;
    let api = state.inner.app.android_fs_async();
    let selected = api
      .picker()
      .pick_dir(None, false)
      .await
      .map_err(|_| "تعذر فتح اختيار مجلد الوجهة الآمن في Android.".to_string())?;
    let Some(uri) = selected else {
      return Err("لم يتم اختيار مجلد وجهة.".into());
    };
    api.picker()
      .persist_uri_permission(&uri)
      .await
      .map_err(|_| "لم يتمكن النظام من حفظ إذن الوصول لمجلد الوجهة.".to_string())?;
    // Infallible in tauri-plugin-android-fs 30.x (URI last-segment fallback).
    let name = api
      .get_name_or_last_path_segment(&uri)
      .await;
    set_destination(&state, ShareRoot {
      id: Uuid::new_v4().to_string(),
      name: name.clone(),
      path_label: name.clone(),
      location: ShareLocation::AndroidTree {
        uri: uri.uri,
        document_top_tree_uri: uri.document_top_tree_uri,
      },
    })?;
    return Ok(name);
  }
  #[cfg(not(target_os = "android"))]
  {
    use tauri_plugin_dialog::DialogExt;
    let app = state.inner.app.clone();
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |selection| {
      let _ = sender.send(selection);
    });
    let selected = receiver.await.map_err(|_| "أُغلق مربع اختيار الوجهة قبل إرجاع النتيجة.".to_string())?;
    let path = selected
      .ok_or_else(|| "لم يتم اختيار مجلد وجهة.".to_string())?
      .into_path()
      .map_err(|_| "تعذر قراءة مسار مجلد الوجهة.".to_string())?;
    let root = std::fs::canonicalize(&path).map_err(|_| "تعذر فتح مجلد الوجهة.".to_string())?;
    if !root.is_dir() {
      return Err("اختر مجلداً صالحاً لحفظ الملفات.".into());
    }
    let name = root.file_name().unwrap_or_default().to_string_lossy().into_owned();
    set_destination(&state, ShareRoot {
      id: Uuid::new_v4().to_string(),
      name: name.clone(),
      path_label: root.display().to_string(),
      location: ShareLocation::Filesystem { path: root.display().to_string() },
    })?;
    Ok(root.display().to_string())
  }
}

fn add_share_root(state: &LocalSyncRuntime, root: std::path::PathBuf) -> Result<LocalSyncSnapshot, String> {
  let root = std::fs::canonicalize(&root).map_err(|_| "تعذر فتح المجلد الذي اخترته.".to_string())?;
  if !root.is_dir() {
    return Err("اختر مجلداً صالحاً للمشاركة.".into());
  }
  let name = root.file_name().unwrap_or_default().to_string_lossy().into_owned();
  let share = ShareRoot {
    id: Uuid::new_v4().to_string(),
    name,
    path_label: root.display().to_string(),
    location: ShareLocation::Filesystem { path: root.display().to_string() },
  };
  {
    let mut persisted = state.inner.state.lock().map_err(|_| "تعذر حفظ المجلد المشترك.".to_string())?;
    persisted.shares.push(share);
  }
  state.save_state()?;
  server::snapshot(state)
}

fn set_destination(state: &LocalSyncRuntime, destination: ShareRoot) -> Result<(), String> {
  state
    .inner
    .state
    .lock()
    .map_err(|_| "تعذر حفظ مجلد الوجهة.".to_string())?
    .selected_destination = Some(destination);
  state.save_state()
}
