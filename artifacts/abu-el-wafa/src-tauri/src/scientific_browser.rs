//! Scientific Browser (Windows): one native window, one local toolbar webview and one child webview per tab.
//!
//! Security model (see capabilities/scientific-browser.json):
//! - The toolbar webview is the only webview with a capability, matched by WEBVIEW label, never by window label.
//! - Tab webviews (`sci-tab-N`) match no capability, and their origin is Remote, so Tauri's ACL rejects every
//!   IPC call they make (tauri 2.12.5 `webview/mod.rs`: `(plugin_command || has_app_acl_manifest || !is_local)`).
//! - Navigation is limited to public http/https hosts. `*.localhost` is refused because Tauri treats
//!   `tauri.localhost` and `<protocol>.localhost` as the app's own privileged origin.
//! - Scientific tabs use an incognito profile. AI assistant tabs use a separate persistent WebView2 data
//!   directory, isolated from the app webview, and can be cleared by the user.
//! - Downloads are refused unless the user approves that exact URL in the toolbar, and only .glb/.gltf files
//!   are accepted into a private staging folder. The page never gets a file path.
//! - All commands are `async` and window creation happens off the main thread: Tauri documents a deadlock
//!   when a window or child webview is created from a synchronous command or an event handler on Windows.

#[cfg(target_os = "windows")]
mod platform {
  use std::path::PathBuf;
  use std::sync::Mutex;

  use serde::Serialize;
  use tauri::webview::{DownloadEvent, NewWindowResponse, PageLoadEvent, WebviewBuilder};
  use tauri::window::WindowBuilder;
  use tauri::{
    AppHandle, Emitter, EventTarget, Manager, PhysicalPosition, PhysicalSize, Url, WebviewUrl, WindowEvent,
  };

  pub const WINDOW_LABEL: &str = "sci-browser";
  pub const UI_LABEL: &str = "sci-browser-ui";
  const ASSISTANT_WINDOW_LABEL: &str = "assistant-floating";
  const ASSISTANT_WEBVIEW_LABEL: &str = "assistant-site-view";
  const TAB_PREFIX: &str = "sci-tab-";
  const MAX_TABS: usize = 8;
  const TOOLBAR_LOGICAL_HEIGHT: f64 = 96.0;
  const MAX_DOWNLOAD_BYTES: u64 = 100 * 1024 * 1024; // must equal MODEL_MAX_IMPORT_BYTES in src/lib/model-library/gltf-validate.ts
  const HOME_URL: &str = "https://www.google.com/";

  #[derive(Default)]
  pub struct BrowserRuntime {
    inner: Mutex<RuntimeState>,
  }

  #[derive(Default)]
  struct RuntimeState {
    tabs: Vec<String>,
    assistant_tabs: Vec<String>,
    active: Option<String>,
    next_seq: u32,
    pending_download: Option<PendingDownload>,
    approved_download: Option<String>,
    focused_panel: bool,
    assistant_mode: bool,
    assistant_minimized: bool,
    browser_minimized: bool,
  }

