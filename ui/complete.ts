import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { win32 } from "node:path";

// Every whole line that Tab could turn `line` into.
export function complete(line: string, directory: string, commands: string[], slash = "\\"): string[] {
    const token = /("[^"]*|'[^']*|[^\s"'|;&]*)$/.exec(line)![0];
    const before = line.slice(0, line.length - token.length);
    const typed = token.replace(/^["']/, "");

    const isCommand = before.trim() === "" || /[|;&]\s*$/.test(before);
    if (isCommand && !/[\\/]/.test(typed)) {
        if (!typed) {
            return [];
        }
        const start = typed.toLowerCase();
        return commands.filter((name) => name.toLowerCase().startsWith(start)).map((name) => before + name);
    }

    const [, folder = "", name = ""] = /^(.*[\\/])?(.*)$/.exec(typed)!;
    const foldersOnly = /^\s*(cd|chdir|pushd|sl)\s/i.test(line);
    try {
        const from = win32.resolve(directory, folder.replace(/^~(?=[\\/])/, homedir()) || ".");
        return readdirSync(from, { withFileTypes: true })
            .filter((entry) => entry.name.toLowerCase().startsWith(name.toLowerCase()))
            .filter((entry) => !foldersOnly || entry.isDirectory())
            .map((entry) => {
                const path = folder + entry.name + (entry.isDirectory() ? slash : "");
                return before + (/\s/.test(path) ? `"${path}"` : path);
            });
    } catch {
        // Not a folder that can be listed, such as a registry location.
        return [];
    }
}
