import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_BLOCK_BYTES,
  MAX_PICTURE_BYTES,
  MAX_TEXT_CHARACTERS,
  messageBlocks,
  Steering,
  steerPrompt,
} from "../src/main/agents/steer.ts";
import {
  chatEventHtml,
  steerHtml,
  userMessageHtml,
} from "../src/renderer/page.ts";
import { chatLogFrom, EMPTY_CHAT, logged } from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";

describe("what the user writes while the agent works", () => {
  it("waits until a turn takes it, which hears of each new one", () => {
    const steering = new Steering();
    steering.add({ id: "a", prompt: "Make it blue" });
    assert.equal(steering.waiting, 1);
    const heard: number[] = [];
    steering.listen(() => heard.push(steering.waiting));
    steering.add({ id: "b", prompt: "And round" });
    assert.deepEqual(heard, [2]);
    assert.deepEqual(steering.take(), [
      { id: "a", prompt: "Make it blue" },
      { id: "b", prompt: "And round" },
    ]);
    assert.equal(steering.waiting, 0);
    // No longer heard.
    steering.listen(null);
    steering.add({ id: "c", prompt: "x" });
    assert.deepEqual(heard, [2]);
  });

  it("tells the agent to take it into account, and to go on where it was stopped", () => {
    assert.equal(
      steerPrompt(["Make it blue"]),
      "The user wrote this while you were working; take it into account from now on:\n\nMake it blue",
    );
    assert.match(
      steerPrompt(["Make it blue", "And round"], true),
      /^The user stopped you to write this while you were working\. What you did so far stays; go on with the task from where you were, as it says now:\n\nMake it blue\n\nAnd round$/,
    );
  });

  it("gives Claude Code its files as parts of it, the pictures small, and leaves the SVG files and the projects to the tools", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const blocks = messageBlocks(
      [
        { name: "Photo.PNG", data: png },
        { name: "b.webp", data: new Uint8Array([1, 2]) },
        { name: "c.pdf", data: new TextEncoder().encode("%PDF") },
        { name: "d.csv", data: new TextEncoder().encode("a;b") },
        { name: "Star.svg", data: new Uint8Array([1]) },
        { name: "Box.xs", data: new Uint8Array([1]) },
        { name: "Box.ai", data: new Uint8Array([1]) },
        { name: "Alt.xcs", data: new Uint8Array([1]) },
        // A model of 3D, which would come as thousands of letters without a sense.
        { name: "Cat.stl", data: new Uint8Array([0, 0xff, 1]) },
        { name: "Cat.3MF", data: new Uint8Array([0x50, 0x4b, 3, 4]) },
      ],
      // The codec reads the PNG only, as the app's reads no WebP.
      (bytes) => (bytes === png ? new Uint8Array([0xff, 0xd8]) : null),
    );
    assert.deepEqual(blocks, [
      {
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: "/9g=" },
      },
      {
        type: "image",
        source: { type: "base64", media_type: "image/webp", data: "AQI=" },
      },
      {
        type: "document",
        source: {
          type: "base64",
          media_type: "application/pdf",
          data: "JVBERg==",
        },
        title: "c.pdf",
      },
      {
        type: "document",
        source: { type: "text", media_type: "text/plain", data: "a;b" },
        title: "d.csv",
      },
    ]);
  });

  it("leaves out of them what the model can't take, and cuts a long text", () => {
    const none = () => null;
    // A picture that the codec can't make small, too large as it is.
    assert.deepEqual(
      messageBlocks(
        [{ name: "big.gif", data: new Uint8Array(MAX_PICTURE_BYTES + 1) }],
        none,
      ),
      [],
    );
    const long = "x".repeat(MAX_TEXT_CHARACTERS + 5);
    const [cut] = messageBlocks(
      [{ name: "long.txt", data: new TextEncoder().encode(long) }],
      none,
    );
    assert.equal(
      cut?.type === "document" && cut.title,
      `long.txt, the first ${MAX_TEXT_CHARACTERS} of ${MAX_TEXT_CHARACTERS + 5} characters`,
    );
    assert.equal(cut?.source.data.length, MAX_TEXT_CHARACTERS);
    // Past the bytes of one message, the rest stays out.
    const full = messageBlocks(
      [
        { name: "a.pdf", data: new Uint8Array((MAX_BLOCK_BYTES / 4) * 3) },
        { name: "b.png", data: new Uint8Array([1]) },
        { name: "c.pdf", data: new Uint8Array([1]) },
        { name: "d.txt", data: new Uint8Array([65]) },
      ],
      () => new Uint8Array([1]),
    );
    assert.deepEqual(
      full.map((block) => block.type),
      ["document"],
    );
  });

  it("keeps in the chat of the file that a message was written meanwhile", () => {
    const log = logged(EMPTY_CHAT, {
      type: "user",
      prompt: "Make it blue",
      chips: [],
      agent: "claude",
      steered: true,
    });
    assert.deepEqual(log.entries[0], {
      type: "user",
      prompt: "Make it blue",
      chips: [],
      agent: "claude",
      steered: true,
    });
    // Anything else is no mark.
    const read = chatLogFrom({
      session: null,
      entries: [{ type: "user", prompt: "x", chips: [], steered: "yes" }],
    });
    assert.deepEqual(read.entries[0], { type: "user", prompt: "x", chips: [] });
  });

  it("shows it over the field until the agent read it, and then in the chat with a note", () => {
    const de = textOf("de");
    assert.equal(
      steerHtml("steer-1", "Mach <es> blau", de),
      '<li class="steer" data-steer="steer-1"><span class="steer-text">Mach &lt;es&gt; blau</span><span class="steer-state">Wird beim nächsten Schritt gelesen</span></li>',
    );
    assert.match(steerHtml("s", "x"), /Read at the next step/);
    // With the files and the objects that went with it, as a message shows them.
    assert.match(
      steerHtml("s", "", de, [
        { name: "Foto.png", thumb: "data:image/png;base64,AA==" },
        { name: "Frame", kind: "rect" },
      ]),
      /^<li class="steer" data-steer="s"><span class="steer-text"><\/span><ul class="sent-files"><li class="sent-file"><img class="file-thumb" src="data:image\/png;base64,AA==" alt=""><span class="file-name">Foto\.png<\/span><\/li><li class="sent-file object">.*<span class="file-name">Frame<\/span><\/li><\/ul><span class="steer-state">/,
    );
    const read = userMessageHtml("Blue", [], textOf("en"), true);
    assert.match(
      read,
      /^<li class="message user steered" data-prompt="Blue"><span class="steer-note">Written while the agent worked<\/span>Blue/,
    );
    // Without the texts of the window, as before.
    assert.equal(
      userMessageHtml("Blue", [], undefined, true),
      '<li class="message user">Blue</li>',
    );
    assert.equal(
      chatEventHtml(
        {
          type: "steered",
          id: "steer-1",
          prompt: "Blue",
          chips: [{ name: "Frame", kind: "rect" }],
        },
        de,
      )?.includes("Während der Arbeit geschrieben"),
      true,
    );
  });
});
