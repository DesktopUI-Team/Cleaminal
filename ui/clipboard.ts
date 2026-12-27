import { dlopen, toArrayBuffer } from "bun:ffi";
import type { Pointer } from "bun:ffi";

// The Windows clipboard, used directly so that nothing has to ask the web view.
const unicodeText = 13;
const movable = 0x2;

const user = dlopen("user32.dll", {
    OpenClipboard: { args: ["ptr"], returns: "bool" },
    CloseClipboard: { args: [], returns: "bool" },
    EmptyClipboard: { args: [], returns: "bool" },
    GetClipboardData: { args: ["u32"], returns: "ptr" },
    SetClipboardData: { args: ["u32", "ptr"], returns: "ptr" },
}).symbols;

const kernel = dlopen("kernel32.dll", {
    GetConsoleWindow: { args: [], returns: "ptr" },
    GlobalAlloc: { args: ["u32", "u64"], returns: "ptr" },
    GlobalLock: { args: ["ptr"], returns: "ptr" },
    GlobalUnlock: { args: ["ptr"], returns: "bool" },
    GlobalSize: { args: ["ptr"], returns: "u64" },
}).symbols;

export function readClipboard(): string {
    if (!user.OpenClipboard(kernel.GetConsoleWindow())) {
        return "";
    }
    try {
        const handle = user.GetClipboardData(unicodeText);
        const data = handle && kernel.GlobalLock(handle);
        if (!data) {
            return "";
        }
        const bytes = toArrayBuffer(data as Pointer, 0, Number(kernel.GlobalSize(handle)));
        const text = new TextDecoder("utf-16le").decode(bytes).split("\0")[0]!;
        kernel.GlobalUnlock(handle);
        return text;
    } finally {
        user.CloseClipboard();
    }
}

export function writeClipboard(text: string) {
    const bytes = Buffer.from(`${text.replace(/\r?\n/g, "\r\n")}\0`, "utf16le");
    const handle = kernel.GlobalAlloc(movable, bytes.length);
    const data = handle && kernel.GlobalLock(handle);
    if (!data) {
        return;
    }
    new Uint8Array(toArrayBuffer(data as Pointer, 0, bytes.length)).set(bytes);
    kernel.GlobalUnlock(handle);
    if (!user.OpenClipboard(kernel.GetConsoleWindow())) {
        return;
    }
    user.EmptyClipboard();
    user.SetClipboardData(unicodeText, handle);
    user.CloseClipboard();
}
