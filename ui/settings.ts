import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { mix } from "@/motion";
import type { Appearance, Palette } from "@/theme";

export const tints = [
    { id: "none", name: "None", color: "" },
    { id: "blue", name: "Blue", color: "#3b82f6" },
    { id: "teal", name: "Teal", color: "#14b8a6" },
    { id: "green", name: "Green", color: "#22c55e" },
    { id: "purple", name: "Purple", color: "#8b5cf6" },
    { id: "rose", name: "Rose", color: "#f43f5e" },
    { id: "amber", name: "Amber", color: "#f59e0b" },
    { id: "custom", name: "Custom", color: "" },
] as const;

export const strengths = [
    { id: "subtle", name: "Subtle", amount: 0.07 },
    { id: "medium", name: "Medium", amount: 0.13 },
    { id: "strong", name: "Strong", amount: 0.2 },
] as const;

export const fontSizes = { smallest: 10, normal: 14, largest: 24 };

export interface Settings {
    appearance: Appearance;
    tint: (typeof tints)[number]["id"];
    customTint: string;
    strength: (typeof strengths)[number]["id"];
    fontSize: number;
    // Empty means the first shell found.
    shell: string;
    sameFolder: boolean;
    warnOnClose: boolean;
    copyOnSelect: boolean;
    rightClickPaste: boolean;
    restoreTabs: boolean;
    boxOnTop: boolean;
    // Replaces the color tint while on.
    glass: boolean;
}

export const defaults: Settings = {
    appearance: "dark",
    tint: "none",
    customTint: "#3b82f6",
    strength: "medium",
    fontSize: fontSizes.normal,
    shell: "",
    sameFolder: true,
    warnOnClose: true,
    copyOnSelect: true,
    rightClickPaste: true,
    restoreTabs: false,
    boxOnTop: false,
    glass: false,
};

export const isColor = (text: string) => /^#[0-9a-f]{6}$/i.test(text);

export const clampFont = (size: number) =>
    Math.min(fontSizes.largest, Math.max(fontSizes.smallest, Math.round(size)));

// Keeps the values that make sense and takes the default for everything else.
export function parseSettings(text: string): Settings {
    let saved: Record<string, unknown> = {};
    try {
        saved = JSON.parse(text) ?? {};
    } catch {
        // A damaged file is the same as no file.
    }
    const result = { ...defaults } as Record<string, unknown>;
    for (const [name, value] of Object.entries(defaults)) {
        if (typeof saved[name] === typeof value) {
            result[name] = saved[name];
        }
    }
    const settings = result as unknown as Settings;
    if (settings.appearance !== "light") {
        settings.appearance = "dark";
    }
    if (!tints.some((tint) => tint.id === settings.tint)) {
        settings.tint = defaults.tint;
    }
    if (!strengths.some((strength) => strength.id === settings.strength)) {
        settings.strength = defaults.strength;
    }
    if (!isColor(settings.customTint)) {
        settings.customTint = defaults.customTint;
    }
    settings.fontSize = clampFont(settings.fontSize);
    return settings;
}

// Choices made in Cleaminal are kept here, never anything typed into a shell.
const file = join(process.env.APPDATA ?? ".", "Cleaminal", "settings.json");

export function loadSettings(): Settings {
    try {
        return parseSettings(readFileSync(file, "utf8"));
    } catch {
        return { ...defaults };
    }
}

export function saveSettings(settings: Settings) {
    try {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(settings, null, 2));
    } catch {
        // The choice still applies until Cleaminal is closed.
    }
}

export interface SavedTab {
    name?: string;
    panes: { shell: string; directory: string }[];
}

// Which shells were open and in which folders, kept only when asked for.
const tabsFile = join(dirname(file), "tabs.json");

export function parseTabs(text: string): SavedTab[] {
    try {
        const saved: unknown = JSON.parse(text);
        return Array.isArray(saved)
            ? saved.filter((tab): tab is SavedTab =>
                  Array.isArray(tab?.panes) &&
                  tab.panes.length > 0 &&
                  tab.panes.every(
                      (pane: Record<string, unknown>) =>
                          typeof pane?.shell === "string" && typeof pane.directory === "string",
                  ),
              )
            : [];
    } catch {
        return [];
    }
}

export function loadTabs(): SavedTab[] {
    try {
        return parseTabs(readFileSync(tabsFile, "utf8"));
    } catch {
        return [];
    }
}

// An empty list removes the file.
export function saveTabs(tabs: SavedTab[]) {
    try {
        if (tabs.length === 0) {
            rmSync(tabsFile, { force: true });
            return;
        }
        mkdirSync(dirname(tabsFile), { recursive: true });
        writeFileSync(tabsFile, JSON.stringify(tabs, null, 2));
    } catch {
        // Losing the list only means starting with one tab next time.
    }
}

// Washes the backgrounds with the chosen color and uses it for highlights.
export function applyTint(colors: Palette, settings: Settings, appearance: Appearance): Palette {
    const color =
        settings.tint === "custom" ? settings.customTint : tints.find((tint) => tint.id === settings.tint)!.color;
    if (!color) {
        return colors;
    }
    const amount = strengths.find((strength) => strength.id === settings.strength)!.amount;
    const wash = (base: string, extra = 1) => mix(base, color, amount * extra);
    return {
        ...colors,
        background: wash(colors.background),
        panel: wash(colors.panel),
        hover: wash(colors.hover, 1.2),
        selection: wash(colors.selection, 1.5),
        border: wash(colors.border, 2),
        accent: appearance === "light" ? mix(color, "#000000", 0.3) : mix(color, "#ffffff", 0.15),
    };
}
