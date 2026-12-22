/**
 * The tabs of the documents in the title bar: one for each document, its name with
 * a dot where it has changes and a button that closes it, and a button for a new one.
 * Plain functions, so that the tests run them.
 */
import { Plus, X } from "lucide";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import type { MenuItem } from "./menu.ts";

/** The tabs of the documents, as the main process sends them. */
export interface TabList {
  readonly tabs: readonly {
    readonly id: number;
    readonly name: string;
    readonly dirty: boolean;
  }[];
  readonly active: number;
}

/** What a key does to the tabs: Ctrl+T, Ctrl+W and Ctrl+Tab, which macOS's menu bar runs there. */
export type TabKeyCommand =
  "new-tab" | "close-tab" | "next-tab" | "previous-tab" | "reopen-tab";

/**
 * The names of the tabs told apart: a second of the same name gets 2, a third 3, as
 * "Sample Project 2", where no other tab has that name already.
 */
export function distinctNames(names: readonly string[]): string[] {
  const taken = new Set(names);
  const seen = new Set<string>();
  return names.map((name) => {
    if (!seen.has(name)) {
      seen.add(name);
      return name;
    }
    let count = 2;
    while (taken.has(`${name} ${count}`)) {
      count += 1;
    }
    const distinct = `${name} ${count}`;
    taken.add(distinct);
    return distinct;
  });
}

/** The tab bar as HTML. */
export function tabsHtml(list: TabList, locale: Locale = "en"): string {
  const text = textOf(locale);
  const names = distinctNames(list.tabs.map((tab) => tab.name));
  // The tabs in a row of their own, which scrolls where they don't fit, and the + after it.
  return (
    '<div class="doc-row" role="presentation">' +
    list.tabs
      .map((tab, index) => {
        const active = tab.id === list.active;
        const shown = names[index] as string;
        const name = escapeHtml(shown);
        const close = escapeHtml(text("tabs.closeNamed", { name: shown }));
        const edited = tab.dirty ? escapeHtml(text("tabs.edited")) : "";
        return (
          `<div class="doc-tab" role="tab" data-tab="${tab.id}" aria-selected="${active}" tabindex="${active ? 0 : -1}"` +
          // Its name for a screen reader, without that of the button that closes it.
          ` aria-label="${name}${edited && `, ${edited}`}" title="${name}${edited && ` — ${edited}`}">` +
          `<span class="doc-name">${name}</span>` +
          (tab.dirty
            ? '<span class="doc-dirty" aria-hidden="true"></span>'
            : "") +
          `<button type="button" class="doc-close" data-close-tab="${tab.id}" tabindex="-1" aria-label="${close}" title="${close}">${iconSvg(X)}</button>` +
          "</div>"
        );
      })
      .join("") +
    "</div>" +
    `<button type="button" class="doc-new" data-new-tab aria-label="${escapeHtml(text("tabs.new"))}" title="${escapeHtml(text("tabs.new"))}">${iconSvg(Plus)}</button>`
  );
}

/** The command of the tabs that a key runs, on Windows and Linux; null for none. */
export function tabForKey(
  event: { key: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean },
  platform: string,
): TabKeyCommand | null {
  if (platform === "darwin" || !event.ctrlKey || event.altKey) {
    return null;
  }
  if (event.key === "Tab") {
    return event.shiftKey ? "previous-tab" : "next-tab";
  }
  const key = event.key.toLowerCase();
  if (event.shiftKey) {
    return key === "t" ? "reopen-tab" : null;
  }
  return key === "t" ? "new-tab" : key === "w" ? "close-tab" : null;
}

/** The menu of a tab, which its right click opens. */
export function tabMenu(locale: Locale = "en"): MenuItem[] {
  const text = textOf(locale);
  return [
    { id: "tab-close", label: text("tabs.close") },
    { id: "tab-close-others", label: text("tabs.closeOthers") },
    { id: "tab-duplicate", label: text("tabs.duplicate") },
    { separator: true },
    { id: "tab-reopen", label: text("tabs.reopen") },
  ];
}

/**
 * The place in the row of tabs that a tab dragged to a point takes: before the first
 * tab whose middle lies right of the point, among the others.
 */
export function dropIndex(
  middles: readonly number[],
  dragged: number,
  x: number,
): number {
  const others = middles.filter((_, at) => at !== dragged);
  const before = others.findIndex((middle) => x < middle);
  return before === -1 ? others.length : before;
}
