use std::ffi::OsString;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};

use crate::release;

pub const PAYLOAD: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/payload.exe"));
const NO_WINDOW: u32 = 0x0800_0000;

// The part of Cleaminal's settings that setup asks about.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    tint: String,
    custom_tint: String,
    strength: String,
    glass: bool,
}

#[derive(Deserialize)]
pub struct Choice {
    look: Look,
    replace: bool,
    nano: bool,
}

// What is on this PC already, to start the questions from.
#[derive(Serialize)]
pub struct Found {
    look: Look,
    replacing: bool,
    nano: bool,
}

pub fn quiet(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut command = Command::new(program);
    command.creation_flags(NO_WINDOW);
    command
}

fn settings_file() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("APPDATA")?).join("Cleaminal").join("settings.json"))
}

fn saved_settings() -> Map<String, Value> {
    settings_file()
        .and_then(|file| fs::read_to_string(file).ok())
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

// Keeps every other setting as it was.
fn save(look: &Look) -> Result<(), String> {
    let file = settings_file().ok_or("there is no APPDATA folder")?;
    let mut settings = saved_settings();
    if let Ok(Value::Object(chosen)) = serde_json::to_value(look) {
        settings.extend(chosen);
    }
    let text = serde_json::to_string_pretty(&settings).map_err(|e| e.to_string())?;
    fs::create_dir_all(file.parent().ok_or("no settings folder")?).map_err(|e| e.to_string())?;
    fs::write(file, text).map_err(|e| e.to_string())
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

// Something the installer noted down about the copy on this PC.
fn noted(name: &str) -> Option<String> {
    let key = wide(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Cleaminal");
    let name = wide(name);
    let mut value = [0u16; 512];
    let mut bytes = std::mem::size_of_val(&value) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            value.as_mut_ptr().cast(),
            &mut bytes,
        )
    };
    if status != 0 {
        return None;
    }
    let length = value.iter().position(|&c| c == 0).unwrap_or(value.len());
    Some(String::from_utf16_lossy(&value[..length]))
}

// Where the installer put Cleaminal, which may not be the usual place.
fn installed() -> Option<PathBuf> {
    Some(PathBuf::from(noted("InstallLocation")?.trim_matches('"')))
}

// Installing over a newer copy would quietly take features away.
fn check_not_older(than_installed: &str) -> Result<(), String> {
    match noted("DisplayVersion") {
        Some(here) if release::is_older(than_installed, &here) => Err(format!(
            "Cleaminal {here} is already installed, which is newer than {than_installed}. Download the latest setup program."
        )),
        _ => Ok(()),
    }
}

fn helper(option: &str) -> bool {
    installed()
        .map(|folder| {
            // Copies up to 0.1.0 have it under its old name.
            let helper = folder.join("cleaminal-startup.exe");
            if helper.exists() { helper } else { folder.join("cleaminal-watch.exe") }
        })
        .is_some_and(|helper| quiet(helper).arg(option).status().is_ok_and(|status| status.success()))
}

pub fn found() -> Found {
    let saved = saved_settings();
    let text = |name: &str, otherwise: &str| {
        saved.get(name).and_then(Value::as_str).unwrap_or(otherwise).to_string()
    };
    Found {
        look: Look {
            tint: text("tint", "none"),
            custom_tint: text("customTint", "#3b82f6"),
            strength: text("strength", "medium"),
            glass: saved.get("glass") == Some(&json!(true)),
        },
        replacing: helper("--status"),
        nano: quiet("where.exe").arg("nano").output().is_ok_and(|found| found.status.success()),
    }
}

pub fn running() -> bool {
    quiet("tasklist.exe")
        .args(["/FI", "IMAGENAME eq cleaminal.exe", "/NH"])
        .output()
        .is_ok_and(|list| String::from_utf8_lossy(&list.stdout).to_ascii_lowercase().contains("cleaminal.exe"))
}

// A newer setup program from GitHub, once it has been downloaded.
static LATEST: Mutex<Option<(String, PathBuf)>> = Mutex::new(None);

fn folder() -> PathBuf {
    std::env::temp_dir().join(format!("cleaminal-setup-{}", std::process::id()))
}

// Returns the version that will be installed when it is newer than the one inside.
pub fn fetch() -> Option<String> {
    let release = release::newer()?;
    let folder = folder();
    fs::create_dir_all(&folder).ok()?;
    let file = release::download(&release, &folder)?;
    *LATEST.lock().ok()? = Some((release.version.clone(), file));
    Some(release.version)
}

// Unpacks the installer into a folder of its own, runs it and tidies up.
fn payload(arguments: &[OsString]) -> Result<i32, String> {
    let folder = folder();
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let installer = folder.join("Cleaminal-installer.exe");
    let result = fs::write(&installer, PAYLOAD)
        .and_then(|()| Command::new(&installer).args(arguments).status())
        .map(|status| status.code().unwrap_or(1))
        .map_err(|e| e.to_string());
    let _ = fs::remove_dir_all(&folder);
    result
}

pub fn hand_over(arguments: &[OsString]) -> i32 {
    // With its own pages showing, the installer asks about an older version itself.
    if arguments.iter().any(|argument| argument == "/S") && check_not_older(&release::bundled()).is_err() {
        return 1;
    }
    payload(arguments).unwrap_or(1)
}

// Returns a note about anything that did not work but did not stop the install.
pub fn install(choice: &Choice) -> Result<Option<String>, String> {
    // The silent installer would close it without asking.
    if running() {
        return Err("Cleaminal is open. Close it, then press Install again.".into());
    }
    let latest = LATEST.lock().ok().and_then(|mut latest| latest.take());
    // The newer setup program installs silently just like the installer inside.
    let latest = latest.filter(|(_, file)| file.exists());
    check_not_older(&latest.as_ref().map_or_else(release::bundled, |(version, _)| version.clone()))?;
    let code = match latest {
        Some((_, file)) => Command::new(file)
            .arg("/S")
            .status()
            .map(|status| status.code().unwrap_or(1))
            .map_err(|e| e.to_string())?,
        None => payload(&["/S".into()])?,
    };
    let _ = fs::remove_dir_all(folder());
    if code != 0 {
        return Err(format!("The installer stopped with code {code}."));
    }

    let mut notes = Vec::new();
    if let Err(error) = save(&choice.look) {
        notes.push(format!("Your theme could not be saved: {error}."));
    }
    let wanted = if choice.replace { "--on" } else { "--off" };
    if !helper(wanted) && choice.replace {
        notes.push("Replacement mode could not be turned on. Try it in Settings.".into());
    }
    if choice.nano {
        let added = quiet("winget")
            .args(["install", "--id", "GNU.Nano", "--exact", "--source", "winget"])
            .args(["--accept-package-agreements", "--accept-source-agreements", "--disable-interactivity"])
            .status()
            .is_ok_and(|status| status.success());
        if !added {
            notes.push("nano could not be installed. Later you can run: winget install GNU.Nano".into());
        }
    }
    Ok((!notes.is_empty()).then(|| notes.join(" ")))
}

// Run by Cleaminal as it closes to update itself.
pub fn update() -> Result<(), String> {
    let closed = (0..40).any(|_| {
        let closed = !running();
        if !closed {
            thread::sleep(Duration::from_millis(500));
        }
        closed
    });
    if !closed {
        return Err("Cleaminal is still open. Close it, then try again.".into());
    }
    let code = payload(&["/S".into(), "/UPDATE".into()])?;
    let _ = fs::remove_dir_all(folder());
    if code != 0 {
        return Err(format!("The installer stopped with code {code}."));
    }
    Ok(())
}

pub fn open() {
    if let Some(folder) = installed() {
        let _ = Command::new(folder.join("cleaminal.exe")).spawn();
    }
}
