// Finds a newer release on GitHub than the one carried inside this program, and
// downloads it. curl.exe comes with Windows.
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;
use windows_sys::Win32::Security::Cryptography::{BCryptHash, BCRYPT_SHA256_ALG_HANDLE};

use crate::install::quiet;

const LATEST: &str = "https://api.github.com/repos/DesktopUI-Team/Cleaminal/releases/latest";
const DOWNLOADS: &str = "https://github.com/DesktopUI-Team/Cleaminal/releases/download/";
const APP: &str = include_str!("../../src-tauri/tauri.conf.json");

pub struct Release {
    pub version: String,
    url: String,
    sha256: String,
}

fn numbers(version: &str) -> Option<[u32; 3]> {
    let mut parts = version.strip_prefix('v').unwrap_or(version).split('.').map(|part| part.parse().ok());
    let numbers = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(numbers)
}

pub fn is_older(version: &str, than: &str) -> bool {
    matches!((numbers(version), numbers(than)), (Some(version), Some(than)) if version < than)
}

// The version of the installer carried inside this program.
pub fn bundled() -> String {
    let app: Value = serde_json::from_str(APP).unwrap_or_default();
    app["version"].as_str().unwrap_or_default().into()
}

fn parse(release: &Value, current: &str) -> Option<Release> {
    let tag = release["tag_name"].as_str()?;
    if numbers(tag)? <= numbers(current)? {
        return None;
    }
    release["assets"].as_array()?.iter().find_map(|asset| {
        let name = asset["name"].as_str()?;
        let url = asset["browser_download_url"].as_str()?;
        let sha256 = asset["digest"].as_str()?.strip_prefix("sha256:")?;
        (name.starts_with("Cleaminal_") && name.ends_with("_x64-setup.exe") && url.starts_with(DOWNLOADS)).then(|| {
            Release {
                version: tag.trim_start_matches('v').into(),
                url: url.into(),
                sha256: sha256.into(),
            }
        })
    })
}

fn curl() -> Command {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    let mut command = quiet(PathBuf::from(windows).join(r"System32\curl.exe"));
    command.args(["--fail", "--silent", "--location", "--proto", "=https", "--user-agent", "Cleaminal"]);
    command
}

// None when offline, when nothing is released, or when this is already the latest.
pub fn newer() -> Option<Release> {
    let answer = curl().args(["--max-time", "10", LATEST]).output().ok()?;
    parse(&serde_json::from_slice(&answer.stdout).ok()?, &bundled())
}

fn sha256(data: &[u8]) -> Option<String> {
    let mut hash = [0u8; 32];
    let length = u32::try_from(data.len()).ok()?;
    let status = unsafe {
        BCryptHash(BCRYPT_SHA256_ALG_HANDLE, std::ptr::null(), 0, data.as_ptr(), length, hash.as_mut_ptr(), 32)
    };
    (status == 0).then(|| hash.iter().map(|byte| format!("{byte:02x}")).collect())
}

// The setup program of the release, kept only if its checksum is right.
pub fn download(release: &Release, folder: &Path) -> Option<PathBuf> {
    let file = folder.join("Cleaminal-latest-setup.exe");
    let status = curl().args(["--max-time", "900", "--output"]).arg(&file).arg(&release.url).status().ok()?;
    let right = status.success() && sha256(&fs::read(&file).ok()?)? == release.sha256;
    if !right {
        let _ = fs::remove_file(&file);
    }
    right.then_some(file)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn release(tag: &str, url: &str) -> Value {
        json!({ "tag_name": tag, "assets": [{
            "name": "Cleaminal_0.2.0_x64-setup.exe",
            "browser_download_url": url,
            "digest": "sha256:abc",
        }] })
    }

    #[test]
    fn takes_only_a_newer_release_from_this_repository() {
        let url = format!("{DOWNLOADS}v0.2.0/Cleaminal_0.2.0_x64-setup.exe");
        assert_eq!(parse(&release("v0.2.0", &url), "0.1.0").unwrap().version, "0.2.0");
        assert!(parse(&release("v0.1.0", &url), "0.1.0").is_none());
        assert!(parse(&release("v0.9.0", &url), "0.10.0").is_none());
        assert!(parse(&release("v0.2.0", "https://example.com/a.exe"), "0.1.0").is_none());
    }

    #[test]
    fn knows_an_older_version() {
        assert!(is_older("0.2.0", "0.10.0"));
        assert!(!is_older("0.2.0", "0.2.0"));
        assert!(!is_older("0.3.0", "0.2.0"));
        assert!(!is_older("0.2.0", "unknown"));
    }

    #[test]
    fn hashes_with_windows() {
        assert_eq!(sha256(b"abc").unwrap(), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
