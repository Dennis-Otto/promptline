import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { writingHtml } from "../src/renderer/page.ts";
import { repliesHtml } from "../src/renderer/quick-actions.ts";
import { type ChatEntry, entryFrom } from "../src/shared/chat-log.ts";
import {
  lastReplies,
  MAX_REPLIES,
  MAX_REPLY,
  REPLIES_NOTE,
  repliesFrom,
  shownWords,
  splitReplies,
  withReplies,
} from "../src/shared/replies.ts";

describe("the answers that the agent offers", () => {
  it("are asked for at the end of each turn, built on what it wrote", () => {
    assert.match(REPLIES_NOTE, /<replies>/);
    assert.match(REPLIES_NOTE, /where you ask the user something/);
    assert.match(REPLIES_NOTE, /in the user's language/);
  });

  it("come out of the message, the last block of them counting", () => {
    assert.deepEqual(
      splitReplies(
        "Round or square?\n\n<replies>\nRound\nSquare\n</replies>\n",
      ),
      { text: "Round or square?", replies: ["Round", "Square"] },
    );
    assert.deepEqual(
      splitReplies(
        "A <replies>Old</replies> and B <REPLIES>Yes | No</REPLIES>",
      ),
      { text: "A  and B", replies: ["Yes", "No"] },
    );
    // A block that the message cut off still goes.
    assert.deepEqual(splitReplies("Done.\n<replies>\nNest them\nPri"), {
      text: "Done.",
      replies: ["Nest them", "Pri"],
    });
    assert.deepEqual(splitReplies("No answers <b>here</b>"), {
      text: "No answers <b>here</b>",
      replies: [],
    });
  });

  it("are cleaned: no marks, quotes, empty, long or doubled ones, four at most", () => {
    assert.deepEqual(
      repliesFrom([
        "- Yes",
        "2. „Nein, danke“",
        '"Make it 10 cm"',
        "  ",
        "yes",
        "x".repeat(MAX_REPLY + 1),
        7,
        "* Another",
        "• Fifth",
        "Sixth",
      ]),
      ["Yes", "Nein, danke", "Make it 10 cm", "Another"],
    );
    assert.equal(repliesFrom(["a", "b", "c", "d", "e"]).length, MAX_REPLIES);
    // Quotation marks round words within the answer stay, and an apostrophe does.
    assert.deepEqual(
      repliesFrom(["„Eiche“ oder „Buche“", '"Oak" or "Birch"', '"Let\'s go"']),
      ["„Eiche“ oder „Buche“", '"Oak" or "Birch"', "Let's go"],
    );
  });

  it("don't show while the agent writes them, nor a tag that begins", () => {
    assert.equal(
      shownWords("Round or square?\n<replies>\nRou"),
      "Round or square?",
    );
    assert.equal(shownWords("Round or square?\n<rep"), "Round or square?");
    assert.equal(shownWords("Round or square? <"), "Round or square?");
    assert.equal(shownWords("1 < 2 and 3 <b"), "1 < 2 and 3 <b");
    assert.equal(shownWords("Plain words"), "Plain words");
    const live = writingHtml("Which size?\n<replies>\n10 cm");
    assert.match(live, /data-text="Which size\?\n&lt;replies&gt;\n10 cm"/);
    assert.equal(live.includes("10 cm</"), false);
  });

  it("go beside a whole message, and out of the end of a turn", () => {
    assert.deepEqual(
      withReplies({ type: "text", text: "Which?\n<replies>A\nB</replies>" }),
      { type: "text", text: "Which?", replies: ["A", "B"] },
    );
    assert.deepEqual(withReplies({ type: "text", text: "Plain" }), {
      type: "text",
      text: "Plain",
    });
    assert.deepEqual(
      withReplies({
        type: "done",
        ok: true,
        text: "Which?<replies>A</replies>",
      }),
      { type: "done", ok: true, text: "Which?" },
    );
    const tool = { type: "tool", id: "1", name: "get_document", input: {} };
    assert.equal(withReplies(tool), tool);
    const odd = { type: "text", text: 7 };
    assert.equal(withReplies(odd), odd);
  });

  it("are those of the last message, until the user writes or the turn fails", () => {
    const asked: ChatEntry[] = [
      { type: "user", prompt: "A coaster", chips: [] },
      { type: "text", text: "Round or square?", replies: ["Round", "Square"] },
      { type: "done", ok: true, text: "Round or square?" },
    ];
    assert.deepEqual(lastReplies(asked), ["Round", "Square"]);
    // Past what came after the message in the same turn.
    assert.deepEqual(
      lastReplies([
        ...asked,
        { type: "tool", id: "2", name: "render_preview", input: null },
      ]),
      ["Round", "Square"],
    );
    assert.deepEqual(
      lastReplies([...asked, { type: "user", prompt: "Round", chips: [] }]),
      [],
    );
    assert.deepEqual(
      lastReplies([...asked, { type: "error", message: "x" }]),
      [],
    );
    assert.deepEqual(
      lastReplies([...asked, { type: "done", ok: false, text: "" }]),
      [],
    );
    assert.deepEqual(
      lastReplies([
        ...asked,
        { type: "tool", id: "1", name: "get_document", input: null },
        { type: "text", text: "Done." },
      ]),
      [],
    );
    assert.deepEqual(lastReplies([]), []);
  });

  it("stay in the chat of the file, taken leniently", () => {
    assert.deepEqual(
      entryFrom({ type: "text", text: "Which?", replies: ["A", 3, " B "] }),
      { type: "text", text: "Which?", replies: ["A", "B"] },
    );
    assert.deepEqual(
      entryFrom({ type: "text", text: "Which?", replies: "A" }),
      {
        type: "text",
        text: "Which?",
      },
    );
    assert.deepEqual(entryFrom({ type: "text", text: "Which?", replies: [] }), {
      type: "text",
      text: "Which?",
    });
  });

  it("show as chips like the quick actions, a click each", () => {
    const html = repliesHtml(["Round", 'Square "big"']);
    assert.match(
      html,
      /class="quick reply" data-reply="0" title="Round">Round</,
    );
    assert.match(html, /data-reply="1"/);
    assert.match(html, /Square &quot;big&quot;/);
    assert.equal(repliesHtml([]), "");
  });
});
