import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ChatPictures,
  COMPACT_QUALITY,
  compacter,
  fileKey,
  onWhite,
  type PictureCodec,
  pictureType,
  SLIDE_PIXELS,
  shrinker,
  THUMB_PIXELS,
} from "../src/main/chat-pictures.ts";
import { slideSource, slideshowHtml } from "../src/renderer/page.ts";
import {
  phoneChatHtml,
  pictureTileHtml,
  stepViewed,
} from "../src/renderer/phone/view.ts";
import {
  type ChatLog,
  entryFrom,
  MAX_SLIDE_THUMB,
  MAX_SLIDES,
  pictureKeyOf,
} from "../src/shared/chat-log.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  chatPictureKey,
  phoneChat,
  pictureAddress,
  shrunk,
} from "../src/shared/phone.ts";
import { call, JPEG, served } from "./phone-helpers.ts";

const text = textOf("en");
const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]).toString("base64")}`;

describe("a picture for the agent made smaller", () => {
  /** A codec of a picture of `pixels` whose JPEG weighs `jpeg` bytes. */
  const codecOf = (pixels: number[], jpeg: number, empty = false) => {
    const qualities: number[] = [];
    return {
      qualities,
      codec: {
        createFromBuffer: () => ({
          isEmpty: () => empty,
          toBitmap: () => Buffer.from(pixels),
          toJPEG: (quality: number) => {
            qualities.push(quality);
            return Buffer.alloc(jpeg, 7);
          },
        }),
      },
    };
  };
  const png = new Uint8Array(100);
  const opaque = [1, 2, 3, 255, 4, 5, 6, 255];

  it("goes as a JPEG where it is opaque and the JPEG weighs much less", () => {
    const { codec, qualities } = codecOf(opaque, 40);
    const small = compacter(codec)(png);
    assert.equal(small?.type, "image/jpeg");
    assert.equal(small?.image.length, 40);
    assert.deepEqual(qualities, [COMPACT_QUALITY]);
  });

  it("stays a PNG where it is clear in places, the JPEG not much smaller, or unread", () => {
    assert.equal(compacter(codecOf([1, 2, 3, 254], 40).codec)(png), null);
    assert.equal(compacter(codecOf(opaque, 80).codec)(png), null);
    assert.equal(compacter(codecOf(opaque, 40, true).codec)(png), null);
    assert.equal(compacter()(png), null);
  });
});

describe("the pictures of the chat", () => {
  it("keeps a slideshow by the file, the key and the preview of each picture", () => {
    const picture = { path: "/codex/a.png", key: "chat-12-abc", thumb: JPEG };
    assert.deepEqual(entryFrom({ type: "pictures", pictures: [picture] }), {
      type: "pictures",
      pictures: [picture],
    });
    // A preview that is no picture, or too large, goes; a picture without a key or a
    // file goes; a slideshow without pictures is none.
    assert.deepEqual(
      entryFrom({
        type: "pictures",
        pictures: [
          { ...picture, thumb: "data:image/gif;base64,AAAA" },
          {
            ...picture,
            thumb: `data:image/png;base64,${"A".repeat(MAX_SLIDE_THUMB)}`,
          },
          { ...picture, key: "a b" },
          { ...picture, path: 5 },
          null,
        ],
      }),
      {
        type: "pictures",
        pictures: [
          { path: picture.path, key: picture.key },
          { path: picture.path, key: picture.key },
        ],
      },
    );
    assert.equal(entryFrom({ type: "pictures", pictures: [] }), null);
    assert.equal(entryFrom({ type: "pictures" }), null);
    const many = entryFrom({
      type: "pictures",
      pictures: Array.from({ length: MAX_SLIDES + 2 }, () => picture),
    });
    assert.equal(many?.type === "pictures" && many.pictures.length, MAX_SLIDES);
    // A picture sent keeps its key; one that is no key goes.
    assert.deepEqual(
      entryFrom({
        type: "user",
        prompt: "x",
        chips: [
          { name: "a.png", key: "0123abcd" },
          { name: "b.png", key: "../b" },
        ],
      }),
      {
        type: "user",
        prompt: "x",
        chips: [{ name: "a.png", key: "0123abcd" }, { name: "b.png" }],
      },
    );
    assert.equal(pictureKeyOf("x".repeat(101)), null);
    assert.equal(pictureKeyOf(5), null);
  });

  it("go to the phone by their keys, never with their data or their files", () => {
    const log: ChatLog = {
      session: null,
      entries: [
        { type: "picture", src: PNG },
        {
          type: "pictures",
          pictures: [
            { path: "/secret/a.png", key: "k1", thumb: JPEG },
            { path: "/secret/b.png", key: "k2" },
          ],
        },
      ],
    };
    const chat = phoneChat(log, false);
    assert.deepEqual(chat.entries, [
      { type: "picture", key: chatPictureKey(PNG) },
      { type: "pictures", keys: ["k1", "k2"] },
    ]);
    assert.doesNotMatch(JSON.stringify(chat), /secret|base64/);
    assert.equal(
      pictureAddress("a b", true),
      "/api/picture?key=a%20b&size=thumb",
    );
    assert.equal(pictureAddress("k1", false), "/api/picture?key=k1");
  });

  it("show on the phone, small to tap: the slideshow numbered, the pictures sent beside their message", () => {
    const html = phoneChatHtml(
      [
        {
          type: "user",
          prompt: "Like this",
          chips: [
            { name: "plan.pdf" },
            { name: "fox.png", thumb: PNG, key: "f1" },
          ],
        },
        { type: "pictures", keys: ["k1", "k2"] },
      ],
      text,
    );
    assert.match(
      html,
      /<li class="message user">Like this<ul class="sent-files"><li class="sent-file">.*plan\.pdf.*<\/ul><div class="sent-pictures"><button type="button" class="chat-picture" data-picture="f1" aria-label="fox\.png">/,
    );
    assert.doesNotMatch(html, /fox\.png<\/span>/);
    assert.match(html, /<li class="slides" data-slides="k1 k2">/);
    assert.match(
      html,
      /data-picture="k2" aria-label="Picture 2 of 2"><img src="\/api\/picture\?key=k2&amp;size=thumb" alt="" loading="lazy"><span class="slide-number">2<\/span>/,
    );
    // A message without pictures is as it was.
    assert.equal(
      phoneChatHtml([{ type: "user", prompt: "Hi", chips: [] }], text),
      '<li class="message user">Hi</li>',
    );
    assert.doesNotMatch(pictureTileHtml("k", "A"), /slide-number/);
  });

  it("go round in the viewer of the phone, either way", () => {
    const viewed = { keys: ["a", "b", "c"], at: 0 };
    assert.equal(stepViewed(viewed, 1).at, 1);
    assert.equal(stepViewed(viewed, -1).at, 2);
    assert.equal(stepViewed({ ...viewed, at: 2 }, 1).at, 0);
  });

  it("show in the window from their previews where the chat kept only those", () => {
    assert.equal(slideSource({ path: "a", url: PNG, thumb: JPEG }), PNG);
    assert.equal(slideSource({ path: "a", thumb: JPEG }), JPEG);
    assert.equal(slideSource({ path: "a" }), "");
    const html = slideshowHtml([
      { path: "/a.png", key: "k1", thumb: JPEG },
      { path: "/b.png", key: "k2" },
    ]);
    assert.match(html, new RegExp(`<img class="slide" src="${JPEG}"`));
    assert.match(html, /data-path="\/b\.png" data-url=""/);
  });
});

describe("the small pictures of the chat", () => {
  /** A codec that reads a picture of the size its first two bytes say, in tens of pixels. */
  const codec: PictureCodec & { asked: unknown[]; made: unknown[] } = {
    asked: [],
    made: [],
    createFromBuffer: (buffer) => ({
      isEmpty: () => buffer.length < 2,
      getSize: () => ({
        width: (buffer[0] as number) * 10,
        height: (buffer[1] as number) * 10,
      }),
      resize: (options) => {
        codec.asked.push(options);
        return {
          // Its third byte says how clear the picture is, on black where it isn't opaque.
          toBitmap: () => Buffer.from([0, 0, 0, buffer[2] ?? 255]),
          toJPEG: (quality) => Buffer.from([0xff, 0xd8, quality]),
        };
      },
    }),
    createFromBitmap: (pixels, size) => {
      codec.made.push([[...pixels], size]);
      return { toJPEG: (quality) => Buffer.from([0xff, 0xd8, quality, 1]) };
    },
  };

  it("are at most a few hundred pixels on their longer side, never larger than the picture", () => {
    assert.deepEqual(shrunk(1600, 800, THUMB_PIXELS), {
      width: 320,
      height: 160,
    });
    assert.deepEqual(shrunk(200, 100, THUMB_PIXELS), {
      width: 200,
      height: 100,
    });
    assert.deepEqual(shrunk(1000, 4000, SLIDE_PIXELS), {
      width: 120,
      height: 480,
    });
    const shrink = shrinker(codec);
    assert.deepEqual(
      [...(shrink(new Uint8Array([160, 80])) ?? [])],
      [0xff, 0xd8, 80],
    );
    shrink(new Uint8Array([100, 100]), SLIDE_PIXELS);
    assert.deepEqual(codec.asked, [
      { width: 320, height: 160, quality: "good" },
      { width: 480, height: 480, quality: "good" },
    ]);
    // A picture that the codec can't read, or no codec, makes none.
    assert.equal(shrink(new Uint8Array([1])), null);
    assert.equal(shrinker()(new Uint8Array([160, 80])), null);
  });

  it("lie on white where they are clear, as a JPEG would show that black", () => {
    const shrink = shrinker(codec);
    codec.made.length = 0;
    // Opaque: the picture itself.
    assert.equal(shrink(new Uint8Array([160, 80, 255]))?.length, 3);
    assert.deepEqual(codec.made, []);
    // A black that is a quarter there is a light grey on white.
    assert.equal(shrink(new Uint8Array([160, 80, 64]))?.length, 4);
    assert.deepEqual(codec.made, [
      [[191, 191, 191, 255], { width: 320, height: 160 }],
    ]);
    // Each pixel by its own alpha, by which its colours are dimmed already: clear all
    // over is white, half a red a light red, an opaque one as it was.
    const pixels = Buffer.from([0, 0, 0, 0, 0, 0, 128, 128, 1, 2, 3, 255]);
    assert.deepEqual(
      [...(onWhite(pixels) ?? [])],
      [255, 255, 255, 255, 127, 127, 255, 255, 1, 2, 3, 255],
    );
    // The pixels given stay as they are, and an opaque picture gives none.
    assert.equal(pixels[0], 0);
    assert.equal(onWhite(Buffer.from([1, 2, 3, 255])), null);
  });

  it("know their type by their first bytes", () => {
    const of = (...bytes: number[]) => pictureType(new Uint8Array(bytes));
    assert.equal(of(0x89, 0x50, 0x4e, 0x47), "image/png");
    assert.equal(of(0xff, 0xd8, 0xff), "image/jpeg");
    assert.equal(of(0x47, 0x49, 0x46, 0x38), "image/gif");
    assert.equal(
      pictureType(new Uint8Array(Buffer.from("RIFF0000WEBPVP8 "))),
      "image/webp",
    );
    assert.equal(of(1, 2, 3), "application/octet-stream");
    assert.match(fileKey(new Uint8Array([1])), /^[0-9a-f]{24}$/);
  });
});

describe("the pictures that a phone loads", () => {
  const files: Record<string, Uint8Array> = {
    "/codex/a.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2]),
    "/sent/b.jpg": new Uint8Array([0xff, 0xd8, 3]),
  };
  const read = (file: string) => {
    const bytes = files[file];
    if (!bytes) {
      throw new Error("Only a file sent with a message of the chat.");
    }
    return bytes;
  };
  const log: ChatLog = {
    session: null,
    entries: [
      { type: "picture", src: PNG },
      { type: "text", text: "Here they are" },
      {
        type: "pictures",
        pictures: [
          { path: "/codex/a.png", key: "a", thumb: JPEG },
          { path: "/codex/gone.png", key: "gone", thumb: JPEG },
          { path: "/codex/bare.png", key: "bare" },
        ],
      },
    ],
  };

  it("come whole, from the data kept, the file of a slideshow or a file sent", () => {
    const pictures = new ChatPictures(read, () => null);
    pictures.add("b", "/sent/b.jpg");
    assert.deepEqual(pictures.get(chatPictureKey(PNG), log, false), {
      type: "image/png",
      data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]),
    });
    assert.deepEqual(
      pictures.get("a", log, false)?.data,
      files["/codex/a.png"],
    );
    assert.deepEqual(pictures.get("b", log, false), {
      type: "image/jpeg",
      data: files["/sent/b.jpg"],
    });
    // A file that the app no longer has comes as its preview, or not at all.
    assert.equal(pictures.get("gone", log, false)?.type, "image/jpeg");
    assert.equal(pictures.get("bare", log, false), null);
    assert.equal(pictures.get("other", log, false), null);
  });

  it("name the picture that a sketch marks up, as the agent knows it", () => {
    const pictures = new ChatPictures(read, () => null);
    pictures.add("sent", "/sent/b.jpg");
    const marked: ChatLog = {
      session: null,
      entries: [
        ...log.entries,
        {
          type: "user",
          prompt: "Like this",
          chips: [
            { name: "Lid.jpg", key: "sent" },
            { name: "Old.jpg", key: "old" },
            { name: "plan.pdf" },
          ],
        },
        {
          type: "views",
          title: "From the front",
          pictures: [{ path: "/solid/front.gif", key: "front" }],
        },
      ],
    };
    assert.deepEqual(pictures.named({ key: "bare" }, marked), {
      kind: "generated",
      key: "bare",
      path: "/codex/bare.png",
      number: { at: 3, of: 3 },
    });
    assert.deepEqual(pictures.named({ path: "/codex/a.png" }, marked), {
      kind: "generated",
      key: "a",
      path: "/codex/a.png",
      number: { at: 1, of: 3 },
    });
    assert.deepEqual(
      pictures.named(
        { path: "/solid/front.gif", still: { at: 2, of: 9 } },
        marked,
      ),
      {
        kind: "view",
        key: "front",
        path: "/solid/front.gif",
        title: "From the front",
      },
    );
    assert.deepEqual(pictures.named({ key: chatPictureKey(PNG) }, marked), {
      kind: "chosen",
      key: chatPictureKey(PNG),
    });
    // A photo that the user sent, by its file while the app has it.
    assert.deepEqual(pictures.named({ key: "sent" }, marked), {
      kind: "photo",
      key: "sent",
      name: "Lid.jpg",
      path: "/sent/b.jpg",
    });
    assert.deepEqual(pictures.named({ key: "old" }, marked), {
      kind: "photo",
      key: "old",
      name: "Old.jpg",
    });
    // One that the chat no longer shows: by its key alone, never by a file it names.
    assert.deepEqual(pictures.named({ key: "nowhere" }, marked), {
      kind: "unknown",
      key: "nowhere",
    });
    assert.deepEqual(pictures.named({ path: "/elsewhere.png" }, marked), {
      kind: "unknown",
    });
    // The photo of the bed is no picture of the chat, and no picture is none.
    assert.equal(pictures.named({ bed: true }, marked), undefined);
    assert.equal(pictures.named(undefined, marked), undefined);
  });

  it("come small: the preview of a slideshow as it is, any other made once", () => {
    let made = 0;
    const pictures = new ChatPictures(read, (bytes) => {
      made += 1;
      return bytes.length > 4 ? new Uint8Array([0xff, 0xd8, 9]) : null;
    });
    pictures.add("b", "/sent/b.jpg");
    assert.deepEqual(
      pictures.get("a", log, true)?.data,
      new Uint8Array([255, 216, 255, 217]),
    );
    assert.deepEqual(pictures.get(chatPictureKey(PNG), log, true), {
      type: "image/jpeg",
      data: new Uint8Array([0xff, 0xd8, 9]),
    });
    pictures.get(chatPictureKey(PNG), log, true);
    assert.equal(made, 1);
    // Where none is made, the picture comes as it is.
    assert.deepEqual(pictures.get("b", log, true)?.data, files["/sent/b.jpg"]);
    // The app keeps the newest of them made.
    for (let at = 0; at < 70; at += 1) {
      pictures.add(`k${at}`, "/sent/b.jpg");
      pictures.get(`k${at}`, log, true);
    }
    const before = made;
    pictures.get("k69", log, true);
    pictures.get(chatPictureKey(PNG), log, true);
    assert.equal(made, before + 1);
  });

  it("only to a paired phone, by the key that it asks for", async () => {
    const { running, pair } = await served();
    try {
      const at = "/api/picture?key=slide-1";
      assert.equal((await call(running.port, "GET", at)).status, 401);
      const cookie = await pair();
      const whole = await call(running.port, "GET", at, {
        headers: { cookie },
      });
      assert.equal(whole.status, 200);
      assert.equal(whole.headers["content-type"], "image/jpeg");
      assert.match(String(whole.headers["cache-control"]), /immutable/);
      assert.deepEqual([...whole.body], [1, 2]);
      const small = await call(running.port, "GET", `${at}&size=thumb`, {
        headers: { cookie },
      });
      assert.deepEqual([...small.body], [1]);
      for (const missing of ["/api/picture?key=other", "/api/picture"]) {
        assert.equal(
          (await call(running.port, "GET", missing, { headers: { cookie } }))
            .status,
          404,
        );
      }
    } finally {
      await running.close();
    }
  });
});
