use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use tauri::{
  menu::{Menu, MenuItem, PredefinedMenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  Emitter, LogicalPosition, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

struct PinState(AtomicBool);

/// Guards the delayed bubble auto-hide so a newer bubble is not closed early.
static BUBBLE_GEN: AtomicU64 = AtomicU64::new(0);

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
  float_pet(&app, pinned);
}

/// The pet and its bubble share the clock's pin state.
fn float_pet(app: &tauri::AppHandle, pinned: bool) {
  for label in ["pet", "pet-bubble"] {
    if let Some(window) = app.get_webview_window(label) {
      let _ = window.set_always_on_top(pinned);
      let _ = window.set_visible_on_all_workspaces(true);
      #[cfg(target_os = "macos")]
      macos_float::apply(&window, pinned);
    }
  }
}

fn is_pinned(app: &tauri::AppHandle) -> bool {
  app
    .try_state::<PinState>()
    .map(|s| s.0.load(Ordering::Relaxed))
    .unwrap_or(true)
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

/// Debug ping used to measure the JS -> Rust round-trip cost (drag feasibility).
#[tauri::command]
fn ping() {}

#[tauri::command]
fn pet_move_to(app: tauri::AppHandle, x: f64, y: f64) {
  if let Some(window) = app.get_webview_window("pet") {
    let _ = window.set_position(LogicalPosition::new(x, y));
  }
  sync_bubble_position(&app);
}

/// Only queried if WebKit interrupts a mouse press. AppKit reports points from
/// the bottom left of the primary display, even on a different-scale monitor.
#[tauri::command]
fn pet_drag_sample(app: tauri::AppHandle) -> Option<(f64, f64)> {
  #[cfg(target_os = "macos")]
  {
    use objc2_app_kit::NSEvent;
    if NSEvent::pressedMouseButtons() & 1 == 0 {
      return None;
    }
    let screen = app.primary_monitor().ok()??;
    let height = screen.size().height as f64 / screen.scale_factor();
    let point = NSEvent::mouseLocation();
    Some((point.x, height - point.y))
  }
  #[cfg(not(target_os = "macos"))]
  {
    let _ = app;
    None
  }
}

/// Position the bubble centered above the pet window (logical pixels).
fn place_bubble(app: &tauri::AppHandle) {
  let Some(pet) = app.get_webview_window("pet") else {
    return;
  };
  let Some(bubble) = app.get_webview_window("pet-bubble") else {
    return;
  };
  let Ok(pet_pos) = pet.outer_position() else {
    return;
  };
  let pet_scale = pet.scale_factor().unwrap_or(1.0);
  let bubble_size = bubble.outer_size().unwrap_or_default();
  let bubble_scale = bubble.scale_factor().unwrap_or(1.0);
  let pet_x = pet_pos.x as f64 / pet_scale;
  let pet_y = pet_pos.y as f64 / pet_scale;
  let bubble_w = bubble_size.width as f64 / bubble_scale;
  let bubble_h = bubble_size.height as f64 / bubble_scale;
  let _ = bubble.set_position(LogicalPosition::new(
    pet_x + 128.0 - bubble_w / 2.0,
    pet_y - bubble_h + 26.0,
  ));
}

fn sync_bubble_position(app: &tauri::AppHandle) {
  let Some(bubble) = app.get_webview_window("pet-bubble") else {
    return;
  };
  if !bubble.is_visible().unwrap_or(false) {
    return;
  }
  place_bubble(app);
}

#[tauri::command]
fn show_bubble(app: tauri::AppHandle, text: String) {
  let Some(bubble) = app.get_webview_window("pet-bubble") else {
    return;
  };
  place_bubble(&app);
  let _ = bubble.emit("pet-bubble-text", text);
  let _ = bubble.show();
  float_pet(&app, is_pinned(&app));

  let generation = BUBBLE_GEN.fetch_add(1, Ordering::Relaxed) + 1;
  let handle = app.clone();
  std::thread::spawn(move || {
    std::thread::sleep(std::time::Duration::from_millis(3400));
    if BUBBLE_GEN.load(Ordering::Relaxed) == generation {
      if let Some(window) = handle.get_webview_window("pet-bubble") {
        let _ = window.hide();
      }
    }
  });
}

#[tauri::command]
fn pet_open_main(app: tauri::AppHandle) {
  show_main(&app);
  let _ = app.emit("desktop-navigate", "settings");
}

#[tauri::command]
fn pet_set_level(window: WebviewWindow, pinned: bool) {
  let _ = window.set_always_on_top(pinned);
  #[cfg(target_os = "macos")]
  macos_float::apply(&window, pinned);
}

#[tauri::command]
fn report_metrics(json: String) {
  println!("[pet-metrics] {json}");
  let _ = std::io::stdout().flush();
}

/// Writes the canvas PNG (base64) to /tmp so the P0 spike can be inspected offline.
#[tauri::command]
fn pet_snapshot(data_url: String, name: Option<String>) {
  let payload = data_url
    .split_once(',')
    .map(|(_, value)| value)
    .unwrap_or(&data_url);
  let file = name.unwrap_or_else(|| "p0-pet".to_string());
  let safe = file
    .chars()
    .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
    .collect::<String>();
  let path = format!("/tmp/{safe}.b64");
  match std::fs::write(&path, payload) {
    Ok(()) => println!("[pet-snapshot] wrote {path}"),
    Err(error) => println!("[pet-snapshot] failed: {error}"),
  }
  let _ = std::io::stdout().flush();
}

/// Creates the pet + bubble windows on macOS. Kept out of Windows/Linux builds for now.
#[cfg(target_os = "macos")]
fn create_pet_windows(app: &tauri::App) -> tauri::Result<()> {
  let pet = WebviewWindowBuilder::new(app, "pet", WebviewUrl::App("pet.html".into()))
    .title("薪时钟 · 桌宠")
    .accept_first_mouse(true)
    .inner_size(256.0, 256.0)
    .min_inner_size(160.0, 160.0)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .visible_on_all_workspaces(true)
    .skip_taskbar(true)
    .visible(false)
    .build()?;

  let _ = pet.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));

  if let Ok(Some(monitor)) = app.primary_monitor() {
    let scale = monitor.scale_factor();
    let size = monitor.size();
    let origin = monitor.position();
    let x = origin.x as f64 / scale + size.width as f64 / scale - 256.0 - 40.0;
    let y = origin.y as f64 / scale + size.height as f64 / scale - 256.0 - 90.0;
    let _ = pet.set_position(LogicalPosition::new(x, y));
  }

  let bubble = WebviewWindowBuilder::new(
    app,
    "pet-bubble",
    WebviewUrl::App("pet-bubble.html".into()),
  )
  .title("薪时钟 · 气泡")
  // Showing a lift line must not take key-window status from the dragged pet.
  .focusable(false)
  .focused(false)
  .inner_size(300.0, 120.0)
  .resizable(false)
  .decorations(false)
  .transparent(true)
  .shadow(false)
  .always_on_top(true)
  .visible_on_all_workspaces(true)
  .skip_taskbar(true)
  .visible(false)
  .build()?;

  let _ = bubble.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
  let _ = bubble.set_ignore_cursor_events(true);

  let _ = pet.show();
  float_pet(app.handle(), true);
  Ok(())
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
  float_pet(&app, next);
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
    .invoke_handler(tauri::generate_handler![
      app_quit,
      apply_float,
      toggle_pin,
      set_opacity,
      ping,
      pet_move_to,
      pet_drag_sample,
      show_bubble,
      pet_set_level,
      pet_open_main,
      report_metrics,
      pet_snapshot
    ])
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

      #[cfg(target_os = "macos")]
      create_pet_windows(app)?;

      let show_i = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
      let hide_i = MenuItem::with_id(app, "hide", "隐藏窗口", true, None::<&str>)?;
      let pet_show_i = MenuItem::with_id(app, "pet-show", "显示桌宠", true, None::<&str>)?;
      let pet_hide_i = MenuItem::with_id(app, "pet-hide", "隐藏桌宠", true, None::<&str>)?;
      let settings_i = MenuItem::with_id(app, "settings", "工资设置…", true, None::<&str>)?;
      let pin_i = MenuItem::with_id(app, "pin", "切换置顶", true, None::<&str>)?;
      let sep = PredefinedMenuItem::separator(app)?;
      let quit_i = MenuItem::with_id(app, "quit", "退出薪时钟", true, None::<&str>)?;
      let menu = Menu::with_items(
        app,
        &[
          &show_i,
          &hide_i,
          &sep,
          &pet_show_i,
          &pet_hide_i,
          &sep,
          &settings_i,
          &pin_i,
          &sep,
          &quit_i,
        ],
      )?;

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
          "pet-show" => {
            if let Some(window) = app.get_webview_window("pet") {
              let _ = window.show();
            }
            float_pet(app, is_pinned(app));
          }
          "pet-hide" => {
            if let Some(window) = app.get_webview_window("pet") {
              let _ = window.hide();
            }
            if let Some(window) = app.get_webview_window("pet-bubble") {
              let _ = window.hide();
            }
          }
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
