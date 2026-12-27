import { Channel, invoke } from "@tauri-apps/api/core";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import "./style.css";

const term = new Terminal({
    // Needed for glassmorphism, where the window shows through.
    allowTransparency: true,
    cursorBlink: false,
    cursorStyle: "bar",
    fontFamily: '"Cascadia Mono", Consolas, monospace',
    fontSize: 14,
    scrollback: 10000,
    theme: { background: "#090909", foreground: "#fafafa" },
});

const fit = new FitAddon();
term.loadAddon(fit);
term.open(document.getElementById("terminal")!);
fit.fit();

// Ctrl+C copies only when text is selected, so it still interrupts otherwise.
term.attachCustomKeyEventHandler((event) => {
    if (event.type !== "keydown" || !event.ctrlKey) {
        return true;
    }
    const shortcut = shortcuts[event.code];
    if (shortcut) {
        tellInterface(shortcut);
        event.preventDefault();
        return false;
    }
    if (event.code === "KeyC" && term.hasSelection()) {
        void navigator.clipboard.writeText(term.getSelection());
        term.clearSelection();
        event.preventDefault();
        return false;
    }
    // Leave Ctrl+V to the webview, which raises a normal paste event.
    return event.code !== "KeyV";
});

// Ctrl with plus, minus, zero or comma belongs to Cleaminal, not the shell.
const shortcuts: Record<string, string> = {
    Equal: "zoom-in",
    NumpadAdd: "zoom-in",
    Minus: "zoom-out",
    NumpadSubtract: "zoom-out",
    Digit0: "zoom-reset",
    Numpad0: "zoom-reset",
    Comma: "settings",
};

const tellInterface = (message: string) =>
    void invoke("write_shell", { data: `\x1b_7777;${message}\x1b\\` });

// A right click is for the interface to handle, so no browser menu.
document.addEventListener("contextmenu", (event) => event.preventDefault());

// The background the interface is using, and whether it is glass.
let background = "#090909";
let glass = false;
let shown = "";

function paint() {
    // On glass the color is thinned out, so the blur behind the window shows. It
    // fades in from the top, where the title bar has the blur alone.
    const shade = glass ? `linear-gradient(${background}00, ${background}73 96px)` : background;
    term.options.theme = { ...term.options.theme, background: glass ? "#00000000" : background };
    document.body.style.background = shade;
    document.body.classList.toggle("glass", glass);
    // The page root has a background of its own, which would sit under the blur.
    document.documentElement.style.background = glass ? "transparent" : background;

    // The title bar belongs to Windows, so it is colored from the other side.
    const look = `${glass} ${background}`;
    if (look !== shown) {
        shown = look;
        void invoke("set_look", { glass, color: background });
    }
}

// The interface keeps the text size and glass settings and reports them here.
term.parser.registerOscHandler(7777, (message) => {
    const wanted = /^glass;(on|off)$/.exec(message)?.[1];
    if (wanted) {
        glass = wanted === "on";
        paint();
    }
    if (message === "ready") {
        void invoke("listen");
    }
    if (message === "opened") {
        void invoke("opened");
    }
    const title = /^title;([A-Za-z ]+)$/.exec(message)?.[1];
    if (title) {
        void invoke("name_window", { title });
    }
    const size = /^font;(\d+)$/.exec(message)?.[1];
    if (size) {
        term.options.fontSize = Number(size);
        fit.fit();
    }
    return true;
});

// The interface reports its background color, so the padding can match it.
term.parser.registerOscHandler(11, (color) => {
    if (!/^#[0-9a-f]{6}$/i.test(color)) {
        return false;
    }
    background = color;
    paint();
    return true;
});

const output = new Channel<ArrayBuffer>();
output.onmessage = (chunk) => {
    // The window fades in with the first thing drawn, not as an empty box.
    term.write(new Uint8Array(chunk), () => document.body.classList.add("ready"));
};

async function start() {
    await invoke("open_shell", { cols: term.cols, rows: term.rows, output });

    term.onData((data) => void invoke("write_shell", { data }));
    term.onResize(({ cols, rows }) => void invoke("resize_shell", { cols, rows }));
    new ResizeObserver(() => fit.fit()).observe(document.body);
    fit.fit();
    term.focus();
}

start().catch((error) => {
    document.body.classList.add("ready");
    term.write(`Could not start the shell: ${error}\r\n`);
});