  #[derive(Clone)]
  struct PendingDownload {
    url: String,
    tab: String,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct TabEvent {
    id: String,
    url: String,
    title: Option<String>,
    loading: Option<bool>,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct DownloadRequestEvent {
    url: String,
    file_name: String,
    tab: String,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct DownloadFinishedEvent {
    file_name: String,
    size: u64,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct DownloadRejectedEvent {
    file_name: String,
    reason: String,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct PresentationEvent {
    focused_panel: bool,
    assistant_panel: bool,
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  struct SitePanelEvent {
    url: Option<String>,
  }

  /// Returns the runtime lock. `State` is only a temporary handle, so the
  /// runtime is reached through `State::inner`, whose reference lives for the
  /// app handle borrow instead of dying with the temporary.
  fn state(app: &AppHandle) -> std::sync::MutexGuard<'_, RuntimeState> {
    app
      .state::<BrowserRuntime>()
      .inner()
      .inner
      .lock()
      .unwrap_or_else(|p| p.into_inner())
  }

  fn emit_ui<S: Serialize + Clone>(app: &AppHandle, event: &str, payload: S) {
    let _ = app.emit_to(EventTarget::webview(UI_LABEL), event, payload);
  }

  /// Mirrors `isBlockedBrowserHost` in src/lib/scientific-browser.ts. Keep the two in step.
  pub fn is_blocked_host(host: &str) -> bool {
    let host = host.trim_matches(|c| c == '[' || c == ']').trim_end_matches('.').to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") || host.ends_with(".internal")
      || host.ends_with(".lan") || host.ends_with(".home") || host.ends_with(".home.arpa") {
      return true;
    }
    if host.contains(':') {
      return host == "::1" || host == "::" || host.starts_with("fe80:") || host.starts_with("fc") || host.starts_with("fd");
    }
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() == 4 && parts.iter().all(|p| !p.is_empty() && p.len() <= 3 && p.chars().all(|c| c.is_ascii_digit())) {
      let a: u32 = parts[0].parse().unwrap_or(0);
      let b: u32 = parts[1].parse().unwrap_or(0);
      return a == 0 || a == 10 || a == 127
        || (a == 100 && (64..=127).contains(&b))
        || (a == 169 && b == 254)
        || (a == 172 && (16..=31).contains(&b))
        || (a == 192 && b == 168);
    }
    false
  }

  pub fn is_allowed_url(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
      && url.username().is_empty()
      && url.password().is_none()
      && url.host_str().is_some_and(|host| !is_blocked_host(host))
  }

  fn parse_allowed(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|_| "invalid-url".to_string())?;
    if is_allowed_url(&url) { Ok(url) } else { Err("blocked-url".to_string()) }
  }

  fn valid_tab_label(label: &str) -> bool {
    label.strip_prefix(TAB_PREFIX).is_some_and(|n| !n.is_empty() && n.len() <= 6 && n.chars().all(|c| c.is_ascii_digit()))
  }

  fn download_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("browser-downloads");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
  }

  fn assistant_site_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("assistant-site-data");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
  }

  /// Only a bare file name with a model extension is ever accepted.
  fn safe_model_name(raw: &str) -> Option<String> {
    let name = raw.rsplit(['/', '\\']).next().unwrap_or("").trim();
    let lower = name.to_ascii_lowercase();
    let ok_ext = lower.ends_with(".glb") || lower.ends_with(".gltf");
    let ok_chars = !name.is_empty() && name.len() <= 120 && !name.starts_with('.') && !name.contains("..")
      && name.chars().all(|c| c.is_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ' | '(' | ')'));
    if ok_ext && ok_chars { Some(name.to_string()) } else { None }
  }

  fn layout(app: &AppHandle) {
    let Some(window) = app.get_window(WINDOW_LABEL) else { return };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    let focused_panel = state(app).focused_panel;
    let toolbar_height = if focused_panel { 48.0 } else { TOOLBAR_LOGICAL_HEIGHT };
    let bar = ((toolbar_height * scale).round() as u32).min(size.height);
    if let Some(ui) = app.get_webview(UI_LABEL) {
      let _ = ui.set_position(PhysicalPosition::new(0, 0));
      let _ = ui.set_size(PhysicalSize::new(size.width, bar));
    }
    let (tabs, active) = {
      let guard = state(app);
      (guard.tabs.clone(), guard.active.clone())
    };
    for label in tabs {
      let Some(tab) = app.get_webview(&label) else { continue };
      if active.as_deref() == Some(label.as_str()) {
        let _ = tab.set_position(PhysicalPosition::new(0, bar as i32));
        let _ = tab.set_size(PhysicalSize::new(size.width, size.height.saturating_sub(bar)));
        let _ = tab.show();
      } else {
        let _ = tab.hide();
      }
    }
  }

  fn spawn_layout(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || layout(&app));
  }

  fn assistant_layout(app: &AppHandle) {
    let Some(window) = app.get_window(ASSISTANT_WINDOW_LABEL) else { return };
    let (Ok(size), Some(webview)) = (window.inner_size(), app.get_webview(ASSISTANT_WEBVIEW_LABEL)) else { return };
    let _ = webview.set_position(PhysicalPosition::new(0, 0));
    let _ = webview.set_size(PhysicalSize::new(size.width.max(1), size.height.max(1)));
  }

  fn spawn_assistant_layout(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || assistant_layout(&app));
  }

  fn create_tab(app: &AppHandle, url: Url, persistent_site_data: bool) -> Result<String, String> {
    let window = app.get_window(WINDOW_LABEL).ok_or("browser-not-open")?;
    let assistant_data_directory = if persistent_site_data {
      Some(assistant_site_data_dir(app)?)
    } else {
      None
    };
    let label = {
      let mut guard = state(app);
      if guard.tabs.len() >= MAX_TABS {
        return Err("too-many-tabs".into());
      }
      guard.next_seq += 1;
      let label = format!("{TAB_PREFIX}{}", guard.next_seq);
      guard.tabs.push(label.clone());
      if persistent_site_data {
        guard.assistant_tabs.push(label.clone());
      }
      guard.active = Some(label.clone());
      label
    };

    let popup_app = app.clone();
    let title_app = app.clone();
    let load_app = app.clone();
    let download_app = app.clone();

    let builder = WebviewBuilder::new(&label, WebviewUrl::External(url.clone()));
    let builder = if let Some(data_directory) = assistant_data_directory {
      builder.data_directory(data_directory)
    } else {
      builder.incognito(true)
    };
    let builder = builder
      .devtools(false)
      .disable_drag_drop_handler()
      .on_navigation(move |target| is_allowed_url(target) && (!persistent_site_data || target.scheme() == "https"))
      .on_new_window(move |target, _features| {
        // Pop-ups and target=_blank links become a new tab (created off the event thread).
        if is_allowed_url(&target) && (!persistent_site_data || target.scheme() == "https") {
          let app = popup_app.clone();
          std::thread::spawn(move || {
            if let Ok(id) = create_tab(&app, target.clone(), persistent_site_data) {
              emit_ui(&app, "sci-browser-tab-opened", TabEvent { id, url: target.to_string(), title: None, loading: Some(true) });
              layout(&app);
            }
          });
        }
        NewWindowResponse::Deny
      })
      .on_document_title_changed(move |webview, title| {
        emit_ui(&title_app, "sci-browser-tab-updated", TabEvent {
          id: webview.label().to_string(),
          url: webview.url().map(|u| u.to_string()).unwrap_or_default(),
          title: Some(title),
          loading: None,
        });
      })
      .on_page_load(move |webview, payload| {
        emit_ui(&load_app, "sci-browser-tab-updated", TabEvent {
          id: webview.label().to_string(),
          url: payload.url().to_string(),
          title: None,
          loading: Some(matches!(payload.event(), PageLoadEvent::Started)),
        });
      })
      .on_download(move |webview, event| handle_download(&download_app, webview.label(), event));

    let size = window.inner_size().map_err(|e| e.to_string())?;
    let created = window.add_child(builder, PhysicalPosition::new(0, 0), PhysicalSize::new(size.width.max(1), size.height.max(1)));
    if let Err(error) = created {
      let mut guard = state(app);
      guard.tabs.retain(|t| t != &label);
      guard.assistant_tabs.retain(|t| t != &label);
      if guard.active.as_deref() == Some(label.as_str()) {
        guard.active = guard.tabs.last().cloned();
      }
      return Err(error.to_string());
    }
    Ok(label)
  }

