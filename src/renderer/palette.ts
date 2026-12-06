/**
 * The palette of commands, which Ctrl+K or ⌘K opens: one field that asks the chat
 * first, as Promptline is made around it, and below finds every command of the menus,
 * the recipes of the user and the panels by a few letters of their names. Plain
 * functions, so that the tests run them without a page.
 */
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import type { MenuCommand, MenuItem } from "./menu.ts";

/** The panels of the sidebar, which the palette opens. */
export const PALETTE_PANELS = [
  "chat",
  "layers",
  "inspector",
  "history",
  "features",
] as const;
export type PalettePanel = (typeof PALETTE_PANELS)[number];

/** What the palette offers: the chat, a command, a recipe or a panel. */
export type PaletteEntry =
  | { readonly kind: "ask"; readonly label: string; readonly prompt: string }
  | {
      readonly kind: "command";
      readonly label: string;
      readonly command: MenuCommand;
      readonly accelerator?: string;
    }
  | { readonly kind: "recipe"; readonly label: string; readonly id: string }
  | {
      readonly kind: "panel";
      readonly label: string;
      readonly panel: PalettePanel;
    };

/** The most entries that the palette lists at once. */
export const MAX_ENTRIES = 40;

/**
 * The entries of the palette: the commands of the menus that can run now, each once,
 * the recipes, and the panels.
 */
export function paletteEntries(
  menus: readonly (readonly MenuItem[])[],
  recipes: readonly { readonly id: string; readonly name: string }[],
  locale: Locale = "en",
): PaletteEntry[] {
  const text = textOf(locale);
  const seen = new Set<string>();
  const commands = menus.flat().flatMap((item): PaletteEntry[] => {
    if ("separator" in item || item.enabled === false || seen.has(item.id)) {
      return [];
    }
    seen.add(item.id);
    return [
      {
        kind: "command",
        label: item.label.replace(/…$|\s…$/, "").trim(),
        command: item.id,
        ...(item.accelerator ? { accelerator: item.accelerator } : {}),
      },
    ];
  });
  return [
    ...recipes.map(
      (recipe): PaletteEntry => ({
        kind: "recipe",
        label: recipe.name,
        id: recipe.id,
      }),
    ),
    ...commands,
    ...PALETTE_PANELS.map(
      (panel): PaletteEntry => ({
        kind: "panel",
        label: text(`palette.panel.${panel}`),
        panel,
      }),
    ),
  ];
}

/** A text as the search compares it: lower case, without accents. */
export function folded(words: string): string {
  return words.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * What the palette shows for what was typed: first the question to the chat, then
 * the entries whose name has each word typed, those that start with it first; all of
 * them, recipes first, where nothing is typed yet.
 */
export function searchPalette(
  entries: readonly PaletteEntry[],
  query: string,
  locale: Locale = "en",
): PaletteEntry[] {
  const typed = query.trim();
  if (!typed) {
    return entries.slice(0, MAX_ENTRIES);
  }
  const words = folded(typed).split(/\s+/);
  const scored = entries.flatMap((entry) => {
    const name = folded(entry.label);
    if (!words.every((word) => name.includes(word))) {
      return [];
    }
    // A name that starts with the first word comes first, then a word of it that does.
    const first = words[0] as string;
    const score = name.startsWith(first)
      ? 0
      : name.split(/[\s\-–·]+/).some((part) => part.startsWith(first))
        ? 1
        : 2;
    return [{ entry, score }];
  });
  scored.sort((a, b) => a.score - b.score);
  return [
    {
      kind: "ask",
      label: textOf(locale)("palette.ask", { prompt: typed }),
      prompt: typed,
    },
    ...scored.map(({ entry }) => entry).slice(0, MAX_ENTRIES - 1),
  ];
}

/** A shortcut as the palette shows it, for the platform. */
export function shortcutText(accelerator: string, mac: boolean): string {
  return accelerator
    .replace("CmdOrCtrl", mac ? "⌘" : "Ctrl")
    .replace("Shift", mac ? "⇧" : "Shift")
    .replace("Alt", mac ? "⌥" : "Alt")
    .replace(/\+/g, mac ? "" : "+");
}

/** The list of the palette as HTML, the active entry marked. */
export function paletteHtml(
  shown: readonly PaletteEntry[],
  active: number,
  locale: Locale = "en",
  mac = false,
): string {
  const text = textOf(locale);
  if (shown.length === 0) {
    return `<div class="none">${escapeHtml(text("palette.none"))}</div>`;
  }
  return shown
    .map((entry, at) => {
      const kind = text(`palette.kind.${entry.kind}`);
      const keys =
        entry.kind === "command" && entry.accelerator
          ? `<kbd>${escapeHtml(shortcutText(entry.accelerator, mac))}</kbd>`
          : "";
      return (
        `<div role="option" id="palette-${at}" data-at="${at}" class="entry ${entry.kind}"${at === active ? ' aria-selected="true"' : ""}>` +
        `<span class="label">${escapeHtml(entry.label)}</span>` +
        `<span class="kind">${escapeHtml(kind)}</span>${keys}</div>`
      );
    })
    .join("");
}
