/**
 * The chat of a tab as the main process sends it to a window: whole the first time,
 * then, as the tab shows again, only the entries after those that the window has of
 * the chat that it got of the tab last. A switch of tabs sent the whole chat each
 * time, 42 MB for a long chat with pictures, which held the main process for a fifth of
 * a second and the page for as long again.
 */
import { type AsJson, asJson, fromJson } from "./as-json.ts";
import type { ChatEntry, ChatLog } from "./chat-log.ts";

/**
 * A chat for a window, with a number of its own: the chat whole, or `on` the chat of
 * the number `base` of the same tab that the window got, the entries after `kept`
 * entries of it from its entry `skip` on, as the oldest go past the most that a chat
 * keeps; the rest of the chat as it is. A whole chat comes as its JSON, each of its
 * pictures once.
 */
export type ChatMessage = {
  readonly number: number;
  /** The tab whose chat this is; none before the tabs are made. */
  readonly tab?: number | undefined;
} & (
  | { readonly whole: AsJson }
  | {
      readonly log: ChatLog;
      readonly on: {
        readonly base: number;
        readonly skip: number;
        readonly kept: number;
      };
    }
);

/** How many tabs a window keeps the chat of, as it keeps their documents. */
export const KEPT_CHATS = 8;

/** The chats of the last tabs shown, each with its number. */
export class KeptChats {
  readonly #kept = new Map<number, { log: ChatLog; number: number }>();

  /** The chat kept of a tab, with its number; a chat of no tab is one of its own. */
  of(tab: number | undefined): { log: ChatLog; number: number } | undefined {
    return this.#kept.get(tab ?? -1);
  }

  /** Forgets the chat of a tab that closed. */
  forget(tab: number): void {
    this.#kept.delete(tab);
  }

  /** Forgets the chats of all tabs. */
  clear(): void {
    this.#kept.clear();
  }

  /** Keeps the chat of a tab as its last, and forgets the tab shown longest ago. */
  keep(tab: number | undefined, log: ChatLog, number: number): void {
    const key = tab ?? -1;
    this.#kept.delete(key);
    this.#kept.set(key, { log, number });
    for (const old of this.#kept.keys()) {
      if (this.#kept.size <= KEPT_CHATS) {
        break;
      }
      this.#kept.delete(old);
    }
  }
}

/**
 * Where in the entries of a chat before those of the chat after start, and how many of
 * them are the very same: the chat after goes on from it, its oldest gone past the most
 * that a chat keeps.
 */
function sameRun(
  before: readonly ChatEntry[],
  after: readonly ChatEntry[],
): { skip: number; kept: number } {
  const skip = after.length > 0 ? before.indexOf(after[0] as ChatEntry) : -1;
  if (skip < 0) {
    return { skip: 0, kept: 0 };
  }
  const most = Math.min(before.length - skip, after.length);
  let kept = 0;
  while (kept < most && before[skip + kept] === after[kept]) {
    kept += 1;
  }
  return { skip, kept };
}

/** The chats that the main process sent each window, by its contents. */
export class ChatFeed {
  readonly #sent = new WeakMap<object, KeptChats>();
  #count = 0;

  /**
   * The message that shows a window the chat of a tab: the entries after those that it
   * has of the chat that it got of the tab last, else the chat whole.
   */
  message(window: object, tab: number | undefined, log: ChatLog): ChatMessage {
    let sent = this.#sent.get(window);
    if (!sent) {
      sent = new KeptChats();
      this.#sent.set(window, sent);
    }
    const last = sent.of(tab);
    this.#count += 1;
    sent.keep(tab, log, this.#count);
    const { skip, kept } = last
      ? sameRun(last.log.entries, log.entries)
      : { skip: 0, kept: 0 };
    return last && kept > 0
      ? {
          number: this.#count,
          tab,
          log: { ...log, entries: log.entries.slice(kept) },
          on: { base: last.number, skip, kept },
        }
      : { number: this.#count, tab, whole: asJson(log) };
  }

  /** Forgets all that a window had, as it asked for the chat whole. */
  forget(window: object): void {
    this.#sent.delete(window);
  }
}

/**
 * The chats of a window as the messages of the main process make them. A message on a
 * chat that the window doesn't have, as after its page loaded again, asks for the chat
 * whole, and forgets all it kept: the main process forgets it as well.
 */
export class ChatStream {
  readonly #whole: () => Promise<ChatLog>;
  readonly #show: (log: ChatLog) => void;
  readonly #kept = new KeptChats();
  #asking = false;

  /**
   * @param whole asks the main process for the chat whole, of the tab that shows.
   * @param show shows a chat.
   */
  constructor(whole: () => Promise<ChatLog>, show: (log: ChatLog) => void) {
    this.#whole = whole;
    this.#show = show;
  }

  /** Takes a message of the main process, and shows its chat. */
  take(message: ChatMessage): void {
    if ("whole" in message) {
      const log = fromJson<ChatLog>(message.whole);
      this.#kept.keep(message.tab, log, message.number);
      this.#show(log);
      return;
    }
    const { on } = message;
    const last = this.#kept.of(message.tab);
    if (last && last.number === on.base) {
      const log: ChatLog = {
        ...message.log,
        entries: [
          ...last.log.entries.slice(on.skip, on.skip + on.kept),
          ...message.log.entries,
        ],
      };
      this.#kept.keep(message.tab, log, message.number);
      this.#show(log);
      return;
    }
    // The chat whole is the newest there is: what comes meanwhile is in it already.
    if (!this.#asking) {
      this.#asking = true;
      this.#kept.clear();
      this.#whole().then(
        (log) => {
          this.#asking = false;
          this.#show(log);
        },
        () => {
          // The next chat asks again.
          this.#asking = false;
        },
      );
    }
  }

  /** Forgets the chat of a tab that closed. */
  forget(tab: number): void {
    this.#kept.forget(tab);
  }
}
