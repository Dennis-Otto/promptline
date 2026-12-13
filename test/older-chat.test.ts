// The older chat on the phone, as docs/phone.md describes it: the phone holds the
// newest entries, and loads the older ones block by block from the app as it is
// scrolled up, by places in the chat that stay as the chat goes on.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import { phoneChatHtml } from "../src/renderer/phone/view.ts";
import {
  type ChatEntry,
  type ChatLog,
  entryFrom,
  logged,
  MAX_CHAT_ENTRIES,
} from "../src/shared/chat-log.ts";
import { packProject } from "../src/shared/document/file.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  PHONE_ENTRIES,
  type PhoneOlder,
  phoneChat,
  phoneOlder,
} from "../src/shared/phone.ts";
import { call, served } from "./phone-helpers.ts";

const text = textOf("en");
const said = (at: number): ChatEntry => ({ type: "text", text: `${at}` });
/** A chat of so many entries, each saying its place. */
const chatOf = (count: number, dropped?: number): ChatLog => ({
  session: null,
  entries: Array.from({ length: count }, (_, at) => said(at + (dropped ?? 0))),
  ...(dropped === undefined ? {} : { dropped }),
});
const places = (entries: readonly unknown[]) =>
  entries.map((entry) => Number((entry as { text: string }).text));

