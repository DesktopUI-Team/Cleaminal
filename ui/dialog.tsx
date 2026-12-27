import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import type { ReactNode } from "react";
import { useState } from "react";

import { mix, useAppear } from "@/motion";
import type { Palette } from "@/theme";

interface DialogProps {
    title: string;
    width: number;
    colors: Palette;
    onClose: () => void;
    children: ReactNode;
}

// A panel that drops into the middle of the window over a dimmed shell.
export function Dialog({ title, width, colors, onClose, children }: DialogProps) {
    const screen = useTerminalDimensions();
    const shown = useAppear(150);
    const boxWidth = Math.min(width, screen.width - 2);

    return (
        <>
            <box
                position="absolute"
                zIndex={9}
                top={0}
                left={0}
                width={screen.width}
                height={screen.height}
                backgroundColor={`#000000${Math.round(shown * 110).toString(16).padStart(2, "0")}`}
                onMouseDown={onClose}
            />
            <box
                position="absolute"
                zIndex={10}
                top={screen.height >= 20 ? 2 + Math.round((1 - shown) * 2) : 0}
                left={Math.floor((screen.width - boxWidth) / 2)}
                width={boxWidth}
                opacity={0.2 + shown * 0.8}
                flexDirection="column"
                border
                borderStyle="rounded"
                borderColor={mix(colors.panel, colors.border, shown)}
                backgroundColor={colors.panel}
                paddingX={2}
                title={` ${title} `}
                titleColor={colors.text}
            >
                {children}
            </box>
        </>
    );
}

interface AskTextProps {
    title: string;
    placeholder: string;
    value: string;
    colors: Palette;
    onSave: (text: string) => void;
    onCancel: () => void;
}

export function AskText({ title, placeholder, value, colors, onSave, onCancel }: AskTextProps) {
    const [text, setText] = useState(value);

    useKeyboard((key) => {
        if (key.name === "escape") {
            onCancel();
        } else if (key.name === "return") {
            onSave(text.trim());
        } else {
            return;
        }
        key.preventDefault();
    });

    return (
        <Dialog title={title} width={48} colors={colors} onClose={onCancel}>
            <box height={1} />
            <input
                focused
                value={text}
                placeholder={placeholder}
                maxLength={30}
                onInput={setText}
                textColor={colors.text}
                focusedTextColor={colors.text}
                placeholderColor={colors.faint}
                backgroundColor={colors.selection}
                focusedBackgroundColor={colors.selection}
                cursorColor={colors.text}
                cursorStyle={{ style: "line", blinking: false }}
            />
            <box height={1} />
            <text selectable={false} fg={colors.faint}>
                Enter to save, Esc to cancel
            </text>
        </Dialog>
    );
}

interface ConfirmProps {
    title: string;
    message: string;
    action: string;
    colors: Palette;
    onConfirm: () => void;
    onCancel: () => void;
}

export function Confirm({ title, message, action, colors, onConfirm, onCancel }: ConfirmProps) {
    // Keeping things running is what a stray Enter should do.
    const [yes, setYes] = useState(false);

    useKeyboard((key) => {
        if (key.name === "escape" || key.name === "n") {
            onCancel();
        } else if (key.name === "y") {
            onConfirm();
        } else if (key.name === "left" || key.name === "right" || key.name === "tab") {
            setYes(!yes);
        } else if (key.name === "return") {
            (yes ? onConfirm : onCancel)();
        } else {
            return;
        }
        key.preventDefault();
    });

    const button = (label: string, active: boolean, press: () => void) => (
        <box marginRight={2} paddingX={2} backgroundColor={active ? colors.accent : colors.selection} onMouseDown={press}>
            <text selectable={false} fg={active ? colors.background : colors.text}>
                {label}
            </text>
        </box>
    );

    return (
        <Dialog title={title} width={52} colors={colors} onClose={onCancel}>
            <box height={1} />
            <text selectable={false} fg={colors.muted}>
                {message}
            </text>
            <box height={1} />
            <box flexDirection="row" height={1}>
                {button("Cancel", !yes, onCancel)}
                {button(action, yes, onConfirm)}
            </box>
            <box height={1} />
        </Dialog>
    );
}