  /// Assistant sites use their own always-on-top window and persistent WebView profile,
  /// independently of the tabbed scientific browser.
  fn open_assistant_panel(app: &AppHandle, url: Url) -> Result<(), String> {
    if let Some(window) = app.get_window(ASSISTANT_WINDOW_LABEL) {
      if let Some(webview) = app.get_webview(ASSISTANT_WEBVIEW_LABEL) {
        let matches_host = webview.url().ok()
          .and_then(|current| current.host_str().map(str::to_ascii_lowercase))
          .zip(url.host_str().map(str::to_ascii_lowercase))
          .is_some_and(|(current, requested)| current == requested);
        if !matches_host {
          webview.navigate(url).map_err(|error| error.to_string())?;
        }
      }
      state(app).assistant_minimized = false;
      let _ = window.unminimize();
      window.show().map_err(|error| error.to_string())?;
      window.set_always_on_top(true).map_err(|error| error.to_string())?;
      window.set_focus().map_err(|error| error.to_string())?;
      let _ = app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
      return Ok(());
    }

    let window = WindowBuilder::new(app, ASSISTANT_WINDOW_LABEL)
      .title("مساعد الذكاء الاصطناعي · Abu El Wafa Studio")
      .inner_size(940.0, 760.0)
      .min_inner_size(420.0, 480.0)
      .resizable(true)
      .center()
      .always_on_top(true)
      .build()
      .map_err(|error| error.to_string())?;
    let size = window.inner_size().map_err(|error| error.to_string())?;
    let data_directory = assistant_site_data_dir(app)?;
    let builder = WebviewBuilder::new(ASSISTANT_WEBVIEW_LABEL, WebviewUrl::External(url.clone()))
      .data_directory(data_directory)
      .devtools(false)
      .disable_drag_drop_handler()
      .on_navigation(|target| is_allowed_url(target) && target.scheme() == "https")
      .on_download(|_webview, _event| false)
      .on_new_window(|_target, _features| NewWindowResponse::Deny);
    if let Err(error) = window.add_child(
      builder,
      PhysicalPosition::new(0, 0),
      PhysicalSize::new(size.width.max(1), size.height.max(1)),
    ) {
      let _ = window.destroy();
      return Err(error.to_string());
    }

    let event_app = app.clone();
    let layout_app = app.clone();
    window.on_window_event(move |event| match event {
      WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => spawn_assistant_layout(&layout_app),
      WindowEvent::Focused(true) => {
        let was_minimized = {
          let mut guard = state(&event_app);
          let was_minimized = guard.assistant_minimized;
          guard.assistant_minimized = false;
          was_minimized
        };
        if was_minimized {
          let _ = event_app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
        }
      }
      WindowEvent::Focused(false) => {
        let app = event_app.clone();
        std::thread::spawn(move || {
          std::thread::sleep(std::time::Duration::from_millis(40));
          let minimized = app.get_window(ASSISTANT_WINDOW_LABEL)
            .and_then(|window| window.is_minimized().ok())
            .unwrap_or(false);
          if !minimized {
            return;
          }
          let should_emit = {
            let mut guard = state(&app);
            if guard.assistant_minimized {
              false
            } else {
              guard.assistant_minimized = true;
              true
            }
          };
          if should_emit {
            let url = app.get_webview(ASSISTANT_WEBVIEW_LABEL)
              .and_then(|webview| webview.url().ok())
              .map(|url| url.to_string());
            if let Some(window) = app.get_window(ASSISTANT_WINDOW_LABEL) {
              let _ = window.hide();
            }
            let _ = app.emit_to(EventTarget::webview("main"), "assistant-panel-minimized", SitePanelEvent { url });
          }
        });
      }
      WindowEvent::Destroyed => {
        state(&event_app).assistant_minimized = false;
        let _ = event_app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
      }
      _ => {}
    });
    state(app).assistant_minimized = false;
    let _ = app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
    Ok(())
  }

