import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useState } from "react";

import type { Shell } from "@/shells";
import type { Palette } from "@/theme";

// Small marks of our own to tell the shells apart at a glance.
const marks: Record<string, { text: string; color: string }> = {
    pwsh: { text: "❯_", color: "#2563eb" },
    powershell: { text: "PS", color: "#1e40af" },
    cmd: { text: "C:", color: "#52525b" },
    gitbash: { text: "$_", color: "#c2410c" },
    wsl: { text: "~$", color: "#7c3aed" },
};

interface ShellMenuProps {
    shells: Shell[];
    // What a plain new tab opens.
    usual: string;
    left: number;
    colors: Palette;
    onPick: (shell: Shell) => void;
    onClose: () => void;
}

// The list under the arrow beside "+": a new tab with a shell of your choice.
export function ShellMenu({ shells, usual, left, colors, onPick, onClose }: ShellMenuProps) {
    const screen = useTerminalDimensions();
    const [at, setAt] = useState(Math.max(0, shells.findIndex((shell) => shell.id === usual)));
    const width = Math.min(screen.width, Math.max(...shells.map((shell) => shell.name.length)) + 19);

    useKeyboard((key) => {
        if (key.meta || key.option) {
            return;
        }
        if (key.name === "escape") {
            onClose();
        } else if (key.name === "up" || key.name === "down" || key.name === "tab") {
            const by = key.name === "up" || key.shift ? -1 : 1;
            setAt((at + by + shells.length) % shells.length);
        } else if (key.name === "return" || key.name === "space") {
            onPick(shells[at]!);
        }
        key.preventDefault();
    });

    return (
        <>
            {/* A click anywhere else closes the list. */}
            <box position="absolute" zIndex={9} top={0} left={0} width={screen.width} height={screen.height} onMouseDown={onClose} />
            <box
                position="absolute"
                zIndex={10}
                top={1}
                left={Math.max(0, Math.min(left, screen.width - width))}
                width={width}
                flexDirection="column"
                border
                borderStyle="rounded"
                borderColor={colors.border}
                backgroundColor={colors.panel}
            >
                {shells.map((shell, i) => {
                    const mark = marks[shell.id] ?? { text: ">_", color: "#52525b" };
                    const back = i === at ? colors.selection : colors.panel;
                    return (
                        <box
                            key={shell.id}
                            flexDirection="row"
                            height={1}
                            paddingX={1}
                            backgroundColor={back}
                            onMouseOver={() => setAt(i)}
                            onMouseDown={() => onPick(shell)}
                        >
                            <box width={4} justifyContent="center" flexDirection="row" backgroundColor={mark.color}>
                                <text selectable={false} fg="#ffffff">
                                    {mark.text}
                                </text>
                            </box>
                            <text selectable={false} fg={i === at ? colors.text : colors.muted}>
                                {` ${shell.name}`}
                            </text>
                            <box flexGrow={1} />
                            <text selectable={false} fg={colors.faint}>
                                {shell.id === usual ? "default" : ""}
                            </text>
                        </box>
                    );
                })}
            </box>
        </>
    );
}
