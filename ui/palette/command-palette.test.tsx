import { afterEach, expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";

import { CommandPalette } from "@/palette/command-palette";
import type { CommandPaletteProps } from "@/palette/command-palette";
import type { Command } from "@/palette/model";
import { palettes } from "@/theme";

let ui: Awaited<ReturnType<typeof testRender>>;
let ran: string[] = [];
let closed = 0;

afterEach(() => {
    act(() => ui.renderer.destroy());
    ran = [];
    closed = 0;
});

function command(id: string, label: string, extra: Partial<Command> = {}): Command {
    return { id, label, group: "WORKSPACE", description: "", run: () => void ran.push(id), ...extra };
}

const sample = [
    command("new", "New tab", { shortcut: "Alt+T" }),
    command("next", "Next tab", { disabledReason: "Only one tab is open" }),
    command("quit", "Quit", { group: "PREFERENCES" }),
];

async function open(props: Partial<CommandPaletteProps> = {}, width = 80, height = 24) {
    ui = await testRender(
        <CommandPalette
            commands={sample}
            colors={palettes.dark}
            onClose={() => closed++}
            {...props}
        />,
        { width, height },
    );
    await settle();
}

async function settle() {
    await act(async () => {
        await Bun.sleep(60);
        await ui.renderOnce();
    });
}

async function press(action: () => unknown) {
    await act(async () => {
        await action();
    });
    await settle();
}

const frame = () => ui.captureCharFrame();
const enter = () => press(() => ui.mockInput.pressEnter());
const escape = () => press(() => ui.mockInput.pressEscape());
const down = () => press(() => ui.mockInput.pressArrow("down"));
const up = () => press(() => ui.mockInput.pressArrow("up"));
const type = (text: string) => press(() => ui.mockInput.typeText(text));

test("shows groups and count without running anything", async () => {
    await open();
    expect(frame()).toContain("3 matches");
    expect(frame()).toContain("WORKSPACE");
    expect(frame()).toContain("PREFERENCES");
    expect(frame()).toContain("› New tab");
    expect(ran).toEqual([]);
});

test("arrows wrap at both ends", async () => {
    await open();
    await up();
    expect(frame()).toContain("› Quit");
    await down();
    expect(frame()).toContain("› New tab");
});

test("fuzzy search ignores case and Enter runs once", async () => {
    await open();
    await type("QT");
    expect(frame()).toContain("1 match");
    await enter();
    expect(ran).toEqual(["quit"]);
    expect(closed).toBe(1);
});

test("Esc clears the query before closing", async () => {
    await open();
    await type("new");
    await escape();
    expect(frame()).toContain("3 matches");
    expect(closed).toBe(0);
    await escape();
    expect(closed).toBe(1);
});

test("Enter does nothing without a match", async () => {
    await open();
    await type("zzz");
    expect(frame()).toContain('No commands match "zzz"');
    await enter();
    expect(ran).toEqual([]);
});

test("an empty registry is not reported as a failed search", async () => {
    await open({ commands: [] });
    expect(frame()).toContain("No commands available");
});

test("a disabled command shows why and cannot run", async () => {
    await open();
    await down();
    expect(frame()).toContain("Only one tab is open");
    await enter();
    expect(ran).toEqual([]);
});

test("a pending command cannot be started twice", async () => {
    let calls = 0;
    let finish = () => {};
    const slow = command("slow", "Slow", {
        run: () => {
            calls++;
            return new Promise<void>((resolve) => (finish = resolve));
        },
    });
    await open({ commands: [slow] });
    await enter();
    await enter();
    expect(calls).toBe(1);
    expect(frame()).toContain("Running Slow");
    await press(() => finish());
    expect(closed).toBe(1);
});

test("a failed command stays open and can be retried", async () => {
    let calls = 0;
    const broken = command("broken", "Broken", {
        run: () => {
            if (++calls === 1) {
                throw new Error("no shell");
            }
        },
    });
    await open({ commands: [broken] });
    await enter();
    expect(frame()).toContain("Broken failed: no shell");
    expect(closed).toBe(0);
    await enter();
    expect(closed).toBe(1);
});

test("nothing runs while loading, and a load error retries once", async () => {
    await open({ status: "loading" });
    await enter();
    expect(ran).toEqual([]);
    act(() => ui.renderer.destroy());

    let retries = 0;
    await open({ status: "error", onRetry: () => retries++ });
    await enter();
    await enter();
    expect(retries).toBe(1);
});

test("the active row stays in view on a short narrow screen", async () => {
    const many = Array.from({ length: 30 }, (_, i) => command(`c${i}`, `Command ${i}`));
    await open({ commands: many }, 40, 12);
    await up();
    expect(frame()).toContain("› Command 29");
    expect(frame()).toContain("Esc");
});
