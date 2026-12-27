/* @jsxImportSource @opentui/react */
import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";

import { Tabs } from "@/components/ui/tabs";
import { blend } from "@/theme";
import { countWindows, isNewer, parseRelease } from "@/update";

const release = (tag: string, asset: object = {}) => ({
    tag_name: tag,
    assets: [
        {
            name: "Cleaminal_0.2.0_x64-setup.exe",
            browser_download_url:
                "https://github.com/DesktopUI-Team/Cleaminal/releases/download/v0.2.0/Cleaminal_0.2.0_x64-setup.exe",
            digest: `sha256:${"a".repeat(64)}`,
            size: 100,
            ...asset,
        },
    ],
});

test("compares versions by their numbers", () => {
    expect(isNewer("v0.10.0", "0.9.0")).toBe(true);
    expect(isNewer("v1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("v0.9.0", "0.10.0")).toBe(false);
    expect(isNewer("nightly", "0.1.0")).toBe(false);
});

test("takes a newer release with its setup program", () => {
    expect(parseRelease(release("v0.2.0"), "0.1.0")).toMatchObject({ version: "0.2.0", size: 100 });
});

test("ignores releases it cannot trust", () => {
    expect(parseRelease(release("v0.1.0"), "0.1.0")).toBeUndefined();
    expect(parseRelease(release("v0.2.0", { digest: null }), "0.1.0")).toBeUndefined();
    expect(parseRelease(release("v0.2.0", { browser_download_url: "https://example.com/a.exe" }), "0.1.0")).toBeUndefined();
    expect(parseRelease({ message: "Not Found" }, "0.1.0")).toBeUndefined();
});

test("counts the open windows", () => {
    const line = (pid: number) => `"cleaminal.exe","${pid}","Console","1","20,000 K"\r\n`;
    expect(countWindows(line(1))).toBe(1);
    expect(countWindows(line(1) + line(2))).toBe(2);
    expect(countWindows("INFO: No tasks are running which match the specified criteria.\r\n")).toBe(0);
});

test("shows an update button only when there is one", async () => {
    const nothing = () => {};
    const draw = async (update?: string) => {
        const screen = await testRender(
            <Tabs
                tabs={[{ key: "1", label: "Cleaminal", busy: false }]}
                activeTab="1"
                colors={blend(0)}
                onTabChange={nothing}
                onClose={nothing}
                onAdd={nothing}
                onPickShell={nothing}
                onRename={nothing}
                onCommands={nothing}
                onSettings={nothing}
                update={update}
                onUpdate={nothing}
            />,
            { width: 80, height: 2 },
        );
        await screen.renderOnce();
        const frame = screen.captureCharFrame();
        screen.renderer.destroy();
        return frame;
    };
    expect(await draw()).not.toContain("Update");
    const frame = await draw("Update");
    expect(frame).toContain("Update");
    expect(frame).toContain("Settings");
    expect(frame).toContain("Alt+P commands");
});
