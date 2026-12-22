// The pictures of the canvas of the phone: the chat comes first and small, the canvas
// names each picture by an address of its own instead of holding its data, and each
// address gives the picture small, kept, and only to a paired phone.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import {
  bytesOf,
  canvasPictureOf,
  type PhonePictureCodec,
  type PhonePictureImage,
  PhonePictures,
  phoneShrinker,
} from "../src/main/phone/canvas-pictures.ts";
import { drawnPictures, withPictureData } from "../src/renderer/phone/view.ts";
import type { ChatEntry } from "../src/shared/chat-log.ts";
import { pictureSize } from "../src/shared/document/image.ts";
import type { Document, Picture } from "../src/shared/document/model.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import {
  canvasPictureAddress,
  canvasPictureKey,
  PHONE_ENTRIES,
  phoneCanvas,
  phoneChat,
  photoKey,
} from "../src/shared/phone.ts";
import { call, listen, served, until } from "./phone-helpers.ts";

/** The addresses of the pictures of an SVG of the canvas, each once. */
function addressesOf(svg: string): string[] {
  return [...new Set(drawnPictures(svg).map((picture) => picture.address))];
}

/**
 * A JPEG as far as its header goes, of `width` × `height` pixels, with `padding` bytes
 * of noise in segments of its own before its frame, as a large photo has its data.
 */
function jpegOf(width: number, height: number, padding = 0): Uint8Array {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  for (let left = padding; left > 0; left -= 65_000) {
    const size = Math.min(left, 65_000);
    const head = Buffer.from([0xff, 0xe1, 0, 0]);
    head.writeUInt16BE(size + 2, 2);
    parts.push(head, randomBytes(size));
  }
  const frame = Buffer.from([
    0xff, 0xc0, 0, 17, 8, 0, 0, 0, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
  ]);
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  parts.push(frame, Buffer.from([0xff, 0xd9]));
  return new Uint8Array(Buffer.concat(parts));
}

/** A PNG as far as its header goes, of `width` × `height` pixels. */
function pngOf(width: number, height: number, padding = 0): Uint8Array {
  const head = Buffer.from([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 0, 0,
    0, 0, 0, 8, 6, 0, 0, 0, 0, 0, 0, 0,
  ]);
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return new Uint8Array(Buffer.concat([head, Buffer.alloc(padding, 7)]));
}

