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
  MAX_SLIDES,
  MAX_THUMB,
  saidInChat,
  sessionId,
  thumbOf,
  withJobPictures,
  withSession,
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

  it("goes on only with a session that has the form of an id", () => {
    // As Claude Code and Codex give them.
    const [claude, codex] = [
      "3f0c9a51-6b1e-4c58-9d2f-0a7be1c4d236",
      "019b4c1e-7a2d-7f30-8c55-9e6d1f2a3b4c",
    ];
    const chat = { session: claude, codexSession: codex, entries: [] };
    assert.deepEqual(chatLogFrom(chat), chat);
    assert.deepEqual(
      chatLogFrom({ ...chat, session: "a_1", codexSession: 3 }),
      {
        session: "a_1",
        entries: [],
      },
    );
    assert.equal(sessionId("a".repeat(128)), "a".repeat(128));
    for (const other of [
      "",
      "a".repeat(129),
      "a b",
      "a.b",
      "a/b",
      "ä",
      "-a",
      "_a",
      "a\n",
      null,
      undefined,
      7,
    ]) {
      assert.equal(sessionId(other), null);
      assert.deepEqual(
        chatLogFrom({ session: other, codexSession: other, entries: [] }),
        EMPTY_CHAT,
      );
      if (typeof other === "string") {
        assert.equal(withSession(chat, "claude", other).session, null);
        assert.equal(withSession(chat, "codex", other).codexSession, null);
      }
    }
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
    // The customers of a list of orders stay in the window.
    const listed = logged(EMPTY_CHAT, {
      type: "text",
      text: "**No. 1** Sign, Muster",
      kept: "1 open order.",
    });
    assert.equal(
      (listed.entries[0] as { text: string }).text,
      "**No. 1** Sign, Muster",
    );
    assert.deepEqual(
      unpackProjectFile(packProject(document, "1", listed)).chat.entries,
      [{ type: "text", text: "1 open order." }],
    );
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

describe("a word of the app between the messages", () => {
  it("keeps a note such as that a job of pictures was cancelled, and leaves out one without words", () => {
    assert.deepEqual(entryFrom({ type: "note", text: "Pictures cancelled." }), {
      type: "note",
      text: "Pictures cancelled.",
    });
    assert.equal(entryFrom({ type: "note" }), null);
    assert.equal(entryFrom({ type: "note", text: 5 }), null);
    assert.deepEqual(
      logged(EMPTY_CHAT, { type: "note", text: "Kept." }).entries,
      [{ type: "note", text: "Kept." }],
    );
  });
});

describe("the slideshow of a job of pictures", () => {
  const picture = (key: string) => ({ path: `/chat/${key}.png`, key });

  it("keeps the job that made a slideshow, and leaves out an id that is no job's", () => {
    assert.deepEqual(
      entryFrom({
        type: "pictures",
        pictures: [picture("a")],
        job: "pictures-12",
      }),
      { type: "pictures", pictures: [picture("a")], job: "pictures-12" },
    );
    for (const job of ["codex-1", "pictures-", "pictures-1234567890", 7]) {
      assert.deepEqual(
        entryFrom({ type: "pictures", pictures: [picture("a")], job }),
        { type: "pictures", pictures: [picture("a")] },
        String(job),
      );
    }
  });

  it("forgets the job of a slideshow in a file, as the next run counts its jobs from one again", () => {
    const saved = {
      session: null,
      entries: [
        { type: "pictures", pictures: [picture("owl")], job: "pictures-1" },
        { type: "user", prompt: "Now foxes", chips: [] },
      ],
    };
    const opened = chatLogFrom(JSON.parse(JSON.stringify(saved)));
    const log = withJobPictures(opened, "pictures-1", [picture("fox")]);
    assert.deepEqual(
      log.entries.map((entry) =>
        entry.type === "pictures"
          ? entry.pictures.map(({ key }) => key)
          : entry.type,
      ),
      [["owl"], "user", ["fox"]],
    );
  });

  it("shows the first pictures of a job as a slideshow of their own at the end", () => {
    const log: ChatLog = {
      session: "s",
      entries: [
        { type: "user", prompt: "Make foxes", chips: [] },
        { type: "pictures", pictures: [picture("old")], job: "pictures-1" },
      ],
    };
    assert.deepEqual(withJobPictures(log, "pictures-2", [picture("a")]), {
      session: "s",
      entries: [
        ...log.entries,
        { type: "pictures", pictures: [picture("a")], job: "pictures-2" },
      ],
    });
    // Pictures that are none leave the chat as it is.
    assert.equal(withJobPictures(log, "pictures-3", []), log);
  });

  it("grows the newest slideshow of the job as each picture comes, the rest of the chat kept", () => {
    const log: ChatLog = {
      session: null,
      entries: [
        { type: "pictures", pictures: [picture("first")], job: "pictures-4" },
        { type: "pictures", pictures: [picture("a")], job: "pictures-4" },
        { type: "pictures", pictures: [picture("other")], job: "pictures-5" },
        { type: "text", text: "Here they come." },
      ],
    };
    const grown = withJobPictures(log, "pictures-4", [
      picture("b"),
      picture("c"),
    ]);
    assert.deepEqual(grown, {
      session: null,
      entries: [
        log.entries[0],
        {
          type: "pictures",
          pictures: [picture("a"), picture("b"), picture("c")],
          job: "pictures-4",
        },
        log.entries[2],
        log.entries[3],
      ],
    });
    assert.equal(grown.entries[0], log.entries[0]);
    assert.equal(grown.entries[2], log.entries[2]);
  });

  it("stops a slideshow at the most pictures that it shows", () => {
    const log = withJobPictures(
      EMPTY_CHAT,
      "pictures-6",
      Array.from({ length: MAX_SLIDES - 1 }, (_, at) => picture(`p${at}`)),
    );
    const full = withJobPictures(log, "pictures-6", [
      picture("x"),
      picture("y"),
      picture("z"),
    ]);
    const [slides] = full.entries;
    assert.equal(slides?.type, "pictures");
    const keys =
      slides?.type === "pictures"
        ? slides.pictures.map((each) => each.key)
        : [];
    assert.equal(keys.length, MAX_SLIDES);
    assert.equal(keys.at(-1), "x");
  });
});
