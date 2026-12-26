import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AGENT_PIXELS } from "../src/main/chat-pictures.ts";
import {
  INSTRUCTIONS,
  PICTURE_INSTRUCTIONS,
  startMcp,
} from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { actionOf } from "../src/main/phone/server.ts";
import { PictureJobs } from "../src/main/picture-jobs.ts";
import { slideshowHtml } from "../src/renderer/page.ts";
import { phoneChatHtml } from "../src/renderer/phone/view.ts";
import {
  type ChatEntry,
  type ChatLog,
  entryFrom,
} from "../src/shared/chat-log.ts";
import { History } from "../src/shared/document/history.ts";
import { DocumentError } from "../src/shared/document/model.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { phoneChat } from "../src/shared/phone.ts";
import {
  chosenInChat,
  type SlideChoice,
  slideOf,
  withChoice,
  withChosen,
} from "../src/shared/picture-choice.ts";
import { JPEG } from "./phone-helpers.ts";

const de = textOf("de");

/** A chat with an older slideshow of two pictures and a newer one of three. */
const log: ChatLog = {
  session: null,
  entries: [
    {
      type: "pictures",
      pictures: [
        { path: "/codex/old-1.png", key: "old-1" },
        { path: "/codex/same.png", key: "same" },
      ],
    },
    { type: "text", text: "Here they are." },
    {
      type: "pictures",
      pictures: [
        { path: "/codex/new-1.png", key: "new-1", thumb: JPEG },
        { path: "/codex/same.png", key: "same" },
        { path: "/codex/new-3.png", key: "new-3" },
      ],
    },
    { type: "user", prompt: "Nice", chips: [] },
  ],
};

