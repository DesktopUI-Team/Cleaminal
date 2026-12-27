import { expect, test } from "bun:test";
import { EmbeddedTerminalRenderable } from "@opentui/core";
import { createTestRenderer } from "@opentui/core/testing";

import { allLines, findMatches, showMatch } from "@/scrollback";

test("search finds a line that has scrolled away and brings it back", async () => {
    const { renderer, renderOnce } = await createTestRenderer({ width: 20, height: 5 });
    const view = new EmbeddedTerminalRenderable(renderer, { width: 20, height: 5, maxScrollback: 1_000_000 });
    renderer.root.add(view);
    await renderOnce();
    view.write("first needle here\r\na long line that wraps around more than once, needle\r\n");
    for (let i = 0; i < 30; i++) {
        view.write(`line ${i}\r\n`);
    }
    await renderOnce();

    const matches = findMatches(allLines(view), "NEEDLE", 20);
    expect(matches.length).toBe(2);

    showMatch(view, matches[1]!);
    await renderOnce();
    expect(view.screen().text).toContain("first needle here");
    expect(view.getSelectedText()).toBe("needle");

    showMatch(view, matches[0]!);
    await renderOnce();
    expect(view.getSelectedText()).toBe("needle");
    renderer.destroy();
});
