import { FadeText } from "@/motion";
import type { Palette } from "@/theme";

// Frames of the wheel that turns while a command runs.
export const spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export const seconds = (ms: number) =>
    ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.floor(ms / 1000) % 60}s`;

export interface Result {
    // Counts up, so that each new result fades in.
    id: number;
    command: string;
    ms: number;
    // Left out by shells that do not say, such as Command Prompt.
    failed?: boolean;
}

interface PaneHeaderProps {
    shell: string;
    // The command now running, if one is.
    running?: string;
    elapsed: number;
    result?: Result;
    width: number;
    colors: Palette;
}

// The strip above a shell: what is running, or how the last command ended.
export function PaneHeader({ shell, running, elapsed, result, width, colors }: PaneHeaderProps) {
    const busy = running !== undefined;
    const done = busy ? undefined : result;

    const mark = busy
        ? spinner[Math.floor(elapsed / 80) % spinner.length]!
        : done?.failed === undefined
          ? "•"
          : done.failed
            ? "✗"
            : "✓";
    const markColor = busy
        ? colors.accent
        : done?.failed === undefined
          ? colors.info
          : done.failed
            ? colors.failure
            : colors.success;
    const note = busy ? seconds(elapsed) : done ? `${done.failed ? "failed  " : ""}${seconds(done.ms)}` : "";

    // Space taken by the mark and the note on the right.
    const room = Math.max(0, width - note.length - 8);
    const title = running ?? done?.command ?? shell;
    const shown = title.length > room ? `${title.slice(0, Math.max(0, room - 1))}…` : title;

    return (
        <box flexDirection="row" flexShrink={0} height={1} paddingX={1} backgroundColor={colors.panel}>
            <text selectable={false} fg={markColor}>{`${mark} `}</text>
            <FadeText
                key={busy ? "running" : (done?.id ?? "idle")}
                color={busy || done ? colors.text : colors.faint}
                background={colors.panel}
            >
                {shown}
            </FadeText>
            <box flexGrow={1} />
            <text selectable={false} fg={done?.failed ? colors.failure : colors.faint}>
                {note}
            </text>
        </box>
    );
}
