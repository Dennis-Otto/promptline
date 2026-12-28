import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import type { ChatEntry, ChatLog } from "../src/shared/chat-log.ts";
import {
  ChatFeed,
  type ChatMessage,
  ChatStream,
  KEPT_CHATS,
  KeptChats,
} from "../src/shared/chat-patch.ts";

/** An entry of the chat, the very same object for the same words, as the chat keeps each. */
const entries = new Map<string, ChatEntry>();
const said = (text: string): ChatEntry => {
  const known = entries.get(text) ?? { type: "text", text };
  entries.set(text, known);
  return known;
};

function chat(...entries: ChatEntry[]): ChatLog {
  return { session: "s-1", entries };
}

/** A stream whose chats shown are listed, and whose asks for the chat whole are counted. */
function stream(whole: () => Promise<ChatLog> = async () => chat()) {
  const shown: ChatLog[] = [];
  let asked = 0;
  const chats = new ChatStream(
    () => {
      asked += 1;
      return whole();
    },
    (log) => shown.push(log),
  );
  return { chats, shown, asked: () => asked };
}

describe("KeptChats", () => {
  it("keeps the chat of the tabs shown last, and of no tab as one of its own", () => {
    const kept = new KeptChats();
    for (let tab = 0; tab <= KEPT_CHATS; tab += 1) {
      kept.keep(tab, chat(), tab + 1);
    }
    assert.equal(kept.of(0), undefined);
    assert.equal(kept.of(KEPT_CHATS)?.number, KEPT_CHATS + 1);
    kept.keep(undefined, chat(said("x")), 99);
    assert.equal(kept.of(undefined)?.number, 99);
    kept.forget(KEPT_CHATS);
    assert.equal(kept.of(KEPT_CHATS), undefined);
    kept.clear();
    assert.equal(kept.of(undefined), undefined);
  });
});

describe("ChatFeed and ChatStream", () => {
  it("send a tab shown again only the entries that came since, and a new chat whole", () => {
    const feed = new ChatFeed();
    const window = {};
    const { chats, shown } = stream();
    const first = chat(said("a"), said("b"));
    const whole = feed.message(window, 1, first);
    assert.ok("whole" in whole);
    chats.take(whole);
    chats.take(feed.message(window, 2, chat(said("other"))));
    // Tab 1 again, with an entry more: only that one goes.
    const longer = { ...first, entries: [...first.entries, said("c")] };
    const patch = feed.message(window, 1, longer);
    assert.ok("on" in patch);
    assert.deepEqual(patch.on, { base: whole.number, skip: 0, kept: 2 });
    assert.deepEqual(patch.log.entries, [said("c")]);
    chats.take(patch);
    assert.deepEqual(shown.at(-1), longer);
    // The same chat again: nothing of it goes.
    const same = feed.message(window, 1, longer);
    assert.ok("on" in same);
    assert.deepEqual(same.log.entries, []);
    chats.take(same);
    assert.deepEqual(shown.at(-1), longer);
    // The oldest gone past the most that a chat keeps: the rest goes on from there.
    const on = { ...longer, entries: [...longer.entries.slice(1), said("d")] };
    const shifted = feed.message(window, 1, on);
    assert.ok("on" in shifted);
    assert.deepEqual([shifted.on.skip, shifted.on.kept], [1, 2]);
    assert.deepEqual(shifted.log.entries, [said("d")]);
    chats.take(shifted);
    assert.deepEqual(shown.at(-1), on);
    // A chat with none of the same entries, as of a project opened in the tab: whole.
    const opened = chat(said("new"));
    const replaced = feed.message(window, 1, opened);
    assert.ok("whole" in replaced);
    chats.take(replaced);
    assert.deepEqual(shown.at(-1), opened);
    // Another window gets its own first chat whole.
    assert.ok("whole" in feed.message({}, 1, longer));
  });

  it("make the chat of the main process from any run of chats of tabs", async () => {
    const entry = fc.constantFrom(...["a", "b", "c", "d"].map(said));
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({
            tab: fc.integer({ min: 0, max: 10 }),
            drop: fc.nat(3),
            keep: fc.nat(6),
            more: fc.array(entry, { maxLength: 3 }),
          }),
          { maxLength: 30 },
        ),
        (runs) => {
          const feed = new ChatFeed();
          const window = {};
          const { chats, shown, asked } = stream();
          const of = new Map<number, ChatLog>();
          for (const { tab, drop, keep, more } of runs) {
            // The chat of the tab as it went on: some of its entries, its oldest gone,
            // and new entries.
            const before = of.get(tab)?.entries ?? [];
            const log = chat(...before.slice(drop, drop + keep), ...more);
            of.set(tab, log);
            chats.take(feed.message(window, tab, log));
            assert.deepEqual(shown.at(-1), log);
          }
          assert.equal(asked(), 0);
        },
      ),
    );
  });

  it("asks once for the chat whole where it doesn't have the one a message builds on", async () => {
    const feed = new ChatFeed();
    const window = {};
    const now = chat(said("a"), said("b"));
    let answer: (log: ChatLog) => void = () => {};
    const { chats, shown, asked } = stream(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    // The window got the chat of tab 1, then its page loaded again and forgot it.
    feed.message(window, 1, chat(said("a")));
    const patch = feed.message(window, 1, now);
    chats.take(patch);
    chats.take(patch);
    assert.equal(asked(), 1);
    assert.equal(shown.length, 0);
    answer(now);
    await Promise.resolve();
    assert.deepEqual(shown, [now]);
    // The main process forgets the window as it asks: the next chat comes whole.
    feed.forget(window);
    const whole = feed.message(window, 1, now);
    assert.ok("whole" in whole);
    chats.take(whole);
    assert.deepEqual(shown.at(-1), now);
  });

  it("asks again at the next chat where the main process didn't answer", async () => {
    const feed = new ChatFeed();
    const window = {};
    let fail = true;
    const { chats, asked } = stream(async () => {
      if (fail) {
        throw new Error("gone");
      }
      return chat();
    });
    feed.message(window, 1, chat(said("a")));
    const patch: ChatMessage = feed.message(
      window,
      1,
      chat(said("a"), said("b")),
    );
    chats.take(patch);
    await new Promise((resolve) => setImmediate(resolve));
    fail = false;
    chats.take(patch);
    assert.equal(asked(), 2);
  });

  it("forgets the chat of a tab that closed: a message on it asks for it whole", () => {
    const feed = new ChatFeed();
    const window = {};
    const { chats, asked } = stream();
    const first = chat(said("a"));
    chats.take(feed.message(window, 3, first));
    chats.forget(3);
    chats.take(feed.message(window, 3, chat(said("a"), said("b"))));
    assert.equal(asked(), 1);
  });
});
