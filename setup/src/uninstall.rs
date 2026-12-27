// The same window without an installer inside is the uninstaller. It asks first,
// then lets the ordinary uninstaller do the removing out of sight.
use std::ffi::OsString;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::install::{quiet, running};

const COPY: &str = "cleaminal-uninstall-";

// Copies left behind by earlier runs. One that is running cannot be removed.
fn tidy() {
    for entry in fs::read_dir(std::env::temp_dir()).into_iter().flatten().flatten() {
        if entry.file_name().to_string_lossy().starts_with(COPY) {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
}

// Runs from a copy in the temporary folder, so that the folder Cleaminal is in
// can be removed.
fn move_out(folder: &Path) -> std::io::Result<()> {
    tidy();
    let temporary = std::env::temp_dir().join(format!("{COPY}{}", std::process::id()));
    fs::create_dir(&temporary)?;
    let copy = temporary.join("cleaminal-uninstall.exe");
    fs::copy(std::env::current_exe()?, &copy)?;
    Command::new(copy).arg("--from").arg(folder).current_dir(&temporary).spawn()?;
    Ok(())
}

// Moves this program to the temporary folder. Returns where it was and is now.
fn step_aside() -> Option<(PathBuf, PathBuf)> {
    tidy();
    let from = std::env::current_exe().ok()?;
    let temporary = std::env::temp_dir().join(format!("{COPY}{}", std::process::id()));
    fs::create_dir(&temporary).ok()?;
    let to = temporary.join("cleaminal-uninstall.exe");
    fs::rename(&from, &to).ok()?;
    Some((from, to))
}

// Returns the folder to remove once running from the copy. Otherwise it has done
// what was asked and returns the exit code.
pub fn start(arguments: &[OsString]) -> Result<PathBuf, i32> {
    if let [flag, folder] = arguments {
        if flag == "--from" {
            return Ok(folder.into());
        }
    }
    let folder = std::env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)).ok_or(1)?;
    let uninstaller = folder.join("uninstall.exe");
    let interactive = arguments.is_empty() && tauri::webview_version().is_ok();
    if interactive {
        return Err(move_out(&folder).map_or(1, |()| 0));
    }

    // Silent removal, or the installer removing an older copy before its own
    // files go in. "_?=" must stay last and unquoted, and means it waits.
    let mut command = Command::new(uninstaller);
    let waits = arguments.iter().any(|argument| argument.to_str().is_some_and(|text| text.starts_with("_?=")));
    // A running program cannot be deleted but can be moved, so this one steps out
    // of the folder that is about to be removed.
    let aside = waits.then(step_aside).flatten();
    for argument in arguments {
        match argument.to_str() {
            Some(text) if text.starts_with("_?=") => command.raw_arg(argument),
            _ => command.arg(argument),
        };
    }
    let code = command.status().map_or(1, |status| status.code().unwrap_or(1));
    // Cancelled or failed, so Cleaminal is still there and needs it.
    if code != 0 {
        if let Some((from, to)) = aside {
            let _ = fs::rename(to, from);
        }
    }
    Err(code)
}

pub fn remove(folder: &Path, settings: bool) -> Result<(), String> {
    // The silent uninstaller would close it without asking.
    if running() {
        return Err("Cleaminal is open. Close it, then press Remove again.".into());
    }
    let uninstaller = folder.join("uninstall.exe");
    let mut command = quiet(&uninstaller);
    command.arg("/S");
    if settings {
        command.arg("/DELETEAPPDATA");
    }
    let mut last = OsString::from("_?=");
    last.push(folder);
    let status = command.raw_arg(last).current_dir(std::env::temp_dir()).status().map_err(|e| e.to_string())?;
    if !status.success() || folder.join("cleaminal.exe").exists() {
        return Err("Cleaminal could not be removed.".into());
    }
    // Run in place, the uninstaller leaves itself and the folder behind.
    let _ = fs::remove_file(uninstaller);
    let _ = fs::remove_dir(folder);
    if settings {
        if let Some(data) = std::env::var_os("APPDATA") {
            let _ = fs::remove_dir_all(PathBuf::from(data).join("Cleaminal"));
        }
    }
    Ok(())
}
