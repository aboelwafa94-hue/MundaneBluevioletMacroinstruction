#[cfg(target_os = "android")]
use std::sync::Mutex;
#[cfg(target_os = "windows")]
use std::sync::Mutex;

#[cfg(target_os = "android")]
use tauri::Emitter;
use tauri::Manager;
#[cfg(not(target_os = "android"))]
use tauri::{PhysicalPosition, PhysicalSize, Position, Size};
#[cfg(target_os = "windows")]
use tauri::{Emitter, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
#[cfg(target_os = "android")]
use tauri_plugin_fs::FsExt;

mod local_sync;
mod scientific_browser;
#[cfg(any(target_os = "android", test))]
mod android_memory;
#[cfg(target_os = "android")]
mod auto_backup_android;

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopOverlayStatus {
  open: bool,
  ready: bool,
  mode: String,
  visible: bool,
}

#[cfg(target_os = "windows")]
struct DesktopOverlayRuntime {
  mode: Mutex<String>,
  visible: Mutex<bool>,
  active_label: Mutex<Option<String>>,
}

#[cfg(target_os = "windows")]
impl Default for DesktopOverlayRuntime {
  fn default() -> Self {
    Self {
      mode: Mutex::new("interaction".into()),
      visible: Mutex::new(true),
      active_label: Mutex::new(None),
    }
  }
}

#[cfg(target_os = "windows")]
fn overlay_status(app: &tauri::AppHandle, runtime: &DesktopOverlayRuntime) -> DesktopOverlayStatus {
  let open = app.webview_windows().keys().any(|label| label.starts_with("desktop-drawing-overlay-"));
  let active_label = runtime.active_label.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
  let ready = active_label.is_some_and(|label| app.get_webview_window(&label).is_some());
  let mode = runtime.mode.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
  let visible = *runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
  DesktopOverlayStatus { open, ready, mode, visible }
}

#[cfg(target_os = "windows")]
fn emit_overlay_status(app: &tauri::AppHandle, runtime: &DesktopOverlayRuntime) {
  let _ = app.emit("desktop-overlay-state", overlay_status(app, runtime));
}

#[cfg(target_os = "windows")]
fn overlay_windows(app: &tauri::AppHandle) -> Vec<WebviewWindow> {
  app.webview_windows().into_iter()
    .filter_map(|(label, window)| label.starts_with("desktop-drawing-overlay-").then_some(window))
    .collect()
}

#[cfg(target_os = "windows")]
fn refresh_overlay_windows(app: &tauri::AppHandle, runtime: &DesktopOverlayRuntime) -> Result<(), String> {
  match refresh_overlay_windows_inner(app, runtime) {
    Ok(()) => Ok(()),
    Err(error) => {
      let _ = close_overlay_windows(app, runtime);
      Err(error)
    }
  }
}

#[cfg(target_os = "windows")]
fn refresh_overlay_windows_inner(app: &tauri::AppHandle, runtime: &DesktopOverlayRuntime) -> Result<(), String> {
  let monitors = app.available_monitors().map_err(|error| error.to_string())?;
  if monitors.is_empty() {
    return Err("Windows did not report any available displays.".into());
  }
  let mode = runtime.mode.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
  let visible = *runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
  let labels: Vec<String> = (0..monitors.len()).map(|index| format!("desktop-drawing-overlay-{index}")).collect();
  for (index, monitor) in monitors.iter().enumerate() {
    let label = labels[index].clone();
    let position = monitor.position().clone();
    let size = monitor.size().clone();
    let (window, created) = if let Some(existing) = app.get_webview_window(&label) {
      (existing, false)
    } else {
      (WebviewWindowBuilder::new(
        app,
        &label,
        WebviewUrl::App("desktop-drawing-overlay.html".into()),
      )
      .title("Desktop Drawing Overlay")
      .inner_size(1.0, 1.0)
      .position(0.0, 0.0)
      .decorations(false)
      .transparent(true)
      .always_on_top(true)
      .skip_taskbar(true)
      .resizable(false)
      .focused(false)
      .visible(false)
      .shadow(false)
      .build()
      .map_err(|error| error.to_string())?, true)
    };
    window.set_ignore_cursor_events(mode != "drawing" || !visible).map_err(|error| error.to_string())?;
    window.set_always_on_top(true).map_err(|error| error.to_string())?;
    let position_changed = window.outer_position().map(|current| current.x != position.x || current.y != position.y).unwrap_or(true);
    let size_changed = window.outer_size().map(|current| current.width != size.width || current.height != size.height).unwrap_or(true);
    if created || size_changed {
      window.set_size(Size::Physical(size)).map_err(|error| error.to_string())?;
    }
    if created || position_changed {
      window.set_position(Position::Physical(position)).map_err(|error| error.to_string())?;
    }
    if created || !window.is_visible().unwrap_or(false) {
      window.show().map_err(|error| error.to_string())?;
    }
  }
  for window in overlay_windows(app) {
    if !labels.iter().any(|label| label == window.label()) {
      window.close().map_err(|error| error.to_string())?;
    }
  }
  if let Some(bar) = app.get_webview_window("system-control-bar") {
    let _ = bar.set_always_on_top(true);
  }
  emit_overlay_status(app, runtime);
  Ok(())
}

#[cfg(target_os = "windows")]
fn close_overlay_windows(app: &tauri::AppHandle, runtime: &DesktopOverlayRuntime) -> Result<(), String> {
  let mut close_error = None;
  for window in overlay_windows(app) {
    let _ = window.set_ignore_cursor_events(true);
    if let Err(error) = window.close() {
      close_error.get_or_insert_with(|| error.to_string());
    }
  }
  *runtime.mode.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = "interaction".into();
  *runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = true;
  *runtime.active_label.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
  emit_overlay_status(app, runtime);
  match close_error {
    Some(error) => Err(error),
    None => Ok(()),
  }
}

#[cfg(target_os = "windows")]
fn send_overlay_command(
  app: &tauri::AppHandle,
  runtime: &DesktopOverlayRuntime,
  command: &str,
  all_displays: bool,
) -> Result<(), String> {
  let windows = overlay_windows(app);
  if windows.is_empty() {
    return Err("Desktop Drawing Overlay is not open.".into());
  }
  if all_displays {
    for window in windows {
      app.emit_to(window.label().to_string(), "desktop-overlay-command", command.to_string())
        .map_err(|error| error.to_string())?;
    }
    return Ok(());
  }
  let active = runtime.active_label.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).clone();
  let target = active.and_then(|label| app.get_webview_window(&label)).or_else(|| overlay_windows(app).into_iter().next())
    .ok_or_else(|| "No overlay display is available.".to_string())?;
  app.emit_to(target.label().to_string(), "desktop-overlay-command", command.to_string())
    .map_err(|error| error.to_string())
}

