use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct Shell {
    session: Mutex<Option<Session>>,
    // Counts sessions so that replacing one (page reload) does not quit the app.
    latest: AtomicU64,
    // When the interface was last asked to close.
    asked: Mutex<Option<Instant>>,
}

struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols,
        rows,
        pixel_width: 0,
        pixel_height: 0,
    }
}

// Passes a click on the close button to the interface, which may want to warn
// about running commands. Returns false when the window should just close, as it
// does on a second click in case the interface has stopped answering.
pub fn ask_to_close(shell: &Shell) -> bool {
    let mut asked = shell.asked.lock().unwrap();
    if asked.is_some_and(|at| at.elapsed() < Duration::from_secs(2)) {
        return false;
    }
    *asked = Some(Instant::now());
    send(shell, b"\x1b_7777;close\x1b\\")
}

// Types a message into the interface.
pub fn send(shell: &Shell, bytes: &[u8]) -> bool {
    match shell.session.lock().unwrap().as_mut() {
        Some(session) => session.writer.write_all(bytes).is_ok(),
        None => false,
    }
}

// The OpenTUI interface is built separately and shipped next to the app.
fn interface() -> Result<PathBuf, String> {
    let app = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(app.with_file_name("cleaminal-ui.exe"))
}

#[tauri::command]
pub fn open_shell(
    app: AppHandle,
    shell: State<Shell>,
    cols: u16,
    rows: u16,
    output: Channel<InvokeResponseBody>,
) -> Result<(), String> {
    let pair = native_pty_system()
        .openpty(size(cols, rows))
        .map_err(|e| e.to_string())?;

    let mut command = CommandBuilder::new(interface()?);
    // What to open, as given by "Open in Cleaminal" and replacement mode.
    for argument in std::env::args_os().skip(1) {
        command.arg(argument);
    }
    if let Some(home) = std::env::var_os("USERPROFILE") {
        command.cwd(home);
    }

    let mut child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| e.to_string())?;
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    let id = shell.latest.fetch_add(1, Ordering::SeqCst) + 1;
    *shell.session.lock().unwrap() = Some(Session {
        master: pair.master,
        writer,
    });

    thread::spawn(move || {
        let mut buffer = [0u8; 8192];
        while let Ok(read) = reader.read(&mut buffer) {
            if read == 0 {
                break;
            }
            let chunk = InvokeResponseBody::Raw(buffer[..read].to_vec());
            if output.send(chunk).is_err() {
                break;
            }
        }
    });

    thread::spawn(move || {
        let _ = child.wait();
        if app.state::<Shell>().latest.load(Ordering::SeqCst) == id {
            app.exit(0);
        }
    });

    Ok(())
}

#[tauri::command]
pub fn write_shell(shell: State<Shell>, data: String) -> Result<(), String> {
    match shell.session.lock().unwrap().as_mut() {
        Some(session) => session
            .writer
            .write_all(data.as_bytes())
            .map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

#[tauri::command]
pub fn resize_shell(shell: State<Shell>, cols: u16, rows: u16) -> Result<(), String> {
    match shell.session.lock().unwrap().as_ref() {
        Some(session) => session
            .master
            .resize(size(cols, rows))
            .map_err(|e| e.to_string()),
        None => Ok(()),
    }
}
