// What Cleaminal was asked to open: a folder from "Open in Cleaminal", and from
// replacement mode also the shell that was about to be used.
export interface Asked {
    takeover: boolean;
    shell?: string;
    folder?: string;
}

export type OpenedAs = "Terminal" | "PowerShell" | "Command Prompt";

// In replacement mode tabs and the window go by the name of what was opened.
export function openedAs(shell?: string): OpenedAs {
    return shell === "cmd" ? "Command Prompt" : shell === "powershell" || shell === "pwsh" ? "PowerShell" : "Terminal";
}

// Reads what a window that is already open is sent: a shell and a folder, as
// hexadecimal so that any folder name survives the trip.
export function parseRequest(hex: string): { shell?: string; folder?: string } {
    const [shell, folder] = Buffer.from(hex, "hex").toString("utf8").split("\n");
    return { shell: shell || undefined, folder: folder || undefined };
}

export function parseArguments(args: string[]): Asked {
    const asked: Asked = { takeover: false };
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--takeover") {
            asked.takeover = true;
        } else if (args[i] === "--shell") {
            asked.shell = args[++i];
        } else {
            asked.folder = args[i];
        }
    }
    return asked;
}
