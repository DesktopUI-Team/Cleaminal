// The setup window. It asks how Cleaminal should look, then runs the ordinary
// installer out of sight and saves the answers where Cleaminal reads them.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../src-tauri/src/look.rs"]
mod look;

mod install;

use install::{Choice, Found};

#[tauri::command]
fn found() -> Found {
    install::found()
}

// Runs away from the window's own thread, so that the window keeps moving.
#[tauri::command(async)]
fn run(choice: Choice) -> Result<Option<String>, String> {
    install::install(&choice)
}

#[tauri::command]
fn finish(app: tauri::AppHandle, open: bool) {
    if open {
        install::open();
    }
    app.exit(0);
}

fn main() {
    let arguments: Vec<_> = std::env::args_os().skip(1).collect();
    // A silent install, or a PC without WebView2 to draw this window with: the
    // ordinary installer takes over, and it can fetch WebView2.
    if arguments.iter().any(|argument| argument == "/S" || argument == "/P") || tauri::webview_version().is_err() {
        std::process::exit(install::hand_over(&arguments));
    }

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![found, run, finish, look::set_look])
        .run(tauri::generate_context!())
        .expect("failed to start Cleaminal Setup");
}
