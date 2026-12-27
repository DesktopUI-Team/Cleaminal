import { dlopen } from "bun:ffi";

// A program can be launched with Ctrl+C ignored, and the shells it starts inherit
// that. Turn normal handling back on so Ctrl+C can stop a running command.
// winget puts installed tools here. It may not be on PATH yet right after an install.
export function findWingetTools() {
    const links = `${process.env.LOCALAPPDATA}/Microsoft/WinGet/Links`;
    process.env.PATH = `${process.env.PATH};${links}`;
}

export function allowCtrlC() {
    const kernel = dlopen("kernel32.dll", {
        SetConsoleCtrlHandler: { args: ["ptr", "bool"], returns: "bool" },
    });
    kernel.symbols.SetConsoleCtrlHandler(null, false);
    kernel.close();
}
