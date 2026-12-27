#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod look;
mod shell;
mod single;

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::Manager;

// In replacement mode the window goes by the name of what was opened.
fn title() -> Option<&'static str> {
    let arguments: Vec<_> = std::env::args_os().collect();
    if !arguments.iter().any(|argument| argument == "--takeover") {
        return None;
    }
    let shell = arguments
        .iter()
        .position(|argument| argument == "--shell")
        .and_then(|at| arguments.get(at + 1))
        .and_then(|shell| shell.to_str());
    Some(match shell {
        Some("cmd") => "Command Prompt",
        Some("powershell" | "pwsh") => "PowerShell",
        _ => "Terminal",
    })
}

// Called once the interface is able to take requests for new tabs.
#[tauri::command]
fn listen(app: tauri::AppHandle) {
    static LISTENING: AtomicBool = AtomicBool::new(false);
    if !LISTENING.swap(true, Ordering::Relaxed) {
        single::listen(app);
    }
}

// The interface has added the tab it was last asked for.
#[tauri::command]
fn opened() {
    single::taken();
}

// The window is named after what the tab in use was opened as.
#[tauri::command]
fn name_window(window: tauri::WebviewWindow, title: String) {
    let _ = window.set_title(&title);
}

fn main() {
    let arguments: Vec<_> = std::env::args_os().skip(1).collect();
    // Replacement mode adds a tab to a window that is already open.
    if arguments.iter().any(|argument| argument == "--takeover") && single::hand_over(&arguments) {
        return;
    }

    tauri::Builder::default()
        .manage(shell::Shell::default())
        .setup(|app| {
            // Opened in place of another terminal, so it takes that name and comes to the front.
            if let (Some(title), Some(window)) = (title(), app.get_webview_window("main")) {
                let _ = window.set_title(title);
                let _ = window.set_focus();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if shell::ask_to_close(&window.state::<shell::Shell>()) {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            shell::open_shell,
            shell::write_shell,
            shell::resize_shell,
            look::set_look,
            listen,
            opened,
            name_window
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Cleaminal");
}
