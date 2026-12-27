// Sleeps until Windows says a terminal window appeared.
use std::cell::RefCell;
use std::collections::HashSet;
use std::path::PathBuf;
use std::process::Command;
use std::ptr::{null, null_mut};

use windows_sys::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, HWND, WAIT_OBJECT_0};
use windows_sys::Win32::System::Threading::{CreateEventW, CreateMutexW, INFINITE};
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_SHIFT};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, GetClassNameW, GetWindowThreadProcessId, MsgWaitForMultipleObjects,
    PeekMessageW, TranslateMessage, EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND, MSG, OBJID_WINDOW,
    PM_REMOVE, QS_ALLINPUT, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS,
};

use crate::launch::{plain, shell_for};
use crate::process::{self, Entry, Process};
use crate::setup::{wide, RUNNING, STOP};

// A shell older than this was not opened just now.
const NEW_FOR_SECONDS: u64 = 8;

thread_local! {
    // Shells already looked at.
    static SEEN: RefCell<HashSet<u32>> = RefCell::new(HashSet::new());
}

pub fn run() {
    let (running, stop) = (wide(RUNNING), wide(STOP));
    unsafe {
        let mutex = CreateMutexW(null(), 0, running.as_ptr());
        if mutex.is_null() || GetLastError() == ERROR_ALREADY_EXISTS {
            return;
        }
        let stopped = CreateEventW(null(), 1, 0, stop.as_ptr());
        if stopped.is_null() {
            return;
        }
        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        for event in [EVENT_SYSTEM_FOREGROUND, EVENT_OBJECT_SHOW] {
            if SetWinEventHook(event, event, null_mut(), Some(on_event), 0, 0, flags).is_null() {
                return;
            }
        }
        loop {
            let woke = MsgWaitForMultipleObjects(1, &stopped, 0, INFINITE, QS_ALLINPUT);
            if woke == WAIT_OBJECT_0 {
                return;
            }
            let mut message: MSG = std::mem::zeroed();
            while PeekMessageW(&mut message, null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    }
}

unsafe extern "system" fn on_event(
    _hook: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    if object != OBJID_WINDOW || window.is_null() {
        return;
    }
    let mut class = [0u16; 64];
    let length = unsafe { GetClassNameW(window, class.as_mut_ptr(), class.len() as i32) };
    let terminal = match String::from_utf16_lossy(&class[..length.max(0) as usize]).as_str() {
        "ConsoleWindowClass" => false,
        "CASCADIA_HOSTING_WINDOW_CLASS" => true,
        _ => return,
    };
    // Holding Shift while opening one gets the real thing.
    if unsafe { GetAsyncKeyState(i32::from(VK_SHIFT)) } < 0 {
        return;
    }
    let mut owner = 0;
    unsafe { GetWindowThreadProcessId(window, &mut owner) };
    // Only a window that just appeared can be Terminal itself being opened. A
    // window coming to the front may only have gained a tab.
    let opened_terminal = (terminal && event == EVENT_OBJECT_SHOW).then_some(owner);
    replace(opened_terminal);
}

// Shells opened by hand are started by Explorer, or by Terminal when it is
// Terminal that was opened. Ones started by editors, scripts and tools are not.
fn replace(opened_terminal: Option<u32>) {
    let processes = process::all();
    let parent_is_explorer = |entry: &Entry| {
        processes
            .iter()
            .any(|other| other.id == entry.parent && other.name.eq_ignore_ascii_case("explorer.exe"))
    };
    for entry in &processes {
        let Some(shell) = shell_for(&entry.name) else {
            continue;
        };
        let by_explorer = parent_is_explorer(entry);
        if !by_explorer && opened_terminal != Some(entry.parent) {
            continue;
        }
        if SEEN.with_borrow(|seen| seen.contains(&entry.id)) {
            continue;
        }
        let Some(process) = Process::open(entry.id) else {
            continue;
        };
        if process.age_in_seconds().is_none_or(|age| age > NEW_FOR_SECONDS) {
            continue;
        }
        let Some((line, started_in)) = process.started_with() else {
            continue;
        };
        SEEN.with_borrow_mut(|seen| seen.insert(entry.id));
        let Some(wanted) = plain(&line) else {
            continue;
        };
        let folder = match wanted.folder.as_deref() {
            Some("~") => std::env::var("USERPROFILE").unwrap_or(started_in),
            Some(folder) => folder.to_string(),
            None => started_in,
        };
        // Terminal opens Cleaminal with its usual shell.
        let shell = by_explorer.then_some(shell);
        // The original is only closed once Cleaminal is on its way.
        if open_cleaminal(shell, &folder) {
            process.close();
        }
    }
}

fn open_cleaminal(shell: Option<&str>, folder: &str) -> bool {
    let Ok(watcher) = std::env::current_exe() else {
        return false;
    };
    let app: PathBuf = watcher.with_file_name("cleaminal.exe");
    let mut command = Command::new(app);
    command.arg("--takeover");
    if let Some(shell) = shell {
        command.args(["--shell", shell]);
    }
    // The dot keeps a drive root such as C:\ from swallowing the closing quote.
    command.arg(format!("{}\\.", folder.trim_end_matches('\\')));
    command.spawn().is_ok()
}
