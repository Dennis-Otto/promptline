/**
 * The sheet of the shortcuts, which F1 or ? opens: each key of the window by what it
 * does, in groups, with the keys of the system that it runs on, ⌘ ⌥ ⇧ on macOS and
 * Ctrl, Alt and Shift elsewhere. Plain functions, so that the tests run them.
 */
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** A shortcut as Electron writes an accelerator, such as "Shift+CmdOrCtrl+Z", and what it does. */
interface Shortcut {
  readonly press: string;
  readonly what: MessageKey;
}

export const SHORTCUTS: readonly {
  readonly title: MessageKey;
  readonly items: readonly Shortcut[];
}[] = [
  {
    title: "shortcuts.file",
    items: [
      { press: "CmdOrCtrl+N", what: "file.new" },
      { press: "CmdOrCtrl+O", what: "file.open" },
      { press: "CmdOrCtrl+S", what: "file.save" },
      { press: "Shift+CmdOrCtrl+S", what: "file.saveAs" },
      { press: "CmdOrCtrl+I", what: "file.import" },
      { press: "CmdOrCtrl+E", what: "file.export" },
    ],
  },
  {
    title: "shortcuts.edit",
    items: [
      { press: "CmdOrCtrl+Z", what: "menu.undo" },
      { press: "Shift+CmdOrCtrl+Z", what: "menu.redo" },
      { press: "CmdOrCtrl+X", what: "menu.cut" },
      { press: "CmdOrCtrl+C", what: "menu.copy" },
      { press: "CmdOrCtrl+V", what: "menu.paste" },
      { press: "CmdOrCtrl+D", what: "menu.duplicate" },
      { press: "Delete", what: "menu.delete" },
      { press: "CmdOrCtrl+A", what: "menu.selectAll" },
      { press: "CmdOrCtrl+G", what: "menu.group" },
      { press: "Shift+CmdOrCtrl+G", what: "menu.ungroup" },
      { press: "Shift+CmdOrCtrl+]", what: "menu.front" },
      { press: "CmdOrCtrl+]", what: "menu.forward" },
      { press: "CmdOrCtrl+[", what: "menu.backward" },
      { press: "Shift+CmdOrCtrl+[", what: "menu.back" },
      { press: "Arrows", what: "shortcuts.nudge" },
      { press: "Shift+Arrows", what: "shortcuts.nudgeFar" },
      { press: "Escape", what: "shortcuts.escape" },
    ],
  },
  {
    title: "shortcuts.fields",
    items: [
      { press: "UpDown", what: "shortcuts.step" },
      { press: "Shift+UpDown", what: "shortcuts.stepFar" },
      { press: "Alt+UpDown", what: "shortcuts.stepFine" },
      { press: "=", what: "shortcuts.formula" },
      { press: "Enter", what: "shortcuts.enter" },
      { press: "Escape", what: "shortcuts.cancelPick" },
    ],
  },
  {
    title: "tools.tools",
    items: [
      { press: "V", what: "tools.select" },
      { press: "P", what: "tools.pen" },
      { press: "R", what: "tools.rectangle" },
      { press: "E", what: "tools.ellipse" },
      { press: "T", what: "tools.text" },
      { press: "M", what: "tools.measure" },
      { press: "H", what: "tools.hand" },
    ],
  },
  {
    title: "shortcuts.view",
    items: [
      { press: "Shift+1", what: "menu.zoomFit" },
      { press: "Shift+2", what: "menu.zoomSelection" },
      { press: "CmdOrCtrl+=", what: "window.zoomIn" },
      { press: "CmdOrCtrl+-", what: "window.zoomOut" },
      { press: "CmdOrCtrl+Wheel", what: "shortcuts.zoom" },
      { press: "Middle", what: "shortcuts.pan" },
      { press: "SpaceDrag", what: "shortcuts.pan" },
      { press: "CmdOrCtrl+K", what: "palette.searchLabel" },
      { press: "F1", what: "shortcuts.title" },
    ],
  },
];

const MAC_KEYS: Record<string, string> = {
  CmdOrCtrl: "⌘",
  Shift: "⇧",
  Alt: "⌥",
  Delete: "⌫",
  Escape: "esc",
};

/** The keys of a shortcut as the system writes them: ⇧⌘Z on macOS, Ctrl+Shift+Z elsewhere. */
export function keysOf(
  keys: string,
  platform: string,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const words: Record<string, string> = {
    Arrows: "← ↑ → ↓",
    UpDown: "↑ ↓",
    Wheel: text("shortcuts.wheel"),
    Middle: text("shortcuts.middle"),
    SpaceDrag: text("shortcuts.spaceDrag"),
  };
  const parts = keys.split("+").map((part) => words[part] ?? part);
  if (platform === "darwin") {
    return parts.map((part) => MAC_KEYS[part] ?? part).join("");
  }
  // Ctrl first, as Windows and Linux write them.
  const ordered = [
    ...parts.filter((part) => part === "CmdOrCtrl"),
    ...parts.filter((part) => part !== "CmdOrCtrl"),
  ];
  return ordered
    .map((part) =>
      part === "CmdOrCtrl"
        ? "Ctrl"
        : part === "Delete"
          ? text("shortcuts.delete")
          : part === "Escape"
            ? "Esc"
            : part,
    )
    .join("+");
}

/** The sheet as HTML: a list for each group, each shortcut with its keys. */
export function shortcutsHtml(platform: string, locale: Locale = "en"): string {
  const text = textOf(locale);
  return SHORTCUTS.map(
    (group) =>
      `<section><h3>${escapeHtml(text(group.title))}</h3><dl>${group.items
        .map(
          (item) =>
            `<dt>${escapeHtml(text(item.what))}</dt><dd><kbd>${escapeHtml(keysOf(item.press, platform, locale))}</kbd></dd>`,
        )
        .join("")}</dl></section>`,
  ).join("");
}
