/**
 * The tabs of the documents in the title bar: one for each document, its name with
 * a dot where it has changes and a button that closes it, and a button for a new one.
 * Plain functions, so that the tests run them.
 */
import { Plus, X } from "lucide";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";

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
  | "new-tab"
  | "close-tab"
  | "next-tab"
  | "previous-tab";

/** The tab bar as HTML. */
export function tabsHtml(list: TabList, locale: Locale = "en"): string {
  const text = textOf(locale);
  return (
    list.tabs
      .map((tab) => {
        const active = tab.id === list.active;
        const name = escapeHtml(tab.name);
        const close = escapeHtml(text("tabs.closeNamed", { name: tab.name }));
        return (
          `<div class="doc-tab" role="tab" data-tab="${tab.id}" aria-selected="${active}" tabindex="${active ? 0 : -1}"` +
          ` title="${name}${tab.dirty ? ` — ${escapeHtml(text("tabs.edited"))}` : ""}">` +
          `<span class="doc-name">${name}</span>` +
          (tab.dirty
            ? '<span class="doc-dirty" aria-hidden="true"></span>'
            : "") +
          `<button type="button" class="doc-close" data-close-tab="${tab.id}" tabindex="-1" aria-label="${close}" title="${close}">${iconSvg(X)}</button>` +
          "</div>"
        );
      })
      .join("") +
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
  if (event.shiftKey) {
    return null;
  }
  const key = event.key.toLowerCase();
  return key === "t" ? "new-tab" : key === "w" ? "close-tab" : null;
}
