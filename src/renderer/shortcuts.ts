/**
 * The sheet of the shortcuts, which F1 or ? opens: each key of the window by what it
 * does, in groups, with the keys of the system that it runs on, ⌘ ⌥ ⇧ on macOS and
 * Ctrl, Alt and Shift elsewhere. Plain functions, so that the tests run them.
 */
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import type { MenuItem } from "./menu.ts";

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
      { press: "CmdOrCtrl+,", what: "file.settings" },
      { press: "CmdOrCtrl+T", what: "tabs.new" },
      { press: "CmdOrCtrl+W", what: "tabs.close" },
      { press: "Shift+CmdOrCtrl+T", what: "tabs.reopen" },
      { press: "Ctrl+Tab", what: "tabs.next" },
      { press: "Ctrl+Shift+Tab", what: "tabs.previous" },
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
      { press: "Shift+CmdOrCtrl+V", what: "menu.pasteInPlace" },
      { press: "CmdOrCtrl+D", what: "menu.duplicate" },
      { press: "Delete", what: "menu.delete" },
      { press: "CmdOrCtrl+A", what: "menu.selectAll" },
      { press: "CmdOrCtrl+G", what: "menu.group" },
      { press: "Shift+CmdOrCtrl+G", what: "menu.ungroup" },
      { press: "CmdOrCtrl+J", what: "menu.join" },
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
      { press: "Shift+0", what: "menu.zoomActual" },
      { press: "CmdOrCtrl+=", what: "window.zoomIn" },
      { press: "CmdOrCtrl+-", what: "window.zoomOut" },
      { press: "CmdOrCtrl+Wheel", what: "shortcuts.zoom" },
      { press: "Middle", what: "shortcuts.pan" },
      { press: "SpaceDrag", what: "shortcuts.pan" },
      { press: "CmdOrCtrl+K", what: "palette.searchLabel" },
      { press: "CmdOrCtrl+F", what: "menu.chatFind" },
      { press: "Shift+CmdOrCtrl+D", what: "menu.dictate" },
      { press: "F6", what: "shortcuts.nextPart" },
      { press: "Shift+F6", what: "shortcuts.previousPart" },
      { press: "F1", what: "shortcuts.title" },
    ],
  },
];

/**
 * Whether the user's keyboard has a key for "[" and "]", by the characters of its keys
 * as the browser tells them; where it tells none, by the language: a German keyboard
 * types them with AltGr, which no shortcut takes beside Ctrl.
 */
export function typesBrackets(
  keys: readonly string[],
  locale: Locale,
): boolean {
  return keys.length > 0 ? keys.includes("]") : locale !== "de";
}

/**
 * A shortcut as the user's keyboard types it: Ctrl+Page Up and Page Down, which run the
 * same as Ctrl+] and Ctrl+[, where it has no key for the brackets.
 */
export function shortcutHere(accelerator: string, brackets: boolean): string {
  return brackets
    ? accelerator
    : accelerator.replace(/\]$/, "PageUp").replace(/\[$/, "PageDown");
}

/** The items of a menu, each with its shortcut as the user's keyboard types it. */
export function menuHere(
  items: readonly MenuItem[],
  brackets: boolean,
): MenuItem[] {
  return items.map((item) =>
    "accelerator" in item && item.accelerator
      ? { ...item, accelerator: shortcutHere(item.accelerator, brackets) }
      : item,
  );
}

const MAC_KEYS: Record<string, string> = {
  CmdOrCtrl: "⌘",
  Ctrl: "⌃",
  Shift: "⇧",
  Alt: "⌥",
  Delete: "⌫",
  Escape: "esc",
  PageUp: "⇞",
  PageDown: "⇟",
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
  const named: Record<string, string> = {
    CmdOrCtrl: "Ctrl",
    Delete: text("shortcuts.delete"),
    Escape: "Esc",
    PageUp: text("shortcuts.pageUp"),
    PageDown: text("shortcuts.pageDown"),
  };
  return ordered.map((part) => named[part] ?? part).join("+");
}

/**
 * The sheet as HTML: a list for each group, each shortcut with its keys, those of a
 * keyboard with a key for the brackets or without one.
 */
export function shortcutsHtml(
  platform: string,
  locale: Locale = "en",
  brackets = true,
): string {
  const text = textOf(locale);
  return SHORTCUTS.map(
    (group) =>
      `<section><h3>${escapeHtml(text(group.title))}</h3><dl>${group.items
        .map(
          (item) =>
            `<dt>${escapeHtml(text(item.what))}</dt><dd><kbd>${escapeHtml(keysOf(shortcutHere(item.press, brackets), platform, locale))}</kbd></dd>`,
        )
        .join("")}</dl></section>`,
  ).join("");
}