describe("the choice of a picture of a slideshow", () => {
  it("finds the picture in the newest slideshow that shows it, by its file or its key", () => {
    assert.deepEqual(slideOf(log, { path: "/codex/new-1.png" }), {
      path: "/codex/new-1.png",
      key: "new-1",
      number: 1,
      count: 3,
      thumb: JPEG,
    });
    assert.deepEqual(slideOf(log, { key: "same" }), {
      path: "/codex/same.png",
      key: "same",
      number: 2,
      count: 3,
    });
    assert.equal(slideOf(log, { key: "old-1" })?.count, 2);
    // A file that no slideshow of the chat shows never goes to the agent.
    assert.equal(slideOf(log, { path: "/home/probe/secret.png" }), null);
    assert.equal(slideOf(log, {}), null);
  });

  it("tells the tools whether the user chose a picture, of any slideshow that shows it", () => {
    const is = (wanted: string) => (file: string) => file === wanted;
    assert.equal(chosenInChat(log, is("/codex/same.png")), false);
    assert.equal(chosenInChat(log, is("/home/probe/sent.png")), null);
    const chosen = withChosen(log, {
      path: "/codex/same.png",
      key: "same",
      number: 2,
      count: 3,
    });
    assert.equal(chosenInChat(chosen, is("/codex/same.png")), true);
    // The other pictures of that slideshow stay unchosen.
    assert.equal(chosenInChat(chosen, is("/codex/new-3.png")), false);
  });

  it("marks the newest slideshow of the picture chosen, which a file keeps", () => {
    const choice = slideOf(log, { key: "same" });
    assert.ok(choice);
    const chosen = withChosen(log, choice);
    assert.equal(
      (chosen.entries[2] as { chosen?: number }).chosen,
      1,
      "The newer slideshow is chosen.",
    );
    assert.equal((chosen.entries[0] as { chosen?: number }).chosen, undefined);
    // A chat without the slideshow stays as it is.
    const empty: ChatLog = { session: null, entries: [] };
    assert.equal(withChosen(empty, choice), empty);
    // The file keeps a choice that names one of its pictures, and only that.
    const pictures = [{ path: "/a.png", key: "a" }];
    assert.deepEqual(entryFrom({ type: "pictures", pictures, chosen: 0 }), {
      type: "pictures",
      pictures,
      chosen: 0,
    });
    for (const wrong of [1, -1, 0.5, "0", null]) {
      assert.deepEqual(
        entryFrom({ type: "pictures", pictures, chosen: wrong }),
        {
          type: "pictures",
          pictures,
        },
      );
    }
  });

  it("tells the agent which picture the user chose, to go on with it without asking again", () => {
    const choice = slideOf(log, { key: "same" });
    assert.ok(choice);
    const said = withChoice("Take draft 2.", choice);
    assert.match(
      said,
      /^Take draft 2\.\n\nThe user chose picture 2 of the 3 of the slideshow in the chat: \/codex\/same\.png\n/,
    );
    assert.match(said, /add_picture/);
    assert.match(said, /replace_picture/);
    assert.match(said, /show_pictures/);
    assert.match(said, /Don't ask which picture again/);
    // One that draws another name in a design goes into that design, and nowhere else.
    const box = { x: 0, y: 0, width: 10, height: 10 };
    const lettering = { id: "sign", text: "Sommer", area: box, frame: box };
    const named: ChatLog = {
      session: null,
      entries: [
        entryFrom({
          type: "pictures",
          pictures: [{ path: "/codex/name.png", key: "name", lettering }],
        }) as ChatEntry,
      ],
    };
    const name = slideOf(named, { key: "name" });
    assert.deepEqual(name?.lettering, lettering);
    const toDesign = withChoice("Take it, larger.", name as SlideChoice);
    assert.match(
      toDesign,
      /It draws the name Sommer in the design sign: change_name with this file as picture/,
    );
    assert.doesNotMatch(toDesign, /add_picture/);
    // One picture alone, given to the agent as another file, such as its preview.
    const one = withChoice(
      "Take this picture.",
      { path: "/codex/a.png", key: "a", number: 1, count: 1 },
      "/chat/1/picture-1.jpeg",
    );
    assert.match(
      one,
      /The user chose the new picture of the slideshow in the chat: \/chat\/1\/picture-1\.jpeg\n/,
    );
  });

  it("asks the agent to leave the choice to the user, in a paragraph of its own", () => {
    assert.match(PICTURE_INSTRUCTIONS, /^Pictures: /);
    assert.match(PICTURE_INSTRUCTIONS, /don't choose one yourself/);
    assert.match(PICTURE_INSTRUCTIONS, /show_pictures/);
    assert.doesNotMatch(INSTRUCTIONS, /show_pictures/);
    // Motifs of others the user decides on: a word on them, then the work, and no
    // disguise to get past the picture model.
    assert.match(
      INSTRUCTIONS,
      /Motifs of others[^\n]*the user decides what they make for themselves[^\n]*don't refuse it for that alone[^\n]*don't disguise the motif/,
    );
  });
});

describe("the slideshow of the window", () => {
  const pictures = [
    { path: "/codex/a.png", url: "data:image/png;base64,AAAA" },
    { path: "/codex/b.png", url: "data:image/png;base64,BBBB" },
    { path: "/codex/c.png", url: "data:image/png;base64,CCCC" },
  ];

  it("asks to choose one, numbers the pictures, and has one main button", () => {
    const html = slideshowHtml(pictures, de);
    assert.match(
      html,
      /<span class="slide-title">3 Entwürfe – wähle einen<\/span>/,
    );
    assert.match(
      html,
      /data-slide-to="2" aria-pressed="false" aria-label="Bild 3 von 3"><img src="data:image\/png;base64,CCCC" alt=""><span class="slide-number">3<\/span>/,
    );
    assert.match(
      html,
      /<button type="button" class="primary slide-choose" data-pick="choose">Dieses nehmen<\/button><div class="slide-more"><button type="button" class="slide-quiet" data-pick="place">/,
    );
    assert.doesNotMatch(html, /data-chosen/);
    // One picture alone has no numbers and no arrows.
    const one = slideshowHtml(pictures.slice(0, 1), de);
    assert.match(one, /<span class="slide-title">Ein neues Bild<\/span>/);
    assert.match(one, /Bild gewählt/);
    assert.doesNotMatch(one, /slide-number|slide-others|data-slide=/);
  });

  it("folds to the picture chosen, with the others a click away", () => {
    const html = slideshowHtml(pictures, de, 1);
    assert.match(
      html,
      /<li class="slideshow" data-index="1" tabindex="0" data-chosen="1"/,
    );
    assert.match(
      html,
      /<img class="slide" src="data:image\/png;base64,BBBB" alt="Bild 2 von 3">/,
    );
    assert.match(
      html,
      /<span class="slide-chosen-text">Entwurf 2 gewählt<\/span>/,
    );
    assert.match(
      html,
      /<button type="button" class="slide-others" aria-expanded="false" data-label="Alle zeigen" data-fold="Einklappen">Alle zeigen<\/button>/,
    );
    assert.match(html, /<span class="slide-count">2 \/ 3<\/span>/);
    // A choice beyond the pictures shows nothing.
    assert.equal(slideshowHtml(pictures, de, 7), "");
  });
});

describe("the choice on the phone", () => {
  it("gets the picture chosen with the keys, and asks to choose until then", () => {
    const chosen = phoneChat(
      withChosen(log, slideOf(log, { key: "new-3" }) as never),
      false,
    );
    assert.deepEqual(chosen.entries[2], {
      type: "pictures",
      keys: ["new-1", "same", "new-3"],
      chosen: 2,
    });
    assert.deepEqual(phoneChat(log, false).entries[0], {
      type: "pictures",
      keys: ["old-1", "same"],
    });
    const html = phoneChatHtml(chosen.entries, de);
    assert.match(
      html,
      /<li class="slides" data-slides="old-1 same"><p class="slide-title">2 Entwürfe – wähle einen<\/p>/,
    );
    assert.match(
      html,
      /<li class="slides" data-slides="new-1 same new-3" data-chosen="2"><p class="slide-title">Entwurf 3 gewählt<\/p>/,
    );
    assert.match(html, /class="chat-picture chosen" data-picture="new-3"/);
    assert.match(html, /class="chat-picture" data-picture="new-1"/);
    // One picture alone.
    const one = phoneChatHtml(
      [
        { type: "pictures", keys: ["k"] },
        { type: "pictures", keys: ["k"], chosen: 0 },
      ],
      de,
    );
    assert.match(one, /<p class="slide-title">Ein neues Bild<\/p>/);
    assert.match(one, /<p class="slide-title">Bild gewählt<\/p>/);
  });

  it("chooses a picture by its key alone", () => {
    assert.deepEqual(
      actionOf({ type: "choose", key: "chat-1-abc", path: "/x" }),
      {
        type: "choose",
        key: "chat-1-abc",
      },
    );
    for (const key of [undefined, "", "../x", 7]) {
      assert.equal(actionOf({ type: "choose", key }), null);
    }
  });
});

describe("the pictures that the agent sees", () => {
  const files: Record<string, Uint8Array> = {
    "/codex/a.png": new Uint8Array([1]),
    "/codex/b.png": new Uint8Array([2]),
    "/codex/text.txt": new Uint8Array([0]),
    // A WebP that the window couldn't make a PNG as it came, which no codec reads.
    "/codex/c.webp": new Uint8Array(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")),
  };
  const space = (more: Partial<Workspace> = {}): Workspace => ({
    history: new History(welcomeDocument()),
    client: "Claude Code",
    changed: () => {},
    attachment: (file) => {
      const bytes = files[file];
      if (!bytes) {
        throw new DocumentError(
          "Only a file sent with a message of the chat can be placed.",
        );
      }
      return bytes;
    },
    // A codec that makes a picture small, and reads no text.
    preview: (bytes) => (bytes[0] === 0 ? null : new Uint8Array([9, ...bytes])),
    ...more,
  });
  const run = (workspace: Workspace, name: string, args: unknown) =>
    (TOOLS.find((tool) => tool.name === name) as (typeof TOOLS)[number]).run(
      workspace,
      args as never,
    );

  it("come small with the answer of wait_for_pictures, in their order", async () => {
    const background = space({
      generate: async () => ({ files: ["/codex/a.png", "/codex/b.png"] }),
      pictureJobs: new PictureJobs(() => {}, 1000),
    });
    const { job } = (await run(background, "generate_pictures", {
      prompt: "Two badges",
      count: 2,
    })) as { job: string };
    assert.deepEqual(await run(background, "wait_for_pictures", { job }), {
      image: new Uint8Array([9, 1]),
      type: "image/jpeg",
      more: [{ image: new Uint8Array([9, 2]), type: "image/jpeg" }],
      files: ["/codex/a.png", "/codex/b.png"],
      text: JSON.stringify({ files: ["/codex/a.png", "/codex/b.png"] }),
    });
    // Without the jobs of the app, generate_pictures shows them itself; one alone.
    const waiting = space({
      generate: async () => ({ files: ["/codex/a.png"] }),
    });
    assert.deepEqual(await run(waiting, "generate_pictures", { prompt: "x" }), {
      image: new Uint8Array([9, 1]),
      type: "image/jpeg",
      files: ["/codex/a.png"],
      text: JSON.stringify({
        files: ["/codex/a.png"],
        shape: "square",
        transparent: false,
        styleReference: false,
      }),
    });
    // Where none can be made small, or the client makes no previews, the paths alone.
    const unread = space({
      generate: async () => ({ files: ["/codex/text.txt", "/elsewhere.png"] }),
    });
    assert.deepEqual(await run(unread, "generate_pictures", { prompt: "x" }), {
      files: ["/codex/text.txt", "/elsewhere.png"],
      shape: "square",
      transparent: false,
      styleReference: false,
    });
    const bare = space({
      preview: undefined,
      generate: async () => ({ files: ["/codex/a.png"] }),
    });
    assert.deepEqual(await run(bare, "generate_pictures", { prompt: "x" }), {
      files: ["/codex/a.png"],
      shape: "square",
      transparent: false,
      styleReference: false,
    });
  });

  it("come small from show_pictures, and only pictures of the chat", async () => {
    assert.equal(AGENT_PIXELS, 384);
    assert.deepEqual(
      await run(space(), "show_pictures", {
        files: ["/codex/b.png", "/codex/a.png"],
      }),
      {
        image: new Uint8Array([9, 2]),
        type: "image/jpeg",
        more: [{ image: new Uint8Array([9, 1]), type: "image/jpeg" }],
        files: ["/codex/b.png", "/codex/a.png"],
        text: JSON.stringify({ files: ["/codex/b.png", "/codex/a.png"] }),
      },
    );
    assert.throws(
      () => run(space(), "show_pictures", { files: ["/home/probe/a.png"] }),
      /Only a file sent with a message of the chat/,
    );
    for (const shown of [
      ["/codex/text.txt"],
      ["/codex/a.png", "/codex/text.txt"],
    ]) {
      assert.throws(
        () => run(space(), "show_pictures", { files: shown }),
        /^DocumentError: Only a PNG, a JPEG or a WebP can be shown\.$/,
      );
    }
    // A WebP that stayed one says why, as the window makes each a PNG or a JPEG.
    assert.throws(
      () =>
        run(
          space({ preview: (bytes) => (bytes[0] === 82 ? null : bytes) }),
          "show_pictures",
          { files: ["/codex/a.png", "/codex/c.webp"] },
        ),
      /^DocumentError: This WebP stayed a WebP: the window of Promptline makes each WebP that comes in a PNG or a JPEG/,
    );
    for (const missing of [{ preview: undefined }, { attachment: undefined }]) {
      assert.throws(
        () => run(space(missing), "show_pictures", { files: ["/codex/a.png"] }),
        /only the chat of Promptline has them/,
      );
    }
  });

  it("go to the agent as images through the server, one after another", async () => {
    const running = await startMcp({
      history: new History(welcomeDocument()),
      clients: new Map([["secret", "Claude Code"]]),
      changed: () => {},
      attachment: (file) => files[file] as Uint8Array,
      preview: (bytes) => new Uint8Array([0xff, 0xd8, ...bytes]),
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(running.url), {
        requestInit: { headers: { authorization: "Bearer secret" } },
      }),
    );
    try {
      assert.match(client.getInstructions() ?? "", /\n\nPictures: /);
      const result = await client.callTool({
        name: "show_pictures",
        arguments: { files: ["/codex/a.png", "/codex/b.png"] },
      });
      assert.deepEqual(
        (
          result.content as { type: string; data?: string; text?: string }[]
        ).map((each) => each.data ?? each.text),
        [
          Buffer.from([0xff, 0xd8, 1]).toString("base64"),
          Buffer.from([0xff, 0xd8, 2]).toString("base64"),
          JSON.stringify({ files: ["/codex/a.png", "/codex/b.png"] }),
        ],
      );
    } finally {
      await client.close();
      await running.close();
    }
  });
});
