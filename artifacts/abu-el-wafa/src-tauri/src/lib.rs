#[cfg(target_os = "android")]
use std::sync::Mutex;

#[cfg(target_os = "android")]
use tauri::Emitter;
use tauri::Manager;
#[cfg(not(target_os = "android"))]
use tauri::{LogicalPosition, LogicalSize, Position, Size};
#[cfg(target_os = "windows")]
use tauri::{WebviewUrl, WebviewWindowBuilder};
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

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn system_bar_open(app: tauri::AppHandle) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    if let Some(window) = app.get_webview_window("system-control-bar") {
      window.show().map_err(|error| error.to_string())?;
      return Ok(());
    }
    let window = WebviewWindowBuilder::new(
      &app,
      "system-control-bar",
      WebviewUrl::App("system-control-bar.html".into()),
    )
    .title("System Control Bar")
    .inner_size(76.0, 360.0)
    .position(8.0, 220.0)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .focused(false)
    .visible(false)
    .shadow(false)
    .build()
    .map_err(|error| error.to_string())?;
    window.show().map_err(|error| error.to_string())
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = app;
    Err("System Control Bar is available in the Windows desktop app.".into())
  }
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_open() -> Result<(), String> {
  Err("System Control Bar is available in the Windows desktop app.".into())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn system_bar_close(app: tauri::AppHandle) -> Result<(), String> {
  if let Some(window) = app.get_webview_window("system-control-bar") {
    window.close().map_err(|error| error.to_string())?;
  }
  Ok(())
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_close() -> Result<(), String> {
  Ok(())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn system_bar_set_layout(
  app: tauri::AppHandle,
  x: f64,
  y: f64,
  width: f64,
  height: f64,
  always_on_top: bool,
) -> Result<(), String> {
  let window = app
    .get_webview_window("system-control-bar")
    .ok_or_else(|| "System Control Bar window is not open.".to_string())?;
  window.set_always_on_top(always_on_top).map_err(|error| error.to_string())?;
  window
    .set_size(Size::Logical(LogicalSize { width, height }))
    .map_err(|error| error.to_string())?;
  window
    .set_position(Position::Logical(LogicalPosition { x, y }))
    .map_err(|error| error.to_string())
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_set_layout() -> Result<(), String> {
  Err("System Control Bar is available in the Windows desktop app.".into())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn system_bar_move(app: tauri::AppHandle, x: f64, y: f64) -> Result<(), String> {
  let window = app
    .get_webview_window("system-control-bar")
    .ok_or_else(|| "System Control Bar window is not open.".to_string())?;
  window
    .set_position(Position::Logical(LogicalPosition { x, y }))
    .map_err(|error| error.to_string())
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_move() -> Result<(), String> {
  Err("System Control Bar is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn system_bar_action(app: tauri::AppHandle, action: String) -> Result<(), String> {
  match action.as_str() {
    "desktop" => send_windows_hotkey(&[0x5B], 0x44),
    "start-menu" => send_windows_hotkey(&[], 0x5B),
    "recent-apps" => send_windows_hotkey(&[0x5B], 0x09),
    "switch-app" => send_windows_hotkey(&[0x12], 0x09),
    "minimize" => app
      .get_webview_window("main")
      .ok_or_else(|| "The workspace window is unavailable.".to_string())?
      .minimize()
      .map_err(|error| error.to_string()),
    "restore" => {
      let main = app
        .get_webview_window("main")
        .ok_or_else(|| "The workspace window is unavailable.".to_string())?;
      main.unminimize().map_err(|error| error.to_string())?;
      main.show().map_err(|error| error.to_string())?;
      main.set_focus().map_err(|error| error.to_string())
    }
    _ => Err("Unknown System Control Bar action.".into()),
  }
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn system_bar_action(_action: String) -> Result<(), String> {
  Err("System Control Bar actions require Windows.".into())
}

#[cfg(target_os = "windows")]
#[repr(C)]
struct WindowsKeyboardInput {
  virtual_key: u16,
  scan_code: u16,
  flags: u32,
  time: u32,
  extra_info: usize,
}

#[cfg(target_os = "windows")]
#[repr(C)]
union WindowsInputData {
  keyboard: WindowsKeyboardInput,
  padding: [u64; 3],
}

#[cfg(target_os = "windows")]
#[repr(C)]
struct WindowsInput {
  input_type: u32,
  data: WindowsInputData,
}

#[cfg(target_os = "windows")]
unsafe extern "system" {
  fn SendInput(count: u32, inputs: *const WindowsInput, size: i32) -> u32;
}

#[cfg(target_os = "windows")]
fn send_windows_hotkey(modifiers: &[u16], key: u16) -> Result<(), String> {
  const KEY_UP: u32 = 0x0002;
  let keyboard_input = |virtual_key, flags| WindowsInput {
    input_type: 1,
    data: WindowsInputData {
      keyboard: WindowsKeyboardInput {
        virtual_key,
        scan_code: 0,
        flags,
        time: 0,
        extra_info: 0,
      },
    },
  };
  let mut inputs = Vec::with_capacity(modifiers.len() * 2 + 2);
  inputs.extend(modifiers.iter().map(|key| keyboard_input(*key, 0)));
  inputs.push(keyboard_input(key, 0));
  inputs.push(keyboard_input(key, KEY_UP));
  inputs.extend(modifiers.iter().rev().map(|key| keyboard_input(*key, KEY_UP)));
  let sent = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), std::mem::size_of::<WindowsInput>() as i32) };
  if sent == inputs.len() as u32 {
    Ok(())
  } else {
    Err("Windows did not accept the requested system shortcut.".into())
  }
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
    system_bar_open,
    system_bar_close,
    system_bar_set_layout,
    system_bar_move,
    system_bar_action,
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
    system_bar_open,
    system_bar_close,
    system_bar_set_layout,
    system_bar_move,
    system_bar_action,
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
