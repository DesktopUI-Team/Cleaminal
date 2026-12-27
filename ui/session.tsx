import { decodePasteBytes, EmbeddedTerminalRenderable, SyntaxStyle } from "@opentui/core";
import type { InputRenderable, PasteEvent } from "@opentui/core";
import {
    extend,
    useAnimationTick,
    useKeyboard,
    usePaste,
    useRenderer,
} from "@opentui/react";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { commandNames } from "@/command-names";
import { complete } from "@/complete";
import { writeClipboard } from "@/clipboard";
import { CompletionMenu } from "@/completion-menu";
import { highlight } from "@/highlight";
import { FadeText, mix, useTween } from "@/motion";
import { PaneHeader, seconds } from "@/pane-header";
import type { Result } from "@/pane-header";
import { asksForSecret, opensFullScreen } from "@/programs";
import { SearchBar } from "@/search-bar";
import type { Shell } from "@/shells";
import type { Palette } from "@/theme";
import { Welcome } from "@/welcome";

extend({ "embedded-terminal": EmbeddedTerminalRenderable });

declare module "@opentui/react" {
    interface OpenTUIComponents {
        "embedded-terminal": typeof EmbeddedTerminalRenderable;
    }
}

interface SessionProps {
    shell: Shell;
    // Set for the pane in use, in the tab on screen.
    current: boolean;
    visible: boolean;
    // Columns this pane gets.
    width: number;
    // Set when it shares its tab, to draw a line between the two.
    divided: boolean;
    onFocus: () => void;
    focused: boolean;
    colors: Palette;
    // Puts the command box above the output.
    boxOnTop: boolean;
    // Filled with the ways to reach this shell from outside it.
    input: RefObject<ShellInput | null>;
    // The folder a new shell starts in.
    startIn: string;
    onExit: () => void;
    // What the tab shows for this shell.
    onStatus: (status: ShellStatus) => void;
}

export interface ShellInput {
    type: (text: string) => void;
    paste: (text: string) => void;
}

export interface ShellStatus {
    folder: string;
    directory: string;
    busy: boolean;
}

// Switches a program sends to enter and leave a full screen view.
const fullScreenSwitch = /\x1b\[\?(?:1049|1047|47)([hl])/g;
// The shell's current directory, sent by its prompt.
const directoryReport = /\x1b\]9;9;([^\x07\x1b]*)(?:\x07|\x1b\\)/g;

// Whether the last command worked, sent by the prompt just before the directory.
const statusReport = /\x1b\]133;D;(\d+)(?:\x07|\x1b\\)/g;

// Keys a running program may be waiting for, sent on while the box is empty.
const passThrough: Record<string, string> = {
    up: "\x1b[A",
    down: "\x1b[B",
    right: "\x1b[C",
    left: "\x1b[D",
};

