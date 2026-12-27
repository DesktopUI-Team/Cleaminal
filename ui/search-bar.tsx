import type { EmbeddedTerminalRenderable } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { useEffect, useRef, useState } from "react";

import { mix, useAppear } from "@/motion";
import { allLines, clearHighlight, findMatches, scrollToEnd, showMatch } from "@/scrollback";
import type { Match } from "@/scrollback";
import type { Palette } from "@/theme";

interface SearchBarProps {
    view: EmbeddedTerminalRenderable;
    colors: Palette;
    width: number;
    onClose: () => void;
}

export function SearchBar({ view, colors, width, onClose }: SearchBarProps) {
    const shown = useAppear(140);
    const [words, setWords] = useState("");
    const [found, setFound] = useState<{ matches: Match[]; at: number }>({ matches: [], at: 0 });
    // Read once when the search opens, so typing stays quick.
    const lines = useRef<string[]>(null);

    useEffect(
        () => () => {
            clearHighlight(view);
            scrollToEnd(view);
        },
        [],
    );

    function search(text: string) {
        setWords(text);
        lines.current ??= allLines(view);
        const matches = findMatches(lines.current, text, view.width);
        setFound({ matches, at: 0 });
        if (matches[0]) {
            showMatch(view, matches[0]);
        } else {
            clearHighlight(view);
        }
    }

    function step(by: number) {
        const count = found.matches.length;
        if (count) {
            const at = (found.at + by + count) % count;
            setFound({ ...found, at });
            showMatch(view, found.matches[at]!);
        }
    }

    useKeyboard((key) => {
        if (key.name === "escape" || (key.ctrl && key.name === "f")) {
            onClose();
        } else if (key.name === "up" || (key.name === "return" && !key.shift)) {
            step(1);
        } else if (key.name === "down" || (key.name === "return" && key.shift)) {
            step(-1);
        } else {
            return;
        }
        key.preventDefault();
    });

    const count = found.matches.length ? `${found.at + 1} of ${found.matches.length}` : words ? "none" : "";

    return (
        <box
            position="absolute"
            zIndex={6}
            top={shown < 0.5 ? 0 : 1}
            right={2}
            width={width}
            flexDirection="row"
            border
            borderStyle="rounded"
            borderColor={mix(colors.panel, colors.border, shown)}
            backgroundColor={colors.panel}
            paddingX={1}
        >
            <input
                focused
                flexGrow={1}
                placeholder="Find in output"
                onInput={search}
                textColor={colors.text}
                focusedTextColor={colors.text}
                placeholderColor={colors.faint}
                backgroundColor={colors.panel}
                focusedBackgroundColor={colors.panel}
                cursorColor={colors.text}
                cursorStyle={{ style: "line", blinking: false }}
            />
            <text selectable={false} fg={colors.faint}>
                {` ${count} `}
            </text>
            <box onMouseDown={() => step(1)}>
                <text selectable={false} fg={colors.muted}>
                    ↑
                </text>
            </box>
            <box paddingLeft={1} onMouseDown={() => step(-1)}>
                <text selectable={false} fg={colors.muted}>
                    ↓
                </text>
            </box>
            <box paddingLeft={1} onMouseDown={onClose}>
                <text selectable={false} fg={colors.muted}>
                    ×
                </text>
            </box>
        </box>
    );
}
