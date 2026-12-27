import { expect, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";

import { seeThrough } from "@/glass";

test("only the background color is made see-through", async () => {
    const ui = await testRender(
        <box width="100%" height="100%" flexDirection="column" backgroundColor="#090909">
            <text>plain</text>
            <text bg="#262626">chip</text>
        </box>,
        { width: 20, height: 4 },
    );
    ui.renderer.addPostProcessFn(seeThrough("#090909"));
    await act(async () => {
        ui.renderer.requestRender();
        await ui.renderOnce();
    });
    const spans = ui.captureSpans().lines.flatMap((line) => line.spans);
    const alpha = (text: string) => spans.find((span) => span.text.includes(text))!.bg.toInts()[3];
    expect(alpha("plain")).toBe(0);
    expect(alpha("chip")).toBe(255);
    act(() => ui.renderer.destroy());
});
