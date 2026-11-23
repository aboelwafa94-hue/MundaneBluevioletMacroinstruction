#[cfg(target_os = "android")]
use std::sync::Mutex;

#[cfg(target_os = "android")]
use tauri::Emitter;
use tauri::Manager;
#[cfg(target_os = "android")]
use tauri_plugin_fs::FsExt;

mod local_sync;

#[cfg(target_os = "android")]
#[derive(Default)]
struct OpenedPdfUris(Mutex<Vec<String>>);

#[cfg(target_os = "android")]
#[tauri::command]
fn take_opened_pdf_uris(state: tauri::State<'_, OpenedPdfUris>) -> Vec<String> {
  let mut uris = state.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
  std::mem::take(&mut *uris)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init());

  #[cfg(target_os = "android")]
  let builder = builder
    .plugin(tauri_plugin_android_fs::builder().build())
    .manage(OpenedPdfUris::default());

  let builder = builder.setup(|app| {
    let runtime = local_sync::initialize(app.handle().clone()).map_err(std::io::Error::other)?;
    app.manage(runtime);
    Ok(())
  });

  #[cfg(not(target_os = "android"))]
  let builder = builder.invoke_handler(tauri::generate_handler![
    local_sync::local_sync_get_snapshot,
    local_sync::local_sync_start_host,
    local_sync::local_sync_stop_host,
    local_sync::local_sync_refresh_pairing_code,
    local_sync::local_sync_approve_pairing,
    local_sync::local_sync_reject_pairing,
    local_sync::local_sync_connect_peer,
    local_sync::local_sync_preview_peer,
    local_sync::local_sync_discover_peers,
    local_sync::local_sync_remote_shares,
    local_sync::local_sync_remote_browse,
    local_sync::local_sync_remote_manifest,
    local_sync::local_sync_local_manifest,
    local_sync::local_sync_download_remote_file,
    local_sync::local_sync_pick_file_upload,
    local_sync::local_sync_upload_shared_file,
    local_sync::local_sync_cancel_transfer,
    local_sync::local_sync_remove_share,
    local_sync::local_sync_revoke_device,
    local_sync::local_sync_rename_device,
    local_sync::local_sync_pick_share,
    local_sync::local_sync_pick_destination
  ]);

  #[cfg(target_os = "android")]
  let builder = builder.invoke_handler(tauri::generate_handler![
    local_sync::local_sync_get_snapshot,
    local_sync::local_sync_start_host,
    local_sync::local_sync_stop_host,
    local_sync::local_sync_refresh_pairing_code,
    local_sync::local_sync_approve_pairing,
    local_sync::local_sync_reject_pairing,
    local_sync::local_sync_connect_peer,
    local_sync::local_sync_preview_peer,
    local_sync::local_sync_discover_peers,
    local_sync::local_sync_remote_shares,
    local_sync::local_sync_remote_browse,
    local_sync::local_sync_remote_manifest,
    local_sync::local_sync_local_manifest,
    local_sync::local_sync_download_remote_file,
    local_sync::local_sync_pick_file_upload,
    local_sync::local_sync_upload_shared_file,
    local_sync::local_sync_cancel_transfer,
    local_sync::local_sync_remove_share,
    local_sync::local_sync_revoke_device,
    local_sync::local_sync_rename_device,
    local_sync::local_sync_pick_share,
    local_sync::local_sync_pick_destination,
    take_opened_pdf_uris
  ]);

  builder
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|_app, _event| {
      #[cfg(target_os = "android")]
      if let tauri::RunEvent::Opened { urls } = _event {
        let uris = urls
          .into_iter()
          .map(|url| url.to_string())
          .filter(|uri| uri.starts_with("content://") || uri.starts_with("file://"))
          .collect::<Vec<_>>();

        if !uris.is_empty() {
          for uri in &uris {
            let _ = _app.fs_scope().allow_file(uri.as_str());
          }
          let state = _app.state::<OpenedPdfUris>();
          state
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .extend(uris.clone());
          let _ = _app.emit("opened-pdf-files", uris);
        }
      }
    });
}
