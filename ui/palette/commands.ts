import type { Command } from "@/palette/model";
import type { Shell } from "@/shells";
import type { Appearance } from "@/theme";

export interface Actions {
    tabCount: number;
    appearance: Appearance;
    shells: Shell[];
    newTab: (shell?: Shell) => void;
    closeTab: () => void;
    nextTab: () => void;
    previousTab: () => void;
    clearScreen: () => void;
    toggleAppearance: () => void;
    quit: () => void;
    openSettings: () => void;
    paneCount: number;
    split: () => void;
    nextPane: () => void;
    renameTab: () => void;
    moveTab: (by: number) => void;
}

export function defaultCommands(actions: Actions): Command[] {
    const onlyOne = actions.tabCount < 2 ? "Only one tab is open" : undefined;
    const other = actions.appearance === "dark" ? "light" : "dark";

    return [
        {
            id: "tab.new",
            group: "WORKSPACE",
            label: "New tab",
            description: "Start another shell",
            shortcut: "Alt+T",
            run: () => actions.newTab(),
        },
        ...actions.shells.map((shell) => ({
            id: `tab.new.${shell.id}`,
            group: "WORKSPACE",
            label: `New ${shell.name} tab`,
            description: `Open ${shell.name} in a new tab`,
            run: () => actions.newTab(shell),
        })),
        {
            id: "tab.close",
            group: "WORKSPACE",
            label: "Close tab",
            description: "End the shell in this tab",
            shortcut: "Alt+W",
            run: actions.closeTab,
        },
        {
            id: "tab.next",
            group: "WORKSPACE",
            label: "Next tab",
            description: "Move one tab to the right",
            disabledReason: onlyOne,
            run: actions.nextTab,
        },
        {
            id: "tab.previous",
            group: "WORKSPACE",
            label: "Previous tab",
            description: "Move one tab to the left",
            disabledReason: onlyOne,
            run: actions.previousTab,
        },
        {
            id: "tab.rename",
            group: "WORKSPACE",
            label: "Rename tab",
            description: "Give this tab a name of your own",
            shortcut: "Alt+R",
            run: actions.renameTab,
        },
        {
            id: "tab.left",
            group: "WORKSPACE",
            label: "Move tab left",
            description: "Change the order of the tabs",
            shortcut: "Alt+Shift+←",
            disabledReason: onlyOne,
            run: () => actions.moveTab(-1),
        },
        {
            id: "tab.right",
            group: "WORKSPACE",
            label: "Move tab right",
            description: "Change the order of the tabs",
            shortcut: "Alt+Shift+→",
            disabledReason: onlyOne,
            run: () => actions.moveTab(1),
        },
        {
            id: "pane.split",
            group: "WORKSPACE",
            label: "Split pane",
            description: "Open a second shell beside this one",
            shortcut: "Alt+D",
            run: actions.split,
        },
        {
            id: "pane.next",
            group: "WORKSPACE",
            label: "Other pane",
            description: "Move to the pane beside this one",
            shortcut: "Alt+←→",
            disabledReason: actions.paneCount < 2 ? "This tab is not split" : undefined,
            run: actions.nextPane,
        },
        {
            id: "screen.clear",
            group: "WORKSPACE",
            label: "Clear screen",
            description: "Empty the screen of this shell",
            run: actions.clearScreen,
        },
        {
            id: "appearance.toggle",
            group: "PREFERENCES",
            label: `Use ${other} appearance`,
            description: "Change between dark and light",
            run: actions.toggleAppearance,
        },
        {
            id: "app.settings",
            group: "PREFERENCES",
            label: "Settings",
            description: "Colors, text size, tabs and the mouse",
            shortcut: "Alt+S",
            run: actions.openSettings,
        },
        {
            id: "app.quit",
            group: "PREFERENCES",
            label: "Quit Cleaminal",
            description: "Close every tab and exit",
            run: actions.quit,
        },
    ];
}
