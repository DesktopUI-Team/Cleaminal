/* @jsxImportSource @opentui/react */
// Adapted from the termcn Tabs component (MIT, see THIRD_PARTY_NOTICES.md).
// Changed to a mouse driven tab bar that binds no keys, because Tab and the
// arrow keys belong to the shell. A marker under the tabs slides to the one in use.
import { useTerminalDimensions } from "@opentui/react";
import { useRef, useState } from "react";

import { glass } from "@/glass";
import { FadeText, mix, useAppear, useTween } from "@/motion";
import type { Palette } from "@/theme";

export interface Tab {
  key: string;
  label: string;
  busy: boolean;
}

export interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  colors: Palette;
  onTabChange: (key: string) => void;
  onClose: (key: string) => void;
  onAdd: () => void;
  // Asks for the list of shells, to open under the given column.
  onPickShell: (column: number) => void;
  onRename: (key: string) => void;
  onCommands: () => void;
  onSettings: () => void;
  notice?: string;
  // Set only while there is a newer version.
  update?: string;
  onUpdate: () => void;
}

const HINT = "Alt+P commands";

// Long folder names are cut so that more tabs fit.
const shorten = (label: string, room: number) =>
  label.length > room ? `${label.slice(0, room - 1)}…` : label;

interface TabItemProps {
  text: string;
  width: number;
  active: boolean;
  busy: boolean;
  colors: Palette;
  onSelect: () => void;
  onClose: () => void;
}

const TabItem = ({ text, width, active, busy, colors, onSelect, onClose }: TabItemProps) => {
  const [hovered, setHovered] = useState(false);
  const lit = useTween(active ? 1 : hovered ? 0.6 : 0, 140);
  const shown = useAppear(200);
  const background = mix(colors.background, colors.selection, lit);

  return (
    <box
      flexDirection="row"
      width={width}
      marginRight={1}
      backgroundColor={background}
      onMouseDown={onSelect}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
    >
      <text selectable={false} fg={busy ? colors.accent : background}>
        {busy ? "•" : " "}
      </text>
      <text selectable={false} fg={mix(background, mix(colors.faint, colors.text, lit), glass.on ? 1 : shown)}>
        {text}
      </text>
      <box
        paddingLeft={1}
        onMouseDown={(event) => {
          event.stopPropagation();
          onClose();
        }}
      >
        <text selectable={false} fg={active || hovered ? colors.faint : background}>
          {active || hovered ? "×" : " "}
        </text>
      </box>
    </box>
  );
};

export const Tabs = ({
  tabs,
  activeTab,
  colors,
  onTabChange,
  onClose,
  onAdd,
  onPickShell,
  onRename,
  onCommands,
  onSettings,
  notice,
  update,
  onUpdate,
}: TabsProps) => {
  const { width } = useTerminalDimensions();
  const [addHovered, setAddHovered] = useState(false);
  const [pickHovered, setPickHovered] = useState(false);
  const clicked = useRef({ key: "", at: 0 });

  // Clicking a tab twice quickly renames it.
  function select(key: string) {
    const twice = clicked.current.key === key && Date.now() - clicked.current.at < 400;
    clicked.current = { key, at: Date.now() };
    onTabChange(key);
    if (twice) {
      onRename(key);
    }
  }

  // Each tab is a dot, its text, a space, the close mark and a trailing space.
  const button = update ? update.length + 5 : 0;
  const room = Math.floor((width - HINT.length - 21 - button) / tabs.length) - 5;
  const items = tabs.map((tab, i) => {
    const text = room < 4 ? `${i + 1}` : `${i + 1} ${shorten(tab.label, Math.min(room, 22) - 2)}`;
    return { ...tab, text, width: text.length + 4 };
  });

  const activeIndex = items.findIndex((tab) => tab.key === activeTab);
  const offset = items.slice(0, Math.max(0, activeIndex)).reduce((sum, tab) => sum + tab.width + 1, 1);
  // Where "+" is, just after the last tab.
  const added = items.reduce((sum, tab) => sum + tab.width + 1, 1);
  const markerLeft = Math.round(useTween(offset, 200));
  const markerWidth = Math.round(useTween(items[activeIndex]?.width ?? 0, 200));

  return (
    <box flexDirection="column" flexShrink={0} height={2}>
      <box flexDirection="row" height={1} paddingLeft={1}>
        {items.map((tab) => (
          <TabItem
            key={tab.key}
            text={tab.text}
            width={tab.width}
            active={tab.key === activeTab}
            busy={tab.busy}
            colors={colors}
            onSelect={() => select(tab.key)}
            onClose={() => onClose(tab.key)}
          />
        ))}
        <box
          width={3}
          justifyContent="center"
          backgroundColor={addHovered ? colors.selection : colors.background}
          onMouseDown={onAdd}
          onMouseOver={() => setAddHovered(true)}
          onMouseOut={() => setAddHovered(false)}
        >
          <text selectable={false} fg={addHovered ? colors.text : colors.faint}>
            {" + "}
          </text>
        </box>
        <box
          width={2}
          backgroundColor={pickHovered ? colors.selection : colors.background}
          onMouseDown={() => onPickShell(added)}
          onMouseOver={() => setPickHovered(true)}
          onMouseOut={() => setPickHovered(false)}
        >
          <text selectable={false} fg={pickHovered ? colors.text : colors.faint}>
            {"▾ "}
          </text>
        </box>
        <box flexGrow={1} />
        {update ? (
          <box paddingX={1} marginRight={3} backgroundColor={colors.accent} onMouseDown={onUpdate}>
            <text selectable={false} fg={colors.background}>
              {update}
            </text>
          </box>
        ) : null}
        <box paddingRight={3} onMouseDown={onSettings}>
          <text selectable={false} fg={colors.faint}>
            Settings
          </text>
        </box>
        <box paddingRight={2} onMouseDown={onCommands}>
          <FadeText key={notice ?? HINT} color={notice ? colors.text : colors.faint} background={colors.background}>
            {notice ?? HINT}
          </FadeText>
        </box>
      </box>
      <box flexDirection="row" height={1}>
        <text selectable={false} fg={colors.selection}>
          {"─".repeat(markerLeft)}
        </text>
        <text selectable={false} fg={colors.accent}>
          {"━".repeat(markerWidth)}
        </text>
        <text selectable={false} fg={colors.selection}>
          {"─".repeat(Math.max(0, width - markerLeft - markerWidth))}
        </text>
      </box>
    </box>
  );
};
