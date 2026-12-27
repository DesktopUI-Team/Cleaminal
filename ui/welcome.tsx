import { useAnimationTick } from "@opentui/react";
import { useState } from "react";

import { glass } from "@/glass";
import { mix } from "@/motion";
import { spinner } from "@/pane-header";
import type { Palette } from "@/theme";

interface WelcomeProps {
    shell: string;
    folder: string;
    // Set once the shell has shown its first prompt.
    ready: boolean;
    colors: Palette;
}

const title = "Welcome to Cleaminal";
const typing = 35;
const gap = 160;
const fade = 220;
const finished = title.length * typing + gap * 3 + fade;

// Shown in a new shell until its first command: a typed title, then lines that fade in.
export function Welcome({ shell, folder, ready, colors }: WelcomeProps) {
    const [time, setTime] = useState(0);
    useAnimationTick(time < finished || !ready ? 30 : undefined, (delta) => setTime((now) => now + delta));

    const lines = [
        ready
            ? { mark: "✓", color: colors.success, text: `${shell} is ready` }
            : { mark: spinner[Math.floor(time / 80) % spinner.length]!, color: colors.accent, text: `Starting ${shell}` },
        { mark: "✓", color: colors.success, text: `Folder ${folder}` },
        { mark: "ℹ", color: colors.info, text: "Alt+P for commands, Alt+S for settings" },
    ];

    return (
        // Covers the shell's first empty prompt, so there is only one place that asks for input.
        <box
            position="absolute"
            left={0}
            top={0}
            width="100%"
            height="100%"
            paddingX={2}
            paddingTop={1}
            flexDirection="column"
            backgroundColor={colors.background}
        >
            <box flexDirection="row" height={1}>
                <text selectable={false} fg={colors.text}>{title.slice(0, Math.floor(time / typing))}</text>
            </box>
            {lines.map((line, i) => {
                const start = title.length * typing + gap * (i + 1);
                // On glass a half faded color reads as black text, so a line just appears.
                const shown = glass.on ? Number(time >= start) : Math.max(0, Math.min(1, (time - start) / fade));
                return (
                    <box key={i} flexDirection="row" height={1}>
                        <text selectable={false} fg={mix(colors.background, line.color, shown)}>{shown ? `${line.mark} ` : ""}</text>
                        <text selectable={false} fg={mix(colors.background, colors.muted, shown)}>{shown ? line.text : ""}</text>
                    </box>
                );
            })}
        </box>
    );
}
