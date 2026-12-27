import { useKeyboard } from "@opentui/react";
import { useState } from "react";

import { Dialog } from "@/dialog";
import { clampFont, isColor, strengths, tints } from "@/settings";
import type { Settings } from "@/settings";
import type { Shell } from "@/shells";
import type { Palette } from "@/theme";

interface SettingsPanelProps {
    settings: Settings;
    shells: Shell[];
    colors: Palette;
    onChange: (changes: Partial<Settings>) => void;
    // Left out when this copy cannot replace other terminals.
    replacing?: boolean;
    onReplace?: (on: boolean) => void;
    onClose: () => void;
}

interface Row {
    label: string;
    value: string;
    swatch?: string;
    change: (by: number) => void;
}

const cycle = <T,>(list: readonly T[], current: number, by: number) =>
    list[(current + by + list.length) % list.length]!;

const customRow = "Custom color";
const replaceRow = "Replacement mode";
// Room for the longest value, the name of a shell.
const valueWidth = 24;

export function SettingsPanel({ settings, shells, colors, replacing, onReplace, onChange, onClose }: SettingsPanelProps) {
    const [at, setAt] = useState(0);
    // The custom color as it is being typed, which may not be complete yet.
    const [hex, setHex] = useState(settings.customTint.slice(1));

    const toggle = (label: string, name: "sameFolder" | "warnOnClose" | "copyOnSelect" | "rightClickPaste" | "restoreTabs"): Row => ({
        label,
        value: settings[name] ? "On" : "Off",
        change: () => onChange({ [name]: !settings[name] }),
    });

    const tintAt = tints.findIndex((tint) => tint.id === settings.tint);
    const strengthAt = strengths.findIndex((strength) => strength.id === settings.strength);
    const shellAt = Math.max(0, shells.findIndex((shell) => shell.id === settings.shell));
    const custom: Row[] = settings.tint === "custom" ? [{ label: customRow, value: `#${hex}`, change: () => {} }] : [];

    const tinting: Row[] = [
        {
            label: "Color tint",
            value: tints[tintAt]!.name,
            swatch: settings.tint === "custom" ? settings.customTint : tints[tintAt]!.color,
            change: (by) => onChange({ tint: cycle(tints, tintAt, by).id }),
        },
        ...custom,
        {
            label: "Tint strength",
            value: strengths[strengthAt]!.name,
            change: (by) => onChange({ strength: cycle(strengths, strengthAt, by).id }),
        },
    ];

    const rows: Row[] = [
        {
            label: "Default shell",
            value: shells[shellAt]!.name,
            change: (by) => onChange({ shell: cycle(shells, shellAt, by).id }),
        },
        {
            label: "Appearance",
            value: settings.appearance === "dark" ? "Dark" : "Light",
            change: () => onChange({ appearance: settings.appearance === "dark" ? "light" : "dark" }),
        },
        {
            label: "Glassmorphism",
            value: settings.glass ? "On" : "Off",
            change: () => onChange({ glass: !settings.glass }),
        },
        // Glass takes its color from whatever is behind the window.
        ...(settings.glass ? [] : tinting),
        {
            label: "Text size",
            value: String(settings.fontSize),
            change: (by) => onChange({ fontSize: clampFont(settings.fontSize + by) }),
        },
        {
            label: "Command box",
            value: settings.boxOnTop ? "Top" : "Bottom",
            change: () => onChange({ boxOnTop: !settings.boxOnTop }),
        },
        toggle("New tab in same folder", "sameFolder"),
        toggle("Warn before closing", "warnOnClose"),
        toggle("Copy on select", "copyOnSelect"),
        toggle("Right click pastes", "rightClickPaste"),
        toggle("Reopen last tabs", "restoreTabs"),
        ...(replacing === undefined
            ? []
            : [{ label: replaceRow, value: replacing ? "On" : "Off", change: () => onReplace?.(!replacing) }]),
    ];

    const active = rows[Math.min(at, rows.length - 1)]!;
    const typingColor = active.label === customRow;

    function typeHex(next: string) {
        setHex(next);
        if (isColor(`#${next}`)) {
            onChange({ customTint: `#${next}` });
        }
    }

    useKeyboard((key) => {
        if (key.meta || key.option) {
            return;
        }
        if (key.name === "escape") {
            onClose();
        } else if (key.name === "up" || key.name === "down" || key.name === "tab") {
            const by = key.name === "up" || key.shift ? -1 : 1;
            setAt((at + by + rows.length) % rows.length);
        } else if (key.name === "left") {
            active.change(-1);
        } else if (key.name === "right" || key.name === "return" || key.name === "space") {
            active.change(1);
        } else if (typingColor && key.name === "backspace") {
            typeHex(hex.slice(0, -1));
        } else if (typingColor && /^[0-9a-f]$/i.test(key.sequence)) {
            // Typing over a full value starts a new one.
            typeHex((hex.length === 6 ? "" : hex) + key.sequence.toLowerCase());
        }
        key.preventDefault();
    });

    return (
        <Dialog title="Settings" width={60} colors={colors} onClose={onClose}>
            {rows.map((row, i) => {
                const selected = row === active;
                const back = selected ? colors.selection : colors.panel;
                const typed = row.label === customRow;
                return (
                    <box
                        key={row.label}
                        flexDirection="row"
                        height={1}
                        paddingX={1}
                        backgroundColor={back}
                        onMouseOver={() => setAt(i)}
                        onMouseDown={() => row.change(1)}
                    >
                        <text selectable={false} fg={selected ? colors.text : colors.muted}>
                            {row.label}
                        </text>
                        <box flexGrow={1} />
                        {row.swatch ? (
                            <text selectable={false} fg={row.swatch}>
                                {"██ "}
                            </text>
                        ) : null}
                        <box
                            onMouseDown={(event) => {
                                event.stopPropagation();
                                row.change(-1);
                            }}
                        >
                            <text selectable={false} fg={selected ? colors.accent : back}>
                                {typed ? "  " : "‹ "}
                            </text>
                        </box>
                        {/* A fixed width keeps the arrows still, so they can be clicked again. */}
                        <box width={valueWidth} flexDirection="row" justifyContent="center">
                            <text selectable={false} fg={selected ? colors.text : colors.muted}>
                                {row.value}
                            </text>
                        </box>
                        <text selectable={false} fg={selected ? colors.accent : back}>
                            {typed ? "_ " : " ›"}
                        </text>
                    </box>
                );
            })}
            <box height={1} />
            {active.label === replaceRow ? (
                <text selectable={false} fg={colors.muted}>
                    Opens in place of Terminal, cmd and PowerShell
                </text>
            ) : null}
            <text selectable={false} fg={colors.faint}>
                {typingColor ? "Type six hex digits. Esc closes" : "↑↓ choose  ←→ change  Esc close"}
            </text>
        </Dialog>
    );
}
