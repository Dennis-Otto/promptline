import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LATE } from "../src/main/page.ts";
import {
  pageWebp,
  readableFile,
  readableFiles,
  WEBP_TIMEOUT,
} from "../src/main/webp.ts";
import {
  JPEG_QUALITY,
  type PicturePage,
  webpAs,
} from "../src/renderer/webp.ts";
import {
  isWebp,
  pictureSize,
  webpHeader,
} from "../src/shared/document/image.ts";
import { encodePng } from "../src/shared/png.ts";

/** The bytes of letters, as RIFF names its parts. */
const latin = (text: string) => Array.from(text, (each) => each.charCodeAt(0));

/** A number of `size` bytes, the lowest first. */
const little = (value: number, size: number) =>
  Array.from({ length: size }, (_, at) => Math.floor(value / 256 ** at) % 256);

/** A chunk of RIFF: its name, its length, its data, and a byte more where that is odd. */
const chunk = (name: string, body: number[]) => [
  ...latin(name),
  ...little(body.length, 4),
  ...body,
  ...(body.length % 2 === 1 ? [0] : []),
];

/** A WebP of chunks, in its frame of RIFF. */
const webp = (...chunks: number[][]) => {
  const body = [...latin("WEBP"), ...chunks.flat()];
  return new Uint8Array([...latin("RIFF"), ...little(body.length, 4), ...body]);
};

/** A key frame of VP8 of a size, lossy: its tag, its start code, width and height. */
const vp8 = (width: number, height: number, start = [0x9d, 0x01, 0x2a]) =>
  chunk("VP8 ", [
    0x50,
    0x02,
    0x00,
    ...start,
    ...little(width | 0x4000, 2),
    ...little(height | 0x8000, 2),
  ]);

/** A picture of VP8L of a size, lossless: its signature, then width and height less one. */
const vp8l = (width: number, height: number, signature = 0x2f) =>
  chunk("VP8L", [
    signature,
    ...little(width - 1 + (height - 1) * 0x4000 + 0x10000000, 4),
    0,
    0,
    0,
    0,
    0,
  ]);

/** The header of an extended WebP: its flags and its size. */
const vp8x = (flags: number, width: number, height: number) =>
  chunk("VP8X", [
    flags,
    0,
    0,
    0,
    ...little(width - 1, 3),
    ...little(height - 1, 3),
  ]);

/** A JPEG of a size, as far as its header goes. */
const jpeg = (width: number, height: number) =>
  new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    ...little(height, 2).reverse(),
    ...little(width, 2).reverse(),
    3,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);

/** A photo of 4 × 3 pixels that its Exif says to turn by a quarter (6). */
const lying = new Uint8Array([
  0xff,
  0xd8,
  ...[0xff, 0xe1, 0, 34, ...latin("Exif\0\0MM"), 0, 42, 0, 0, 0, 8],
  ...[0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0],
  ...jpeg(4, 3).slice(2),
]);

describe("the header of a WebP", () => {
  it("tells a WebP by its frame of RIFF", () => {
    assert.equal(isWebp(webp(vp8(1, 1))), true);
    assert.equal(isWebp(webp().subarray(0, 12)), false);
    assert.equal(
      isWebp(encodePng({ width: 1, height: 1, rgba: new Uint8Array(4) })),
      false,
    );
    const wave = webp(vp8(1, 1));
    wave.set(latin("WAVE"), 8);
    assert.equal(isWebp(wave), false);
    const other = webp(vp8(1, 1));
    other.set(latin("RIFX"), 0);
    assert.equal(isWebp(other), false);
  });

  it("reads the size of a lossy one, which becomes a JPEG, and refuses a broken key frame", () => {
    assert.deepEqual(webpHeader(webp(vp8(300, 200))), {
      width: 300,
      height: 200,
      becomes: "jpeg",
    });
    // Not a picture of PNG or JPEG itself.
    assert.equal(pictureSize(webp(vp8(300, 200))), null);
    for (const broken of [
      vp8(300, 200, [0x9d, 0x01, 0x2b]),
      vp8(0, 200),
      vp8(300, 0),
    ]) {
      assert.equal(webpHeader(webp(broken)), null);
    }
  });

  it("reads the size of a lossless one, which becomes a PNG, and refuses one without its signature", () => {
    assert.deepEqual(webpHeader(webp(vp8l(640, 480))), {
      width: 640,
      height: 480,
      becomes: "png",
    });
    assert.deepEqual(webpHeader(webp(vp8l(16384, 1))), {
      width: 16384,
      height: 1,
      becomes: "png",
    });
    assert.equal(webpHeader(webp(vp8l(640, 480, 0x2e))), null);
  });

  it("reads an extended one: a PNG with alpha, moving or lossless, a JPEG where its picture is VP8 alone", () => {
    const alpha = chunk("ALPH", [0, 1, 2]);
    const expected = (becomes: string) => ({
      width: 1000,
      height: 700,
      becomes,
    });
    assert.deepEqual(
      webpHeader(webp(vp8x(0x10, 1000, 700), alpha, vp8(1000, 700))),
      expected("png"),
    );
    assert.deepEqual(
      webpHeader(
        webp(vp8x(0x02, 1000, 700), chunk("ANIM", [0, 0, 0, 0, 0, 0])),
      ),
      expected("png"),
    );
    // Its colour profile first, of an odd length, which RIFF pads.
    assert.deepEqual(
      webpHeader(
        webp(vp8x(0x20, 1000, 700), chunk("ICCP", [1, 2, 3]), vp8(1000, 700)),
      ),
      expected("jpeg"),
    );
    assert.deepEqual(
      webpHeader(webp(vp8x(0, 1000, 700), vp8l(1000, 700))),
      expected("png"),
    );
    // Without a picture after it, as far as it goes.
    assert.deepEqual(webpHeader(webp(vp8x(0, 1000, 700))), expected("png"));
    assert.deepEqual(
      webpHeader(webp(vp8x(0x08, 1000, 700), chunk("EXIF", [1, 2, 3, 4]))),
      expected("png"),
    );
  });

  it("is null for another first chunk and for a frame too short", () => {
    assert.equal(webpHeader(webp(chunk("VP9 ", Array(10).fill(0)))), null);
    assert.equal(webpHeader(webp(chunk("VP8 ", [1, 2]))), null);
  });
});

