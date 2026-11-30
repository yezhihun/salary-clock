use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
  menu::{Menu, MenuItem, PredefinedMenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

struct PinState(AtomicBool);

#[tauri::command]
fn app_quit(app: tauri::AppHandle) {
  app.exit(0);
}

/// Re-apply native float level after resize / page switch. `pinned` = stay above other apps.
#[tauri::command]
fn apply_float(app: tauri::AppHandle, window: WebviewWindow, pinned: bool) {
  if let Some(state) = app.try_state::<PinState>() {
    state.0.store(pinned, Ordering::Relaxed);
  }
  let _ = window.set_always_on_top(pinned);
  let _ = window.set_visible_on_all_workspaces(true);
  #[cfg(target_os = "macos")]
  macos_float::apply(&window, pinned);
}

/// Whole-window alpha (0.3–1). Lets pinned float show desktop content underneath.
#[tauri::command]
fn set_opacity(window: WebviewWindow, opacity: f64) {
  let value = opacity.clamp(0.15, 1.0);
  #[cfg(target_os = "macos")]
  macos_float::set_alpha(&window, value);
  #[cfg(not(target_os = "macos"))]
  {
    let _ = window;
    let _ = value;
  }
}

#[tauri::command]
fn toggle_pin(app: tauri::AppHandle, window: WebviewWindow) -> bool {
  let next = if let Some(state) = app.try_state::<PinState>() {
    let next = !state.0.load(Ordering::Relaxed);
    state.0.store(next, Ordering::Relaxed);
    next
  } else {
    true
  };
  let _ = window.set_always_on_top(next);
  let _ = window.set_visible_on_all_workspaces(true);
  #[cfg(target_os = "macos")]
  macos_float::apply(&window, next);
  let _ = window.show();
  let _ = app.emit("desktop-pin-changed", next);
  next
}

#[cfg(target_os = "macos")]
mod macos_float {
  use tauri::WebviewWindow;

  /// Status-level float that survives Space switches and other apps.
  pub fn apply(window: &WebviewWindow, pinned: bool) {
    use objc2_app_kit::{
      NSNormalWindowLevel, NSStatusWindowLevel, NSWindow, NSWindowCollectionBehavior,
    };

    let Ok(ptr) = window.ns_window() else {
      return;
    };

    // SAFETY: Tauri returns a live NSWindow* on macOS after the window is created.
    let ns_window = unsafe { &*(ptr as *const NSWindow) };

    let flags = NSWindowCollectionBehavior::CanJoinAllSpaces
      | NSWindowCollectionBehavior::Stationary
      | NSWindowCollectionBehavior::FullScreenAuxiliary
      | NSWindowCollectionBehavior::IgnoresCycle
      | NSWindowCollectionBehavior::Transient;

    let existing = ns_window.collectionBehavior();
    ns_window.setCollectionBehavior(existing.union(flags));
    ns_window.setHidesOnDeactivate(false);
    // Status (25) sits above normal apps; Normal (0) when user unpins.
    ns_window.setLevel(if pinned {
      NSStatusWindowLevel
    } else {
      NSNormalWindowLevel
    });
  }

  pub fn set_alpha(window: &WebviewWindow, alpha: f64) {
    use objc2_app_kit::NSWindow;

    let Ok(ptr) = window.ns_window() else {
      return;
    };
    let ns_window = unsafe { &*(ptr as *const NSWindow) };
    ns_window.setAlphaValue(alpha);
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_opener::init())
    .manage(PinState(AtomicBool::new(true)))
    .invoke_handler(tauri::generate_handler![app_quit, apply_float, toggle_pin, set_opacity])
    .setup(|app| {
      // Must run BEFORE the window exists — config windows[] is empty on purpose.
      #[cfg(target_os = "macos")]
      app.set_activation_policy(tauri::ActivationPolicy::Accessory);

      let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("薪时钟")
        .inner_size(360.0, 360.0)
        .min_inner_size(280.0, 280.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .shadow(false)
        .center()
        .build()?;

      let _ = window.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
      let _ = window.set_always_on_top(true);
      let _ = window.set_visible_on_all_workspaces(true);
      #[cfg(target_os = "macos")]
      macos_float::apply(&window, true);

      let show_i = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
      let hide_i = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
      let settings_i = MenuItem::with_id(app, "settings", "工资设置…", true, None::<&str>)?;
      let pin_i = MenuItem::with_id(app, "pin", "切换置顶", true, None::<&str>)?;
      let sep = PredefinedMenuItem::separator(app)?;
      let quit_i = MenuItem::with_id(app, "quit", "退出薪时钟", true, None::<&str>)?;
      let menu = Menu::with_items(app, &[&show_i, &hide_i, &sep, &settings_i, &pin_i, &sep, &quit_i])?;

      let icon = app
        .default_window_icon()
        .expect("missing window icon")
        .clone();

      let _tray = TrayIconBuilder::with_id("salary-clock-tray")
        .icon(icon)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("薪时钟")
        .on_menu_event(|app, event| match event.id.as_ref() {
          "show" => show_main(app),
          "hide" => hide_main(app),
          "settings" => {
            show_main(app);
            let _ = app.emit("desktop-navigate", "settings");
          }
          "pin" => {
            if let Some(window) = app.get_webview_window("main") {
              let _ = toggle_pin(app.clone(), window);
            }
          }
          "quit" => app.exit(0),
          _ => {}
        })
        .on_tray_icon_event(|tray, event| {
          if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
          } = event
          {
            let app = tray.app_handle();
            if let Some(window) = app.get_webview_window("main") {
              if window.is_visible().unwrap_or(false) {
                let _ = window.hide();
              } else {
                show_main(app);
              }
            }
          }
        })
        .build(app)?;

      Ok(())
    })
    .on_window_event(|window, event| {
      if let WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        let _ = window.hide();
      }
    })
    .run(tauri::generate_context!())
    .expect("error while running 薪时钟");
}

fn show_main(app: &tauri::AppHandle) {
  if let Some(window) = app.get_webview_window("main") {
    let pinned = app
      .try_state::<PinState>()
      .map(|s| s.0.load(Ordering::Relaxed))
      .unwrap_or(true);
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_always_on_top(pinned);
    let _ = window.set_visible_on_all_workspaces(true);
    #[cfg(target_os = "macos")]
    macos_float::apply(&window, pinned);
    let _ = window.set_focus();
  }
}

fn hide_main(app: &tauri::AppHandle) {
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.hide();
  }
}
