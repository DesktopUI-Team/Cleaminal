// A terminal opened while Cleaminal is already there becomes a tab of it instead
// of another window. The new process passes what was asked for down a named pipe
// and leaves. The pipe takes local connections from this user only.
use std::ffi::OsString;
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::os::windows::io::FromRawHandle;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager};
use windows_sys::Win32::Foundation::{HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::Storage::FileSystem::PIPE_ACCESS_INBOUND;
use windows_sys::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, PIPE_REJECT_REMOTE_CLIENTS, PIPE_UNLIMITED_INSTANCES,
};

use crate::shell;

const BUSY: i32 = 231;

fn name() -> String {
    format!(r"\\.\pipe\cleaminal-open-{}", std::env::var("USERNAME").unwrap_or_default())
}

// The shell and folder, one to a line.
fn request(arguments: &[OsString]) -> String {
    let mut wanted = (String::new(), String::new());
    let mut arguments = arguments.iter().map(|argument| argument.to_string_lossy().into_owned());
    while let Some(argument) = arguments.next() {
        match argument.as_str() {
            "--takeover" => {}
            "--shell" => wanted.0 = arguments.next().unwrap_or_default(),
            _ => wanted.1 = argument,
        }
    }
    format!("{}\n{}", wanted.0, wanted.1)
}

// True when an open window has taken the request.
pub fn hand_over(arguments: &[OsString]) -> bool {
    for _ in 0..20 {
        match OpenOptions::new().write(true).open(name()) {
            Ok(mut pipe) => return pipe.write_all(request(arguments).as_bytes()).is_ok(),
            Err(error) if error.raw_os_error() == Some(BUSY) => thread::sleep(Duration::from_millis(50)),
            Err(_) => break,
        }
    }
    false
}

fn create() -> Option<HANDLE> {
    let name: Vec<u16> = name().encode_utf16().chain([0]).collect();
    let pipe = unsafe {
        CreateNamedPipeW(
            name.as_ptr(),
            PIPE_ACCESS_INBOUND,
            PIPE_REJECT_REMOTE_CLIENTS,
            PIPE_UNLIMITED_INSTANCES,
            0,
            4096,
            0,
            std::ptr::null(),
        )
    };
    (pipe != INVALID_HANDLE_VALUE).then_some(pipe)
}

// Puts the window over everything else, as opening a new one would have.
fn raise(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let _ = window.unminimize();
    let _ = window.set_always_on_top(true);
    let _ = window.set_always_on_top(false);
    let _ = window.set_focus();
}

pub fn listen(app: AppHandle) {
    let Some(first) = create() else {
        return;
    };
    // The handle is only ever used on this thread.
    let mut next = first as usize;
    thread::spawn(move || loop {
        let pipe = next as HANDLE;
        // A client that connected first counts too, so the result does not matter.
        unsafe { ConnectNamedPipe(pipe, std::ptr::null_mut()) };
        let following = create();
        let mut message = String::new();
        let file = unsafe { File::from_raw_handle(pipe) };
        if file.take(4096).read_to_string(&mut message).is_ok() && message.contains('\n') {
            let hex: String = message.bytes().map(|byte| format!("{byte:02x}")).collect();
            shell::send(&app.state::<shell::Shell>(), format!("\x1b_7777;open;{hex}\x1b\\").as_bytes());
            raise(&app);
        }
        match following {
            Some(following) => next = following as usize,
            None => break,
        }
    });
}
