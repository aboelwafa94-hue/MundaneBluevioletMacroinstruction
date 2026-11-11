#[cfg(target_os = "android")]
use std::sync::Mutex;

#[cfg(target_os = "android")]
use tauri::{Emitter, Manager};
#[cfg(target_os = "android")]
use tauri_plugin_fs::FsExt;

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
  let builder = tauri::Builder::default();

  #[cfg(target_os = "android")]
  let builder = builder
    .plugin(tauri_plugin_fs::init())
    .manage(OpenedPdfUris::default())
    .invoke_handler(tauri::generate_handler![take_opened_pdf_uris]);

  builder
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      #[cfg(target_os = "android")]
      if let tauri::RunEvent::Opened { urls } = event {
        let uris = urls
          .into_iter()
          .map(|url| url.to_string())
          .filter(|uri| uri.starts_with("content://") || uri.starts_with("file://"))
          .collect::<Vec<_>>();

        if !uris.is_empty() {
          for uri in &uris {
            let _ = app.fs_scope().allow_file(uri.as_str());
          }
          let state = app.state::<OpenedPdfUris>();
          state
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .extend(uris.clone());
          let _ = app.emit("opened-pdf-files", uris);
        }
      }
    });
}
