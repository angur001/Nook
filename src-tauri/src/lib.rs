mod storage;

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
use storage::{LoadResult, Storage};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// Command line flag that opens the quick capture window (in the running instance if there is one).
const QUICK_NOTE_ARG: &str = "--quick-note";
/// Command line flag used by "start at login": start in the tray without showing the window.
const HIDDEN_ARG: &str = "--hidden";

struct AppState {
    storage: Mutex<Storage>,
    /// Set at launch: should the main window appear once its page has rendered?
    show_main_when_ready: Mutex<bool>,
    /// Set at launch with --quick-note: show capture once its page has loaded.
    show_capture_when_ready: Mutex<bool>,
}

// ---------- Window helpers ----------

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn show_capture(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        let _ = w.center();
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        let _ = w.emit_to("capture", "nook://capture-shown", ());
    }
}

fn toggle_capture(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        let visible = w.is_visible().unwrap_or(false);
        let focused = w.is_focused().unwrap_or(false);
        if visible && focused {
            let _ = w.hide();
        } else {
            show_capture(app);
        }
    }
}

/// Asks the main window to finish saving, then quits. Quits anyway after 2 s.
fn request_quit(app: &AppHandle) {
    let _ = app.emit_to("main", "nook://quit", ());
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(2));
        handle.exit(0);
    });
}

// ---------- Commands ----------

#[tauri::command]
fn load_data(state: State<AppState>) -> LoadResult {
    state.storage.lock().unwrap().load()
}

#[tauri::command]
fn save_data(state: State<AppState>, json: String, today: String) -> Result<(), String> {
    state.storage.lock().unwrap().save(&json, &today)
}

#[tauri::command]
fn restore_backup(state: State<AppState>, name: String) -> Result<LoadResult, String> {
    state.storage.lock().unwrap().restore_backup(&name)
}

#[tauri::command]
fn data_folder(state: State<AppState>) -> String {
    state.storage.lock().unwrap().dir().display().to_string()
}

/// Called by each window once its page is ready to be seen (avoids a blank flash).
#[tauri::command]
fn window_ready(app: AppHandle, state: State<AppState>, label: String) {
    match label.as_str() {
        "main" => {
            if std::mem::take(&mut *state.show_main_when_ready.lock().unwrap()) {
                show_main(&app);
            }
        }
        "capture" => {
            if std::mem::take(&mut *state.show_capture_when_ready.lock().unwrap()) {
                show_capture(&app);
            }
        }
        _ => {}
    }
}

#[tauri::command]
fn hide_capture(app: AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        let _ = w.hide();
    }
}

#[tauri::command]
fn open_main(app: AppHandle) {
    show_main(&app);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Registers the global quick capture shortcut, replacing any previous one.
#[tauri::command]
fn set_shortcut(app: AppHandle, shortcut: String) -> Result<(), String> {
    let parsed: Shortcut = shortcut
        .parse()
        .map_err(|e| format!("\"{shortcut}\" is not a valid shortcut ({e})."))?;
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    gs.on_shortcut(parsed, |app, _shortcut, event| {
        if event.state == ShortcutState::Pressed {
            toggle_capture(app);
        }
    })
    .map_err(|e| format!("Could not register {shortcut}: {e}. Another app may be using it."))
}

/// Removes the global shortcut (while the user records a new one).
#[tauri::command]
fn clear_shortcut(app: AppHandle) {
    let _ = app.global_shortcut().unregister_all();
}

/// The daily reminder. Called by the front end only when the user has turned the reminder on.
#[tauri::command]
fn notify_reminder(app: AppHandle) -> Result<(), String> {
    app.notification()
        .builder()
        .title("Nook")
        .body("Want to note where you stopped?")
        .show()
        .map_err(|e| format!("Could not show the notification: {e}"))
}

/// Turns "start at login" on or off. Returns the state the system reports afterwards.
#[tauri::command]
fn set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let launcher = app.autolaunch();
    let result = if enabled { launcher.enable() } else { launcher.disable() };
    result.map_err(|e| format!("Could not change start at login: {e}"))?;
    launcher.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn get_autostart(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

/// Folder for exports: Downloads, or the home folder if there is none.
fn export_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .download_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| format!("Could not find a folder to export to: {e}"))
}

