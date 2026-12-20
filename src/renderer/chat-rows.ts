/**
 * A long chat as the window draws it: from its newest end, a block at a time, the older
 * blocks as the user scrolls up, so that a chat of a thousand entries with many pictures
 * opens at once. Each row is marked with the place of its entry in the log, by which the
 * search of the chat and the sheet of its pictures find an entry that isn't drawn yet,
 * draw its part of the chat and go there.
 */
import type { ChatEntry } from "../shared/chat-log.ts";
import type { Text } from "../shared/i18n.ts";
import { type ChatContext, chatContext, chatEntryHtml } from "./page.ts";

/** The most that a block of the chat holds: each row counts 1, one of pictures PICTURE_WEIGHT. */
export const BLOCK_WEIGHT = 40;

/** What a row of pictures counts in a block, as its pictures take longer to lay out. */
export const PICTURE_WEIGHT = 4;

/** How much the row of an entry counts in a block: nothing for an entry that draws none. */
function weightOf(entry: ChatEntry, at: number, context: ChatContext): number {
  switch (entry.type) {
    case "tool":
      return context.tools.has(at) ? 1 : 0;
    case "tool-result":
      return 0;
    case "done":
      return entry.ok ? 0 : 1;
    case "picture":
    case "pictures":
    case "views":
      return PICTURE_WEIGHT;
    default:
      return 1;
  }
}

/** The rows of the entries of a chat, drawn a block at a time. */
export class ChatRows {
  readonly entries: readonly ChatEntry[];
  readonly #context: ChatContext;
  readonly #weights: readonly number[];

  constructor(entries: readonly ChatEntry[]) {
    this.entries = entries;
    this.#context = chatContext(entries);
    this.#weights = entries.map((entry, at) =>
      weightOf(entry, at, this.#context),
    );
  }

  /** How many entries the chat has. */
  get count(): number {
    return this.entries.length;
  }

  /** The place of the stop at a limit that the chat ends with, whose row offers to go on; -1 for none. */
  get limit(): number {
    return this.#context.limit;
  }

  /**
   * The rows of the entries from one place to another, as HTML, each marked with the
   * place of its entry in data-entry.
   */
  html(from: number, to: number, text: Text): string {
    let html = "";
    for (let at = from; at < to; at += 1) {
      const row = chatEntryHtml(this.entries, at, this.#context, text);
      if (row) {
        html += row.replace(/^<li\b/, `<li data-entry="${at}"`);
      }
    }
    return html;
  }

  /**
   * Where the block of the chat starts that ends before a place: back from it until
   * its rows weigh BLOCK_WEIGHT, or the start of the chat; one entry at least.
   */
  blockStart(end: number): number {
    let weight = 0;
    let at = end;
    while (at > 0 && (at === end || weight < BLOCK_WEIGHT)) {
      at -= 1;
      weight += this.#weights[at] as number;
    }
    return at;
  }

  /**
   * The place of the newest slideshow before a place that shows a picture by its
   * file, where the choice of a phone finds it; -1 for none.
   */
  slideshowWith(path: string, before: number = this.count): number {
    for (let at = Math.min(before, this.count) - 1; at >= 0; at -= 1) {
      const entry = this.entries[at] as ChatEntry;
      if (
        entry.type === "pictures" &&
        entry.pictures.some((picture) => picture.path === path)
      ) {
        return at;
      }
    }
    return -1;
  }
}
