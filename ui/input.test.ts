import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { complete } from "@/complete";
import { highlight } from "@/highlight";

const kinds = (line: string, slash = false) =>
    highlight(line, slash).map((token) => `${line.slice(token.start, token.end)}:${token.kind}`);

test("colours commands, parameters, strings and variables", () => {
    expect(kinds('cd downloads')).toEqual(["cd:command", "downloads:argument"]);
    expect(kinds('git commit -m "x y" | more 2')).toEqual([
        "git:command", "commit:argument", "-m:parameter", '"x y":string', "|:operator", "more:command", "2:number",
    ]);
    expect(kinds("$a = 1")).toEqual(["$a:variable", "=:operator", "1:number"]);
    expect(kinds("dir /b", true)).toEqual(["dir:command", "/b:parameter"]);
});

test("completes commands and folders", () => {
    const root = mkdtempSync(join(tmpdir(), "cleaminal-"));
    mkdirSync(join(root, "Downloads"));
    mkdirSync(join(root, "My Docs"));
    writeFileSync(join(root, "down.txt"), "");
    try {
        expect(complete("cd dow", root, [])).toEqual(["cd Downloads\\"]);
        expect(complete("type dow", root, []).sort()).toEqual(["type Downloads\\", "type down.txt"].sort());
        expect(complete("cd my", root, [])).toEqual(['cd "My Docs\\"']);
        expect(complete("echo a; Get-Ch", root, ["Get-ChildItem", "git"])).toEqual(["echo a; Get-ChildItem"]);
        expect(complete("", root, ["git"])).toEqual([]);
    } finally {
        rmSync(root, { recursive: true });
    }
});
