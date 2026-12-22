/**
 * The search of commands, which Ctrl+K or ⌘K and the button of the title bar open: one
 * field that finds every command that can run on the selection now, by its name in
 * German or English or another word for it, the last used first, and Enter runs it;
 * what finds no command goes to the chat, as Promptline is made around it. The
 * recipes of the user come along. Plain functions, so that the tests run them without
 * a page.
 */
import { type Locale, textOf } from "../shared/i18n.ts";
import {
  COMMANDS,
  type CommandId,
  canRun,
  commandLabel,
  commandOf,
  commandScore,
  folded,
  type Offered,
  type Task,
} from "./commands.ts";
import { escapeHtml } from "./html.ts";
import { shortcutHere } from "./shortcuts.ts";

export { folded };

/** A command as the search offers it. */
export interface CommandEntry {
  readonly kind: "command";
  readonly label: string;
  readonly id: CommandId;
  readonly task: Task;
  readonly accelerator?: string;
  /** Whether it is among those used last. */
  readonly recent?: boolean;
}

/** What the search offers: the chat, a command or a recipe. */
export type PaletteEntry =
  | { readonly kind: "ask"; readonly label: string; readonly prompt: string }
  | CommandEntry
  | { readonly kind: "recipe"; readonly label: string; readonly id: string };

/** The most entries that the search lists at once. */
export const MAX_ENTRIES = 40;

/**
 * The entries of the search: the commands that can run now, those used last first,
 * then the recipes, then the other commands in the order of the list.
 */
export function paletteEntries(
  offered: Offered,
  recipes: readonly { readonly id: string; readonly name: string }[],
  recent: readonly string[] = [],
  locale: Locale = "en",
): PaletteEntry[] {
  const commands = COMMANDS.filter((command) => canRun(command, offered)).map(
    (command): CommandEntry => ({
      kind: "command",
      label: commandLabel(command, locale).replace(/\s*…$/, ""),
      id: command.id,
      task: command.task,
      ...(command.accelerator ? { accelerator: command.accelerator } : {}),
      ...(recent.includes(command.id) ? { recent: true } : {}),
    }),
  );
  const used = recent.flatMap((id) =>
    commands.filter((entry) => entry.id === id),
  );
  return [
    ...used,
    ...recipes.map(
      (recipe): PaletteEntry => ({
        kind: "recipe",
        label: recipe.name,
        id: recipe.id,
      }),
    ),
    ...commands.filter((entry) => !used.includes(entry)),
  ];
}

/**
 * What the search shows for what was typed: the commands and recipes that each word
 * typed names, the best first, where one used last counts as fitting better, then the
 * question to the chat; all of them where nothing is typed yet.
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
  const scored = entries.flatMap(
    (entry, at): { entry: PaletteEntry; score: number; at: number }[] => {
      if (entry.kind === "command") {
        const score = commandScore(commandOf(entry.id), typed, locale);
        return score === null
          ? []
          : [{ entry, score: score - (entry.recent ? 2 : 0), at }];
      }
      // A recipe by the words of its name, one whose name starts with them first.
      const name = folded(entry.label);
      if (!words.every((word) => name.includes(word))) {
        return [];
      }
      return [
        { entry, score: name.startsWith(words[0] as string) ? 0 : 1, at },
      ];
    },
  );
  scored.sort((a, b) => a.score - b.score || a.at - b.at);
  return [
    ...scored.map(({ entry }) => entry).slice(0, MAX_ENTRIES - 1),
    {
      kind: "ask" as const,
      label: textOf(locale)("palette.ask", { prompt: typed }),
      prompt: typed,
    },
  ];
}

/** A shortcut as the search shows it, for the platform. */
export function shortcutText(accelerator: string, mac: boolean): string {
  return accelerator
    .replace("CmdOrCtrl", mac ? "⌘" : "Ctrl")
    .replace("Shift", mac ? "⇧" : "Shift")
    .replace("Alt", mac ? "⌥" : "Alt")
    .replace(/\+/g, mac ? "" : "+");
}

/**
 * The list of the search as HTML, the active entry marked, each with its task and its
 * shortcut, as a keyboard with a key for the brackets or without one types it.
 */
export function paletteHtml(
  shown: readonly PaletteEntry[],
  active: number,
  locale: Locale = "en",
  mac = false,
  brackets = true,
): string {
  const text = textOf(locale);
  if (shown.length === 0) {
    return `<div class="none">${escapeHtml(text("palette.none"))}</div>`;
  }
  return shown
    .map((entry, at) => {
      const kind = text(
        entry.kind === "command"
          ? `task.${entry.task}`
          : `palette.kind.${entry.kind}`,
      );
      const keys =
        entry.kind === "command" && entry.accelerator
          ? `<kbd>${escapeHtml(shortcutText(shortcutHere(entry.accelerator, brackets), mac))}</kbd>`
          : "";
      return (
        `<div role="option" id="palette-${at}" data-at="${at}" class="entry ${entry.kind}${entry.kind === "command" && entry.recent ? " recent" : ""}"${at === active ? ' aria-selected="true"' : ""}>` +
        `<span class="label">${escapeHtml(entry.label)}</span>` +
        `<span class="kind">${escapeHtml(kind)}</span>${keys}</div>`
      );
    })
    .join("");
}
