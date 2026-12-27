use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr::{null, null_mut};
use std::thread::sleep;
use std::time::Duration;

use windows_sys::Win32::Foundation::{CloseHandle, ERROR_SUCCESS};
use windows_sys::Win32::System::Registry::{
    RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ,
};
use windows_sys::Win32::System::Threading::{
    CreateProcessW, OpenEventW, OpenMutexW, SetEvent, DETACHED_PROCESS, EVENT_MODIFY_STATE,
    PROCESS_INFORMATION, STARTUPINFOW, SYNCHRONIZATION_SYNCHRONIZE,
};

// Held while the watcher runs, so there is only ever one.
pub const RUNNING: &str = "Local\\CleaminalWatch";
pub const STOP: &str = "Local\\CleaminalWatchStop";

const RUN_KEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const RUN_NAME: &str = "Cleaminal replacement mode";

pub fn wide(text: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    text.as_ref().encode_wide().chain([0]).collect()
}

pub fn is_on() -> bool {
    let (key, name) = (wide(RUN_KEY), wide(RUN_NAME));
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_SZ,
            null_mut(),
            null_mut(),
            null_mut(),
        )
    };
    status == ERROR_SUCCESS
}

pub fn turn_on() {
    let Ok(watcher) = std::env::current_exe() else {
        std::process::exit(1);
    };
    let (key, name) = (wide(RUN_KEY), wide(RUN_NAME));
    let command = wide(format!("\"{}\"", watcher.display()));
    let status = unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            REG_SZ,
            command.as_ptr().cast(),
            (command.len() * 2) as u32,
        )
    };
    if status != ERROR_SUCCESS {
        std::process::exit(1);
    }
    start(&watcher);
}

pub fn turn_off() {
    let (key, name) = (wide(RUN_KEY), wide(RUN_NAME));
    unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr()) };
    stop();
}

// Starts the watcher on its own. No handles are passed down, so whoever ran
// this is not kept waiting for it.
fn start(watcher: &Path) {
    let mut line = wide(format!("\"{}\"", watcher.display()));
    unsafe {
        let mut startup: STARTUPINFOW = std::mem::zeroed();
        startup.cb = size_of::<STARTUPINFOW>() as u32;
        let mut started: PROCESS_INFORMATION = std::mem::zeroed();
        let ok = CreateProcessW(
            null(),
            line.as_mut_ptr(),
            null(),
            null(),
            0,
            DETACHED_PROCESS,
            null(),
            null(),
            &startup,
            &mut started,
        );
        if ok == 0 {
            std::process::exit(1);
        }
        CloseHandle(started.hThread);
        CloseHandle(started.hProcess);
    }
}

fn running() -> bool {
    let name = wide(RUNNING);
    let mutex = unsafe { OpenMutexW(SYNCHRONIZATION_SYNCHRONIZE, 0, name.as_ptr()) };
    if mutex.is_null() {
        return false;
    }
    unsafe { CloseHandle(mutex) };
    true
}

// Returns once the watcher has gone, so an installer can replace its file.
pub fn stop() {
    let name = wide(STOP);
    unsafe {
        let event = OpenEventW(EVENT_MODIFY_STATE, 0, name.as_ptr());
        if event.is_null() {
            return;
        }
        SetEvent(event);
        CloseHandle(event);
    }
    for _ in 0..50 {
        if !running() {
            break;
        }
        sleep(Duration::from_millis(100));
    }
    // The file stays locked for a moment after the mutex is released.
    sleep(Duration::from_millis(200));
}