/// Copies the data file to the export folder. Returns the new file's path.
#[tauri::command]
fn export_data(app: AppHandle, state: State<AppState>, today: String) -> Result<String, String> {
    let dir = export_dir(&app)?;
    let path = state.storage.lock().unwrap().export_to(&dir, &today)?;
    Ok(path.display().to_string())
}

/// Opens the data folder or the export folder in the system file manager.
#[tauri::command]
fn open_folder(app: AppHandle, state: State<AppState>, which: String) -> Result<(), String> {
    let dir = match which.as_str() {
        "data" => state.storage.lock().unwrap().dir().to_path_buf(),
        "export" => export_dir(&app)?,
        _ => return Err("Unknown folder.".into()),
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let opener = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    let mut child = std::process::Command::new(opener)
        .arg(&dir)
        .spawn()
        .map_err(|e| format!("Could not open the folder: {e}"))?;
    // Reap the helper process when it exits.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// The command a user can bind in their desktop's keyboard settings to open quick capture.
#[tauri::command]
fn quick_note_command() -> String {
    // An AppImage runs from a temporary mount; APPIMAGE holds the real file's path.
    let exe = std::env::var("APPIMAGE")
        .map(PathBuf::from)
        .or_else(|_| std::env::current_exe())
        .unwrap_or_else(|_| PathBuf::from("nook"));
    if exe == std::path::Path::new("/usr/bin/nook") {
        return format!("nook {QUICK_NOTE_ARG}");
    }
    format!("\"{}\" {QUICK_NOTE_ARG}", exe.display())
}

/// True on a Linux Wayland session, where in-app global shortcuts may not work.
#[tauri::command]
fn is_wayland() -> bool {
    cfg!(target_os = "linux")
        && (std::env::var_os("WAYLAND_DISPLAY").is_some()
            || std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v.eq_ignore_ascii_case("wayland")))
}

// ---------- App ----------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let quick_note = args.iter().any(|a| a == QUICK_NOTE_ARG);
    let hidden = args.iter().any(|a| a == HIDDEN_ARG);

    tauri::Builder::default()
        // Must be first: a second launch hands its arguments to this instance and exits.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if argv.iter().any(|a| a == QUICK_NOTE_ARG) {
                show_capture(app);
            } else {
                show_main(app);
            }
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        // Started at login: launch hidden, in the tray.
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN_ARG]),
        ))
        .setup(move |app| {
            let dir = app.path().app_data_dir()?;
            app.manage(AppState {
                storage: Mutex::new(Storage::new(dir)),
                show_main_when_ready: Mutex::new(!quick_note && !hidden),
                show_capture_when_ready: Mutex::new(quick_note),
            });

            // The windows are created here, after the state above exists. If Tauri created them
            // at launch (the default), a fast page could call load_data before setup ran.
            for config in app.config().app.windows.clone() {
                tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?.build()?;
            }

            let open = MenuItem::with_id(app, "open", "Open Nook", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "quick", "Quick note", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quick, &quit])?;
            let mut tray = TrayIconBuilder::with_id("nook")
                .tooltip("Nook")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_main(app),
                    "quick" => show_capture(app),
                    "quit" => request_quit(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    // Not delivered on Linux; the menu covers every action there.
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing a window only hides it; the app lives on in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            restore_backup,
            data_folder,
            window_ready,
            hide_capture,
            open_main,
            quit_app,
            set_shortcut,
            clear_shortcut,
            is_wayland,
            notify_reminder,
            set_autostart,
            get_autostart,
            export_data,
            open_folder,
            quick_note_command
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nook");
}
