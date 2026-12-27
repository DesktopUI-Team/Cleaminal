import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act, useState } from "react";

import { defaults } from "@/settings";
import type { Settings } from "@/settings";
import { SettingsPanel } from "@/settings-panel";
import { palettes } from "@/theme";

test("clicking the same arrow again keeps stepping the same way", async () => {
    const seen: string[] = [];
    function Panel() {
        const [settings, setSettings] = useState<Settings>(defaults);
        return (
            <SettingsPanel
                settings={settings}
                shells={[{ id: "a", name: "PowerShell", command: [], clear: "", separator: "" }]}
                colors={palettes.dark}
                onChange={(changes) => {
                    seen.push(changes.tint!);
                    setSettings({ ...settings, ...changes });
                }}
                onClose={() => {}}
            />
        );
    }
    const ui = await testRender(<Panel />, { width: 80, height: 24 });
    const settle = () =>
        act(async () => {
            await Bun.sleep(250);
            await ui.renderOnce();
        });
    await settle();

    const lines = ui.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes("Color tint"));
    const x = lines[y]!.indexOf("‹");
    for (let i = 0; i < 4; i++) {
        await act(() => ui.mockMouse.click(x, y));
        await settle();
    }
    expect(seen).toEqual(["custom", "amber", "rose", "purple"]);
    act(() => ui.renderer.destroy());
});

test("replacement mode is shown only when it can be changed", async () => {
    const chosen: boolean[] = [];
    const ui = await testRender(
        <SettingsPanel
            settings={defaults}
            shells={[{ id: "a", name: "PowerShell", command: [], clear: "", separator: "" }]}
            colors={palettes.dark}
            replacing={false}
            onReplace={(on) => chosen.push(on)}
            onChange={() => {}}
            onClose={() => {}}
        />,
        { width: 80, height: 24 },
    );
    const settle = () =>
        act(async () => {
            await Bun.sleep(250);
            await ui.renderOnce();
        });
    await settle();

    const lines = ui.captureCharFrame().split("\n");
    const y = lines.findIndex((line) => line.includes("Replacement mode"));
    expect(lines[y]).toContain("Off");
    await act(() => ui.mockMouse.click(lines[y]!.indexOf("›"), y));
    await settle();
    expect(chosen).toEqual([true]);
    act(() => ui.renderer.destroy());
});