  fn handle_download(app: &AppHandle, tab: &str, event: DownloadEvent<'_>) -> bool {
    match event {
      DownloadEvent::Requested { url, destination } => {
        let suggested = destination.file_name().and_then(|n| n.to_str()).map(str::to_string)
          .or_else(|| url.path_segments().and_then(|mut s| s.next_back()).map(str::to_string))
          .unwrap_or_default();
        let Some(name) = safe_model_name(&suggested) else {
          emit_ui(app, "sci-browser-download-rejected", DownloadRejectedEvent { file_name: suggested, reason: "unsupported-type".into() });
          return false;
        };
        let approved = {
          let mut guard = state(app);
          if guard.approved_download.as_deref() == Some(url.as_str()) {
            guard.approved_download = None;
            true
          } else {
            guard.pending_download = Some(PendingDownload { url: url.to_string(), tab: tab.to_string() });
            false
          }
        };
        if !approved {
          emit_ui(app, "sci-browser-download-request", DownloadRequestEvent { url: url.to_string(), file_name: name, tab: tab.to_string() });
          return false;
        }
        match download_dir(app) {
          Ok(dir) => {
            *destination = dir.join(&name);
            true
          }
          Err(_) => false,
        }
      }
      DownloadEvent::Finished { path, success, .. } => {
        let Some(path) = path else { return true };
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_string();
        let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        if !success {
          emit_ui(app, "sci-browser-download-rejected", DownloadRejectedEvent { file_name: name, reason: "failed".into() });
        } else if size == 0 || size > MAX_DOWNLOAD_BYTES {
          let _ = std::fs::remove_file(&path);
          emit_ui(app, "sci-browser-download-rejected", DownloadRejectedEvent { file_name: name, reason: "size".into() });
        } else {
          emit_ui(app, "sci-browser-download-finished", DownloadFinishedEvent { file_name: name, size });
        }
        true
      }
      _ => true,
    }
  }

  pub async fn browser_open(
    app: AppHandle,
    url: Option<String>,
    focused_panel: Option<bool>,
    persistent_site_data: Option<bool>,
  ) -> Result<(), String> {
    let first_url = parse_allowed(url.as_deref().unwrap_or(HOME_URL))?;
    let focused_panel = focused_panel.unwrap_or(false);
    let persistent_site_data = persistent_site_data.unwrap_or(false);
    if persistent_site_data && first_url.scheme() != "https" {
      return Err("blocked-url".into());
    }
    let assistant_mode = focused_panel && persistent_site_data;
    if assistant_mode {
      return open_assistant_panel(&app, first_url);
    }
    if let Some(window) = app.get_window(WINDOW_LABEL) {
      let (previous_assistant_mode, previous_focused_panel) = {
        let guard = state(&app);
        (guard.assistant_mode, guard.focused_panel)
      };
      let active_matches_host = {
        let guard = state(&app);
        guard.active.as_ref().is_some_and(|label| {
          let profile_matches = guard.assistant_tabs.contains(label) == persistent_site_data;
          profile_matches
            && app.get_webview(label)
              .and_then(|webview| webview.url().ok())
              .and_then(|url| url.host_str().map(str::to_ascii_lowercase))
              .zip(first_url.host_str().map(str::to_ascii_lowercase))
              .is_some_and(|(active_host, requested_host)| active_host == requested_host)
        })
      };
      {
        let mut guard = state(&app);
        guard.focused_panel = focused_panel;
        guard.assistant_mode = assistant_mode;
        guard.assistant_minimized = false;
        guard.browser_minimized = false;
      }
      let _ = window.set_always_on_top(focused_panel);
      emit_ui(&app, "sci-browser-presentation", PresentationEvent { focused_panel, assistant_panel: assistant_mode });
      if previous_assistant_mode || assistant_mode {
        let _ = app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
      }
      if (previous_focused_panel && !previous_assistant_mode) || (focused_panel && !assistant_mode) {
        let _ = app.emit_to(EventTarget::webview("main"), "browser-panel-closed", ());
      }
      if focused_panel && !active_matches_host {
        let id = create_tab(&app, first_url.clone(), persistent_site_data)?;
        emit_ui(&app, "sci-browser-tab-opened", TabEvent { id, url: first_url.to_string(), title: None, loading: Some(true) });
        layout(&app);
      }
      let _ = window.unminimize();
      let _ = window.show();
      let _ = window.set_focus();
      layout(&app);
      return Ok(());
    }
    {
      let mut guard = state(&app);
      guard.focused_panel = focused_panel;
      guard.assistant_mode = assistant_mode;
      guard.assistant_minimized = false;
      guard.browser_minimized = false;
    }
    let window = WindowBuilder::new(&app, WINDOW_LABEL)
      .title(if focused_panel { "موقع الترجمة · Abu El Wafa Studio" } else { "المتصفح العلمي · Abu El Wafa Studio" })
      .inner_size(if focused_panel { 940.0 } else { 1180.0 }, if focused_panel { 760.0 } else { 780.0 })
      .min_inner_size(420.0, 480.0)
      .resizable(true)
      .center()
      .always_on_top(focused_panel)
      .build()
      .map_err(|e| e.to_string())?;
    let size = window.inner_size().map_err(|e| e.to_string())?;
    window
      .add_child(
        WebviewBuilder::new(UI_LABEL, WebviewUrl::App("scientific-browser.html".into())),
        PhysicalPosition::new(0, 0),
        PhysicalSize::new(size.width.max(1), 1),
      )
      .map_err(|e| e.to_string())?;
    let resize_app = app.clone();
    let blur_app = app.clone();
    window.on_window_event(move |event| match event {
      WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => spawn_layout(&resize_app),
      WindowEvent::Focused(false) => {
        let app = blur_app.clone();
        std::thread::spawn(move || {
          std::thread::sleep(std::time::Duration::from_millis(40));
          if !app.get_window(WINDOW_LABEL)
            .and_then(|window| window.is_minimized().ok())
            .unwrap_or(false)
          {
            return;
          }
          let (event, active) = {
            let mut guard = state(&app);
            if guard.assistant_mode && !guard.assistant_minimized {
              guard.assistant_minimized = true;
              (Some("assistant-panel-minimized"), guard.active.clone())
            } else if guard.focused_panel && !guard.browser_minimized {
              guard.browser_minimized = true;
              (Some("browser-panel-minimized"), guard.active.clone())
            } else {
              (None, None)
            }
          };
          let Some(event) = event else { return };
          let url = active
            .and_then(|label| app.get_webview(&label))
            .and_then(|webview| webview.url().ok())
            .map(|url| url.to_string());
          if let Some(window) = app.get_window(WINDOW_LABEL) {
            let _ = window.hide();
          }
          let _ = app.emit_to(EventTarget::webview("main"), event, SitePanelEvent { url });
        });
      }
      WindowEvent::Destroyed => {
        let mut guard = state(&resize_app);
        *guard = RuntimeState::default();
      }
      _ => {}
    });
    let id = create_tab(&app, first_url.clone(), persistent_site_data)?;
    emit_ui(&app, "sci-browser-tab-opened", TabEvent { id, url: first_url.to_string(), title: None, loading: Some(true) });
    layout(&app);
    Ok(())
  }

