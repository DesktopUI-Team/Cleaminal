import { existsSync } from "node:fs";
import { win32 } from "node:path";

export interface Shell {
    id: string;
    name: string;
    command: string[];
    env?: Record<string, string>;
    // What to type to clear the screen.
    clear: string;
    // Joins pasted lines into one.
    separator: string;
    // Set for bash, which wants forward slashes in paths.
    posix?: boolean;
}

// The shells show a bare ">" after a blank line, green or red for how the last
// command ended. Hidden sequences report that (OSC 133;D) and the directory
// (OSC 9;9), which the header and the status line read.
const powershellPrompt = `function prompt {
    $ok = $?
    $here = Get-Location
    $path = if ($here.Provider.Name -eq 'FileSystem') { $here.ProviderPath } else { $here.Path }
    $esc = [char]27
    $color = if ($ok) { 32 } else { 31 }
    "$esc]133;D;$([int](-not $ok))$([char]7)$esc]9;9;$path$([char]7)\`n$esc[\${color}m>$esc[0m "
}`;
// Command Prompt has no way to say whether a command worked.
const cmdPrompt = "$E]9;9;$P$E\\$_$E[32m$G$E[0m ";

const powershellArgs = ["-NoLogo", "-NoExit", "-Command", powershellPrompt];

// Bash runs this before each prompt. PS1 is set here because start up files set
// their own. The second argument turns the folder into a Windows path.
const bashPrompt = (toWindows: string) =>
    `s=$?; c=32; [ "$s" = 0 ] || c=31; printf '\\033]133;D;%s\\007\\033]9;9;%s\\007' "$s" "$(${toWindows} -w "$PWD")"; PS1="\\n\\[\\e[\${c}m\\]>\\[\\e[0m\\] "`;

function gitBash(): string | undefined {
    const git = Bun.which("git.exe");
    const places = [
        `${process.env.ProgramFiles}\\Git\\bin\\bash.exe`,
        `${process.env.LOCALAPPDATA}\\Programs\\Git\\bin\\bash.exe`,
        ...(git ? [win32.join(git, "..", "..", "bin", "bash.exe")] : []),
    ];
    return places.find((path) => existsSync(path));
}

// The default distribution, listed first. Docker's own ones are not for typing in.
function wslDistribution(): string | undefined {
    if (!Bun.which("wsl.exe")) {
        return undefined;
    }
    const listed = Bun.spawnSync(["wsl.exe", "--list", "--quiet"], { windowsHide: true });
    const names = listed.stdout.toString("utf16le").split(/\r?\n/).map((name) => name.trim());
    return listed.success ? names.find((name) => name && !name.startsWith("docker-")) : undefined;
}

function installedShells(): Shell[] {
    const shells: Shell[] = [];
    if (Bun.which("pwsh.exe")) {
        shells.push({
            id: "pwsh",
            name: "PowerShell 7",
            command: ["pwsh.exe", ...powershellArgs],
            clear: "\x0c",
            separator: "; ",
        });
    }
    shells.push(
        {
            id: "powershell",
            name: "Windows PowerShell 5.1",
            command: ["powershell.exe", ...powershellArgs],
            clear: "\x0c",
            separator: "; ",
        },
        {
            id: "cmd",
            name: "Command Prompt",
            command: [process.env.ComSpec ?? "cmd.exe"],
            env: { PROMPT: cmdPrompt },
            clear: "cls\r",
            separator: " & ",
        },
    );
    const bash = gitBash();
    if (bash) {
        shells.push({
            id: "gitbash",
            name: "Git Bash",
            command: [bash, "--login", "-i"],
            // Without this, a login shell leaves the folder it was started in.
            env: { CHERE_INVOKING: "1", MSYSTEM: "MINGW64", PROMPT_COMMAND: bashPrompt("cygpath") },
            clear: "\x0c",
            separator: "; ",
            posix: true,
        });
    }
    const distribution = wslDistribution();
    if (distribution) {
        shells.push({
            id: "wsl",
            name: `WSL (${distribution})`,
            command: ["wsl.exe", "-d", distribution, "--", "bash", "-i"],
            // WSLENV names the variables that are passed into Linux.
            env: { PROMPT_COMMAND: bashPrompt("wslpath"), WSLENV: "PROMPT_COMMAND" },
            clear: "\x0c",
            separator: "; ",
            posix: true,
        });
    }
    return shells;
}

// The first one is what a plain new tab opens.
export const shells = installedShells();
