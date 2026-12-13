import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { referencesOf } from "../src/shared/attachments.ts";
import {
  type ChatLog,
  chatFiles,
  chatLogFrom,
  EMPTY_CHAT,
  entryFrom,
  logged,
  MAX_CHAT_ENTRIES,
  MAX_THUMB,
  saidInChat,
  thumbOf,
} from "../src/shared/chat-log.ts";
import {
  packProject,
  unpackProject,
  unpackProjectFile,
} from "../src/shared/document/file.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const CHAT = {
  session: "session-1",
  entries: [
    {
      type: "user",
      prompt: "Round this like the sketch",
      chips: [{ name: "Frame", kind: "rect" }, { name: "sketch.png" }],
    },
    { type: "text", text: "On it." },
    { type: "tool", id: "t1", name: "round_corners", input: { radius: 3 } },
    { type: "tool-result", id: "t1", ok: true },
    { type: "done", ok: true, text: "Done." },
    { type: "error", message: "Claude Code ended with 1." },
  ],
} as const;

describe("the words that the user wrote in the chat", () => {
  const log = {
    session: null,
    entries: [
      { type: "text", text: "Ohne Gravuren?" },
      {
        type: "user",
        prompt: "Mach die 3D-Bilder bitte „ohne   Gravuren“,\nnur die Teile.",
        chips: [],
      },
    ],
  } as ChatLog;

  it("finds the words of a message of the user, whatever their case, spaces and quotes", () => {
    assert.equal(saidInChat(log, "3D-Bilder bitte OHNE gravuren"), true);
    assert.equal(saidInChat(log, '"ohne Gravuren", nur'), true);
    // The agent's words, words that no one wrote, and nothing are none of the user's.
    assert.equal(saidInChat(log, "Ohne Gravuren?"), false);
    assert.equal(saidInChat(log, "mit Gravuren"), false);
    assert.equal(saidInChat(log, " „“ "), false);
  });
});

