#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod shell;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .manage(shell::Shell::default())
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