  /// Closes the browser window and every tab. Safe to call when it is not open. Staged downloads stay so
  /// the library can still offer to import them; they are removed on app exit (`close_all`).
  fn close_window(app: &AppHandle) {
    let (assistant_mode, focused_panel) = {
      let guard = state(app);
      (guard.assistant_mode, guard.focused_panel)
    };
    if let Some(window) = app.get_window(WINDOW_LABEL) {
      let _ = window.destroy();
    }
    let mut guard = state(app);
    let assistant_minimized = guard.assistant_minimized;
    *guard = RuntimeState::default();
    guard.assistant_minimized = assistant_minimized;
    drop(guard);
    if assistant_mode {
      let _ = app.emit_to(EventTarget::webview("main"), "assistant-panel-closed", ());
    } else if focused_panel {
      let _ = app.emit_to(EventTarget::webview("main"), "browser-panel-closed", ());
    }
  }

  /// App exit: close the browser and delete anything still staged.
  pub fn close_all(app: &AppHandle) {
    close_window(app);
    if let Some(window) = app.get_window(ASSISTANT_WINDOW_LABEL) {
      let _ = window.destroy();
    }
    if let Ok(dir) = download_dir(app) {
      let _ = std::fs::remove_dir_all(&dir);
    }
  }

  pub async fn browser_close(app: AppHandle) -> Result<(), String> {
    close_window(&app);
    Ok(())
  }

  pub async fn browser_clear_assistant_website_data(app: AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview(ASSISTANT_WEBVIEW_LABEL) {
      webview.clear_all_browsing_data().map_err(|error| error.to_string())?;
      if let Some(window) = app.get_window(ASSISTANT_WINDOW_LABEL) {
        let _ = window.destroy();
      }
      return Ok(());
    }
    let persistent_tab = {
      let guard = state(&app);
      guard.assistant_tabs.first().cloned()
    };
    if let Some(tab) = persistent_tab.and_then(|label| app.get_webview(&label)) {
      tab.clear_all_browsing_data().map_err(|e| e.to_string())?;
      close_window(&app);
      return Ok(());
    }

    let dir = assistant_site_data_dir(&app)?;
    let window = WindowBuilder::new(&app, "assistant-data-cleaner")
      .title("مسح بيانات المواقع")
      .inner_size(2.0, 2.0)
      .visible(false)
      .decorations(false)
      .build()
      .map_err(|e| e.to_string())?;
    let webview = match window.add_child(
        WebviewBuilder::new(
          "assistant-data-cleaner-view",
          WebviewUrl::App("assistant-profile-cleaner.html".into()),
        )
        .data_directory(dir)
        .devtools(false),
        PhysicalPosition::new(0, 0),
        PhysicalSize::new(2, 2),
      ) {
      Ok(webview) => webview,
      Err(error) => {
        let _ = window.destroy();
        return Err(error.to_string());
      }
    };
    let result = webview.clear_all_browsing_data().map_err(|e| e.to_string());
    let _ = window.destroy();
    result
  }