#[cfg(target_os = "android")]
#[derive(Default)]
struct OpenedPdfUris(Mutex<Vec<String>>);

#[cfg(target_os = "android")]
#[tauri::command]
fn take_opened_pdf_uris(state: tauri::State<'_, OpenedPdfUris>) -> Vec<String> {
  let mut uris = state.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
  std::mem::take(&mut *uris)
}

#[cfg(target_os = "android")]
#[tauri::command]
fn has_opened_pdf_uris(state: tauri::State<'_, OpenedPdfUris>) -> bool {
  !state.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).is_empty()
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
async fn system_bar_open(app: tauri::AppHandle) -> Result<(), String> {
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
fn clamp_system_bar_rect_to_monitor(
  position: PhysicalPosition<i32>,
  size: PhysicalSize<u32>,
  monitor_position: PhysicalPosition<i32>,
  monitor_size: PhysicalSize<u32>,
) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
  let safe_size = PhysicalSize::new(size.width.min(monitor_size.width), size.height.min(monitor_size.height));
  let max_x = monitor_position.x.saturating_add(monitor_size.width.saturating_sub(safe_size.width).min(i32::MAX as u32) as i32);
  let max_y = monitor_position.y.saturating_add(monitor_size.height.saturating_sub(safe_size.height).min(i32::MAX as u32) as i32);
  let safe_position = PhysicalPosition::new(
    position.x.clamp(monitor_position.x, max_x),
    position.y.clamp(monitor_position.y, max_y),
  );
  (safe_position, safe_size)
}