export function Session(props: SessionProps) {
    const { shell, current, visible, width, divided, focused, colors, boxOnTop, input, startIn, onFocus, onExit, onStatus } = props;
    const renderer = useRenderer();
    const view = useRef<EmbeddedTerminalRenderable>(null);
    const box = useRef<InputRenderable>(null);
    const send = useRef<(text: string) => void>(() => {});
    const history = useRef<string[]>([]);
    const recalled = useRef(0);
    // The choices from the last Tab, and what had been typed before it.
    const [completion, setCompletion] = useState({ options: [] as string[], at: 0, typed: "", start: 0 });
    // When the running command was started, what it was and how it ended.
    const startedAt = useRef<number>(undefined);
    const sent = useRef("");
    const status = useRef<number>(undefined);
    const results = useRef(0);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<Result>();
    // For the welcome lines: the first prompt has shown, and a command has been run.
    const [ready, setReady] = useState(false);
    const [used, setUsed] = useState(false);
    const [rows, setRows] = useState(24);
    // The row of a prompt with nothing after it, which is kept covered.
    const [idle, setIdle] = useState<number>();
    const [now, setNow] = useState(0);
    // True from sending a line until the shell shows its prompt again.
    const busy = useRef(false);
    const hidden = useRef("");
    // The first size arrives before the shell has started, so it is kept here.
    const size = useRef({ cols: 80, rows: 24 });
    const resize = useRef<(cols: number, rows: number) => void>(() => {});
    const [command, setCommand] = useState("");
    // Set by a program's own switch, or by starting a known editor.
    const [switched, setSwitched] = useState(false);
    const [editing, setEditing] = useState(false);
    const fullScreen = switched || editing;
    const [secret, setSecret] = useState(false);
    const [hiddenLength, setHiddenLength] = useState(0);
    const [directory, setDirectory] = useState(startIn);
    const [searching, setSearching] = useState(false);

    function hide(text: string) {
        hidden.current = text;
        setHiddenLength(text.length);
    }

    function endSecret() {
        hide("");
        setSecret(false);
    }

    useEffect(() => {
        const screen = view.current!;
        const decoder = new TextDecoder();
        let tail = "";
        const child = Bun.spawn(shell.command, {
            cwd: startIn,
            env: { ...process.env, ...shell.env },
            terminal: {
                ...size.current,
                data: (_, bytes) => {
                    screen.write(bytes);

                    // A sequence can be split between two chunks, so keep the end of the last one.
                    const text = tail + decoder.decode(bytes, { stream: true });
                    for (const found of text.matchAll(fullScreenSwitch)) {
                        setSwitched(found[1] === "h");
                    }
                    for (const found of text.matchAll(statusReport)) {
                        status.current = Number(found[1]);
                    }
                    for (const found of text.matchAll(directoryReport)) {
                        setDirectory(found[1]!);
                        setReady(true);
                        busy.current = false;
                        if (startedAt.current !== undefined && sent.current) {
                            results.current += 1;
                            setResult({
                                id: results.current,
                                command: sent.current,
                                ms: Date.now() - startedAt.current,
                                failed: status.current === undefined ? undefined : status.current !== 0,
                            });
                        }
                        startedAt.current = undefined;
                        status.current = undefined;
                        setRunning(false);
                        setEditing(false);
                        endSecret();
                    }
                    // A report kept here would be read again and close an editor just started.
                    tail = text.replace(statusReport, "").replace(directoryReport, "").slice(-600);
                },
            },
        });
        const pty = child.terminal!;

        screen.onData = (bytes) => pty.write(bytes);
        resize.current = (cols, rows) => pty.resize(cols, rows);
        send.current = (text) => pty.write(text);
        // The screen text is only up to date once it has been drawn.
        screen.onScreenChange = () => {
            const { lines, cursor } = screen.screen();
            // Stays on until Enter: masked input changes the line after one key.
            if (asksForSecret(lines[cursor.y] ?? "")) {
                setSecret(true);
            }
            setIdle(!busy.current && lines[cursor.y]?.trim() === ">" ? cursor.y : undefined);
        };
        void child.exited.then(onExit);
        commandNames(shell);

        return () => {
            screen.onData = undefined;
            screen.onScreenChange = undefined;
            resize.current = () => {};
            send.current = () => {};
            child.kill();
            pty.close();
        };
    }, []);

    useEffect(() => {
        view.current!.setDefaultColors({
            defaultBackground: colors.background,
            defaultForeground: colors.text,
        });
    }, [colors]);

    const style = useRef<SyntaxStyle>(null);

    useEffect(() => {
        const next = SyntaxStyle.create(renderer.nativeScene);
        for (const [kind, color] of Object.entries(colors.syntax)) {
            next.registerStyle(kind, { fg: color, italic: kind === "argument" });
        }
        style.current = next;
        return () => next.destroy();
    }, [colors]);

    useEffect(() => {
        const field = box.current;
        if (!field || !style.current) {
            return;
        }
        field.syntaxStyle = style.current;
        field.clearAllHighlights();
        for (const token of highlight(command, shell.id === "cmd")) {
            const styleId = style.current.getStyleId(token.kind)!;
            field.addHighlightByCharRange({ start: token.start, end: token.end, styleId });
        }
    }, [command, colors, secret, fullScreen, boxOnTop]);

    // Keys only reach the shell's screen while a full screen program owns it.
    useEffect(() => {
        if (current) {
            input.current = { type: (text) => send.current(text), paste };
        }
        // It takes focus on a click by itself, so that is switched off the rest of the time.
        view.current!.focusable = fullScreen;
        if (focused && fullScreen) {
            view.current!.focus();
        } else {
            view.current!.blur();
        }
        if (focused && !fullScreen && !searching) {
            box.current?.focus();
        } else {
            box.current?.blur();
        }
    }, [current, focused, fullScreen, secret, searching, command, boxOnTop]);

    function paste(clipboard: string) {
        const text = clipboard.replace(/[\r\n]+$/, "");
        if (fullScreen) {
            send.current(text.replace(/\r?\n/g, "\r"));
        } else if (secret) {
            hide(hidden.current + text);
        } else {
            // Several lines become one, so nothing runs before Enter is pressed.
            box.current!.insertText(text.split(/[\r\n]+/).join(shell.separator));
        }
    }

    const folder = directory.split("\\").filter(Boolean).at(-1) ?? directory;
    // Columns left inside the dividing line.
    const inside = divided ? width - 1 : width;

    useEffect(() => onStatus({ folder, directory, busy: running }), [directory, running]);

    useAnimationTick(running && visible && !fullScreen ? 12 : undefined, () => setNow(Date.now()));

    const elapsed = startedAt.current === undefined ? 0 : Math.max(0, now - startedAt.current);

    const menuOpen = completion.options.length > 1 && completion.options[completion.at] === command;
    // The latest earlier line that starts the same way, offered after the cursor.
    const suggestion =
        command && !secret && !menuOpen
            ? history.current.findLast((line) => line !== command && line.startsWith(command))
            : undefined;

    function run() {
        // Nothing typed at an empty prompt: sending it would only leave a bare ">" behind.
        if (!command && idle !== undefined) {
            return;
        }
        // A line typed while something runs is an answer to it, not a new command.
        if (!busy.current) {
            setEditing(opensFullScreen(command));
            sent.current = command;
            status.current = undefined;
            startedAt.current = Date.now();
            setNow(startedAt.current);
            setRunning(true);
            if (command) {
                setUsed(true);
            }
            if (command && history.current.at(-1) !== command) {
                history.current.push(command);
            }
        }
        busy.current = true;
        send.current(`${command}\r`);
        recalled.current = 0;
        setCommand("");
    }

    function recall(by: 1 | -1) {
        const past = history.current;
        recalled.current = Math.max(0, Math.min(past.length, recalled.current + by));
        setCommand(recalled.current ? past[past.length - recalled.current]! : "");
    }

    function choose(at: number) {
        const count = completion.options.length;
        const next = (at + count) % count;
        setCompletion({ ...completion, at: next });
        setCommand(completion.options[next]!);
    }

    function startCompletion() {
        const options = complete(command, directory, commandNames(shell), shell.posix ? "/" : "\\");
        if (options.length === 0) {
            return;
        }
        // Everything before the word being completed is the same in every choice.
        const start = /("[^"]*|'[^']*|[^\s"'|;&]*)$/.exec(command)!.index;
        setCompletion({ options, at: 0, typed: command, start });
        setCommand(options[0]!);
    }

    function closeMenu() {
        setCompletion({ options: [], at: 0, typed: "", start: 0 });
    }

    useKeyboard((key) => {
        if (!focused || fullScreen || searching || key.meta || key.option) {
            return;
        }
        const selected = renderer.getSelection()?.getSelectedText();
        if (key.ctrl && key.name === "c" && selected) {
            writeClipboard(selected);
            renderer.clearSelection();
            key.preventDefault();
            return;
        }
        if (key.ctrl && key.name === "f") {
            renderer.clearSelection();
            setSearching(true);
            key.preventDefault();
            return;
        }
        if (secret) {
            if (key.name === "return") {
                send.current(`${hidden.current}\r`);
                endSecret();
            } else if (key.ctrl && key.name === "c") {
                send.current("\x03");
                endSecret();
            } else if (key.name === "escape") {
                hide("");
            } else if (key.name === "backspace") {
                hide(hidden.current.slice(0, -1));
            } else if (!key.ctrl && [...key.sequence].length === 1 && key.sequence >= " ") {
                hide(hidden.current + key.sequence);
            }
            key.preventDefault();
            return;
        }

        const waiting = busy.current && !command;
        const atEnd = box.current?.cursorOffset === command.length;
        if (menuOpen && (key.name === "tab" || key.name === "up" || key.name === "down")) {
            const back = key.name === "up" || (key.name === "tab" && key.shift);
            choose(completion.at + (back ? -1 : 1));
        } else if (menuOpen && key.name === "return") {
            closeMenu();
        } else if (menuOpen && key.name === "escape") {
            setCommand(completion.typed);
            closeMenu();
        } else if (suggestion && atEnd && (key.name === "right" || key.name === "end")) {
            setCommand(suggestion);
        } else if (key.ctrl && key.name === "l" && !busy.current) {
            send.current(shell.clear);
        } else if (key.name === "return") {
            run();
        } else if (waiting && passThrough[key.name]) {
            send.current(passThrough[key.name]!);
        } else if (key.name === "up" || key.name === "down") {
            recall(key.name === "up" ? 1 : -1);
        } else if (key.name === "tab") {
            startCompletion();
        } else if (key.ctrl && key.name === "c") {
            if (command) {
                setCommand("");
            } else if (idle === undefined) {
                send.current("\x03");
            }
        } else if (waiting && key.ctrl && (key.name === "d" || key.name === "z")) {
            send.current(key.name === "d" ? "\x04" : "\x1a");
        } else if (key.name === "escape") {
            setCommand("");
        } else {
            return;
        }
        key.preventDefault();
    });

    usePaste((event: PasteEvent) => {
        if (!focused || fullScreen || searching) {
            return;
        }
        const text = decodePasteBytes(event.bytes).replace(/[\r\n]+$/, "");
        if (secret) {
            event.preventDefault();
            hide(hidden.current + text);
        } else if (/[\r\n]/.test(text)) {
            // Several lines become one, so nothing runs before Enter is pressed.
            event.preventDefault();
            box.current!.insertText(text.split(/[\r\n]+/).join(shell.separator));
        }
    });

    const hint = menuOpen
        ? "↑↓ choose  Enter accept  Esc undo"
        : suggestion
          ? "→ accept suggestion"
          : running && elapsed > 250
            ? `running ${seconds(elapsed)}  Ctrl+C to stop`
            : "Tab complete  ↑ history  Ctrl+F find";

    // A long path loses its start, so the folder you are in stays readable.
    const room = Math.max(10, inside - 4);
    const path = directory.length > room ? `…${directory.slice(1 - room)}` : directory;
    const leaf = path.slice(path.lastIndexOf("\\", path.length - 2) + 1);
    const showHint = inside - path.length - shell.name.length > hint.length + 12;

    // The lines around the input light up once there is something in it.
    const lit = useTween(command || secret ? 1 : 0, 200);
    const suggestionRoom = inside - 4 - Bun.stringWidth(command);

    const panels = (
        <>
            {searching && focused && !fullScreen ? (
                <SearchBar view={view.current!} width={Math.min(44, inside - 4)} colors={colors} onClose={() => setSearching(false)} />
            ) : null}
            {menuOpen && !fullScreen ? (
                <CompletionMenu
                    names={completion.options.map((option) => option.slice(completion.start))}
                    at={completion.at}
                    colors={colors}
                    onPick={(index) => {
                        setCommand(completion.options[index]!);
                        closeMenu();
                    }}
                />
            ) : null}
        </>
    );

    const commandBox = fullScreen ? null : (
        <>
            <box
                flexDirection="row"
                flexShrink={0}
                height={3}
                paddingX={1}
                border={["top", "bottom"]}
                borderColor={current ? mix(colors.border, colors.faint, lit) : colors.selection}
            >
                <text selectable={false} fg={current ? colors.accent : colors.faint}>
                    {"› "}
                </text>
                {secret ? (
                    <text fg={hiddenLength ? colors.text : colors.faint}>
                        {hiddenLength ? "•".repeat(hiddenLength) : "Password (hidden)"}
                    </text>
                ) : (
                    <box flexDirection="row" flexGrow={1}>
                        <input
                            ref={box}
                            flexGrow={1}
                            value={command}
                            placeholder={running ? "Reply to the running program" : "Type a command"}
                            onInput={setCommand}
                            textColor={colors.text}
                            focusedTextColor={colors.text}
                            placeholderColor={colors.faint}
                            backgroundColor={colors.background}
                            focusedBackgroundColor={colors.background}
                            cursorColor={colors.text}
                            // A thin bar sits beside the first letter instead of covering it.
                            cursorStyle={{ style: "line", blinking: false }}
                        />
                        {suggestion && suggestionRoom > 1 ? (
                            <box position="absolute" left={Bun.stringWidth(command)} top={0} height={1}>
                                <text selectable={false} fg={mix(colors.background, colors.faint, 0.65)}>
                                    {suggestion.slice(command.length, command.length + suggestionRoom)}
                                </text>
                            </box>
                        ) : null}
                    </box>
                )}
            </box>
            <box flexDirection="row" flexShrink={0} height={1} paddingX={3}>
                <text fg={colors.faint}>{path.slice(0, path.length - leaf.length)}</text>
                <text fg={colors.info}>{leaf}</text>
                <text selectable={false} fg={colors.faint}>{`  ${shell.name}`}</text>
                <box flexGrow={1} />
                {showHint ? (
                    // Only the words change while running, so it fades once per kind of hint.
                    <FadeText key={hint.slice(0, 4)} color={colors.faint} background={colors.background}>
                        {hint}
                    </FadeText>
                ) : null}
            </box>
        </>
    );

    const header = fullScreen ? null : (
        <PaneHeader
            running={running ? sent.current : undefined}
            elapsed={elapsed}
            result={result}
            width={inside}
            colors={colors}
        />
    );

    return (
        <box visible={visible} flexDirection="row" width={width} onMouseDown={onFocus}>
            {/* Its own box, because giving a box a border color also gives it a border. */}
            {divided ? (
                <box width={1} border={["left"]} borderColor={current ? colors.accent : colors.border} />
            ) : null}
            <box flexDirection="column" width={inside}>
                {/* Always next to the output: above it, or under a box that is on top. */}
                {boxOnTop ? commandBox : header}
                {boxOnTop ? header : null}
                {boxOnTop ? panels : null}
                <box flexGrow={1} flexBasis={0} flexDirection="column" paddingX={fullScreen ? 0 : 1}>
                    <embedded-terminal
                        ref={view}
                        // It defaults to a fixed 80 by 24, so the layout has to size it.
                        width="100%"
                        flexGrow={1}
                        flexBasis={0}
                        maxScrollback={5_000_000}
                        onTerminalResize={(cols: number, lines: number) => {
                            size.current = { cols, rows: lines };
                            setRows(lines);
                            resize.current(cols, lines);
                        }}
                    />
                    {idle !== undefined && !fullScreen ? (
                        <box position="absolute" left={1} top={idle} width={2} height={1} backgroundColor={colors.background} />
                    ) : null}
                    {!used && !fullScreen && rows >= 10 && inside >= 48 ? (
                        <Welcome shell={shell.name} folder={directory} ready={ready} colors={colors} />
                    ) : null}
                </box>
                {boxOnTop ? null : panels}
                {boxOnTop ? null : commandBox}
            </box>
        </box>
    );
}
