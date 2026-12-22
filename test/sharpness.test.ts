import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pictureSize } from "../src/shared/document/image.ts";
import {
  createDocument,
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Picture,
  type Process,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  COARSE_SHARE,
  objectSharpness,
  PRINT_DPI,
  pictureSharpness,
  srcPixels,
} from "../src/shared/document/sharpness.ts";
import { encodePng } from "../src/shared/png.ts";

/** A PNG of a size as a data URL, its pixels clear. */
const pngUrl = (width: number, height: number) =>
  `data:image/png;base64,${Buffer.from(
    encodePng({ width, height, rgba: new Uint8Array(width * height * 4) }),
  ).toString("base64")}`;

/**
 * A JPEG of a size as a data URL, with `before` bytes of APP1 segments ahead of its
 * frame, as the EXIF and the thumbnail of a camera's photo lie there.
 */
function jpegUrl(width: number, height: number, before = 0): string {
  const parts: number[][] = [[0xff, 0xd8]];
  for (let left = before; left > 0; left -= 65_533) {
    const body = Math.min(65_533, left);
    parts.push([
      0xff,
      0xe1,
      (body + 2) >> 8,
      (body + 2) & 255,
      ...new Array<number>(body).fill(0),
    ]);
  }
  parts.push([
    0xff,
    0xc0,
    0,
    17,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    3,
    1,
    0x11,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ]);
  return `data:image/jpeg;base64,${Buffer.from(parts.flat()).toString("base64")}`;
}

/** A picture of a size in mm, 20 mm square unless given. */
const picture = (extra: Partial<Picture> = {}): Picture =>
  ({
    id: "photo",
    name: "Photo",
    kind: "image",
    transform: [1, 0, 0, 1, 10, 10],
    style: DEFAULT_STYLE,
    process: null,
    width: 20,
    height: 20,
    src: pngUrl(4, 4),
    ...extra,
  }) as Picture;

/** A drawing for a machine, or for none, with a layer of a process holding the objects. */
function drawing(
  process: Process,
  machine: string | undefined,
  ...objects: DrawObject[]
): Document {
  return applyAll(createDocument({ width: 300, height: 300, machine }), [
    { type: "update-layer", id: "layer-1", patch: { process } },
    ...objects.map(
      (object, index): Operation => ({
        type: "add-object",
        layer: "layer-1",
        index,
        object,
      }),
    ),
  ]).document;
}

const pixels = (side: number) => ({ width: side, height: side });

describe("how sharp a picture is for its size", () => {
  const x1 = drawing("engrave-raster", "x1");

  it("measures an engraved picture against the 10 lines per mm of the X1, and offers twice its size where it lacks some", () => {
    assert.deepEqual(
      pictureSharpness(x1, picture(), "engrave-raster", pixels(100)),
      { dpi: 127, needed: 254, coarse: true, factor: 2, print: false },
    );
  });

  it("offers four times its size where it lacks much", () => {
    assert.deepEqual(
      pictureSharpness(x1, picture(), "engrave-raster", pixels(40)),
      { dpi: 51, needed: 254, coarse: true, factor: 4, print: false },
    );
  });

  it("lets a picture lack a fifth of what it needs before it counts as too coarse", () => {
    assert.equal(COARSE_SHARE, 0.8);
    assert.deepEqual(
      pictureSharpness(x1, picture(), "engrave-raster", pixels(200)),
      { dpi: 254, needed: 254, coarse: false, factor: 1, print: false },
    );
    // 204 dpi is more than 80 % of 254, 190 less.
    assert.equal(
      pictureSharpness(x1, picture(), "engrave-raster", pixels(161))?.coarse,
      false,
    );
    assert.equal(
      pictureSharpness(x1, picture(), "engrave-raster", pixels(150))?.coarse,
      true,
    );
  });

  it("takes the size that the picture has on the drawing, the coarser way", () => {
    const tall = picture({ transform: [1, 0, 0, 2, 10, 10] });
    assert.equal(
      pictureSharpness(x1, tall, "engrave-raster", pixels(200))?.dpi,
      127,
    );
    const turned = picture({ transform: [0, 2, -2, 0, 50, 10] });
    assert.equal(
      pictureSharpness(x1, turned, "engrave-raster", pixels(200))?.dpi,
      127,
    );
    assert.equal(
      pictureSharpness(
        x1,
        picture({ width: 10, height: 40 }),
        "engrave-raster",
        { width: 200, height: 200 },
      )?.dpi,
      127,
    );
  });

  it("needs the lines per mm that the picture's raster asks, before those of the machine", () => {
    const fine = picture({ raster: { mode: "grey", linesPerMm: 20 } });
    assert.deepEqual(
      pictureSharpness(x1, fine, "engrave-raster", pixels(200)),
      { dpi: 254, needed: 508, coarse: true, factor: 2, print: false },
    );
    // A raster that names none takes the machine's.
    const plain = picture({ raster: { mode: "grey" } });
    assert.equal(
      pictureSharpness(x1, plain, "engrave-raster", pixels(200))?.needed,
      254,
    );
  });

  it("takes 10 lines per mm where the drawing names no machine or one it doesn't know", () => {
    for (const machine of [undefined, "own-blade"]) {
      assert.deepEqual(
        pictureSharpness(
          drawing("engrave-raster", machine),
          picture(),
          "engrave-raster",
          pixels(100),
        ),
        { dpi: 127, needed: 254, coarse: true, factor: 2, print: false },
        machine,
      );
    }
  });

  it("measures a picture printed on the O1, on any board and by any process, against 300 dpi", () => {
    assert.equal(PRINT_DPI, 300);
    for (const machine of ["o1", "o1-small", "o1-rotary"]) {
      const o1 = drawing("engrave-raster", machine);
      assert.deepEqual(
        pictureSharpness(o1, picture(), "engrave-raster", pixels(100)),
        { dpi: 127, needed: 300, coarse: true, factor: 2, print: true },
        machine,
      );
      assert.equal(
        pictureSharpness(o1, picture(), "cut", pixels(200))?.coarse,
        false,
      );
    }
  });

  it("judges a picture by the machine of its plate, not of the artboard", () => {
    const x1 = drawing("engrave-raster", "x1");
    const two = applyAll(x1, [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
    ]).document;
    const [left] = plateCornerOf(two, 1);
    // 220 dpi do for an engraving of the X1 on the first plate, not for the O1's print.
    const there = picture({ transform: [1, 0, 0, 1, left + 10, 10] });
    const of = (each: Picture) =>
      pictureSharpness(two, each, "engrave-raster", pixels(173));
    assert.deepEqual(
      [of(picture())?.needed, of(picture())?.coarse, of(picture())?.print],
      [254, false, false],
    );
    assert.deepEqual(
      [of(there)?.needed, of(there)?.coarse, of(there)?.print],
      [300, true, true],
    );
  });

  it("measures a picture to print and cut against 300 dpi on any machine", () => {
    assert.deepEqual(
      pictureSharpness(
        drawing("print-and-cut", "c1"),
        picture(),
        "print-and-cut",
        pixels(40),
      ),
      { dpi: 51, needed: 300, coarse: true, factor: 4, print: true },
    );
  });

  it("knows nothing of a picture that is neither engraved in raster nor printed, nor of one without pixels", () => {
    for (const process of ["cut", "score", "engrave-vector", "none"]) {
      assert.equal(
        pictureSharpness(x1, picture(), process, pixels(10)),
        null,
        process,
      );
    }
    assert.equal(pictureSharpness(x1, picture(), "engrave-raster", null), null);
  });
});