const urlOf = (bytes: Uint8Array, type = "jpeg") =>
  `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;

/**
 * Electron's codec as far as the phone uses it, by the headers of the pictures: it
 * makes a JPEG or a PNG of the size asked for, opaque or with a clear pixel, and
 * counts what it was asked.
 */
function fakeCodec(clear = false) {
  const asked: string[] = [];
  const image = (width: number, height: number): PhonePictureImage => ({
    isEmpty: () => width === 0,
    getSize: () => ({ width, height }),
    resize: (to) => {
      asked.push(`resize ${to.width}x${to.height} ${to.quality}`);
      return image(to.width, to.height);
    },
    toJPEG: (quality) => {
      asked.push(`jpeg ${quality}`);
      return Buffer.from(jpegOf(width, height, 100));
    },
    toPNG: () => {
      asked.push("png");
      return Buffer.from(pngOf(width, height, 200));
    },
    toBitmap: () => {
      asked.push("bitmap");
      const bitmap = Buffer.alloc(width * height * 4, 255);
      if (clear) {
        bitmap[bitmap.length - 1] = 0;
      }
      return bitmap;
    },
  });
  const codec: PhonePictureCodec = {
    createFromBuffer: (buffer) => {
      asked.push("read");
      const size = pictureSize(new Uint8Array(buffer));
      return image(size?.width ?? 0, size?.height ?? 0);
    },
  };
  return { codec, asked };
}

/** A picture of the drawing, at a place, by its data URL. */
function pictureOf(id: string, src: string, at = 0): Picture {
  return {
    id,
    kind: "image",
    name: id,
    transform: [1, 0, 0, 1, 10 + (at % 8) * 45, 10 + Math.floor(at / 8) * 45],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
    width: 40,
    height: 30,
    src,
  } as Picture;
}

/** A drawing with these pictures on its first layer. */
function withPictures(pictures: readonly Picture[]): Document {
  const document = startDocument();
  const [first, ...rest] = document.layers;
  return {
    ...document,
    layers: [
      {
        ...(first as Document["layers"][number]),
        objects: pictures.map((picture) => picture.id),
      },
      ...rest,
    ],
    objects: Object.fromEntries(
      pictures.map((picture) => [picture.id, picture]),
    ),
  };
}

/** Forty pictures of 2,100 to 3,000 pixels a side, of about 1.5 MB each: some 60 MB. */
function largeDrawing(): Document {
  return withPictures(
    Array.from({ length: 40 }, (_, at) =>
      pictureOf(
        `picture-${at}`,
        urlOf(
          jpegOf(
            2100 + ((at * 137) % 900),
            2100 + ((at * 71) % 900),
            1_500_000,
          ),
        ),
        at,
      ),
    ),
  );
}

describe("the pictures of the canvas of the phone", () => {
  it("are named by their content, quickly, the same for the same picture", () => {
    const big = urlOf(jpegOf(3000, 2000, 200_000));
    assert.equal(canvasPictureKey(big), canvasPictureKey(`${big}`));
    assert.match(canvasPictureKey(big), /^[\w-]{1,100}$/);
    // Another length, a character read in the middle, or one of its last ones.
    assert.notEqual(canvasPictureKey(big), canvasPictureKey(`${big}A`));
    const middle = Math.floor(big.length / 4096) * 2000;
    const changed = `${big.slice(0, middle)}${big[middle] === "A" ? "B" : "A"}${big.slice(middle + 1)}`;
    assert.notEqual(canvasPictureKey(big), canvasPictureKey(changed));
    const end = `${big.slice(0, -5)}${big.at(-5) === "A" ? "B" : "A"}${big.slice(-4)}`;
    assert.notEqual(canvasPictureKey(big), canvasPictureKey(end));
    assert.equal(canvasPictureAddress("a-b"), "/api/canvas-picture?key=a-b");
    assert.match(canvasPictureKey(""), /^0-/);
  });

  it("go into the canvas by their addresses, never with their data", () => {
    const drawing = largeDrawing();
    const inline = documentSvg(drawing).svg;
    const { svg } = phoneCanvas(drawing);
    assert.ok(inline.length > 50_000_000, `${inline.length}`);
    assert.equal(svg.includes("data:"), false);
    assert.ok(svg.length < 20_000, `${svg.length}`);
    const addresses = addressesOf(svg);
    assert.equal(addresses.length, 40);
    const first = drawing.objects["picture-0"] as Picture;
    assert.equal(
      addresses[0],
      canvasPictureAddress(canvasPictureKey(first.src)),
    );
    // The same picture twice is one address.
    const twice = withPictures([
      pictureOf("a", first.src),
      pictureOf("b", first.src, 1),
    ]);
    assert.equal(addressesOf(phoneCanvas(twice).svg).length, 1);
    // An SVG drawn as a picture gets their data back, as far as the phone has it.
    const one = addresses[0] as string;
    const filled = withPictureData(
      `<image href="${one}"/><image href="${addresses[1]}"/>`,
      new Map([[one, "data:image/jpeg;base64,AA=="]]),
    );
    assert.equal(
      filled,
      `<image href="data:image/jpeg;base64,AA=="/><image href="${addresses[1]}"/>`,
    );
  });

  it("are found by their keys in the drawings that the phone may show", () => {
    const a = pictureOf("a", urlOf(jpegOf(10, 10, 10)));
    const b = pictureOf("b", urlOf(jpegOf(20, 10, 10)));
    const first = withPictures([a]);
    const second = withPictures([b]);
    const key = canvasPictureKey(b.src);
    assert.equal(canvasPictureOf([first, null, second], key), b.src);
    // Asked again, from what it found in each drawing once.
    assert.equal(canvasPictureOf([undefined, second], key), b.src);
    assert.equal(canvasPictureOf([first], key), null);
    assert.equal(canvasPictureOf([startDocument()], key), null);
    assert.deepEqual([...bytesOf(urlOf(new Uint8Array([1, 2, 3])))], [1, 2, 3]);
  });
});

describe("a picture made small for the phone", () => {
  it("is at most 2048 pixels on its longer side, a JPEG where it is opaque", () => {
    const { codec, asked } = fakeCodec();
    const shrink = phoneShrinker(codec);
    const large = jpegOf(3000, 2000, 5000);
    const made = shrink(large);
    assert.equal(made?.type, "image/jpeg");
    assert.deepEqual(pictureSize(made?.data as Uint8Array), {
      type: "jpeg",
      width: 2048,
      height: 1365,
      dpi: [96, 96],
    });
    // A JPEG is opaque by its kind: no pixel is read for it.
    assert.deepEqual(asked, ["read", "resize 2048x1365 good", "jpeg 80"]);
    // A JPEG small enough goes as it is, unread.
    asked.length = 0;
    const small = jpegOf(1000, 800, 10);
    assert.equal(shrink(small)?.data, small);
    assert.deepEqual(asked, []);
  });

  it("is a JPEG of a PNG that is opaque, a PNG of one that is clear somewhere", () => {
    const opaque = fakeCodec();
    assert.equal(
      phoneShrinker(opaque.codec)(pngOf(4000, 100))?.type,
      "image/jpeg",
    );
    assert.deepEqual(opaque.asked, [
      "read",
      "resize 2048x51 good",
      "bitmap",
      "jpeg 80",
    ]);
    const clear = fakeCodec(true);
    const made = phoneShrinker(clear.codec)(pngOf(100, 4000));
    assert.equal(made?.type, "image/png");
    assert.equal(pictureSize(made?.data as Uint8Array)?.height, 2048);
    assert.deepEqual(clear.asked, [
      "read",
      "resize 51x2048 good",
      "bitmap",
      "png",
    ]);
  });

  it("stays as it is where it is small enough and would only grow", () => {
    const { codec, asked } = fakeCodec(true);
    const shrink = phoneShrinker(codec);
    // A PNG of 20 pixels with a clear one: its PNG would be larger than it is.
    const small = pngOf(20, 10);
    assert.deepEqual(shrink(small), { type: "image/png", data: small });
    assert.deepEqual(asked, ["read", "bitmap", "png"]);
    // A large one of few pixels: what is made, with fewer bytes.
    const padded = pngOf(20, 10, 5000);
    assert.equal(shrink(padded)?.data.byteLength, pngOf(20, 10, 200).length);
  });

  it("is none where the codec reads nothing, or where there is no codec", () => {
    const { codec } = fakeCodec();
    assert.equal(phoneShrinker(codec)(new Uint8Array([1, 2, 3])), null);
    assert.equal(phoneShrinker()(pngOf(4000, 3000)), null);
  });

  it("is made once and kept, the latest used last, within its bytes", () => {
    const made: string[] = [];
    const pictures = new PhonePictures((bytes) => {
      made.push(String(bytes[0]));
      return { type: "image/jpeg", data: bytes.subarray(0, 4) };
    }, 10);
    const whole = (first: number) => () => new Uint8Array([first, 0, 0, 0, 0]);
    assert.equal(pictures.get("a", whole(1))?.data.byteLength, 4);
    pictures.get("b", whole(2));
    // "a" used again comes last: "b" goes first as "c" comes.
    assert.deepEqual(
      [...(pictures.get("a", whole(9))?.data ?? [])],
      [1, 0, 0, 0],
    );
    pictures.get("c", whole(3));
    assert.deepEqual(pictures.size, { pictures: 2, bytes: 8 });
    pictures.get("b", whole(2));
    assert.deepEqual(made, ["1", "2", "3", "2"]);
    // None to make: nothing kept.
    assert.equal(
      pictures.get("d", () => null),
      null,
    );
    // One larger than all that is kept stays alone.
    const large = new PhonePictures(null, 2);
    assert.equal(large.get("e", whole(5))?.type, "application/octet-stream");
    assert.deepEqual(large.size, { pictures: 1, bytes: 5 });
    // A picture that the codec can't read goes as it is.
    const unread = new PhonePictures(() => null);
    const png = pngOf(5, 5);
    assert.deepEqual(
      unread.get("f", () => png),
      {
        type: "image/png",
        data: png,
      },
    );
  });
});

describe("Promptline Lite with a drawing of 60 MB", () => {
  it("gets the chat first and small, then the canvas without the data of its pictures", async () => {
    const drawing = largeDrawing();
    const sizes = Object.values(drawing.objects).map(
      (object) => (object as Picture).src.length,
    );
    assert.ok(
      sizes.reduce((sum, size) => sum + size, 0) > 60_000_000,
      "The drawing holds some 60 MB of pictures.",
    );
    // A chat as long as the phone gets, with a batch of tools whose steps are long.
    const entries: ChatEntry[] = Array.from(
      { length: PHONE_ENTRIES },
      (_, at): ChatEntry =>
        at % 2 === 0
          ? { type: "text", text: `Step ${at}` }
          : {
              type: "tool",
              id: `call-${at}`,
              name: "run_tools",
              input: {
                label: `Batch ${at}`,
                steps: [{ tool: "add_path", d: "M0 0 L1 1 ".repeat(5_000) }],
              },
            },
    );
    const { running, pair, set } = await served({}, ["changed"]);
    try {
      set.document(drawing);
      set.chat({ log: { session: null, entries }, working: true });
      const cookie = await pair();
      const page = await listen(running.port, cookie);
      await page.next(2);
      const [first, second] = page
        .raw()
        .split("\n\n")
        .filter((event) => event.startsWith("data: "));
      // The chat, with no more of a batch than its label, in some 20 KB.
      const chat = JSON.parse((first as string).slice(6));
      assert.deepEqual(Object.keys(chat), [
        "build",
        "locale",
        "chat",
        "writing",
        "extras",
      ]);
      assert.equal(chat.chat.entries.length, PHONE_ENTRIES);
      assert.deepEqual(chat.chat.entries[1], {
        type: "tool",
        id: "call-1",
        name: "run_tools",
        input: { label: "Batch 1" },
      });
      assert.ok((first as string).length < 24_000, `${first?.length}`);
      // The canvas, its pictures by their addresses, in a few KB.
      const canvas = JSON.parse((second as string).slice(6)).canvas;
      assert.ok((second as string).length < 24_000, `${second?.length}`);
      assert.equal(canvas.svg.includes("data:"), false);
      const addresses = addressesOf(canvas.svg);
      assert.equal(addresses.length, 40);
      page.close();
    } finally {
      await running.close();
    }
  });

  it("serves each picture small, once, kept a year, and only to a paired phone", async () => {
    const drawing = largeDrawing();
    const { codec, asked } = fakeCodec();
    const before = withPictures([
      pictureOf("gone", urlOf(jpegOf(2500, 2500, 1000))),
    ]);
    const photo = jpegOf(4000, 3000, 2000);
    const photographed: Document = {
      ...drawing,
      bed: {
        shown: true,
        kept: true,
        photo: {
          src: urlOf(photo),
          x: 0,
          y: 0,
          width: 300,
          height: 200,
          taken: "2026-12-15T10:00:00.000Z",
          camera: "far",
          thickness: 3,
        },
      },
    };
    const { running, pair, set } = await served(
      { shrink: phoneShrinker(codec) },
      ["changed"],
    );
    try {
      set.document(photographed);
      const cookie = await pair();
      const addresses = addressesOf(phoneCanvas(drawing).svg);
      for (const address of addresses) {
        assert.equal(
          (await call(running.port, "GET", address)).status,
          401,
          "Without the cookie of a paired phone, none.",
        );
        const got = await call(running.port, "GET", address, {
          headers: { cookie },
        });
        assert.equal(got.status, 200);
        assert.equal(got.headers["content-type"], "image/jpeg");
        assert.equal(
          got.headers["cache-control"],
          "private, max-age=31536000, immutable",
        );
        const size = pictureSize(new Uint8Array(got.body));
        assert.equal(Math.max(size?.width ?? 0, size?.height ?? 0), 2048);
        assert.ok(got.body.length < 1000, `${got.body.length}`);
      }
      // Each made small once: asked again, as by a reload, the app keeps it.
      const reads = asked.filter((each) => each === "read").length;
      assert.equal(reads, 40);
      await call(running.port, "GET", addresses[0] as string, {
        headers: { cookie },
      });
      assert.equal(asked.filter((each) => each === "read").length, 40);
      // A picture of the drawing before the turn, while the phone holds Before.
      const gone = canvasPictureAddress(
        canvasPictureKey((before.objects.gone as Picture).src),
      );
      assert.equal(
        (await call(running.port, "GET", gone, { headers: { cookie } })).status,
        404,
      );
      set.before(before);
      assert.equal(
        (await call(running.port, "GET", gone, { headers: { cookie } })).status,
        200,
      );
      // The photo of the bed, small too.
      const key = photoKey(urlOf(photo), "2026-12-15T10:00:00.000Z");
      const bed = await call(running.port, "GET", `/api/photo?key=${key}`, {
        headers: { cookie },
      });
      assert.equal(bed.status, 200);
      assert.equal(pictureSize(new Uint8Array(bed.body))?.width, 2048);
      assert.equal(
        bed.headers["cache-control"],
        "private, max-age=31536000, immutable",
      );
      assert.equal(
        (
          await call(running.port, "GET", "/api/canvas-picture?key=none", {
            headers: { cookie },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call(running.port, "GET", "/api/canvas-picture", {
            headers: { cookie },
          })
        ).status,
        404,
      );
    } finally {
      await running.close();
    }
  });

  it("sends the canvas once for every phone, and none to a page that ended at once", async () => {
    let drop: (() => void) | null = null;
    const { running, pair, set, phones } = await served({
      changed: () => drop?.(),
    });
    try {
      set.chat({
        log: { session: null, entries: [{ type: "text", text: "Hi" }] },
        working: false,
      });
      const cookie = await pair();
      const one = await listen(running.port, cookie);
      const two = await listen(running.port, cookie);
      await one.next(2);
      await two.next(2);
      // Both got the same canvas, made once for the drawing.
      assert.deepEqual(one.parts[1], two.parts[1]);
      set.document(largeDrawing());
      await one.next(3);
      await two.next(3);
      assert.equal(
        (one.parts[2] as { canvas: { svg: string } }).canvas.svg,
        (two.parts[2] as { canvas: { svg: string } }).canvas.svg,
      );
      one.close();
      two.close();
      await until(() => running.connected() === 0, "Both pages closed");
      // A phone taken off the list as its page opens: the chat, and no canvas after it.
      const id = phones.list()[0]?.id as string;
      drop = () => running.drop(id);
      const ended = await listen(running.port, cookie);
      await ended.ended;
      assert.equal(ended.parts.length, 1);
      assert.deepEqual(Object.keys(ended.parts[0] as object), [
        "build",
        "locale",
        "chat",
        "writing",
        "extras",
      ]);
    } finally {
      drop = null;
      await running.close();
    }
  });
});

describe("the chat of the phone", () => {
  it("gives a call of a tool without what it was given but the label of a batch", () => {
    const chat = phoneChat(
      {
        session: null,
        entries: [
          { type: "tool", id: "a", name: "add_path", input: { d: "M0 0" } },
          { type: "tool", id: "b", name: "run_tools", input: { label: "Go" } },
          { type: "tool", id: "c", name: "undo", input: null },
          { type: "tool", id: "d", name: "x", input: { label: 5 } },
        ],
      },
      false,
    );
    assert.deepEqual(
      chat.entries.map((entry) => (entry as { input: unknown }).input),
      [null, { label: "Go" }, null, null],
    );
  });
});