#[cfg(not(target_os = "android"))]
fn clamp_system_bar_window_to_monitor(window: &tauri::WebviewWindow) -> Result<(), String> {
  let monitor = window
    .current_monitor()
    .map_err(|error| error.to_string())?
    .ok_or_else(|| "The System Control Bar is not on a detected display.".to_string())?;
  let monitor_position = *monitor.position();
  let monitor_size = *monitor.size();
  let current_size = window.outer_size().map_err(|error| error.to_string())?;
  let position = window.outer_position().map_err(|error| error.to_string())?;
  let (clamped, safe_size) = clamp_system_bar_rect_to_monitor(position, current_size, monitor_position, monitor_size);
  if safe_size != current_size {
    window.set_size(Size::Physical(safe_size)).map_err(|error| error.to_string())?;
  }
  if clamped != position {
    window.set_position(Position::Physical(clamped)).map_err(|error| error.to_string())?;
  }
  Ok(())
}

#[cfg(all(test, not(target_os = "android")))]
mod system_bar_geometry_tests {
  use super::{clamp_system_bar_rect_to_monitor, PhysicalPosition, PhysicalSize};

  #[test]
  fn clamps_off_screen_position_and_keeps_negative_monitor_origin() {
    let (position, size) = clamp_system_bar_rect_to_monitor(
      PhysicalPosition::new(1000, -1000),
      PhysicalSize::new(200, 300),
      PhysicalPosition::new(-1280, -200),
      PhysicalSize::new(1600, 900),
    );
    assert_eq!(position, PhysicalPosition::new(120, -200));
    assert_eq!(size, PhysicalSize::new(200, 300));
  }

