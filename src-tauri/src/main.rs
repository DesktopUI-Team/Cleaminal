#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod shell;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .manage(shell::Shell::default())
        .setup(|app| {
            // Opened in place of another terminal, so it has to come to the front.
            if std::env::args_os().any(|argument| argument == "--takeover") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_focus();
                }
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
            shell::resize_shell
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Cleaminal");
}
