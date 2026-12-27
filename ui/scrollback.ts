import type { EmbeddedTerminalRenderable } from "@opentui/core";

// The component can show older output and highlight text in it, but only through
// calls it keeps to itself. Recheck these when updating @opentui/core.
interface Inner {
    lib: {
        contextEmbeddedTerminalSetSelection(context: unknown, handle: unknown, start: Point, end: Point): void;
        contextEmbeddedTerminalClearSelection(context: unknown, handle: unknown): void;
        contextEmbeddedTerminalScroll(context: unknown, handle: unknown, rows: number): void;
    };
    handle: { context: unknown };
    selection: boolean;
}

interface Point {
    x: number;
    y: number;
}

const inner = (view: EmbeddedTerminalRenderable) => view as unknown as Inner;

// Selects between two points. Rows are counted from the top of the screen, and
// may be above or below it.
function select(view: EmbeddedTerminalRenderable, start: Point, end: Point) {
    const { lib, handle } = inner(view);
    lib.contextEmbeddedTerminalSetSelection(handle.context, handle, start, end);
    inner(view).selection = true;
    view.requestRender();
}

export function clearHighlight(view: EmbeddedTerminalRenderable) {
    const { lib, handle } = inner(view);
    lib.contextEmbeddedTerminalClearSelection(handle.context, handle);
    inner(view).selection = false;
    view.requestRender();
}

// Everything the terminal still holds, one entry per line of output.
export function allLines(view: EmbeddedTerminalRenderable): string[] {
    const { total, visible, offset } = view.getScroll();
    const top = total - visible - offset;
    select(view, { x: 0, y: -top }, { x: view.width - 1, y: total - top - 1 });
    const text = view.getSelectedText();
    clearHighlight(view);
    return text.split("\n");
}

export interface Match {
    // Rows from the very first one, and the column in that row.
    row: number;
    column: number;
    length: number;
}

// Where the words appear, newest first. A line wider than the screen takes several rows.
export function findMatches(lines: string[], words: string, columns: number): Match[] {
    const wanted = words.toLowerCase();
    const matches: Match[] = [];
    let row = 0;
    for (const line of lines) {
        const text = line.toLowerCase();
        for (let at = wanted ? text.indexOf(wanted) : -1; at >= 0; at = text.indexOf(wanted, at + wanted.length)) {
            matches.push({ row: row + Math.floor(at / columns), column: at % columns, length: wanted.length });
        }
        row += Math.max(1, Math.ceil(Bun.stringWidth(line) / columns));
    }
    return matches.reverse();
}

export function showMatch(view: EmbeddedTerminalRenderable, match: Match) {
    const { total, visible, offset } = view.getScroll();
    const wantedTop = Math.max(0, Math.min(total - visible, match.row - Math.floor(visible / 2)));
    const { lib, handle } = inner(view);
    lib.contextEmbeddedTerminalScroll(handle.context, handle, wantedTop - (total - visible - offset));
    const y = match.row - wantedTop;
    const end = match.column + match.length - 1;
    select(view, { x: match.column, y }, { x: end % view.width, y: y + Math.floor(end / view.width) });
}

export function scrollToEnd(view: EmbeddedTerminalRenderable) {
    const { lib, handle } = inner(view);
    lib.contextEmbeddedTerminalScroll(handle.context, handle, view.getScroll().offset);
    view.requestRender();
}
