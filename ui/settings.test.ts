import { expect, test } from "bun:test";

import { applyTint, defaults, parseSettings, parseTabs } from "@/settings";
import { palettes } from "@/theme";

test("a damaged or missing value falls back to the default", () => {
    expect(parseSettings("not json")).toEqual(defaults);
    const read = parseSettings('{"fontSize": 99, "tint": "plaid", "sameFolder": false, "customTint": "red"}');
    expect(read.fontSize).toBe(24);
    expect(read.tint).toBe("none");
    expect(read.sameFolder).toBe(false);
    expect(read.customTint).toBe(defaults.customTint);
});

test("a tint changes the background and leaves the text alone", () => {
    const tinted = applyTint(palettes.dark, { ...defaults, tint: "custom", customTint: "#ff0000" }, "dark");
    expect(tinted.background).not.toBe(palettes.dark.background);
    expect(tinted.text).toBe(palettes.dark.text);
    expect(applyTint(palettes.dark, defaults, "dark")).toEqual(palettes.dark);
});

test("a damaged list of tabs is ignored", () => {
    expect(parseTabs("{}")).toEqual([]);
    expect(parseTabs('[{"panes": []}, {"panes": [{"shell": 1}]}]')).toEqual([]);
    const good = [{ name: "work", panes: [{ shell: "cmd", directory: "C:/" }] }];
    expect(parseTabs(JSON.stringify(good))).toEqual(good);
});
