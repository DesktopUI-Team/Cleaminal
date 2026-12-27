// Decides which newly opened shells Cleaminal takes the place of.

// The shell to open for a program name. None means it is not one we replace.
pub fn shell_for(program: &str) -> Option<&'static str> {
    match program.to_ascii_lowercase().as_str() {
        "cmd.exe" => Some("cmd"),
        "powershell.exe" => Some("powershell"),
        "pwsh.exe" => Some("pwsh"),
        _ => None,
    }
}

fn arguments(line: &str) -> Vec<String> {
    let mut all = Vec::new();
    let mut current = String::new();
    let (mut quoted, mut started) = (false, false);
    for c in line.chars() {
        match c {
            '"' => {
                quoted = !quoted;
                started = true;
            }
            ' ' | '\t' if !quoted => {
                if started {
                    all.push(std::mem::take(&mut current));
                    started = false;
                }
            }
            _ => {
                current.push(c);
                started = true;
            }
        }
    }
    if started {
        all.push(current);
    }
    all
}

#[derive(Debug, PartialEq)]
pub struct Plain {
    // The folder asked for on the command line, if one was.
    pub folder: Option<String>,
}

// A shell opened to type in. One that was given something to run belongs to
// whoever started it and is left alone.
pub fn plain(line: &str) -> Option<Plain> {
    let mut folder = None;
    let mut rest = arguments(line).into_iter().skip(1);
    while let Some(argument) = rest.next() {
        match argument.to_ascii_lowercase().as_str() {
            "-nologo" | "/nologo" => {}
            // The PowerShell 7 entry in the Start menu passes this.
            "-workingdirectory" | "-wd" => folder = Some(rest.next()?),
            _ => return None,
        }
    }
    Some(Plain { folder })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_over_shells_opened_to_type_in() {
        for line in [
            r#""C:\Windows\system32\cmd.exe" "#,
            r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
            "pwsh.exe -NoLogo",
        ] {
            assert_eq!(plain(line), Some(Plain { folder: None }), "{line}");
        }
        assert_eq!(
            plain(r#""C:\Program Files\PowerShell\7\pwsh.exe" -WorkingDirectory ~"#),
            Some(Plain { folder: Some("~".into()) })
        );
    }

    #[test]
    fn leaves_scripts_and_tools_alone() {
        for line in [
            r#"cmd.exe /c """C:\x y\build.bat""""#,
            "cmd /k vcvars64.bat",
            "powershell -NoProfile -File setup.ps1",
            "pwsh -Command Get-Date",
            "powershell -WorkingDirectory",
        ] {
            assert_eq!(plain(line), None, "{line}");
        }
    }

    #[test]
    fn knows_the_three_shells() {
        assert_eq!(shell_for("CMD.EXE"), Some("cmd"));
        assert_eq!(shell_for("powershell.exe"), Some("powershell"));
        assert_eq!(shell_for("pwsh.exe"), Some("pwsh"));
        assert_eq!(shell_for("bash.exe"), None);
    }
}
