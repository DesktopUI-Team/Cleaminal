import { expect, test } from "bun:test";

import { parseArguments } from "@/arguments";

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
