export interface Command {
    id: string;
    group: string;
    label: string;
    description: string;
    shortcut?: string;
    // Set when the command cannot run right now. Shown to the user.
    disabledReason?: string;
    run: () => void | Promise<void>;
}

export type Row =
    | { kind: "group"; title: string }
    | { kind: "gap" }
    | { kind: "command"; command: Command };

export function fuzzyMatch(text: string, query: string): boolean {
    const haystack = text.toLowerCase();
    let from = 0;
    for (const char of query.toLowerCase()) {
        const found = haystack.indexOf(char, from);
        if (found === -1) {
            return false;
        }
        from = found + 1;
    }
    return true;
}

export function filterCommands(commands: Command[], query: string): Command[] {
    return commands.filter(
        (command) => fuzzyMatch(command.label, query) || fuzzyMatch(command.description, query),
    );
}

// The wanted command if it is still listed, otherwise the first usable one.
export function activeCommand(commands: Command[], wantedId: string | undefined): Command | undefined {
    return (
        commands.find((command) => command.id === wantedId) ??
        commands.find((command) => !command.disabledReason) ??
        commands[0]
    );
}

export function step(commands: Command[], fromId: string | undefined, by: 1 | -1): string | undefined {
    if (commands.length === 0) {
        return undefined;
    }
    const at = commands.findIndex((command) => command.id === fromId);
    return commands[(at + by + commands.length) % commands.length]!.id;
}

export function toRows(commands: Command[], spaced: boolean): Row[] {
    const rows: Row[] = [];
    let group: string | undefined;
    for (const command of commands) {
        if (command.group !== group) {
            if (spaced && rows.length > 0) {
                rows.push({ kind: "gap" });
            }
            group = command.group;
            rows.push({ kind: "group", title: group });
        }
        rows.push({ kind: "command", command });
    }
    return rows;
}

// Keeps the active row inside a list that is only `height` rows tall.
export function visibleRows(rows: Row[], activeId: string | undefined, height: number): Row[] {
    const at = rows.findIndex((row) => row.kind === "command" && row.command.id === activeId);
    const start = Math.max(0, Math.min(at - height + 1, rows.length - height));
    return rows.slice(start, start + height);
}