  #[test]
  fn shrinks_window_that_cannot_fit_a_small_display() {
    let (position, size) = clamp_system_bar_rect_to_monitor(
      PhysicalPosition::new(-500, -400),
      PhysicalSize::new(1200, 900),
      PhysicalPosition::new(-480, -120),
      PhysicalSize::new(360, 240),
    );
    assert_eq!(position, PhysicalPosition::new(-480, -120));
    assert_eq!(size, PhysicalSize::new(360, 240));
  }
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
  scale_factor: f64,
) -> Result<(), String> {
  let window = app
    .get_webview_window("system-control-bar")
    .ok_or_else(|| "System Control Bar window is not open.".to_string())?;
  window.set_always_on_top(always_on_top).map_err(|error| error.to_string())?;
  let scale = if scale_factor.is_finite() && scale_factor > 0.0 { scale_factor } else { 1.0 };
  let to_physical = |value: f64| {
    if value.is_finite() {
      (value * scale).round().clamp(i32::MIN as f64, i32::MAX as f64) as i32
    } else {
      0
    }
  };
  let physical_size = PhysicalSize::new(
    if width.is_finite() { (width * scale).round().clamp(1.0, u32::MAX as f64) as u32 } else { 1 },
    if height.is_finite() { (height * scale).round().clamp(1.0, u32::MAX as f64) as u32 } else { 1 },
  );
  window
    .set_position(Position::Physical(PhysicalPosition::new(to_physical(x), to_physical(y))))
    .map_err(|error| error.to_string())?;
  window
    .set_size(Size::Physical(physical_size))
    .map_err(|error| error.to_string())?;
  clamp_system_bar_window_to_monitor(&window)
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_set_layout() -> Result<(), String> {
  Err("System Control Bar is available in the Windows desktop app.".into())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn system_bar_move(app: tauri::AppHandle, x: f64, y: f64, scale_factor: f64) -> Result<(), String> {
  let window = app
    .get_webview_window("system-control-bar")
    .ok_or_else(|| "System Control Bar window is not open.".to_string())?;
  let scale = if scale_factor.is_finite() && scale_factor > 0.0 { scale_factor } else { 1.0 };
  let to_physical = |value: f64| {
    if value.is_finite() {
      (value * scale).round().clamp(i32::MIN as f64, i32::MAX as f64) as i32
    } else {
      0
    }
  };
  window
    .set_position(Position::Physical(PhysicalPosition::new(to_physical(x), to_physical(y))))
    .map_err(|error| error.to_string())?;
  clamp_system_bar_window_to_monitor(&window)
}

#[cfg(target_os = "android")]
#[tauri::command]
fn system_bar_move() -> Result<(), String> {
  Err("System Control Bar is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
async fn desktop_overlay_open(app: tauri::AppHandle, runtime: tauri::State<'_, DesktopOverlayRuntime>) -> Result<(), String> {
  refresh_overlay_windows(&app, &runtime)
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_open() -> Result<(), String> {
  Err("Desktop Drawing Overlay is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn desktop_overlay_close(app: tauri::AppHandle, runtime: tauri::State<'_, DesktopOverlayRuntime>) -> Result<(), String> {
  close_overlay_windows(&app, &runtime)
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_close() -> Result<(), String> {
  Err("Desktop Drawing Overlay is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn desktop_overlay_get_status(app: tauri::AppHandle, runtime: tauri::State<'_, DesktopOverlayRuntime>) -> DesktopOverlayStatus {
  overlay_status(&app, &runtime)
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_get_status() -> DesktopOverlayStatus {
  DesktopOverlayStatus { open: false, ready: false, mode: "interaction".into(), visible: true }
}

#[cfg(target_os = "windows")]
#[tauri::command]
async fn desktop_overlay_refresh(app: tauri::AppHandle, runtime: tauri::State<'_, DesktopOverlayRuntime>) -> Result<(), String> {
  if overlay_status(&app, &runtime).open {
    refresh_overlay_windows(&app, &runtime)?;
  }
  Ok(())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_refresh() -> Result<(), String> {
  Ok(())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn desktop_overlay_set_mode(
  app: tauri::AppHandle,
  runtime: tauri::State<'_, DesktopOverlayRuntime>,
  mode: String,
) -> Result<(), String> {
  if mode != "drawing" && mode != "interaction" {
    return Err("Unknown Desktop Drawing Overlay mode.".into());
  }
  let windows = overlay_windows(&app);
  if windows.is_empty() {
    return Err("Open Desktop Drawing Overlay before changing its mode.".into());
  }
  *runtime.mode.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = mode.clone();
  if mode == "drawing" {
    *runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = true;
  }
  let visible = *runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
  for window in windows {
    if let Err(error) = window.set_ignore_cursor_events(mode != "drawing" || !visible) {
      let message = error.to_string();
      let _ = close_overlay_windows(&app, &runtime);
      return Err(message);
    }
  }
  if mode == "drawing" {
    if let Some(bar) = app.get_webview_window("system-control-bar") {
      let _ = bar.set_always_on_top(true);
    }
  }
  emit_overlay_status(&app, &runtime);
  Ok(())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_set_mode(_mode: String) -> Result<(), String> {
  Err("Desktop Drawing Overlay is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn desktop_overlay_toggle_visibility(
  app: tauri::AppHandle,
  runtime: tauri::State<'_, DesktopOverlayRuntime>,
) -> Result<(), String> {
  let visible = {
    let mut visible = runtime.visible.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    *visible = !*visible;
    *visible
  };
  if !visible {
    *runtime.mode.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = "interaction".into();
  }
  for window in overlay_windows(&app) {
    if let Err(error) = window.set_ignore_cursor_events(true) {
      let message = error.to_string();
      let _ = close_overlay_windows(&app, &runtime);
      return Err(message);
    }
  }
  emit_overlay_status(&app, &runtime);
  Ok(())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_toggle_visibility() -> Result<(), String> {
  Err("Desktop Drawing Overlay is available in the Windows desktop app.".into())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn desktop_overlay_set_active(
  app: tauri::AppHandle,
  runtime: tauri::State<'_, DesktopOverlayRuntime>,
  label: String,
) -> Result<(), String> {
  if !label.starts_with("desktop-drawing-overlay-") || app.get_webview_window(&label).is_none() {
    return Err("Unknown Desktop Drawing Overlay display.".into());
  }
  *runtime.active_label.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(label);
  emit_overlay_status(&app, &runtime);
  Ok(())
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn desktop_overlay_set_active(_label: String) -> Result<(), String> {
  Ok(())
}

#[cfg(target_os = "windows")]
#[tauri::command]
async fn system_bar_action(app: tauri::AppHandle, runtime: tauri::State<'_, DesktopOverlayRuntime>, action: String) -> Result<(), String> {
  match action.as_str() {
    "desktop" => send_windows_hotkey(&[0x5B], 0x44),
    "start-menu" => send_windows_hotkey(&[], 0x5B),
    "recent-apps" => send_windows_hotkey(&[0x5B], 0x09),
    "switch-app" => send_windows_hotkey(&[0x12], 0x09),
    "overlay-open" => refresh_overlay_windows(&app, &runtime),
    "overlay-close" => close_overlay_windows(&app, &runtime),
    "overlay-draw" => desktop_overlay_set_mode(app, runtime, "drawing".into()),
    "overlay-interact" => desktop_overlay_set_mode(app, runtime, "interaction".into()),
    "overlay-hide-show" => desktop_overlay_toggle_visibility(app, runtime),
    "overlay-undo" => send_overlay_command(&app, &runtime, "undo", false),
    "overlay-redo" => send_overlay_command(&app, &runtime, "redo", false),
    "overlay-clear" => send_overlay_command(&app, &runtime, "clear", false),
    "overlay-save" => send_overlay_command(&app, &runtime, "save-json", false),
    "overlay-export" => send_overlay_command(&app, &runtime, "export-png", false),
    "overlay-save-screen" => send_overlay_command(&app, &runtime, "export-screen-png", false),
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
#[derive(Clone, Copy)]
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
  // The Win32 INPUT union is 32 bytes on 64-bit Windows (MOUSEINPUT); a smaller
  // struct makes cbSize wrong and SendInput rejects every call.
  padding: [u64; 4],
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
  const EXTENDED: u32 = 0x0001;
  let keyboard_input = |virtual_key: u16, flags: u32| WindowsInput {
    input_type: 1,
    data: WindowsInputData {
      keyboard: WindowsKeyboardInput {
        virtual_key,
        scan_code: 0,
        // The Windows keys are extended keys.
        flags: flags | if virtual_key == 0x5B || virtual_key == 0x5C { EXTENDED } else { 0 },
        time: 0,
        extra_info: 0,
      },
    },
  };
  let send = |inputs: Vec<WindowsInput>| -> Result<(), String> {
    let sent = unsafe { SendInput(inputs.len() as u32, inputs.as_ptr(), std::mem::size_of::<WindowsInput>() as i32) };
    if sent == inputs.len() as u32 {
      Ok(())
    } else {
      Err("Windows did not accept the requested system shortcut.".into())
    }
  };
  let mut down: Vec<WindowsInput> = modifiers.iter().map(|k| keyboard_input(*k, 0)).collect();
  down.push(keyboard_input(key, 0));
  send(down)?;
  // Hold briefly so the shell sees a real key press (Start and Alt+Tab ignore a zero-length tap).
  std::thread::sleep(std::time::Duration::from_millis(60));
  let mut up = vec![keyboard_input(key, KEY_UP)];
  up.extend(modifiers.iter().rev().map(|k| keyboard_input(*k, KEY_UP)));
  send(up)
}

#[cfg(target_os = "android")]
#[derive(serde::Deserialize)]
struct LocalNetworkPermissionResult {
  granted: bool,
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn local_sync_request_network_permission(
  plugin: tauri::State<'_, tauri::plugin::PluginHandle<tauri::Wry>>,
) -> Result<bool, String> {
  let result = plugin
    .run_mobile_plugin_async::<LocalNetworkPermissionResult>(
      "requestLocalNetworkAccess",
      serde_json::Value::Null,
    )
    .await
    .map_err(|error| error.to_string())?;
  Ok(result.granted)
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn local_sync_request_network_permission() -> bool {
  true
}

#[cfg(target_os = "windows")]
#[repr(C)]
struct ScreenBitmapInfo {
  size: u32,
  width: i32,
  height: i32,
  planes: u16,
  bit_count: u16,
  compression: u32,
  size_image: u32,
  x_pixels_per_meter: i32,
  y_pixels_per_meter: i32,
  colors_used: u32,
  colors_important: u32,
  colors: [u32; 3],
}

#[cfg(target_os = "windows")]
#[link(name = "user32")]
unsafe extern "system" {
  fn GetDC(window: isize) -> isize;
  fn ReleaseDC(window: isize, dc: isize) -> i32;
  fn SetWindowDisplayAffinity(window: isize, affinity: u32) -> i32;
}

#[cfg(target_os = "windows")]
#[link(name = "gdi32")]
unsafe extern "system" {
  fn CreateCompatibleDC(dc: isize) -> isize;
  fn CreateCompatibleBitmap(dc: isize, width: i32, height: i32) -> isize;
  fn SelectObject(dc: isize, object: isize) -> isize;
  fn BitBlt(dest: isize, x: i32, y: i32, width: i32, height: i32, source: isize, source_x: i32, source_y: i32, rop: u32) -> i32;
  fn GetDIBits(dc: isize, bitmap: isize, start: u32, lines: u32, bits: *mut std::ffi::c_void, info: *mut ScreenBitmapInfo, usage: u32) -> i32;
  fn DeleteObject(object: isize) -> i32;
  fn DeleteDC(dc: isize) -> i32;
}

/// Grabs the pixels of one display. Reply layout: [flag u8][width u32 LE][height u32 LE][BGRA top-down].
/// flag = 1 when the overlay and system bar windows were excluded from the capture (so the caller must
/// draw the annotations on top), 0 when they could not be excluded and the drawing is already in the pixels.
#[cfg(target_os = "windows")]
#[tauri::command]
async fn desktop_overlay_capture_screen(app: tauri::AppHandle, label: String) -> Result<tauri::ipc::Response, String> {
  const WDA_NONE: u32 = 0x0;
  const WDA_EXCLUDEFROMCAPTURE: u32 = 0x11;
  const SRCCOPY: u32 = 0x00CC0020;
  const CAPTUREBLT: u32 = 0x40000000;
  let target = app.get_webview_window(&label).ok_or_else(|| "The overlay display is unavailable.".to_string())?;
  let position = target.outer_position().map_err(|error| error.to_string())?;
  let size = target.outer_size().map_err(|error| error.to_string())?;
  let (width, height) = (size.width as i32, size.height as i32);
  if width <= 0 || height <= 0 || width > 16384 || height > 16384 {
    return Err("The display size is not valid for a screenshot.".into());
  }
  let mut hidden = Vec::new();
  let mut all_excluded = true;
  let mut windows = overlay_windows(&app);
  if let Some(bar) = app.get_webview_window("system-control-bar") {
    windows.push(bar);
  }
  for window in windows {
    if let Ok(handle) = window.hwnd() {
      let raw = handle.0 as isize;
      if unsafe { SetWindowDisplayAffinity(raw, WDA_EXCLUDEFROMCAPTURE) } != 0 {
        hidden.push(raw);
      } else {
        all_excluded = false;
      }
    } else {
      all_excluded = false;
    }
  }
  // Give the compositor a moment to apply the exclusion before reading pixels.
  std::thread::sleep(std::time::Duration::from_millis(150));
  let result = (|| -> Result<Vec<u8>, String> {
    unsafe {
      let screen = GetDC(0);
      if screen == 0 {
        return Err("Windows did not provide the screen for a screenshot.".into());
      }
      let memory = CreateCompatibleDC(screen);
      let bitmap = CreateCompatibleBitmap(screen, width, height);
      let mut output: Result<Vec<u8>, String> = Err("Windows could not copy the screen.".into());
      if memory != 0 && bitmap != 0 {
        let previous = SelectObject(memory, bitmap);
        if BitBlt(memory, 0, 0, width, height, screen, position.x, position.y, SRCCOPY | CAPTUREBLT) != 0 {
          let mut info = ScreenBitmapInfo {
            size: 40, width, height: -height, planes: 1, bit_count: 32, compression: 0, size_image: 0,
            x_pixels_per_meter: 0, y_pixels_per_meter: 0, colors_used: 0, colors_important: 0, colors: [0; 3],
          };
          let mut pixels = vec![0u8; (width as usize) * (height as usize) * 4];
          let lines = GetDIBits(memory, bitmap, 0, height as u32, pixels.as_mut_ptr() as *mut std::ffi::c_void, &mut info, 0);
          if lines != 0 {
            let mut reply = Vec::with_capacity(pixels.len() + 9);
            reply.push(if all_excluded { 1 } else { 0 });
            reply.extend_from_slice(&(width as u32).to_le_bytes());
            reply.extend_from_slice(&(height as u32).to_le_bytes());
            reply.extend_from_slice(&pixels);
            output = Ok(reply);
          }
        }
        SelectObject(memory, previous);
      }
      if bitmap != 0 { DeleteObject(bitmap); }
      if memory != 0 { DeleteDC(memory); }
      ReleaseDC(0, screen);
      output
    }
  })();
  for raw in hidden {
    unsafe { SetWindowDisplayAffinity(raw, WDA_NONE); }
  }
  result.map(tauri::ipc::Response::new)
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
async fn desktop_overlay_capture_screen(_label: String) -> Result<tauri::ipc::Response, String> {
  Err("Screen capture requires Windows.".into())
}

#[cfg(target_os = "windows")]
static CLOSE_FLUSH_STARTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The system bar and drawing overlays are separate windows, so Tauri would keep the process alive
/// after the main window closes. Closing main ends the whole app.
#[cfg(target_os = "windows")]
fn exit_whole_app(app: &tauri::AppHandle) {
  for (label, other) in app.webview_windows() {
    if label == "system-control-bar" || label.starts_with("desktop-drawing-overlay-") {
      let _ = other.destroy();
    }
  }
  // The scientific browser window (and its tab webviews) must never outlive the main window.
  scientific_browser::close_all(app);
  app.exit(0);
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn app_close_flushed(app: tauri::AppHandle) {
  exit_whole_app(&app);
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn app_close_flushed() {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_opener::init());

  #[cfg(target_os = "android")]
  let builder = builder
    .plugin(tauri_plugin_android_fs::builder().build())
    .plugin(
      tauri::plugin::Builder::<tauri::Wry>::new("local-network-access")
        .setup(|app, api| {
          let handle = api.register_android_plugin(
            "com.abuelwafa.studio",
            "LocalNetworkPermissionPlugin",
          )?;
          app.manage(handle);
          Ok(())
        })
        .build(),
    )
    .manage(OpenedPdfUris::default());

  #[cfg(target_os = "windows")]
  let builder = builder.manage(DesktopOverlayRuntime::default()).manage(scientific_browser::runtime());

  // The system bar and drawing overlays are separate windows, so Tauri would keep the process (and the
  // always-on-top bar tab) alive after the main window closes. Closing main ends the whole app.
  #[cfg(target_os = "windows")]
  let builder = builder.on_window_event(|window, event| {
    if window.label() != "main" {
      return;
    }
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
      // First close request: let the page flush its pending saves, then exit. If the page does not
      // answer within 1.5s, exit anyway so the app can never hang on close.
      if !CLOSE_FLUSH_STARTED.swap(true, std::sync::atomic::Ordering::SeqCst) {
        api.prevent_close();
        let app = window.app_handle().clone();
        if window.emit("app-close-flush", ()).is_ok() {
          std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(1500));
            exit_whole_app(&app);
          });
          return;
        }
      }
    }
    if matches!(event, tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed) {
      exit_whole_app(window.app_handle());
    }
  });

  let builder = builder.setup(|app| {
    let runtime = local_sync::initialize(app.handle().clone()).map_err(std::io::Error::other)?;
    app.manage(runtime.clone());
    local_sync::start_browser_bridge(runtime);
    Ok(())
  });

  #[cfg(not(target_os = "android"))]
  let builder = builder.invoke_handler(tauri::generate_handler![
    system_bar_open,
    system_bar_close,
    system_bar_set_layout,
    system_bar_move,
    system_bar_action,
    desktop_overlay_open,
    desktop_overlay_close,
    desktop_overlay_get_status,
    desktop_overlay_refresh,
    desktop_overlay_set_mode,
    desktop_overlay_toggle_visibility,
    desktop_overlay_set_active,
    desktop_overlay_capture_screen,
    app_close_flushed,
    scientific_browser::browser_open,
    scientific_browser::browser_close,
    scientific_browser::browser_clear_assistant_website_data,
    scientific_browser::browser_minimize,
    scientific_browser::browser_restore,
    scientific_browser::browser_tab_open,
    scientific_browser::browser_tab_activate,
    scientific_browser::browser_tab_close,
    scientific_browser::browser_tab_navigate,
    scientific_browser::browser_tab_action,
    scientific_browser::browser_download_approve,
    scientific_browser::browser_download_decline,
    scientific_browser::browser_read_download,
    scientific_browser::browser_discard_download,
    scientific_browser::browser_snapshot,
    scientific_browser::browser_list_downloads,
    local_sync::local_sync_get_snapshot,
    local_sync_request_network_permission,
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
    local_sync_request_network_permission,
    android_memory::android_get_memory_info,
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
    auto_backup_android::auto_backup_pick_folder,
    auto_backup_android::auto_backup_write,
    take_opened_pdf_uris,
    has_opened_pdf_uris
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
