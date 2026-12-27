import { expect, test } from "bun:test";

import { openedAs, parseArguments, parseRequest } from "@/arguments";

test("reads a folder on its own", () => {
    expect(parseArguments(["C:\\work\\."])).toEqual({ takeover: false, folder: "C:\\work\\." });
});

test("reads what replacement mode passes", () => {
    expect(parseArguments(["--takeover", "--shell", "cmd", "C:\\."])).toEqual({
        takeover: true,
        shell: "cmd",
        folder: "C:\\.",
    });
});

test("reads nothing from nothing", () => {
    expect(parseArguments([])).toEqual({ takeover: false });
});

test("reads a request for a new tab", () => {
    const hex = Buffer.from("powershell\nC:\\Üser files\\.").toString("hex");
    expect(parseRequest(hex)).toEqual({ shell: "powershell", folder: "C:\\Üser files\\." });
    expect(parseRequest(Buffer.from("\n").toString("hex"))).toEqual({ shell: undefined, folder: undefined });
});

test("names a tab after what was opened", () => {
    expect(openedAs("pwsh")).toBe("PowerShell");
    expect(openedAs("cmd")).toBe("Command Prompt");
    expect(openedAs(undefined)).toBe("Terminal");
});
