import { mix } from "@/motion";
import { defaultTheme } from "@/lib/terminal-themes/default";
import type { Theme } from "@/components/ui/types";

export type Appearance = "dark" | "light";

// Monochrome theme, truecolor values.
export const palettes = {
    dark: {
        background: "#090909",
        panel: "#141414",
        border: "#3f3f3f",
        text: "#fafafa",
        muted: "#c7c7c7",
        faint: "#a0a0a0",
        selection: "#262626",
        hover: "#1b1b1b",
        // The orange of the underscore in the logo.
        accent: "#ff8a3d",
        success: "#4ade80",
        failure: "#f87171",
        warning: "#facc15",
        info: "#60a5fa",
        // Colours for what is typed, close to the ones PowerShell uses.
        syntax: {
            command: "#f9f1a5",
            argument: "#fafafa",
            parameter: "#a0a0a0",
            string: "#61d6d6",
            variable: "#4ec94e",
            number: "#ffffff",
            operator: "#a0a0a0",
        },
    },
    light: {
        background: "#ffffff",
        panel: "#fafafa",
        border: "#d4d4d4",
        text: "#171717",
        muted: "#525252",
        faint: "#606060",
        selection: "#ebebeb",
        hover: "#f3f3f3",
        accent: "#c2560c",
        success: "#15803d",
        failure: "#b91c1c",
        warning: "#a16207",
        info: "#1d4ed8",
        syntax: {
            command: "#8a6500",
            argument: "#171717",
            parameter: "#606060",
            string: "#0e7490",
            variable: "#15803d",
            number: "#171717",
            operator: "#606060",
        },
    },
} as const;

type Colors<T> = { [K in keyof T]: T[K] extends string ? string : Colors<T[K]> };

export type Palette = Colors<(typeof palettes)["dark"]>;

// The colors part of the way from dark (0) to light (1), for a soft switch.
export function blend(amount: number): Palette {
    const between = <T extends Record<string, unknown>>(from: T, to: T): T =>
        Object.fromEntries(
            Object.entries(from).map(([name, color]) => [
                name,
                typeof color === "string"
                    ? mix(color, to[name] as string, amount)
                    : between(color as T, to[name] as T),
            ]),
        ) as T;
    return between<Palette>(palettes.dark, palettes.light);
}

export function themeFor(appearance: Appearance, colors: Palette): Theme {
    return {
        ...defaultTheme,
        name: `monochrome-${appearance}`,
        colors: {
            ...defaultTheme.colors,
            background: colors.background,
            foreground: colors.text,
            primary: colors.text,
            mutedForeground: colors.faint,
            border: colors.border,
        },
    };
}
