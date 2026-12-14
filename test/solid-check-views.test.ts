import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChatPictures } from "../src/main/chat-pictures.ts";
import { pictureUrl } from "../src/main/pictures.ts";
import {
  chatEventHtml,
  modelButtonHtml,
  modelEntryHtml,
  viewsHtml,
} from "../src/renderer/page.ts";
import {
  phoneChatHtml,
  viewsHtml as phoneViewsHtml,
} from "../src/renderer/phone/view.ts";
import {
  type ChatLog,
  entryFrom,
  MAX_SLIDES,
  MAX_VIEW_TITLE,
} from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import { phoneChat } from "../src/shared/phone.ts";

/** The first bytes of a GIF, as SolidCraft's window animated: what the app looks at. */
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** A tiny JPEG as a data URL, the preview of a view. */
const JPEG = `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 217]).toString("base64")}`;

/** Views of the box: an animation of it turning, and a picture from the front. */
const VIEWS = {
  type: "views",
  title: "The box from the front",
  pictures: [
    { path: "/views/orbit.gif", key: "view-1" },
    { path: "/views/front.png", key: "view-2", thumb: JPEG },
  ],
} as const;

describe("the views of the 3D model in the chat", () => {
  it("keep each by its file, its key and its preview, with what they show", () => {
    assert.deepEqual(entryFrom(VIEWS), VIEWS);
    // A preview that is no PNG or JPEG goes; a picture without a key or a file goes.
    assert.deepEqual(
      entryFrom({
        ...VIEWS,
        pictures: [
          { ...VIEWS.pictures[1], thumb: "data:image/gif;base64,R0lG" },
          { path: "/views/a.png", key: "a b" },
          { key: "view-3" },
          null,
        ],
      }),
      {
        ...VIEWS,
        pictures: [{ path: "/views/front.png", key: "view-2" }],
      },
    );
    // A long title is cut short, and many views are as many as a slideshow takes.
    const long = entryFrom({
      ...VIEWS,
      title: "x".repeat(MAX_VIEW_TITLE + 5),
      pictures: Array.from({ length: MAX_SLIDES + 2 }, () => VIEWS.pictures[0]),
    });
    assert.equal(long?.type === "views" && long.title.length, MAX_VIEW_TITLE);
    assert.equal(long?.type === "views" && long.pictures.length, MAX_SLIDES);
  });

  it("are none without a title or a picture", () => {
    const { title: _, ...untitled } = VIEWS;
    for (const raw of [
      untitled,
      { ...VIEWS, title: 3 },
      { ...VIEWS, pictures: [] },
      { ...VIEWS, pictures: "/views/orbit.gif" },
      { ...VIEWS, pictures: [{ key: "view-1" }] },
    ]) {
      assert.equal(entryFrom(raw), null);
    }
  });

  it("go to the phone by their keys and their title, never with their files", () => {
    const log: ChatLog = { session: null, entries: [VIEWS] };
    const chat = phoneChat(log, false);
    assert.deepEqual(chat.entries, [
      {
        type: "views",
        title: "The box from the front",
        keys: ["view-1", "view-2"],
      },
    ]);
    assert.doesNotMatch(JSON.stringify(chat), /\/views\/|base64/);
  });

  it("show on the phone whole, so that an animation plays, each to tap", () => {
    const html = phoneChatHtml(
      [{ type: "views", title: "Box <3D>", keys: ["view-1", "view-2"] }],
      textOf("en"),
    );
    assert.equal(
      html,
      '<li class="message views"><p class="views-title">Box &lt;3D&gt;</p>' +
        '<button type="button" class="chat-picture view" data-picture="view-1" aria-label="View 1: Box &lt;3D&gt;"><img src="/api/picture?key=view-1" alt="" loading="lazy"></button>' +
        '<button type="button" class="chat-picture view" data-picture="view-2" aria-label="View 2: Box &lt;3D&gt;"><img src="/api/picture?key=view-2" alt="" loading="lazy"></button>' +
        `${modelButtonHtml("Box <3D>", textOf("en"))}</li>`,
    );
    assert.match(
      phoneViewsHtml("Kiste", ["k"], textOf("de")),
      /aria-label="Ansicht 1: Kiste"/,
    );
  });

  it("show in the window whole as they came, or their previews in a chat of a file", () => {
    const whole = `data:image/gif;base64,${Buffer.from(GIF).toString("base64")}`;
    const event = {
      type: "views",
      title: "The box",
      pictures: [
        { path: "/views/orbit.gif", url: whole },
        { path: "/views/front.png", key: "view-2", thumb: JPEG },
        { path: "/views/gone.png", key: "view-3" },
      ],
    } as const;
    const html = chatEventHtml(event);
    assert.equal(html, viewsHtml(event.title, event.pictures));
    assert.equal(
      html,
      '<li class="message views"><p class="views-title">The box</p>' +
        `<img class="view" src="${whole}" data-path="/views/orbit.gif" data-whole alt="View 1: The box" tabindex="0">` +
        `<img class="view" src="${JPEG}" data-path="/views/front.png" alt="View 2: The box" tabindex="0">` +
        '<img class="view" src="" data-path="/views/gone.png" alt="View 3: The box" tabindex="0">' +
        `${modelButtonHtml("The box")}</li>`,
    );
    assert.match(
      chatEventHtml(event, textOf("de")) ?? "",
      /alt="Ansicht 2: The box"/,
    );
  });

  it("offer the model to turn by its title, in the window and on the phone alike", () => {
    assert.deepEqual(entryFrom({ type: "model", title: "The box" }), {
      type: "model",
      title: "The box",
    });
    assert.deepEqual(
      entryFrom({ type: "model", title: "x".repeat(MAX_VIEW_TITLE + 9) }),
      { type: "model", title: "x".repeat(MAX_VIEW_TITLE) },
    );
    assert.equal(entryFrom({ type: "model", title: " " }), null);
    assert.equal(entryFrom({ type: "model" }), null);
    const html = chatEventHtml({ type: "model", title: "Box <3D>" });
    assert.equal(html, modelEntryHtml("Box <3D>"));
    assert.match(
      html ?? "",
      /^<li class="message model3d-entry"><p class="views-title">Box &lt;3D&gt;<\/p><button type="button" class="model3d-open" data-title="Box &lt;3D&gt;"><svg [\s\S]*<span>Turn in 3D<\/span><\/button><\/li>$/,
    );
    const phone = phoneChatHtml(
      phoneChat(
        { session: null, entries: [{ type: "model", title: "Kiste" }] },
        false,
      ).entries,
      textOf("de"),
    );
    assert.equal(phone, modelEntryHtml("Kiste", textOf("de")));
    assert.match(phone, /In 3D drehen/);
  });

  it("come to the phone from their files, or as their previews", () => {
    const files: Record<string, Uint8Array> = {
      "/views/orbit.gif": GIF,
      "/views/front.png": PNG,
    };
    const pictures = new ChatPictures(
      (file) => {
        const bytes = files[file];
        if (!bytes) {
          throw new Error("The app no longer has the file.");
        }
        return bytes;
      },
      () => null,
    );
    const log: ChatLog = {
      session: null,
      entries: [VIEWS, { type: "text", text: "Here it turns." }],
    };
    assert.deepEqual(pictures.get("view-1", log, false), {
      type: "image/gif",
      data: GIF,
    });
    assert.deepEqual(pictures.get("view-2", log, true), {
      type: "image/jpeg",
      data: new Uint8Array([255, 216, 255, 217]),
    });
    assert.equal(pictures.get("view-3", log, false), null);
  });

  it("go into the chat as data URLs of their own kind, an animation as a GIF", () => {
    assert.equal(
      pictureUrl(GIF),
      `data:image/gif;base64,${Buffer.from(GIF).toString("base64")}`,
    );
    assert.match(pictureUrl(PNG), /^data:image\/png;base64,/);
    // Too short to be a GIF.
    assert.match(
      pictureUrl(new Uint8Array([0x47, 0x49])),
      /^data:image\/png;base64,/,
    );
  });
});