describe("the chat of a project", () => {
  it("names the pictures and the downloads of a chat, never its views, as files it takes again", () => {
    assert.deepEqual(
      chatFiles({
        session: null,
        entries: [
          { type: "user", prompt: "Make pictures", chips: [] },
          {
            type: "pictures",
            pictures: [
              { path: "/chat/a.png", key: "a" },
              { path: "/chat/b.png", key: "b" },
            ],
          },
          {
            type: "views",
            title: "Assembled",
            pictures: [{ path: "/view/view.gif", key: "v" }],
          },
          {
            type: "download",
            file: "/guide/Box.pdf",
            name: "Box.pdf",
            size: 8,
          },
        ],
      }),
      ["/chat/a.png", "/chat/b.png", "/guide/Box.pdf"],
    );
  });

  it("keeps what each entry shows, and leaves out what is no entry", () => {
    assert.deepEqual(chatLogFrom(CHAT), CHAT);
    // The text of a tool's result, which the chat doesn't show, stays out.
    assert.deepEqual(
      entryFrom({ type: "tool-result", id: "t", ok: false, text: "long" }),
      { type: "tool-result", id: "t", ok: false },
    );
    assert.deepEqual(entryFrom({ type: "tool", id: "t", name: "undo" }), {
      type: "tool",
      id: "t",
      name: "undo",
      input: null,
    });
    // A chip of a kind that isn't one is a file's; one without a name goes.
    assert.deepEqual(
      entryFrom({
        type: "user",
        prompt: "x",
        chips: [{ name: "a", kind: "planet" }, { kind: "rect" }, null],
      }),
      { type: "user", prompt: "x", chips: [{ name: "a" }] },
    );
    assert.deepEqual(entryFrom({ type: "user", prompt: "x" }), {
      type: "user",
      prompt: "x",
      chips: [],
    });
    for (const wrong of [
      null,
      { type: "session", id: "s" },
      { type: "thinking" },
      { type: "user" },
      { type: "text" },
      { type: "tool", id: "t" },
      { type: "tool-result", id: "t" },
      { type: "tool-result", ok: true },
      { type: "done", ok: true },
      { type: "done", text: "x" },
      { type: "error" },
    ]) {
      assert.equal(entryFrom(wrong), null, JSON.stringify(wrong));
    }
    assert.equal(
      (
        entryFrom({ type: "text", text: "x".repeat(200_000) }) as {
          text: string;
        }
      ).text.length,
      100_000,
    );
  });

  it("keeps the preview of a picture as a small PNG in a data URL, and nothing else", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    assert.equal(thumbOf(png), png);
    for (const wrong of [
      null,
      "data:image/svg+xml;base64,PHN2Zz4=",
      "data:image/png;base64,<script>",
      `data:image/png;base64,${"A".repeat(MAX_THUMB)}`,
      "https://example.com/a.png",
    ]) {
      assert.equal(thumbOf(wrong), null);
    }
    assert.deepEqual(
      entryFrom({
        type: "user",
        prompt: "x",
        chips: [
          { name: "a.png", thumb: png },
          { name: "b.png", thumb: "javascript:alert(1)" },
          { name: "Lid", kind: "rect", thumb: png },
        ],
      }),
      {
        type: "user",
        prompt: "x",
        chips: [
          { name: "a.png", thumb: png },
          { name: "b.png" },
          { name: "Lid", kind: "rect" },
        ],
      },
    );
  });

  it("takes a chat leniently, and keeps the newest entries past the most", () => {
    assert.deepEqual(chatLogFrom(null), EMPTY_CHAT);
    assert.deepEqual(
      chatLogFrom({ entries: [null, { type: "text", text: "a" }] }).entries,
      [{ type: "text", text: "a" }],
    );
    assert.deepEqual(chatLogFrom({ session: 3, entries: "many" }), EMPTY_CHAT);
    const many = chatLogFrom({
      session: null,
      entries: Array.from({ length: MAX_CHAT_ENTRIES + 5 }, (_, at) => ({
        type: "text",
        text: String(at),
      })),
    });
    assert.equal(many.entries.length, MAX_CHAT_ENTRIES);
    assert.deepEqual(many.entries[0], { type: "text", text: "5" });
    const more = logged(many, { type: "text", text: "new" });
    assert.equal(more.entries.length, MAX_CHAT_ENTRIES);
    assert.deepEqual(more.entries.at(-1), { type: "text", text: "new" });
    assert.equal(logged(more, { type: "thinking" }), more);
    assert.deepEqual(logged(EMPTY_CHAT, { type: "text", text: "a" }), {
      session: null,
      entries: [{ type: "text", text: "a" }],
    });
  });

  it("goes into the project file beside the document, and comes back with it", () => {
    const document = welcomeDocument();
    const packed = packProject(document, "1.0.0", chatLogFrom(CHAT));
    assert.ok(unzipSync(packed)["chat.json"]);
    const opened = unpackProjectFile(packed);
    assert.deepEqual(opened.chat, CHAT);
    assert.deepEqual(opened.document, unpackProject(packed));
    // Without a chat, the file holds none, and opens with an empty one.
    const plain = packProject(document, "1.0.0");
    assert.equal(unzipSync(plain)["chat.json"], undefined);
    assert.deepEqual(unpackProjectFile(plain).chat, EMPTY_CHAT);
    // A session alone is a chat to keep.
    assert.ok(
      unzipSync(packProject(document, "1", { session: "s", entries: [] }))[
        "chat.json"
      ],
    );
    // A chat that is no JSON is no chat, and the drawing opens all the same.
    const files = unzipSync(plain);
    const broken = zipSync({ ...files, "chat.json": strToU8("{") });
    assert.deepEqual(unpackProjectFile(broken).chat, EMPTY_CHAT);
  });

  it("takes from the page only the objects that are objects", () => {
    assert.deepEqual(referencesOf(undefined), []);
    assert.deepEqual(
      referencesOf([
        { id: "rect-1", name: "Lid", kind: "rect" },
        { id: "g", name: "Box", kind: "group" },
        { id: "x", name: "No", kind: "planet" },
        { id: 3, name: "No", kind: "rect" },
        null,
      ]),
      [
        { id: "rect-1", name: "Lid", kind: "rect" },
        { id: "g", name: "Box", kind: "group" },
      ],
    );
    assert.equal(
      referencesOf(
        Array.from({ length: 150 }, (_, at) => ({
          id: `p${at}`,
          name: "n",
          kind: "path",
        })),
      ).length,
      100,
    );
  });
});