/** A fake window with its page, and the channel of IPC that the page answers on. */
function fakePage() {
  type Listener = (...args: unknown[]) => void;
  const sent: unknown[][] = [];
  const answers = new Set<Listener>();
  const webContents = {
    isLoading: () => false,
    send: (...args: unknown[]) => sent.push(args),
  };
  const page = {
    isDestroyed: () => false,
    webContents,
  } as unknown as Electron.BrowserWindow;
  const ipc = {
    on: (_channel: string, listener: Listener) => answers.add(listener),
    removeListener: (_channel: string, listener: Listener) =>
      answers.delete(listener),
  } as unknown as Pick<Electron.IpcMain, "on" | "removeListener">;
  const answer = (id: number, value: unknown) => {
    for (const listener of [...answers]) {
      listener({ sender: webContents }, id, value);
    }
  };
  return { page, ipc, sent, answer };
}

describe("a WebP made a PNG or a JPEG by the window", () => {
  const png = encodePng({ width: 2, height: 1, rgba: new Uint8Array(8) });

  it("asks the page for the type that it becomes, and takes it with its ending", async () => {
    const fake = fakePage();
    const convert = pageWebp(fake.ipc, () => fake.page);
    const lossy = webp(vp8(3, 2));
    const asked = convert(lossy);
    assert.deepEqual(fake.sent, [
      ["webp", { id: 1, bytes: lossy, type: "image/jpeg" }],
    ]);
    const made = jpeg(3, 2);
    fake.answer(1, made);
    assert.deepEqual(await asked, { bytes: made, ending: "jpg" });
    const lossless = webp(vp8l(2, 1));
    const again = convert(lossless);
    assert.deepEqual(fake.sent.at(-1), [
      "webp",
      { id: 2, bytes: lossless, type: "image/png" },
    ]);
    fake.answer(2, png);
    assert.deepEqual(await again, { bytes: png, ending: "png" });
  });

  it("has the page write a photo to be turned as an upright JPEG", async () => {
    const fake = fakePage();
    const convert = pageWebp(fake.ipc, () => fake.page);
    const asked = convert(lying);
    assert.deepEqual(fake.sent, [
      ["webp", { id: 1, bytes: lying, type: "image/jpeg" }],
    ]);
    const upright = jpeg(3, 4);
    fake.answer(1, upright);
    assert.deepEqual(await asked, { bytes: upright, ending: "jpg" });
    assert.deepEqual(
      await readableFile({ name: "IMG_1.JPG", data: lying }, async () => ({
        bytes: upright,
        ending: "jpg",
      })),
      { name: "IMG_1.jpg", data: upright },
    );
    // One without a frame is no picture that the window reads.
    assert.deepEqual(await convert(lying.slice(0, 40)), {
      unavailable: "it is no WebP that Promptline reads",
    });
  });

  it("says why not: the page couldn't, wrote another type, or the WebP is none it reads or too large", async () => {
    const fake = fakePage();
    const convert = pageWebp(fake.ipc, () => fake.page);
    const refused = convert(webp(vp8l(2, 1)));
    fake.answer(1, "the window couldn't read the WebP: broken");
    assert.deepEqual(await refused, {
      unavailable: "the window couldn't read the WebP: broken",
    });
    const odd = convert(webp(vp8l(2, 1)));
    fake.answer(2, { bytes: [] });
    assert.deepEqual(await odd, { unavailable: "the window wrote no picture" });
    const other = convert(webp(vp8(3, 2)));
    fake.answer(3, png);
    assert.deepEqual(await other, { unavailable: "the window wrote no JPEG" });
    const sent = fake.sent.length;
    assert.deepEqual(await convert(new Uint8Array(latin("RIFF0000WEBPVP9 "))), {
      unavailable: "it is no WebP that Promptline reads",
    });
    assert.deepEqual(await convert(webp(vp8x(0, 10_000, 4_001))), {
      unavailable: "it has more than 40 megapixels",
    });
    assert.equal(fake.sent.length, sent);
  });

  it("gives the window half a minute, as a large one takes seconds", async () => {
    assert.equal(WEBP_TIMEOUT, 30_000);
    const silent = fakePage();
    assert.deepEqual(
      await pageWebp(silent.ipc, () => silent.page, 5)(webp(vp8l(2, 1))),
      { unavailable: LATE },
    );
  });

  it("names a file of a message after its new type, and leaves any other file and a WebP that stays as they are", async () => {
    const lossy = webp(vp8(3, 2));
    const made = jpeg(3, 2);
    const asked: Uint8Array[] = [];
    const convert = async (bytes: Uint8Array) => {
      asked.push(bytes);
      return bytes === lossy
        ? { bytes: made, ending: "jpg" as const }
        : { bytes: png, ending: "png" as const };
    };
    const sticker = { name: "Sticker.webp", data: lossy, thumb: "data:x" };
    assert.deepEqual(await readableFile(sticker, convert), {
      name: "Sticker.jpg",
      data: made,
      thumb: "data:x",
    });
    // A WebP whose name says another type, or none, takes the ending of its new one.
    const named = (name: string) =>
      readableFile({ name, data: webp(vp8l(2, 1)) }, convert).then(
        (file) => file.name,
      );
    assert.deepEqual(
      await Promise.all(["photo.PNG", "photo", "a.b.jpeg"].map(named)),
      ["photo.png", "photo.png", "a.b.png"],
    );
    const notes = { name: "notes.txt", data: new Uint8Array(latin("hello")) };
    const before = asked.length;
    assert.equal(await readableFile(notes, convert), notes);
    assert.equal(asked.length, before);
    const kept = { name: "Sticker.webp", data: lossy };
    assert.equal(
      await readableFile(kept, async () => ({ unavailable: "closed" })),
      kept,
    );
    assert.deepEqual(
      (await readableFiles([notes, sticker], convert)).map((file) => file.name),
      ["notes.txt", "Sticker.jpg"],
    );
  });
});

