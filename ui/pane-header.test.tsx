import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";
import type { ReactNode } from "react";

import { glass } from "@/glass";
import { PaneHeader } from "@/pane-header";
import { palettes } from "@/theme";
import { Welcome } from "@/welcome";

async function frame(node: ReactNode, wait = 400) {
    const ui = await testRender(node, { width: 70, height: 8 });
    await act(async () => {
        await Bun.sleep(wait);
        await ui.renderOnce();
    });
    const text = ui.captureCharFrame();
    act(() => ui.renderer.destroy());
    return text;
}

const header = { elapsed: 0, width: 70, colors: palettes.dark };

test("the header names the command and says how it ended", async () => {
    const running = await frame(<PaneHeader {...header} running="npm test" elapsed={3200} />);
    expect(running).toContain("npm test");
    expect(running).toContain("3.2s");

    const worked = await frame(<PaneHeader {...header} result={{ id: 1, command: "dir", ms: 1500, failed: false }} />);
    expect(worked).toContain("✓ dir");
    expect(worked).toContain("1.5s");

    const broke = await frame(<PaneHeader {...header} result={{ id: 2, command: "nope", ms: 100, failed: true }} />);
    expect(broke).toContain("✗ nope");
    expect(broke).toContain("failed");

    // Command Prompt does not say, so nothing is claimed either way.
    const unknown = await frame(<PaneHeader {...header} result={{ id: 3, command: "ver", ms: 100 }} />);
    expect(unknown).not.toContain("✓");
    expect(unknown).not.toContain("✗");
});

test("the header says nothing until a command runs", async () => {
    expect((await frame(<PaneHeader {...header} />)).trim()).toBe("");
});

test("the welcome types its title and then lists the shell", async () => {
    const text = await frame(<Welcome shell="PowerShell" folder={"C:\\Users\\me"} ready colors={palettes.dark} />, 2000);
    expect(text).toContain("Welcome to Cleaminal");
    expect(text).toContain("PowerShell is ready");
    expect(text).toContain("Folder C:\\Users\\me");
});

test("on glass, welcome lines are left out until they are due", async () => {
    glass.on = true;
    const early = await frame(<Welcome shell="PowerShell" folder="C:" ready colors={palettes.dark} />, 100);
    glass.on = false;
    expect(early).not.toContain("is ready");
});
