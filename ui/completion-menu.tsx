import { mix, useAppear } from "@/motion";
import type { Palette } from "@/theme";

interface CompletionMenuProps {
    names: string[];
    at: number;
    colors: Palette;
    onPick: (index: number) => void;
}

const ROWS = 8;

// The choices Tab found, floating just above the input.
export function CompletionMenu({ names, at, colors, onPick }: CompletionMenuProps) {
    const shown = useAppear(140);
    const first = Math.min(Math.max(0, at - ROWS + 1), Math.max(0, names.length - ROWS));
    const visible = names.slice(first, first + ROWS);
    const width = Math.min(48, Math.max(24, ...visible.map((name) => name.length + 4)));
    const fade = (color: string) => mix(colors.panel, color, shown);

    return (
        <box
            position="absolute"
            zIndex={5}
            left={2}
            // Rises one row into place above the input and status line.
            bottom={shown < 0.5 ? 3 : 4}
            width={width}
            flexDirection="column"
            border
            borderStyle="rounded"
            borderColor={fade(colors.border)}
            backgroundColor={colors.panel}
            bottomTitle={names.length > ROWS ? ` ${at + 1} of ${names.length} ` : undefined}
            bottomTitleAlignment="right"
        >
            {visible.map((name, i) => {
                const active = first + i === at;
                return (
                    <box
                        key={name}
                        height={1}
                        paddingX={1}
                        backgroundColor={active ? colors.selection : colors.panel}
                        onMouseDown={() => onPick(first + i)}
                    >
                        <text selectable={false} fg={fade(active ? colors.accent : colors.muted)}>
                            {name.length > width - 4 ? `${name.slice(0, width - 5)}…` : name}
                        </text>
                    </box>
                );
            })}
        </box>
    );
}
