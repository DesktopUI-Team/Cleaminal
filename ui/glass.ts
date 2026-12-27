import { RGBA } from "@opentui/core";
import type { OptimizedBuffer } from "@opentui/core";

// Glassmorphism: the window blurs what is behind it, so the interface must leave
// its background unpainted.
export const glass = { on: false };

// The shade behind a dialog. On glass it is left out, or it would paint over the blur.
export const scrim = (shown: number) =>
    glass.on ? "transparent" : `#000000${Math.round(shown * 110).toString(16).padStart(2, "0")}`;

// Run over every finished frame: cells in the background color become see-through.
export function seeThrough(background: string) {
    const painted = RGBA.fromHex(background).buffer;
    const clear = RGBA.fromInts(0, 0, 0, 0).buffer;
    return (frame: OptimizedBuffer) => {
        frame.withBuffers(({ bg }) => {
            for (let at = 0; at < bg.length; at += 4) {
                if (bg[at] === painted[0] && bg[at + 1] === painted[1]) {
                    bg.set(clear, at);
                }
            }
        });
    };
}
