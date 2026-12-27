// A terminal opened while Cleaminal is already there becomes a tab of it instead
// of another window. The new process passes what was asked for down a named pipe
// and leaves once the window says it has it. The pipe carries this user's ID in
// its name and lets nobody else in.
use std::ffi::OsString;
use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Read, Write};
use std::os::windows::ffi::OsStringExt;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::sync::mpsc::{self, Sender};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager};
use windows_sys::Win32::Foundation::{CloseHandle, LocalFree, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::Security::Authorization::{
    ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW, GetSecurityInfo, SDDL_REVISION_1,
    SE_KERNEL_OBJECT,
};
use windows_sys::Win32::Security::{
    GetTokenInformation, TokenUser, OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SECURITY_ATTRIBUTES,
    TOKEN_QUERY, TOKEN_USER,
};
use windows_sys::Win32::Storage::FileSystem::{
    FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX, SECURITY_IDENTIFICATION,
};
use windows_sys::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, PIPE_REJECT_REMOTE_CLIENTS, PIPE_UNLIMITED_INSTANCES,
};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

use crate::shell;

const BUSY: i32 = 231;
const TAKEN: &[u8] = b"taken";

// Set while a request waits for the interface to add its tab.
static WAITING: Mutex<Option<Sender<()>>> = Mutex::new(None);

fn text_of(sid: PSID) -> Option<String> {
    let mut text = std::ptr::null_mut();
    if unsafe { ConvertSidToStringSidW(sid, &mut text) } == 0 {
        return None;
    }
    let length = (0..).take_while(|&at| unsafe { *text.add(at) } != 0).count();
    let owned = OsString::from_wide(unsafe { std::slice::from_raw_parts(text, length) });
    unsafe { LocalFree(text.cast()) };
    owned.into_string().ok()
}

// The security ID of the user running this.
fn user() -> Option<String> {
    let mut token: HANDLE = std::ptr::null_mut();
    if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) } == 0 {
        return None;
    }
    // Room for the structure and the ID it points at, suitably aligned.
    let mut buffer = [0u64; 32];
    let mut length = 0;
    let size = std::mem::size_of_val(&buffer) as u32;
    let read = unsafe { GetTokenInformation(token, TokenUser, buffer.as_mut_ptr().cast(), size, &mut length) };
    unsafe { CloseHandle(token) };
    if read == 0 {
        return None;
    }
    text_of(unsafe { (*buffer.as_ptr().cast::<TOKEN_USER>()).User.Sid })
}

fn name(user: &str) -> String {
    format!(r"\\.\pipe\cleaminal-open-{user}")
}

// Whether the other end of the pipe was made by this user.
fn owned_by(pipe: &File, user: &str) -> bool {
    let mut owner: PSID = std::ptr::null_mut();
    let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    let status = unsafe {
        GetSecurityInfo(
            pipe.as_raw_handle(),
            SE_KERNEL_OBJECT,
            OWNER_SECURITY_INFORMATION,
            &mut owner,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut descriptor,
        )
    };
    if status != 0 {
        return false;
    }
    let same = text_of(owner).is_some_and(|owner| owner == user);
    unsafe { LocalFree(descriptor) };
    same
}

// The shell and folder, each on a line, and a zero to say that is all.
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
    format!("{}\n{}\0", wanted.0, wanted.1)
}

fn send_to(name: &str, user: &str, arguments: &[OsString], patience: Duration) -> bool {
    for _ in 0..20 {
        // The other end may learn who is calling but not act as them.
        match OpenOptions::new().read(true).write(true).security_qos_flags(SECURITY_IDENTIFICATION).open(name) {
            Ok(mut pipe) => {
                if !owned_by(&pipe, user) || pipe.write_all(request(arguments).as_bytes()).is_err() {
                    return false;
                }
                // A window that is hung or closing never answers, and a read
                // cannot time out by itself.
                let (answered, answer) = mpsc::channel();
                thread::spawn(move || {
                    let mut reply = [0; TAKEN.len()];
                    let _ = answered.send(pipe.read_exact(&mut reply).is_ok() && reply == TAKEN);
                });
                return answer.recv_timeout(patience).unwrap_or(false);
            }
            Err(error) if error.raw_os_error() == Some(BUSY) => thread::sleep(Duration::from_millis(50)),
            Err(_) => break,
        }
    }
    false
}

// True when an open window has taken the request.
pub fn hand_over(arguments: &[OsString]) -> bool {
    user().is_some_and(|user| send_to(&name(&user), &user, arguments, Duration::from_secs(4)))
}