describe("the older chat on the phone", () => {
  it("counts the entries that went off the start of a full chat", () => {
    const full = chatOf(MAX_CHAT_ENTRIES);
    assert.equal(full.dropped, undefined);
    const more = logged(logged(full, said(MAX_CHAT_ENTRIES)), said(2001));
    assert.equal(more.entries.length, MAX_CHAT_ENTRIES);
    assert.equal(more.dropped, 2);
    assert.deepEqual(more.entries[0], said(2));
    // Below the most, nothing goes, and an entry that isn't one changes nothing.
    assert.equal(logged(chatOf(3), said(3)).dropped, undefined);
    assert.equal(logged(more, { type: "nap" }), more);
  });

  it("keeps the changes of an answer by its id, and refuses one that isn't", () => {
    assert.deepEqual(
      entryFrom({ type: "changes", turn: "turn-a1-2", count: 3 }),
      {
        type: "changes",
        turn: "turn-a1-2",
        count: 3,
      },
    );
    for (const wrong of [
      { turn: 7, count: 1 },
      { turn: "a b", count: 1 },
      { turn: "x".repeat(101), count: 1 },
      { turn: "turn-a", count: 0 },
      { turn: "turn-a", count: 1.5 },
      { turn: "turn-a" },
    ]) {
      assert.equal(entryFrom({ type: "changes", ...wrong }), null);
    }
  });

  it("saves the chat without the count of the entries that went", () => {
    const files = unzipSync(
      packProject(welcomeDocument(), "Promptline 1.0.0", {
        session: "s",
        entries: [said(5)],
        dropped: 5,
      }),
    );
    const saved = JSON.parse(new TextDecoder().decode(files["chat.json"]));
    assert.deepEqual(saved, { session: "s", entries: [said(5)] });
  });

  it("gives the phone the newest entries with their places, and the older ones before a place", () => {
    const log = chatOf(450, 30);
    const chat = phoneChat(log, false, [], undefined, 4);
    assert.equal(chat.entries.length, PHONE_ENTRIES);
    assert.equal(chat.chat, 4);
    assert.equal(chat.first, 30);
    assert.equal(chat.start, 30 + 450 - PHONE_ENTRIES);
    assert.equal(places(chat.entries)[0], chat.start);
    // A block before the first that the phone has, then the rest to the oldest.
    const older = phoneOlder(log, chat.start, undefined, 4);
    assert.equal(older.chat, 4);
    assert.equal(older.start, chat.start - PHONE_ENTRIES);
    assert.deepEqual(places(older.entries), [
      ...Array.from({ length: PHONE_ENTRIES }, (_, at) => older.start + at),
    ]);
    const oldest = phoneOlder(log, older.start);
    assert.equal(oldest.start, 30);
    assert.equal(oldest.entries.length, older.start - 30);
    assert.equal(oldest.chat, 0);
    // None before the oldest, and a place past the end gives the newest block.
    assert.deepEqual(phoneOlder(log, 30).entries, []);
    assert.deepEqual(phoneOlder(log, 3).entries, []);
    assert.equal(phoneOlder(log, 10_000).start, chat.start);
    // A file of an older block goes by the link that the server gives, else none.
    const guide: ChatEntry = {
      type: "download",
      file: "/guides/Box.pdf",
      name: "Box.pdf",
      size: 10,
    };
    const filed = { session: null, entries: [guide, said(1)] };
    assert.deepEqual(phoneOlder(filed, 1).entries, [
      { type: "download", name: "Box.pdf", size: 10, link: "" },
    ]);
    assert.deepEqual(
      phoneOlder(filed, 1, (_file, name) => `/file/${name}`).entries,
      [{ type: "download", name: "Box.pdf", size: 10, link: "/file/Box.pdf" }],
    );
    // A short chat starts at its start.
    const short = phoneChat(chatOf(5), true);
    assert.deepEqual([short.start, short.first, short.chat], [0, 0, 0]);
  });

  it("marks the rows of the phone by their places, with the button for older ones", () => {
    const entries = phoneChat(chatOf(3), false).entries;
    assert.equal(
      phoneChatHtml(entries, text, [{ prompt: "Next", chips: [] }], {
        start: 40,
        older: true,
      }).replace(/<li class="message agent"><p>(\d+)<\/p><\/li>/g, "[$1]"),
      `<li class="older-row"><button type="button" class="older">Load Older Messages</button></li>${[
        0, 1, 2,
      ]
        .map(
          (at) =>
            `<li data-entry="${40 + at}" class="message agent"><p>${at}</p></li>`,
        )
        .join("")}${phoneChatHtml([], text, [{ prompt: "Next", chips: [] }])}`,
    );
    // The changes of an answer, with what the history offers for them.
    const changes = phoneChatHtml(
      [{ type: "changes", turn: "turn-a", count: 2 }],
      text,
      [],
      { turns: { "turn-a": { done: true, later: 0 } } },
    );
    assert.equal(
      changes,
      '<li class="turn-row" data-turn="turn-a"><span class="turn-text">Steps of the agent: 2</span><span class="turn-state"><button type="button" class="undo-answer">Undo This Answer&#39;s Changes</button></span></li>',
    );
    assert.match(
      phoneChatHtml([{ type: "changes", turn: "turn-a", count: 2 }], text),
      /<span class="turn-state"><\/span>/,
    );
  });

  it("comes from the server only to a paired phone, of the chat it shows", async () => {
    const { running, pair, set } = await served();
    try {
      set.chat({ log: chatOf(450, 30), working: false, epoch: 2 });
      const older = (query: string, cookie?: string) =>
        call(running.port, "GET", `/api/older?${query}`, {
          headers: cookie ? { cookie } : {},
        });
      assert.equal((await older("chat=2&before=280")).status, 401);
      const cookie = await pair();
      const answer = await older("chat=2&before=280", cookie);
      assert.equal(answer.status, 200);
      const block = JSON.parse(answer.body.toString()) as PhoneOlder;
      assert.equal(block.chat, 2);
      assert.equal(block.start, 80);
      assert.equal(block.entries.length, PHONE_ENTRIES);
      // Another chat took its place, or a place that is none: the phone starts again.
      for (const wrong of [
        "chat=1&before=280",
        "chat=2&before=x",
        "chat=2&before=1.5",
      ]) {
        const refused = await older(wrong, cookie);
        assert.equal(refused.status, 409);
        assert.deepEqual(JSON.parse(refused.body.toString()), {
          error: "chat",
        });
      }
      // A chat without a count of its own is the first.
      set.chat({ log: chatOf(10), working: false });
      const first = await older("chat=0&before=10", cookie);
      assert.equal((JSON.parse(first.body.toString()) as PhoneOlder).start, 0);
    } finally {
      await running.close();
    }
  });
});