  pub async fn browser_minimize(app: AppHandle) -> Result<(), String> {
    let window = app.get_window(WINDOW_LABEL).ok_or("browser-not-open")?;
    let (assistant_mode, focused_panel, active) = {
      let mut guard = state(&app);
      if guard.assistant_mode {
        guard.assistant_minimized = true;
      } else if guard.focused_panel {
        guard.browser_minimized = true;
      }
      (guard.assistant_mode, guard.focused_panel, guard.active.clone())
    };
    if assistant_mode || focused_panel {
      window.hide().map_err(|e| e.to_string())?;
      let url = active
        .and_then(|label| app.get_webview(&label))
        .and_then(|webview| webview.url().ok())
        .map(|url| url.to_string());
      let event = if assistant_mode { "assistant-panel-minimized" } else { "browser-panel-minimized" };
      let _ = app.emit_to(EventTarget::webview("main"), event, SitePanelEvent { url });
    } else {
      window.minimize().map_err(|e| e.to_string())?;
    }
    Ok(())
  }

  pub async fn browser_restore(app: AppHandle, assistant: Option<bool>) -> Result<(), String> {
    if assistant.unwrap_or(false) {
      let window = app.get_window(ASSISTANT_WINDOW_LABEL).ok_or("assistant-not-open")?;
      state(&app).assistant_minimized = false;
      let _ = window.unminimize();
      window.show().map_err(|e| e.to_string())?;
      window.set_always_on_top(true).map_err(|e| e.to_string())?;
      window.set_focus().map_err(|e| e.to_string())?;
      return Ok(());
    }
    let window = app.get_window(WINDOW_LABEL).ok_or("browser-not-open")?;
    {
      let mut guard = state(&app);
      guard.assistant_minimized = false;
      guard.browser_minimized = false;
    }
    let _ = window.unminimize();
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    layout(&app);
    Ok(())
  }

  pub async fn browser_tab_open(app: AppHandle, url: Option<String>) -> Result<String, String> {
    let url = parse_allowed(url.as_deref().unwrap_or(HOME_URL))?;
    let id = create_tab(&app, url.clone(), false)?;
    emit_ui(&app, "sci-browser-tab-opened", TabEvent { id: id.clone(), url: url.to_string(), title: None, loading: Some(true) });
    layout(&app);
    Ok(id)
  }

  pub async fn browser_tab_activate(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_tab_label(&id) {
      return Err("invalid-tab".into());
    }
    {
      let mut guard = state(&app);
      if !guard.tabs.contains(&id) {
        return Err("unknown-tab".into());
      }
      guard.active = Some(id);
    }
    layout(&app);
    Ok(())
  }

  pub async fn browser_tab_close(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_tab_label(&id) {
      return Err("invalid-tab".into());
    }
    let now_empty = {
      let mut guard = state(&app);
      let Some(index) = guard.tabs.iter().position(|t| t == &id) else { return Err("unknown-tab".into()) };
      guard.tabs.remove(index);
      guard.assistant_tabs.retain(|tab| tab != &id);
      if guard.active.as_deref() == Some(id.as_str()) {
        guard.active = guard.tabs.get(index.min(guard.tabs.len().saturating_sub(1))).cloned();
      }
      guard.tabs.is_empty()
    };
    if let Some(tab) = app.get_webview(&id) {
      let _ = tab.close();
    }
    if now_empty {
      close_window(&app);
    } else {
      layout(&app);
    }
    Ok(())
  }

  pub async fn browser_tab_navigate(app: AppHandle, id: String, url: String) -> Result<(), String> {
    if !valid_tab_label(&id) {
      return Err("invalid-tab".into());
    }
    let url = parse_allowed(&url)?;
    let tab = app.get_webview(&id).ok_or("unknown-tab")?;
    tab.navigate(url).map_err(|e| e.to_string())
  }

  /// action: back | forward | reload | home
  pub async fn browser_tab_action(app: AppHandle, id: String, action: String) -> Result<(), String> {
    if !valid_tab_label(&id) {
      return Err("invalid-tab".into());
    }
    let tab = app.get_webview(&id).ok_or("unknown-tab")?;
    match action.as_str() {
      "back" => tab.eval("history.back()").map_err(|e| e.to_string()),
      "forward" => tab.eval("history.forward()").map_err(|e| e.to_string()),
      "reload" => tab.reload().map_err(|e| e.to_string()),
      "home" => tab.navigate(parse_allowed(HOME_URL)?).map_err(|e| e.to_string()),
      _ => Err("invalid-action".into()),
    }
  }

