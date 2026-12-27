import { createCliRenderer } from "@opentui/core";
import { createRoot, useKeyboard, useSelectionHandler, useTerminalDimensions } from "@opentui/react";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { useEffect, useMemo, useRef, useState } from "react";

import { openedAs, parseArguments, parseRequest } from "@/arguments";
import type { OpenedAs } from "@/arguments";
import { readClipboard, writeClipboard } from "@/clipboard";
import { Tabs } from "@/components/ui/tabs";
import { allowCtrlC, findWingetTools } from "@/console";
import { AskText, Confirm } from "@/dialog";
import { glass, seeThrough } from "@/glass";
import { ThemeContext } from "@/hooks/use-theme";
import { useTween } from "@/motion";
import { CommandPalette } from "@/palette/command-palette";
import { defaultCommands } from "@/palette/commands";
import { Session } from "@/session";
import type { ShellInput, ShellStatus } from "@/session";
import { applyTint, clampFont, fontSizes, loadSettings, loadTabs, saveSettings, saveTabs } from "@/settings";
import type { Settings } from "@/settings";
import { SettingsPanel } from "@/settings-panel";
import { replacement } from "@/replacement";
import { ShellMenu } from "@/shell-menu";
import { shells } from "@/shells";
import type { Shell } from "@/shells";
import { blend, themeFor } from "@/theme";
import { download, findUpdate, otherWindows, startSetup, tidy } from "@/update";
import type { Update } from "@/update";

allowCtrlC();
findWingetTools();
tidy();

const renderer = await createCliRenderer({
    exitOnCtrlC: false,
    autoFocus: false,
    targetFps: 60,
    maxFps: 60,
});

// Messages to the window go through the renderer's own output queue. Written
// straight to stdout they can land in the middle of a frame and show up as junk.
// OpenTUI has no public way in, so look here again when upgrading it.
const output = (renderer as unknown as { nativeSession: { write: (bytes: Uint8Array) => boolean } }).nativeSession;
const tellWindow = (sequence: string) => void output.write(new TextEncoder().encode(sequence));

function quit() {
    renderer.destroy();
    process.exit(0);
}

// Messages from the window around the terminal: its close button and zoom keys.
// Windows drops some kinds of sequence on the way in, but not this one.
const windowMessage = /^\x1b_7777;([a-z-]+(?:;[0-9a-f]+)?)\x1b\\$/;

const home = process.env.USERPROFILE ?? "";
const saved = loadSettings();
const defaultShell = (id: string) => shells.find((shell) => shell.id === id) ?? shells[0]!;

interface Pane {
    id: number;
    shell: Shell;
    startIn: string;
}

interface Tab {
    id: number;
    // Chosen by the user. Without one the tab is named after its folder.
    name?: string;
    // What was asked for, when it was opened in place of another terminal.
    opened?: OpenedAs;
    panes: Pane[];
    // The id of the pane in use.
    pane: number;
}

// Narrower than this, a pane is too small to work in.
const paneWidth = 44;

let lastId = 0;
const newPane = (shell: Shell, startIn: string): Pane => ({ id: ++lastId, shell, startIn });
function newTab(panes: Pane[], name?: string): Tab {
    return { id: ++lastId, name, panes, pane: panes[0]!.id };
}

const asked = parseArguments(process.argv.slice(2));
const openedFolder = asked.folder && existsSync(asked.folder) ? resolve(asked.folder) : undefined;
// Opened in place of another terminal: one tab, and the saved ones are left be.
const reopens = saved.restoreTabs && !asked.takeover;

function firstTabs(): Tab[] {
    const reopened = reopens
        ? loadTabs().map((tab) =>
              newTab(
                  tab.panes.map((pane) =>
                      newPane(defaultShell(pane.shell), existsSync(pane.directory) ? pane.directory : home),
                  ),
                  tab.name,
              ),
          )
        : [];
    if (openedFolder || reopened.length === 0) {
        const tab = newTab([newPane(defaultShell(asked.shell ?? saved.shell), openedFolder ?? home)]);
        reopened.push(asked.takeover ? { ...tab, opened: openedAs(asked.shell) } : tab);
    }
    return reopened;
}

const startingTabs = firstTabs();

interface Question {
    title: string;
    message: string;
    action: string;
    confirm: () => void;
}

