// The setup window. It installs, updates or removes Cleaminal, running the
// ordinary installer and uninstaller out of sight. When installing it asks how
// Cleaminal should look and saves the answers where Cleaminal reads them.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../src-tauri/src/look.rs"]
mod look;

mod install;
mod release;
mod uninstall;

use std::path::PathBuf;

use install::{Choice, Found};
use tauri::Manager;

// What the window is for.
#[derive(Clone, Copy, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Install,
    Update,
    Uninstall,
}

struct Job {
    mode: Mode,
    // What the uninstaller removes.
    folder: PathBuf,
}

#[tauri::command]
fn mode(job: tauri::State<Job>) -> Mode {
    job.mode
}

#[tauri::command]
fn found() -> Found {
    install::found()
}

// The slow commands run away from the window's own thread, so that the window
// keeps moving.
#[tauri::command(async)]
fn fetch() -> Option<String> {
    install::fetch()
}

#[tauri::command(async)]
fn run(choice: Choice) -> Result<Option<String>, String> {
    install::install(&choice)
}

#[tauri::command(async)]
fn update(job: tauri::State<Job>) -> Result<(), String> {
    if job.mode != Mode::Update {
        return Err("There is nothing to update.".into());
    }
    install::update()
}

#[tauri::command(async)]
fn remove(job: tauri::State<Job>, settings: bool) -> Result<(), String> {
    if job.mode != Mode::Uninstall {
        return Err("There is nothing to remove.".into());
    }
    uninstall::remove(&job.folder, settings)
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
    let job = if install::PAYLOAD.is_empty() {
        match uninstall::start(&arguments) {
            Ok(folder) => Job { mode: Mode::Uninstall, folder },
            Err(code) => std::process::exit(code),
        }
    } else {
        // A silent install, or a PC without WebView2 to draw this window with: the
        // ordinary installer takes over, and it can fetch WebView2.
        if arguments.iter().any(|argument| argument == "/S" || argument == "/P") || tauri::webview_version().is_err() {
            std::process::exit(install::hand_over(&arguments));
        }
        let updating = arguments.iter().any(|argument| argument == "--update");
        Job { mode: if updating { Mode::Update } else { Mode::Install }, folder: PathBuf::new() }
    };

    tauri::Builder::default()
        .setup(move |app| {
            let title = match job.mode {
                Mode::Install => "Cleaminal Setup",
                Mode::Update => "Cleaminal Update",
                Mode::Uninstall => "Cleaminal Uninstall",
            };
            if let Some(window) = app.get_webview_window("main") {
                window.set_title(title)?;
            }
            app.manage(job);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![mode, found, fetch, run, update, remove, finish, look::set_look])
        .run(tauri::generate_context!())
        .expect("failed to start Cleaminal Setup");
}