  /// The user said yes to the pending download. The tab re-requests the same URL and the handler lets it through once.
  pub async fn browser_download_approve(app: AppHandle) -> Result<(), String> {
    let pending = {
      let mut guard = state(&app);
      let Some(pending) = guard.pending_download.take() else { return Err("nothing-pending".into()) };
      guard.approved_download = Some(pending.url.clone());
      pending
    };
    let tab = app.get_webview(&pending.tab).ok_or("unknown-tab")?;
    tab.navigate(parse_allowed(&pending.url)?).map_err(|e| e.to_string())
  }

  pub async fn browser_download_decline(app: AppHandle) -> Result<(), String> {
    let mut guard = state(&app);
    guard.pending_download = None;
    guard.approved_download = None;
    Ok(())
  }

  /// Returns the staged model bytes to the local toolbar so it can validate and import them. Name only, no paths.
  pub async fn browser_read_download(app: AppHandle, file_name: String) -> Result<tauri::ipc::Response, String> {
    let name = safe_model_name(&file_name).ok_or("invalid-name")?;
    let path = download_dir(&app)?.join(name);
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() == 0 || meta.len() > MAX_DOWNLOAD_BYTES {
      return Err("size".into());
    }
    std::fs::read(&path).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
  }

  pub async fn browser_discard_download(app: AppHandle, file_name: String) -> Result<(), String> {
    let name = safe_model_name(&file_name).ok_or("invalid-name")?;
    let path = download_dir(&app)?.join(name);
    let _ = std::fs::remove_file(path);
    Ok(())
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  pub struct StagedDownload {
    file_name: String,
    size: u64,
  }

  /// Model files the user approved in the browser and that have not been imported or discarded yet.
  pub async fn browser_list_downloads(app: AppHandle) -> Result<Vec<StagedDownload>, String> {
    let dir = download_dir(&app)?;
    let mut found = Vec::new();
    for entry in std::fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
      let Some(name) = entry.file_name().to_str().and_then(safe_model_name) else { continue };
      let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
      if size > 0 && size <= MAX_DOWNLOAD_BYTES {
        found.push(StagedDownload { file_name: name, size });
      }
    }
    Ok(found)
  }

  #[derive(Clone, Serialize)]
  #[serde(rename_all = "camelCase")]
  pub struct BrowserSnapshot {
    tabs: Vec<TabEvent>,
    active: Option<String>,
    focused_panel: bool,
    assistant_panel: bool,
  }

  /// The toolbar asks for this once it has loaded, because tab events fired before its listeners existed are lost.
  pub async fn browser_snapshot(app: AppHandle) -> Result<BrowserSnapshot, String> {
    let (tabs, active, focused_panel, assistant_panel) = {
      let guard = state(&app);
      (guard.tabs.clone(), guard.active.clone(), guard.focused_panel, guard.assistant_mode)
    };
    let tabs = tabs
      .into_iter()
      .map(|id| {
        let url = app.get_webview(&id).and_then(|w| w.url().ok()).map(|u| u.to_string()).unwrap_or_default();
        TabEvent { id, url, title: None, loading: None }
      })
      .collect();
    Ok(BrowserSnapshot { tabs, active, focused_panel, assistant_panel })
  }

  #[cfg(test)]
  mod tests {
    use super::*;

    #[test]
    fn blocks_the_apps_own_origins_and_private_hosts() {
      for bad in ["http://tauri.localhost/", "https://ipc.localhost/", "http://x.localhost/", "http://localhost:22088/", "http://127.0.0.1/", "http://[::1]/", "http://192.168.0.4/", "http://10.1.1.1/", "http://172.16.0.1/", "http://169.254.0.1/", "http://100.64.0.1/", "http://nas.local/", "http://nas.lan/", "http://printer.home.arpa/", "file:///C:/a.pdf", "tauri://localhost/", "javascript:alert(1)", "https://u:p@example.com/"] {
        assert!(!Url::parse(bad).map(|u| is_allowed_url(&u)).unwrap_or(false), "{bad}");
      }
      for good in ["https://sketchfab.com/", "https://3d.nih.gov/", "http://172.32.0.1/", "https://www.google.com/search?q=cell"] {
        assert!(is_allowed_url(&Url::parse(good).unwrap()), "{good}");
      }
    }

    #[test]
    fn only_model_file_names_pass() {
      assert_eq!(safe_model_name("cell.glb").as_deref(), Some("cell.glb"));
      assert_eq!(safe_model_name("C:\\Users\\a\\Plant cell (1).GLTF").as_deref(), Some("Plant cell (1).GLTF"));
      for bad in ["a.exe", "a.glb.exe", "..glb", "../a.glb", ".glb", "", "a|b.glb", "a:b.glb"] {
        assert!(safe_model_name(bad).is_none(), "{bad}");
      }
    }

