import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BLOCK_WEIGHT,
  ChatRows,
  PICTURE_WEIGHT,
} from "../src/renderer/chat-rows.ts";
import { chatContext, chatEntryHtml } from "../src/renderer/page.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import { cpuClock } from "./cpu-time.ts";
import { longChatEntries } from "./long-chat.ts";

const english = textOf("en");

/** The places of the entries that rows of HTML are marked with, in their order. */
const placesIn = (html: string) =>
  [...html.matchAll(/<li data-entry="(\d+)"/g)].map((match) =>
    Number(match[1]),
  );

describe("the rows of a long chat", () => {
  it("draws each entry as the whole chat does, marked with its place", () => {
    const entries: ChatEntry[] = [
      { type: "user", prompt: "Draw a frame", chips: [] },
      { type: "tool", id: "t1", name: "add_shape", input: {} },
      { type: "tool", id: "t1", name: "add_shape", input: {} },
      { type: "tool-result", id: "t1", ok: true },
      { type: "text", text: "Done" },
      { type: "done", ok: true, text: "" },
      { type: "done", ok: false, text: "Stopped" },
      { type: "picture", src: "data:image/png;base64,AAAA" },
    ];
    const rows = new ChatRows(entries);
    assert.equal(rows.count, 8);
    const html = rows.html(0, rows.count, english);
    assert.deepEqual(placesIn(html), [0, 1, 4, 6, 7]);
    const context = chatContext(entries);
    assert.equal(
      html.replace(/ data-entry="\d+"/g, ""),
      entries
        .map((_, at) => chatEntryHtml(entries, at, context, english))
        .join(""),
    );
    // A block from the middle knows how a tool ended, from a result after it.
    assert.match(rows.html(1, 2, english), /data-call="t1" data-ok="true"/);
    // The second row of a tool's id draws nothing, as in the whole chat.
    assert.equal(rows.html(2, 4, english), "");
  });

  it("starts each block back from its end until its rows weigh enough", () => {
    const texts: ChatEntry[] = Array.from({ length: 100 }, (_, at) => ({
      type: "text",
      text: `Line ${at}`,
    }));
    const rows = new ChatRows(texts);
    assert.equal(rows.blockStart(100), 100 - BLOCK_WEIGHT);
    assert.equal(rows.blockStart(30), 0);
    assert.equal(rows.blockStart(0), 0);
    // Pictures weigh more, entries that draw nothing weigh nothing.
    const pictures: ChatEntry[] = [
      ...texts.slice(0, 10),
      ...Array.from(
        { length: 20 },
        (): ChatEntry => ({ type: "tool-result", id: "x", ok: true }),
      ),
      ...Array.from(
        { length: 20 },
        (): ChatEntry => ({ type: "picture", src: "data:image/png;base64,A" }),
      ),
    ];
    const heavy = new ChatRows(pictures);
    assert.equal(heavy.blockStart(50), 50 - BLOCK_WEIGHT / PICTURE_WEIGHT);
    assert.equal(heavy.blockStart(30), 0);
    // A block holds one entry at least, as one that draws nothing.
    assert.equal(heavy.blockStart(11), 0);
    assert.equal(new ChatRows([pictures[10] as ChatEntry]).blockStart(1), 0);
  });

  it("finds the newest slideshow before a place that shows a picture", () => {
    const entries = longChatEntries(200);
    const rows = new ChatRows(entries);
    const at = rows.slideshowWith("/nowhere/slide-5-2.png");
    assert.equal(entries[at]?.type, "pictures");
    assert.equal(rows.slideshowWith("/nowhere/slide-5-2.png", at), -1);
    assert.equal(rows.slideshowWith("/nowhere/slide-5-2.png", 999), at);
    assert.equal(rows.slideshowWith("/nowhere/view-4-0.png"), -1);
  });
});

describe("the speed of a long chat", () => {
  it("draws the newest block of a chat of 2000 entries with many pictures at once", () => {
    // Before, the window laid out the whole chat at once, every picture with it: more
    // than a thousand rows, which held the window for half a second and more.
    const entries = longChatEntries(2000);
    assert.equal(entries.length, 2000);
    const spent = cpuClock();
    const rows = new ChatRows(entries);
    const from = rows.blockStart(rows.count);
    const html = rows.html(from, rows.count, english);
    const took = spent();
    const drawn = placesIn(html).length;
    assert.ok(
      drawn > 0 && drawn <= BLOCK_WEIGHT,
      `The newest block draws ${drawn} rows.`,
    );
    assert.ok(from > 1900, `The newest block starts at ${from}.`);
    // Generous for a busy machine: the work is a few ms.
    assert.ok(took < 500, `The newest block took ${Math.round(took)} ms.`);
  });
});