function App() {
    const [settings, setSettings] = useState(saved);
    const [tabs, setTabs] = useState(startingTabs);
    const [active, setActive] = useState(startingTabs[openedFolder ? startingTabs.length - 1 : 0]!.id);
    const [renaming, setRenaming] = useState<number>();
    const { width } = useTerminalDimensions();
    const [paletteOpen, setPaletteOpen] = useState(false);
    // Stays on screen a moment after closing, while it fades.
    const [paletteShown, setPaletteShown] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    // Read from Windows each time settings opens, as the installer can change it.
    const [replacing, setReplacing] = useState(false);
    const [question, setQuestion] = useState<Question>();
    // The column the list of shells is open under.
    const [picking, setPicking] = useState<number>();
    const [statuses, setStatuses] = useState<Record<number, ShellStatus>>({});
    const [notice, setNotice] = useState<string>();
    const shellInput = useRef<ShellInput>(null);
    const [update, setUpdate] = useState<Update>();
    // How much of the update has arrived, while it is being fetched.
    const [fetched, setFetched] = useState<number>();
    // The setup program already downloaded, kept in case the update has to wait.
    const downloaded = useRef<{ version: string; path: string }>(undefined);

    const amount = useTween(settings.appearance === "dark" ? 0 : 1, 220);
    const colors = useMemo(
        () => (settings.glass ? blend(amount) : applyTint(blend(amount), settings, settings.appearance)),
        [amount, settings.appearance, settings.glass, settings.tint, settings.customTint, settings.strength],
    );
    glass.on = settings.glass;

    const ids = tabs.map((tab) => tab.id);
    const covered = paletteOpen || settingsOpen || question !== undefined || renaming !== undefined || picking !== undefined;
    const activeTab = tabs.find((tab) => tab.id === active) ?? tabs[0];
    const activePane = activeTab?.panes.find((pane) => pane.id === activeTab.pane);

    function change(changes: Partial<Settings>) {
        setSettings((current) => {
            const next = { ...current, ...changes };
            saveSettings(next);
            return next;
        });
    }

    // Where a new shell should start, next to the one in use.
    function startingFolder() {
        const here = activePane && statuses[activePane.id]?.directory;
        // Some PowerShell locations, such as the registry, are not folders.
        return settings.sameFolder && here && existsSync(here) ? here : home;
    }

    function add(shell: Shell = defaultShell(settings.shell)) {
        const tab = newTab([newPane(shell, startingFolder())]);
        setTabs([...tabs, tab]);
        setActive(tab.id);
    }

    function updateTab(id: number, update: (tab: Tab) => Tab) {
        setTabs((all) => all.map((tab) => (tab.id === id ? update(tab) : tab)));
    }

    function split() {
        if (!activeTab || !activePane) {
            return;
        }
        if (width / (activeTab.panes.length + 1) < paneWidth) {
            setNotice("No room to split");
            return;
        }
        const pane = newPane(activePane.shell, startingFolder());
        updateTab(activeTab.id, (tab) => ({ ...tab, panes: [...tab.panes, pane], pane: pane.id }));
    }

    function focusPane(by: number) {
        if (!activeTab) {
            return;
        }
        const { panes } = activeTab;
        const at = panes.findIndex((pane) => pane.id === activeTab.pane);
        const next = panes[(at + by + panes.length) % panes.length]!.id;
        updateTab(activeTab.id, (tab) => ({ ...tab, pane: next }));
    }

    function moveTab(by: number) {
        const from = ids.indexOf(active);
        const to = from + by;
        if (to < 0 || to >= tabs.length) {
            return;
        }
        const next = [...tabs];
        next.splice(to, 0, ...next.splice(from, 1));
        setTabs(next);
    }

    function showPalette(open: boolean) {
        setPaletteOpen(open);
        if (open) {
            setPaletteShown(true);
        }
    }

    const tabBusy = (tab: Tab) => tab.panes.some((pane) => statuses[pane.id]?.busy);

    function closePane(id: number) {
        setTabs((all) =>
            all.flatMap((tab) => {
                const panes = tab.panes.filter((pane) => pane.id !== id);
                if (panes.length === 0) {
                    return [];
                }
                return [{ ...tab, panes, pane: tab.pane === id ? panes.at(-1)!.id : tab.pane }];
            }),
        );
    }

    const closeTab = (id: number) => setTabs((all) => all.filter((tab) => tab.id !== id));

    // Asks first when something is still running in what is about to close.
    function ask(busy: boolean, what: "tab" | "pane", close: () => void) {
        if (settings.warnOnClose && busy) {
            setQuestion({
                title: `Close this ${what}?`,
                message: "Something is still running in it.",
                action: `Close ${what}`,
                confirm: close,
            });
        } else {
            close();
        }
    }

    function requestCloseTab(id: number) {
        const tab = tabs.find((other) => other.id === id);
        if (tab) {
            setActive(id);
            ask(tabBusy(tab), "tab", () => closeTab(id));
        }
    }

    // Alt+W closes one pane of a split tab, and the tab when there is only one.
    function requestClose() {
        if (activeTab && activeTab.panes.length > 1 && activePane) {
            ask(statuses[activePane.id]?.busy ?? false, "pane", () => closePane(activePane.id));
        } else {
            requestCloseTab(active);
        }
    }

    function requestQuit() {
        const running = tabs.filter(tabBusy).length;
        if (settings.warnOnClose && running) {
            setQuestion({
                title: "Quit Cleaminal?",
                message: running === 1 ? "A tab is still running something." : `${running} tabs are still running something.`,
                action: "Quit",
                confirm: quit,
            });
        } else {
            quit();
        }
    }

    function move(by: number) {
        const at = ids.indexOf(active);
        setActive(ids[(at + by + ids.length) % ids.length]!);
    }

    useEffect(() => {
        const look = () => void findUpdate().then((found) => found && setUpdate(found));
        look();
        const timer = setInterval(look, 6 * 60 * 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    // Read when a download ends, long after the update was asked for.
    const warnNow = useRef(false);
    warnNow.current = settings.warnOnClose && tabs.some(tabBusy);
    const waitForWindows = "Close your other Cleaminal windows first";

    async function restart() {
        if (otherWindows()) {
            setNotice(waitForWindows);
            return;
        }
        try {
            await startSetup(downloaded.current!.path);
            quit();
        } catch {
            downloaded.current = undefined;
            setNotice("The update failed, try again");
        }
    }

    async function install(found: Update) {
        if (otherWindows()) {
            setNotice(waitForWindows);
            return;
        }
        if (downloaded.current?.version !== found.version) {
            setFetched(0);
            try {
                downloaded.current = { version: found.version, path: await download(found, setFetched) };
            } catch {
                setNotice("The update failed, try again");
                return;
            } finally {
                setFetched(undefined);
            }
        }
        // Something may have been started while it was downloading.
        if (warnNow.current) {
            setQuestion({
                title: "Update now?",
                message: "Something is still running. Updating will stop it.",
                action: "Update now",
                confirm: () => void restart(),
            });
        } else {
            await restart();
        }
    }

    function requestUpdate() {
        if (!update || fetched !== undefined) {
            return;
        }
        const running = tabs.some(tabBusy) ? " Anything still running will stop." : "";
        setQuestion({
            title: "Update Cleaminal?",
            message: `Version ${update.version} is ready. Cleaminal will close, update and open again.${running}`,
            action: "Update now",
            confirm: () => void install(update),
        });
    }

    // A terminal opened while this window was already there.
    function addRequested(hex: string) {
        const wanted = parseRequest(hex);
        const folder = wanted.folder && existsSync(wanted.folder) ? resolve(wanted.folder) : home;
        const tab = newTab([newPane(defaultShell(wanted.shell ?? settings.shell), folder)]);
        setTabs((all) => [...all, { ...tab, opened: openedAs(wanted.shell) }]);
        setActive(tab.id);
        setPaletteOpen(false);
        setSettingsOpen(false);
        setPicking(undefined);
        tellWindow("\x1b]7777;opened\x07");
    }

    // A question takes over the keyboard, so nothing else may stay open under it.
    useEffect(() => {
        if (question) {
            setPicking(undefined);
            setRenaming(undefined);
            setSettingsOpen(false);
            setPaletteOpen(false);
        }
    }, [question]);

    // Kept in a ref so the handler registered once always sees the latest state.
    const onWindow = useRef<(message: string) => void>(() => {});
    onWindow.current = (message) => {
        if (message === "close") {
            requestQuit();
        } else if (message === "zoom-in") {
            change({ fontSize: clampFont(settings.fontSize + 1) });
        } else if (message === "zoom-out") {
            change({ fontSize: clampFont(settings.fontSize - 1) });
        } else if (message === "zoom-reset") {
            change({ fontSize: fontSizes.normal });
        } else if (message === "settings") {
            setSettingsOpen(true);
        } else if (message.startsWith("open;")) {
            addRequested(message.slice(5));
        }
    };

    useEffect(() => {
        renderer.addInputHandler((sequence) => {
            const message = windowMessage.exec(sequence)?.[1];
            if (message) {
                onWindow.current(message);
            }
            return message !== undefined;
        });
        // Only now can a request for a new tab be taken.
        tellWindow("\x1b]7777;ready\x07");
    }, []);

    const title = activeTab?.opened ?? (asked.takeover ? "Terminal" : "Cleaminal");
    useEffect(() => {
        tellWindow(`\x1b]7777;title;${title}\x07`);
    }, [title]);

    useEffect(() => {
        if (tabs.length === 0) {
            quit();
        } else if (!ids.includes(active)) {
            setActive(ids[ids.length - 1]!);
        }
    }, [tabs]);

    useEffect(() => {
        tellWindow(`\x1b]11;${colors.background}\x07`);
    }, [colors.background]);

    useEffect(() => {
        tellWindow(`\x1b]7777;glass;${settings.glass ? "on" : "off"}\x07`);
    }, [settings.glass]);

    useEffect(() => {
        if (!settings.glass) {
            return;
        }
        const clear = seeThrough(colors.background);
        renderer.addPostProcessFn(clear);
        renderer.requestRender();
        return () => {
            renderer.removePostProcessFn(clear);
            renderer.requestRender();
        };
    }, [settings.glass, colors.background]);

    useEffect(() => {
        tellWindow(`\x1b]7777;font;${settings.fontSize}\x07`);
    }, [settings.fontSize]);

    useEffect(() => {
        if (!notice) {
            return;
        }
        const timer = setTimeout(() => setNotice(undefined), 2000);
        return () => clearTimeout(timer);
    }, [notice]);

    useEffect(() => {
        if (asked.takeover) {
            return;
        }
        saveTabs(
            settings.restoreTabs
                ? // Tabs opened in place of another terminal are not ones to come back to.
                  tabs.filter((tab) => !tab.opened).map((tab) => ({
                      name: tab.name,
                      panes: tab.panes.map((pane) => ({
                          shell: pane.shell.id,
                          directory: statuses[pane.id]?.directory ?? pane.startIn,
                      })),
                  }))
                : [],
        );
    }, [tabs, statuses, settings.restoreTabs]);

    useEffect(() => {
        if (settingsOpen) {
            setReplacing(replacement.isOn());
        }
    }, [settingsOpen]);

    function replace(on: boolean) {
        replacement.set(on);
        setReplacing(replacement.isOn());
    }

    useSelectionHandler((selection) => {
        const text = selection.getSelectedText();
        if (settings.copyOnSelect && text) {
            writeClipboard(text);
            setNotice("✓ Copied");
        }
    });

    // Alt shortcuts reach the app in every terminal, unlike Ctrl+Shift ones.
    useKeyboard((key) => {
        if ((!key.meta && !key.option) || question || renaming !== undefined || picking !== undefined) {
            return;
        }
        const index = Number(key.name) - 1;
        if (key.name === "p" && !settingsOpen) {
            showPalette(!paletteOpen);
        } else if (key.name === "s" && !paletteOpen) {
            setSettingsOpen(!settingsOpen);
        } else if (covered) {
            return;
        } else if (key.name === "t") {
            add();
        } else if (key.name === "w") {
            requestClose();
        } else if (key.name === "d") {
            split();
        } else if (key.name === "r") {
            setRenaming(active);
        } else if (key.name === "left" || key.name === "right") {
            const by = key.name === "left" ? -1 : 1;
            if (key.shift) {
                moveTab(by);
            } else {
                focusPane(by);
            }
        } else if (ids[index] !== undefined) {
            setActive(ids[index]);
        } else {
            return;
        }
        key.preventDefault();
    });

    const commands = defaultCommands({
        tabCount: tabs.length,
        shells,
        appearance: settings.appearance,
        newTab: add,
        closeTab: () => requestCloseTab(active),
        paneCount: activeTab?.panes.length ?? 0,
        split,
        nextPane: () => focusPane(1),
        renameTab: () => setRenaming(active),
        moveTab,
        nextTab: () => move(1),
        previousTab: () => move(-1),
        clearScreen: () => {
            shellInput.current?.type(activePane!.shell.clear);
        },
        toggleAppearance: () => change({ appearance: settings.appearance === "dark" ? "light" : "dark" }),
        openSettings: () => setSettingsOpen(true),
        quit: requestQuit,
    });

    return (
        <ThemeContext.Provider value={{ theme: themeFor(settings.appearance, colors), setTheme: () => {} }}>
            <box
                flexDirection="column"
                width="100%"
                height="100%"
                backgroundColor={colors.background}
                onMouseDown={(event) => {
                    // Right click copies a selection, and pastes when there is none.
                    if (event.button !== 2 || covered || !settings.rightClickPaste) {
                        return;
                    }
                    event.preventDefault();
                    const selected = renderer.getSelection()?.getSelectedText();
                    if (selected) {
                        writeClipboard(selected);
                        renderer.clearSelection();
                        setNotice("✓ Copied");
                    } else {
                        // A click on the other pane selects it first.
                        setTimeout(() => shellInput.current?.paste(readClipboard()), 30);
                    }
                }}
            >
                <Tabs
                    tabs={tabs.map((tab) => {
                        const pane = tab.panes.find((other) => other.id === tab.pane)!;
                        return {
                            key: String(tab.id),
                            label: tab.name ?? tab.opened ?? statuses[pane.id]?.folder ?? pane.shell.name,
                            busy: tabBusy(tab),
                        };
                    })}
                    activeTab={String(active)}
                    colors={colors}
                    onTabChange={(key) => setActive(Number(key))}
                    onClose={(key) => requestCloseTab(Number(key))}
                    onAdd={() => add()}
                    onPickShell={setPicking}
                    onRename={(key) => setRenaming(Number(key))}
                    onCommands={() => showPalette(true)}
                    onSettings={() => setSettingsOpen(true)}
                    notice={notice}
                    update={fetched !== undefined ? `Updating ${fetched}%` : update && "Update"}
                    onUpdate={requestUpdate}
                />
                {tabs.map((tab) => (
                    <box key={tab.id} visible={tab.id === active} flexDirection="row" flexGrow={1}>
                        {tab.panes.map((pane, i) => {
                            const current = tab.id === active && pane.id === tab.pane;
                            const share = Math.floor(width / tab.panes.length);
                            return (
                                <Session
                                    key={pane.id}
                                    shell={pane.shell}
                                    startIn={pane.startIn}
                                    current={current}
                                    visible={tab.id === active}
                                    // The last pane takes the columns left over.
                                    width={i === tab.panes.length - 1 ? width - share * i : share}
                                    divided={i > 0}
                                    focused={current && !covered}
                                    colors={colors}
                                    boxOnTop={settings.boxOnTop}
                                    input={shellInput}
                                    onFocus={() => updateTab(tab.id, (other) => ({ ...other, pane: pane.id }))}
                                    onExit={() => closePane(pane.id)}
                                    onStatus={(status) => setStatuses((all) => ({ ...all, [pane.id]: status }))}
                                />
                            );
                        })}
                    </box>
                ))}
                {paletteShown ? (
                    <CommandPalette
                        commands={commands}
                        colors={colors}
                        open={paletteOpen}
                        onGone={() => setPaletteShown(false)}
                        onClose={(ran) => {
                            setPaletteOpen(false);
                            if (ran) {
                                setNotice(`✓ ${ran.label}`);
                            }
                        }}
                    />
                ) : null}
                {settingsOpen ? (
                    <SettingsPanel
                        settings={settings}
                        shells={shells}
                        colors={colors}
                        onChange={change}
                        replacing={replacement.available ? replacing : undefined}
                        onReplace={replace}
                        onClose={() => setSettingsOpen(false)}
                    />
                ) : null}
                {picking !== undefined ? (
                    <ShellMenu
                        shells={shells}
                        usual={defaultShell(settings.shell).id}
                        left={picking}
                        colors={colors}
                        onPick={(shell) => {
                            setPicking(undefined);
                            add(shell);
                        }}
                        onClose={() => setPicking(undefined)}
                    />
                ) : null}
                {renaming !== undefined ? (
                    <AskText
                        title="Rename tab"
                        placeholder="Leave empty to use the folder name"
                        value={tabs.find((tab) => tab.id === renaming)?.name ?? ""}
                        colors={colors}
                        onSave={(name) => {
                            updateTab(renaming, (tab) => ({ ...tab, name: name || undefined }));
                            setRenaming(undefined);
                        }}
                        onCancel={() => setRenaming(undefined)}
                    />
                ) : null}
                {question ? (
                    <Confirm
                        title={question.title}
                        message={question.message}
                        action={question.action}
                        colors={colors}
                        onConfirm={() => {
                            setQuestion(undefined);
                            question.confirm();
                        }}
                        onCancel={() => setQuestion(undefined)}
                    />
                ) : null}
            </box>
        </ThemeContext.Provider>
    );
}

createRoot(renderer).render(<App />);