    #[test]
    fn tab_labels_are_strict() {
      assert!(valid_tab_label("sci-tab-12"));
      for bad in ["main", "sci-tab-", "sci-tab-1x", "sci-browser-ui", "sci-tab-1234567", "system-control-bar"] {
        assert!(!valid_tab_label(bad), "{bad}");
      }
    }
  }
}

/// Other targets: same command names, so one shared command list works, but the browser is unavailable.
#[cfg(not(target_os = "windows"))]
mod platform {
  use tauri::AppHandle;
  const NO: &str = "unsupported-platform";
  pub async fn browser_open(_app: AppHandle, _url: Option<String>, _focused_panel: Option<bool>, _persistent_site_data: Option<bool>) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_close(_app: AppHandle) -> Result<(), String> { Ok(()) }
  pub async fn browser_minimize(_app: AppHandle) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_restore(_app: AppHandle, _assistant: Option<bool>) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_tab_open(_app: AppHandle, _url: Option<String>) -> Result<String, String> { Err(NO.into()) }
  pub async fn browser_tab_activate(_app: AppHandle, _id: String) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_tab_close(_app: AppHandle, _id: String) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_tab_navigate(_app: AppHandle, _id: String, _url: String) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_tab_action(_app: AppHandle, _id: String, _action: String) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_download_approve(_app: AppHandle) -> Result<(), String> { Err(NO.into()) }
  pub async fn browser_download_decline(_app: AppHandle) -> Result<(), String> { Ok(()) }
  pub async fn browser_read_download(_app: AppHandle, _file_name: String) -> Result<tauri::ipc::Response, String> { Err(NO.into()) }
  pub async fn browser_discard_download(_app: AppHandle, _file_name: String) -> Result<(), String> { Ok(()) }
  #[derive(serde::Serialize)]
  pub struct BrowserSnapshot {}
  #[derive(serde::Serialize)]
  pub struct StagedDownload {}
  pub async fn browser_list_downloads(_app: AppHandle) -> Result<Vec<StagedDownload>, String> { Ok(Vec::new()) }
  pub async fn browser_snapshot(_app: AppHandle) -> Result<BrowserSnapshot, String> { Err(NO.into()) }
  pub async fn browser_clear_assistant_website_data(_app: AppHandle) -> Result<(), String> { Err(NO.into()) }
}

use tauri::AppHandle;

/// Called when the main window closes, so no browser window or staged download outlives the app.
#[cfg(target_os = "windows")]
pub fn close_all(app: &AppHandle) {
  platform::close_all(app);
}

/// Managed state for the browser (Windows only).
#[cfg(target_os = "windows")]
pub fn runtime() -> platform::BrowserRuntime {
  platform::BrowserRuntime::default()
}

#[tauri::command]
pub async fn browser_open(app: AppHandle, url: Option<String>, focused_panel: Option<bool>, persistent_site_data: Option<bool>) -> Result<(), String> { platform::browser_open(app, url, focused_panel, persistent_site_data).await }
#[tauri::command]
pub async fn browser_close(app: AppHandle) -> Result<(), String> { platform::browser_close(app).await }
#[tauri::command]
pub async fn browser_clear_assistant_website_data(app: AppHandle) -> Result<(), String> { platform::browser_clear_assistant_website_data(app).await }
#[tauri::command]
pub async fn browser_minimize(app: AppHandle) -> Result<(), String> { platform::browser_minimize(app).await }
#[tauri::command]
pub async fn browser_restore(app: AppHandle, assistant: Option<bool>) -> Result<(), String> { platform::browser_restore(app, assistant).await }
#[tauri::command]
pub async fn browser_tab_open(app: AppHandle, url: Option<String>) -> Result<String, String> { platform::browser_tab_open(app, url).await }
#[tauri::command]
pub async fn browser_tab_activate(app: AppHandle, id: String) -> Result<(), String> { platform::browser_tab_activate(app, id).await }
#[tauri::command]
pub async fn browser_tab_close(app: AppHandle, id: String) -> Result<(), String> { platform::browser_tab_close(app, id).await }
#[tauri::command]
pub async fn browser_tab_navigate(app: AppHandle, id: String, url: String) -> Result<(), String> { platform::browser_tab_navigate(app, id, url).await }
#[tauri::command]
pub async fn browser_tab_action(app: AppHandle, id: String, action: String) -> Result<(), String> { platform::browser_tab_action(app, id, action).await }
#[tauri::command]
pub async fn browser_download_approve(app: AppHandle) -> Result<(), String> { platform::browser_download_approve(app).await }
#[tauri::command]
pub async fn browser_download_decline(app: AppHandle) -> Result<(), String> { platform::browser_download_decline(app).await }
#[tauri::command]
pub async fn browser_read_download(app: AppHandle, file_name: String) -> Result<tauri::ipc::Response, String> { platform::browser_read_download(app, file_name).await }
#[tauri::command]
pub async fn browser_discard_download(app: AppHandle, file_name: String) -> Result<(), String> { platform::browser_discard_download(app, file_name).await }
#[tauri::command]
pub async fn browser_snapshot(app: AppHandle) -> Result<platform::BrowserSnapshot, String> { platform::browser_snapshot(app).await }
#[tauri::command]
pub async fn browser_list_downloads(app: AppHandle) -> Result<Vec<platform::StagedDownload>, String> { platform::browser_list_downloads(app).await }