describe("a WebP written again by the page", () => {
  it("is drawn off the page at its size and written as the type asked for", async () => {
    const calls: unknown[][] = [];
    const bitmap = { width: 3, height: 2, close: () => calls.push(["close"]) };
    let made: Uint8Array | null = new Uint8Array([7, 8, 9]);
    const page = {
      read: async (blob: Blob) => {
        calls.push([
          "read",
          blob.type,
          [...new Uint8Array(await blob.arrayBuffer())],
        ]);
        return bitmap;
      },
      canvas: (width: number, height: number) => {
        calls.push(["canvas", width, height]);
        return {
          size: [width, height],
          getContext: (kind: string) => ({
            drawImage: (image: unknown, x: number, y: number) =>
              calls.push(["draw", kind, image === bitmap, x, y]),
          }),
        };
      },
      file: async (canvas: { size: number[] }, ...asked: unknown[]) => {
        calls.push(["write", canvas.size, ...asked]);
        return made;
      },
    } as unknown as PicturePage;
    assert.equal(JPEG_QUALITY, 0.92);
    assert.deepEqual(
      await webpAs(new Uint8Array([1, 2]), "image/jpeg", page),
      new Uint8Array([7, 8, 9]),
    );
    assert.deepEqual(calls, [
      ["read", "image/webp", [1, 2]],
      ["canvas", 3, 2],
      ["draw", "2d", true, 0, 0],
      ["close"],
      ["write", [3, 2], "image/jpeg", 0.92],
    ]);
    await webpAs(lying, "image/jpeg", page);
    assert.deepEqual(calls[5], ["read", "image/jpeg", [...lying]]);
    // A canvas that the browser makes no file of.
    made = null;
    assert.equal(
      await webpAs(new Uint8Array([1, 2]), "image/jpeg", page),
      "the window made no file of the WebP",
    );
  });

  it("says why where the page can't read it", async () => {
    const page = {
      read: async () => {
        throw new Error("The source image could not be decoded.");
      },
      canvas: () => {
        throw new Error("never");
      },
    } as unknown as PicturePage;
    assert.equal(
      await webpAs(new Uint8Array([1, 2]), "image/png", page),
      "the window couldn't read the WebP: The source image could not be decoded.",
    );
  });
});