// Called when the interface has added the tab it was asked for.
pub fn taken() {
    if let Some(waiting) = WAITING.lock().unwrap().take() {
        let _ = waiting.send(());
    }
}

// `first` claims the name, and fails if anyone already has it.
fn create(name: &str, user: &str, first: bool) -> Option<HANDLE> {
    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let rules = wide(&format!("O:{user}D:P(A;;GA;;;{user})"));
    let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    let made = unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            rules.as_ptr(),
            SDDL_REVISION_1,
            &mut descriptor,
            std::ptr::null_mut(),
        )
    };
    if made == 0 {
        return None;
    }
    let security = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: descriptor,
        bInheritHandle: 0,
    };
    let claim = if first { FILE_FLAG_FIRST_PIPE_INSTANCE } else { 0 };
    let pipe = unsafe {
        CreateNamedPipeW(
            wide(name).as_ptr(),
            PIPE_ACCESS_DUPLEX | claim,
            PIPE_REJECT_REMOTE_CLIENTS,
            PIPE_UNLIMITED_INSTANCES,
            4096,
            4096,
            0,
            &security,
        )
    };
    unsafe { LocalFree(descriptor) };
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

// Answers requests one at a time for as long as `take` can be asked.
fn serve(name: &str, user: &str, take: impl Fn(&str) -> bool) {
    // With more than one window, the others wait here for the first to close.
    let mut pipe = loop {
        match create(name, user, true) {
            Some(pipe) => break pipe,
            None => thread::sleep(Duration::from_secs(2)),
        }
    };
    loop {
        // A client that connected first counts too, so the result does not matter.
        unsafe { ConnectNamedPipe(pipe, std::ptr::null_mut()) };
        let following = create(name, user, false);
        let mut client = unsafe { File::from_raw_handle(pipe) };
        let mut message = Vec::new();
        let read = BufReader::new((&client).take(4096)).read_until(0, &mut message);
        if read.is_ok() && message.pop() == Some(0) {
            if take(&String::from_utf8_lossy(&message)) {
                let _ = client.write_all(TAKEN);
            }
        }
        match following {
            Some(following) => pipe = following,
            None => break,
        }
    }
}

pub fn listen(app: AppHandle) {
    let Some(user) = user() else {
        return;
    };
    thread::spawn(move || {
        serve(&name(&user), &user, |message| {
            let (answer, answered) = mpsc::channel();
            *WAITING.lock().unwrap() = Some(answer);
            let hex: String = message.bytes().map(|byte| format!("{byte:02x}")).collect();
            let typed = format!("\x1b_7777;open;{hex}\x1b\\");
            let added = shell::send(&app.state::<shell::Shell>(), typed.as_bytes())
                && answered.recv_timeout(Duration::from_secs(2)).is_ok();
            if added {
                raise(&app);
            }
            added
        })
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn start(test: &str, take: bool) -> (String, String) {
        let user = user().unwrap();
        let pipe = format!("{}-{test}-{}", name(&user), std::process::id());
        let (name, owner) = (pipe.clone(), user.clone());
        thread::spawn(move || serve(&name, &owner, move |message| take && message == "cmd\nC:\\."));
        thread::sleep(Duration::from_millis(200));
        (pipe, user)
    }

    fn asked() -> Vec<OsString> {
        ["--takeover", "--shell", "cmd", "C:\\."].map(OsString::from).to_vec()
    }

    #[test]
    fn hands_a_request_to_an_open_window() {
        let (pipe, user) = start("taken", true);
        assert!(send_to(&pipe, &user, &asked(), Duration::from_secs(2)));
        assert!(send_to(&pipe, &user, &asked(), Duration::from_secs(2)));
    }

    #[test]
    fn gives_up_when_the_window_does_not_take_it() {
        let (pipe, user) = start("refused", false);
        assert!(!send_to(&pipe, &user, &asked(), Duration::from_millis(500)));
    }

    #[test]
    fn will_not_talk_to_a_pipe_owned_by_someone_else() {
        let (pipe, _) = start("owner", true);
        assert!(!send_to(&pipe, "S-1-5-18", &asked(), Duration::from_secs(2)));
    }

    #[test]
    fn finds_nothing_when_no_window_is_listening() {
        assert!(!send_to(r"\\.\pipe\cleaminal-nobody", "S-1-5-18", &asked(), Duration::from_secs(1)));
    }
}
