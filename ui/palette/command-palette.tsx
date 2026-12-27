import { TextAttributes } from "@opentui/core";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useEffect, useRef, useState } from "react";

import { mix, useTween } from "@/motion";
import { activeCommand, filterCommands, step, toRows, visibleRows } from "@/palette/model";
import type { Command } from "@/palette/model";
import type { Palette } from "@/theme";

export interface CommandPaletteProps {
    commands: Command[];
    colors: Palette;
    // Called on Esc, and after a command has finished without an error.
    onClose: (ran?: Command) => void;
    status?: "ready" | "loading" | "error";
    loadError?: string;
    onRetry?: () => void;
    // Turned off to fade the palette away, after which onGone is called.
    open?: boolean;
    onGone?: () => void;
}

export function CommandPalette({
    commands,
    colors,
    onClose,
    status = "ready",
    loadError,
    onRetry,
    open = true,
    onGone,
}: CommandPaletteProps) {
    const { width, height } = useTerminalDimensions();
    const [query, setQuery] = useState("");
    const [wantedId, setWantedId] = useState<string>();
    const [runningId, setRunningId] = useState<string>();
    const [failure, setFailure] = useState<string>();
    const running = useRef(false);
    const retrying = useRef(false);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        retrying.current = false;
    }, [status]);

    const [entered, setEntered] = useState(false);
    useEffect(() => setEntered(true), []);
    const shown = useTween(entered && open ? 1 : 0, 150);
    useEffect(() => {
        if (!open && shown === 0) {
            onGone?.();
        }
    }, [open, shown]);

    const matches = filterCommands(commands, query);
    const active = activeCommand(matches, wantedId);

    const roomy = height >= 18;
    const boxWidth = Math.min(64, width - 2);
    // Rows used by everything except the list.
    const chrome = roomy ? 12 : 7;
    const rows = visibleRows(toRows(matches, roomy), active?.id, Math.max(2, height - chrome - 1));

    async function execute(command: Command | undefined) {
        if (!command || command.disabledReason || running.current || status !== "ready") {
            return;
        }
        running.current = true;
        setWantedId(command.id);
        setRunningId(command.id);
        setFailure(undefined);
        try {
            await command.run();
            if (mounted.current) {
                onClose(command);
            }
        } catch (error) {
            if (mounted.current) {
                const reason = error instanceof Error ? error.message : String(error);
                setFailure(`${command.label} failed: ${reason}`);
                setRunningId(undefined);
            }
        } finally {
            running.current = false;
        }
    }

    function search(text: string) {
        setQuery(text);
        setFailure(undefined);
    }

    useKeyboard((key) => {
        if (!open) {
            return;
        }
        if (key.name === "escape" || (key.ctrl && key.name === "c")) {
            if (query && key.name === "escape") {
                search("");
            } else {
                onClose();
            }
        } else if (key.name === "up" || key.name === "down") {
            setWantedId(step(matches, active?.id, key.name === "up" ? -1 : 1));
        } else if (key.name === "return") {
            if (status === "error") {
                if (!retrying.current) {
                    retrying.current = true;
                    onRetry?.();
                }
            } else {
                void execute(active);
            }
        } else if (key.name !== "tab") {
            return;
        }
        key.preventDefault();
    });

    const count = `${matches.length} ${matches.length === 1 ? "match" : "matches"}`;
    const rule = "─".repeat(Math.max(0, boxWidth - 6));

    function message(): string {
        if (failure) {
            return `✗ ${failure}`;
        }
        if (runningId) {
            return `… Running ${active?.label ?? "command"}`;
        }
        if (active?.disabledReason) {
            return `− ${active.disabledReason}`;
        }
        return active?.description ?? "";
    }

    function list() {
        if (status === "loading") {
            return <text fg={colors.muted}>… Loading commands</text>;
        }
        if (status === "error") {
            return <text fg={colors.text}>{`✗ ${loadError ?? "Could not load commands"}`}</text>;
        }
        if (matches.length === 0) {
            return (
                <text fg={colors.muted}>
                    {commands.length === 0 ? "No commands available" : `No commands match "${query}"`}
                </text>
            );
        }
        return rows.map((row, index) => {
            if (row.kind === "gap") {
                return <box key={`gap-${index}`} height={1} />;
            }
            if (row.kind === "group") {
                return (
                    <text key={row.title} fg={colors.faint}>
                        {`  ${row.title}`}
                    </text>
                );
            }
            const { command } = row;
            const isActive = command.id === active?.id;
            const marker = command.disabledReason ? "−" : isActive ? "›" : "·";
            let attributes = isActive ? TextAttributes.BOLD : TextAttributes.NONE;
            if (command.disabledReason) {
                attributes |= TextAttributes.STRIKETHROUGH;
            }
            return (
                <box
                    key={command.id}
                    flexDirection="row"
                    height={1}
                    justifyContent="space-between"
                    backgroundColor={isActive ? colors.selection : colors.panel}
                    onMouseDown={() => void execute(command)}
                    onMouseOver={() => setWantedId(command.id)}
                >
                    <box flexDirection="row">
                        <text fg={isActive ? colors.accent : colors.faint}>{`${marker} `}</text>
                        <text
                            fg={command.disabledReason ? colors.muted : colors.text}
                            attributes={attributes}
                        >
                            {command.label}
                        </text>
                    </box>
                    <text fg={colors.muted}>{command.shortcut ?? ""}</text>
                </box>
            );
        });
    }

    return (
        <>
            {/* Dims the shell behind, and a click on it closes the palette. */}
            <box
                position="absolute"
                zIndex={9}
                top={0}
                left={0}
                width={width}
                height={height}
                backgroundColor={`#000000${Math.round(shown * 110).toString(16).padStart(2, "0")}`}
                onMouseDown={() => open && onClose()}
            />
            <box
                position="absolute"
                zIndex={10}
                top={roomy ? 2 + Math.round((1 - shown) * 2) : 0}
                opacity={0.2 + shown * 0.8}
                left={Math.floor((width - boxWidth) / 2)}
                width={boxWidth}
                flexDirection="column"
                border
                borderStyle="rounded"
                borderColor={mix(colors.panel, colors.border, shown)}
                backgroundColor={colors.panel}
                paddingX={2}
                paddingY={roomy ? 1 : 0}
            >
                <box flexDirection="row" height={1}>
                    <text fg={colors.muted}>/ </text>
                    <input
                        focused={open}
                        flexGrow={1}
                        value={query}
                        placeholder="Search commands"
                        onInput={search}
                        textColor={colors.text}
                        focusedTextColor={colors.text}
                        placeholderColor={colors.faint}
                        backgroundColor={colors.panel}
                        focusedBackgroundColor={colors.panel}
                        cursorColor={colors.text}
                    />
                    {query ? (
                        <box onMouseDown={() => search("")}>
                            <text fg={colors.muted}> ×</text>
                        </box>
                    ) : null}
                </box>
                {status === "ready" ? <text fg={colors.faint}>{count}</text> : null}
                <text fg={colors.border}>{rule}</text>
                <box flexDirection="column">{list()}</box>
                <text fg={colors.border}>{rule}</text>
                <text fg={failure ? colors.text : colors.muted}>{message()}</text>
                {roomy ? <box height={1} /> : null}
                <text fg={colors.muted}>
                    {matches.length > 0 ? (
                        <>
                            <b fg={colors.text}>↑↓</b> navigate{"  "}
                            <b fg={colors.text}>Enter</b> {failure ? "retry" : "select"}
                            {"  "}
                        </>
                ) : null}
                <b fg={colors.text}>Esc</b> {query ? "clear" : "close"}
            </text>
        </box>
        </>
    );
}
