import { ChatRows } from "../src/renderer/chat-rows.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { type Text, textOf } from "../src/shared/i18n.ts";

/** The whole chat as the window draws it, in one piece, without the places of its entries. */
export function wholeChat(
  entries: readonly ChatEntry[],
  text: Text = textOf("en"),
): string {
  return new ChatRows(entries)
    .html(0, entries.length, text)
    .replace(/ data-entry="\d+"/g, "");
}