describe("the pixels of a picture's data URL", () => {
  it("reads the size of a PNG and of a JPEG from its header", () => {
    assert.deepEqual(
      srcPixels(pngUrl(30, 7), (bytes) => {
        const size = pictureSize(bytes);
        return size && { width: size.width, height: size.height };
      }),
      { width: 30, height: 7 },
    );
    assert.equal(srcPixels(jpegUrl(640, 480), pictureSize)?.width, 640);
  });

  it("reads only the head of a large picture first, and the whole where its header lies further", () => {
    const far = jpegUrl(1200, 900, 100_000);
    const read: number[] = [];
    assert.equal(
      srcPixels(far, (bytes) => {
        read.push(bytes.length);
        return null;
      }),
      null,
    );
    assert.deepEqual(read, [768, 72_000, 100_029]);
    const size = srcPixels(far, pictureSize);
    assert.deepEqual([size?.width, size?.height], [1200, 900]);
  });

  it("reads nothing of what isn't a data URL of a picture, or can't be read", () => {
    const read: string[] = [];
    const spy = (bytes: Uint8Array) => {
      read.push(String(bytes.length));
      return null;
    };
    assert.equal(srcPixels("https://example.com/photo.png", spy), null);
    assert.equal(srcPixels("data:image/png;base64", spy), null);
    assert.equal(srcPixels("data:text/plain,hello", spy), null);
    assert.deepEqual(read, []);
    assert.equal(srcPixels("data:image/png;base64,AAAA", pictureSize), null);
  });
});

describe("how sharp a picture of the drawing is, by its id", () => {
  const square = {
    id: "square",
    name: "square",
    kind: "rect",
    width: 10,
    height: 10,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, 50, 50],
    style: DEFAULT_STYLE,
    process: null,
  } as DrawObject;

  it("measures its own pixels at its size, for the process of its layer", () => {
    const document = drawing("engrave-raster", "x1", picture(), square);
    assert.deepEqual(objectSharpness(document, "photo"), {
      dpi: 5,
      needed: 254,
      coarse: true,
      factor: 4,
      print: false,
    });
  });

  it("measures the picture as it came, not the dots that its engraving made of it", () => {
    const dithered = picture({ src: pngUrl(4, 4), original: pngUrl(100, 100) });
    const document = drawing("engrave-raster", "x1", dithered);
    assert.equal(objectSharpness(document, "photo")?.dpi, 127);
  });

  it("takes the process of the picture itself before that of its layer", () => {
    const own = picture({ process: "engrave-raster" });
    assert.equal(
      objectSharpness(drawing("cut", "x1", own), "photo")?.coarse,
      true,
    );
    assert.equal(
      objectSharpness(drawing("cut", "x1", picture()), "photo"),
      null,
    );
  });

  it("knows nothing of an object that is no picture, nor of one that isn't there", () => {
    const document = drawing("engrave-raster", "x1", picture(), square);
    assert.equal(objectSharpness(document, "square"), null);
    assert.equal(objectSharpness(document, "gone"), null);
  });
});
