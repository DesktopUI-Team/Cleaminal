/* @jsxImportSource @opentui/react */
import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";

import { ShellMenu } from "@/shell-menu";
import type { Shell } from "@/shells";
import { blend } from "@/theme";

const shell = (id: string, name: string): Shell => ({ id, name, command: [], clear: "", separator: "" });

test("lists the shells with their marks and picks with the keyboard", async () => {
    const picked: string[] = [];
    const screen = await testRender(
        <ShellMenu
            shells={[shell("powershell", "Windows PowerShell 5.1"), shell("cmd", "Command Prompt")]}
            usual="powershell"
            left={20}
            colors={blend(0)}
            onPick={(chosen) => picked.push(chosen.id)}
            onClose={() => {}}
        />,
        { width: 80, height: 12 },
    );
    await screen.renderOnce();
    const frame = screen.captureCharFrame();
    expect(frame).toContain("PS");
    expect(frame).toContain("Windows PowerShell 5.1");
    expect(frame).toContain("default");
    expect(frame).toContain("C:");
    screen.mockInput.pressArrow("down");
    await screen.renderOnce();
    screen.mockInput.pressEnter();
    await screen.renderOnce();
    expect(picked).toEqual(["cmd"]);
    screen.renderer.destroy();
});
