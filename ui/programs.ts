// Programs that need every key. Most of them never say they are full screen,
// nano on Windows among them, so they are recognised by name.
const fullScreenPrograms = [
    "nano", "vim", "vi", "nvim", "micro", "edit", "less", "more", "ssh", "wsl", "claude", "codex",
];

// What is typed at one of these prompts is hidden and never kept.
const secretPrompt = /(\b(password|passphrase|passcode|pin|token|secret|api[ _-]?key)|verification code|one[- ]time code)\b[^:]*:\s*$/i;

export const asksForSecret = (line: string) => secretPrompt.test(line);

export function opensFullScreen(line: string): boolean {
    // Drop the prompt and PowerShell's call operator, then look at the first word.
    const command = line.replace(/^\s*>?\s*(?:&\s*)?/, "");
    const first = /^(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(command);
    const path = first?.[1] ?? first?.[2] ?? first?.[3] ?? "";
    const name = path.split(/[\\/]/).pop()!.replace(/\.(exe|cmd|bat)$/i, "");
    return fullScreenPrograms.includes(name.toLowerCase());
}
