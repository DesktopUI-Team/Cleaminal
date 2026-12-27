import { useAnimationTick } from "@opentui/react";
import { useEffect, useRef, useState } from "react";

import { glass } from "@/glass";

// Glides towards the target, fast at first and slowing into place.
export function useTween(target: number, duration = 160): number {
    const [value, setValue] = useState(target);
    const run = useRef({ from: target, to: target, elapsed: 0 });
    if (run.current.to !== target) {
        run.current = { from: value, to: target, elapsed: 0 };
    }

    useAnimationTick(value === target ? undefined : 60, (delta) => {
        const step = run.current;
        step.elapsed += delta;
        const left = 1 - Math.min(1, step.elapsed / duration);
        setValue(step.to - (step.to - step.from) * left ** 3);
    });

    return value;
}

// Goes from 0 to 1 once, when something first appears.
export function useAppear(duration = 160): number {
    const [target, setTarget] = useState(0);
    useEffect(() => setTarget(1), []);
    return useTween(target, duration);
}

// A color part of the way between two "#rrggbb" colors.
export function mix(from: string, to: string, amount: number): string {
    const at = (color: string, i: number) => parseInt(color.slice(i, i + 2), 16);
    const channel = (i: number) =>
        Math.round(at(from, i) + (at(to, i) - at(from, i)) * amount)
            .toString(16)
            .padStart(2, "0");
    return `#${channel(1)}${channel(3)}${channel(5)}`;
}

interface FadeTextProps {
    children: string;
    color: string;
    background: string;
}

// Text that fades in. Give it a key to fade again when the words change.
export function FadeText({ children, color, background }: FadeTextProps) {
    const shown = useAppear(240);
    return (
        <text selectable={false} fg={glass.on ? color : mix(background, color, shown)}>
            {children}
        </text>
    );
}
