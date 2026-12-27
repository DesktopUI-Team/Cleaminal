import { readdirSync } from "node:fs";

import type { Shell } from "@/shells";

const cmdBuiltins = [
    "call", "cd", "chdir", "cls", "color", "copy", "date", "del", "dir", "echo", "erase", "exit",
    "for", "if", "md", "mkdir", "mklink", "move", "path", "pause", "popd", "prompt", "pushd", "rd",
    "ren", "rename", "rmdir", "set", "start", "time", "title", "type", "ver", "vol",
];

function programsOnPath(): string[] {
    const names: string[] = [];
    for (const folder of (process.env.PATH ?? "").split(";")) {
        try {
            for (const file of readdirSync(folder)) {
                const program = /^(.+)\.(exe|cmd|bat|com)$/i.exec(file);
                if (program) {
                    names.push(program[1]!);
                }
            }
        } catch {
            // PATH often names folders that no longer exist.
        }
    }
    return names;
}

async function powershellCommands(program: string): Promise<string[]> {
    const query = "(Get-Command -CommandType Cmdlet,Function,Alias).Name";
    const child = Bun.spawn([program, "-NoProfile", "-NonInteractive", "-Command", query], {
        stdin: "ignore",
        stderr: "ignore",
        windowsHide: true,
    });
    const output = await new Response(child.stdout).text();
    return output.split(/\r?\n/).filter((name) => /^[\w-]+$/.test(name));
}

const loaded = new Map<string, string[]>();

// The command names a shell knows. PowerShell's own arrive a moment after the first call.
export function commandNames(shell: Shell): string[] {
    let names = loaded.get(shell.id);
    if (names) {
        return names;
    }
    const list = [...new Set(shell.id === "cmd" ? [...cmdBuiltins, ...programsOnPath()] : programsOnPath())].sort();
    loaded.set(shell.id, list);
    if (shell.id !== "cmd") {
        void powershellCommands(shell.command[0]!).then((own) => {
            const all = [...new Set([...own, ...list])];
            list.length = 0;
            list.push(...all);
        });
    }
    return list;
}
