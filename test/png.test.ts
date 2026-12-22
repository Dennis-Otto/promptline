import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crc32 } from "node:zlib";
import { unzlibSync, zlibSync } from "fflate";
import { pictureSize } from "../src/shared/document/image.ts";
import {
  CLEAR_EDGE,
  decodePng,
  encodePng,
  hasClearBackground,
  MOST_PIXELS,
  type Pixels,
} from "../src/shared/png.ts";

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const u32 = (value: number) => [
  (value >>> 24) & 255,
  (value >>> 16) & 255,
  (value >>> 8) & 255,
  value & 255,
];

/** A chunk of a PNG; its checksum isn't read, so it stays 0. */
function chunk(name: string, body: ArrayLike<number> = []): number[] {
  return [
    ...u32(body.length),
    ...Array.from(name, (character) => character.charCodeAt(0)),
    ...Array.from(body),
    0,
    0,
    0,
    0,
  ];
}

/** The header chunk of a PNG of a size, a bit depth and a colour type. */
function header(
  width: number,
  height: number,
  depth: number,
  type: number,
  interlace = 0,
): number[] {
  return chunk("IHDR", [
    ...u32(width),
    ...u32(height),
    depth,
    type,
    0,
    0,
    interlace,
  ]);
}

/** A PNG of chunks, after the signature. */
function png(...chunks: number[][]): Uint8Array {
  return new Uint8Array([...SIGNATURE, ...chunks.flat()]);
}

/** The predictor of Paeth, as the PNG standard defines it. */
function paeth(left: number, up: number, corner: number): number {
  const p = left + up - corner;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - corner);
  return pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
}

/**
 * A row as a filter of PNG stores it, with `step` bytes a pixel: each byte the
 * difference to what the filter predicts from the row above, none for the first.
 */
function filterRow(
  row: number[],
  above: number[] | undefined,
  step: number,
  filter: number,
): number[] {
  return row.map((value, x) => {
    const left = x >= step ? (row[x - step] as number) : 0;
    const up = above ? (above[x] as number) : 0;
    const corner = above && x >= step ? (above[x - step] as number) : 0;
    const predicted = [
      0,
      left,
      up,
      Math.floor((left + up) / 2),
      paeth(left, up, corner),
    ][filter] as number;
    return (value - predicted) & 0xff;
  });
}

/**
 * The rows of a picture stored as a PNG stores them: each row with the filter given
 * for it, its bytes the difference to what that filter predicts, all of it deflated.
 */
function stored(rows: number[][], step: number, filters: number[]): number[] {
  const out = rows.flatMap((row, y) => [
    filters[y] as number,
    ...filterRow(row, rows[y - 1], step, filters[y] as number),
  ]);
  return Array.from(zlibSync(new Uint8Array(out)));
}

/** A PNG of rows of a colour type and depth, each row unfiltered. */
function plain(
  width: number,
  height: number,
  depth: number,
  type: number,
  rows: number[][],
  ...extra: number[][]
): Uint8Array {
  return png(
    header(width, height, depth, type),
    ...extra,
    chunk(
      "IDAT",
      stored(
        rows,
        1,
        rows.map(() => 0),
      ),
    ),
    chunk("IEND"),
  );
}

/** The chunks of a PNG, by name and body, with whether each checksum is right. */
function chunksOf(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const found: { name: string; body: Uint8Array; checked: boolean }[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = view.getUint32(at);
    const named = bytes.subarray(at + 4, at + 8 + length);
    found.push({
      name: String.fromCharCode(...named.subarray(0, 4)),
      body: named.subarray(4),
      checked: view.getUint32(at + 8 + length) === crc32(named),
    });
    at += 12 + length;
  }
  return found;
}

describe("reading a PNG into pixels", () => {
  it("reads RGBA of 8 bits as it is, whatever filter each row was stored with", () => {
    // Five rows of three pixels, each stored with another of the five filters, with
    // values that make Paeth take the left, the upper and the corner pixel.
    const rows = [
      [0, 10, 200, 255, 30, 40, 50, 255, 60, 70, 250, 128],
      [5, 20, 190, 255, 90, 10, 0, 255, 120, 180, 3, 64],
      [0, 255, 7, 255, 77, 77, 77, 0, 200, 100, 50, 255],
      [10, 0, 5, 128, 15, 30, 45, 60, 250, 251, 252, 253],
      [255, 254, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    ];
    const bytes = png(
      header(3, 5, 8, 6),
      chunk("IDAT", stored(rows, 4, [0, 1, 2, 3, 4])),
      chunk("IEND"),
    );
    assert.deepEqual(decodePng(bytes), {
      width: 3,
      height: 5,
      rgba: new Uint8Array(rows.flat()),
    });
  });

  it("reads a row of a filter that PNG doesn't know as stored without one", () => {
    const raw = [9, 1, 2, 3, 4, 5, 6, 7, 8];
    const bytes = png(
      header(2, 1, 8, 6),
      chunk("IDAT", Array.from(zlibSync(new Uint8Array(raw)))),
      chunk("IEND"),
    );
    assert.deepEqual(
      decodePng(bytes)?.rgba,
      new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
    );
  });

  it("reads RGB, grey and grey with alpha, filling in what they lack, opaque", () => {
    const rgb = plain(2, 1, 8, 2, [[10, 20, 30, 40, 50, 60]]);
    assert.deepEqual(
      decodePng(rgb)?.rgba,
      new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255]),
    );
    const grey = plain(3, 1, 8, 0, [[0, 128, 255]]);
    assert.deepEqual(
      decodePng(grey)?.rgba,
      new Uint8Array([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]),
    );
    const greyAlpha = plain(2, 1, 8, 4, [[90, 0, 200, 100]]);
    assert.deepEqual(
      decodePng(greyAlpha)?.rgba,
      new Uint8Array([90, 90, 90, 0, 200, 200, 200, 100]),
    );
  });

  it("reads 16 bits a sample by the high byte of each", () => {
    const rgba16 = plain(1, 2, 16, 6, [
      [0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xff],
      [0x01, 0xff, 0x02, 0xff, 0x03, 0xff, 0x80, 0x00],
    ]);
    assert.deepEqual(
      decodePng(rgba16)?.rgba,
      new Uint8Array([0x12, 0x56, 0x9a, 0xff, 1, 2, 3, 0x80]),
    );
    const grey16 = plain(2, 1, 16, 0, [[0xab, 0xcd, 0x10, 0x00]]);
    assert.deepEqual(
      decodePng(grey16)?.rgba,
      new Uint8Array([0xab, 0xab, 0xab, 255, 0x10, 0x10, 0x10, 255]),
    );
  });

  it("reads a palette, clear where its tRNS says, opaque past its tRNS and black past its end", () => {
    const palette = chunk("PLTE", [255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const indices = [[0, 1, 2, 7]];
    const clearFirst = plain(4, 1, 8, 3, indices, palette, chunk("tRNS", [0]));
    assert.deepEqual(
      decodePng(clearFirst)?.rgba,
      new Uint8Array([
        255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 255,
      ]),
    );
    const opaque = plain(4, 1, 8, 3, indices, palette);
    assert.deepEqual(
      decodePng(opaque)?.rgba,
      new Uint8Array([
        255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 255,
      ]),
    );
  });

  it("makes the colour that tRNS names clear in grey and RGB, and keeps RGBA's own alpha", () => {
    const rgb = plain(
      2,
      1,
      8,
      2,
      [[1, 2, 3, 1, 2, 4]],
      chunk("tRNS", [0, 1, 0, 2, 0, 3]),
    );
    assert.deepEqual(
      decodePng(rgb)?.rgba,
      new Uint8Array([1, 2, 3, 0, 1, 2, 4, 255]),
    );
    const grey = plain(2, 1, 8, 0, [[7, 8]], chunk("tRNS", [0, 8]));
    assert.deepEqual(
      decodePng(grey)?.rgba,
      new Uint8Array([7, 7, 7, 255, 8, 8, 8, 0]),
    );
    // In 16 bits, by the high byte of the colour.
    const rgb16 = plain(
      2,
      1,
      16,
      2,
      [[0x12, 0, 0x56, 0, 0x9a, 0, 0x12, 0, 0x56, 0, 0x9b, 0]],
      chunk("tRNS", [0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc]),
    );
    assert.deepEqual(
      decodePng(rgb16)?.rgba,
      new Uint8Array([0x12, 0x56, 0x9a, 0, 0x12, 0x56, 0x9b, 255]),
    );
    const rgba = plain(
      1,
      1,
      8,
      6,
      [[1, 2, 3, 200]],
      chunk("tRNS", [0, 1, 0, 2, 0, 3]),
    );
    assert.deepEqual(decodePng(rgba)?.rgba, new Uint8Array([1, 2, 3, 200]));
  });

  it("joins data split over several IDAT chunks, skips chunks it doesn't know, and needs no IEND", () => {
    const data = stored([[4, 5, 6, 7]], 4, [0]);
    const split = png(
      header(1, 1, 8, 6),
      chunk(
        "tEXt",
        Array.from("Title\0Test", (c) => c.charCodeAt(0)),
      ),
      chunk("IDAT", data.slice(0, 3)),
      chunk("IDAT", data.slice(3)),
    );
    assert.deepEqual(decodePng(split)?.rgba, new Uint8Array([4, 5, 6, 7]));
    // What follows IEND isn't read.
    const after = png(
      header(1, 1, 8, 6),
      chunk("IDAT", data),
      chunk("IEND"),
      chunk("IDAT", [1, 2, 3]),
    );
    assert.deepEqual(decodePng(after)?.rgba, new Uint8Array([4, 5, 6, 7]));
  });

  it("unpacks no more of the data than the picture has", () => {
    // A pixel whose data would unpack to 40 MB, for which one that trusts it asks memory.
    const data = new Uint8Array(40_000_000);
    data.set([0, 4, 5, 6, 7]);
    const packed = Array.from(zlibSync(data));
    const bomb = png(header(1, 1, 8, 6), chunk("IDAT", packed), chunk("IEND"));
    const before = process.memoryUsage().arrayBuffers;
    assert.deepEqual(decodePng(bomb)?.rgba, new Uint8Array([4, 5, 6, 7]));
    assert.ok(process.memoryUsage().arrayBuffers - before < 1_000_000);
  });

  it("refuses what isn't a PNG, is broken, or is of a kind it doesn't read", () => {
    const data = chunk("IDAT", stored([[1, 2, 3, 4]], 4, [0]));
    const end = chunk("IEND");
    const refused: Record<string, Uint8Array> = {
      empty: new Uint8Array(0),
      short: new Uint8Array(SIGNATURE.slice(0, 7)),
      "a JPEG": new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0, 0, 0, 0]),
      "a chunk cut short": png(header(1, 1, 8, 6), [
        ...u32(100),
        73,
        68,
        65,
        84,
        1,
        2,
      ]),
      "a header cut short": png(
        chunk("IHDR", [...u32(1), ...u32(1), 8, 6, 0, 0]),
        data,
        end,
      ),
      "no header": png(data, end),
      "colour type 1": png(header(1, 1, 8, 1), data, end),
      "colour type 5": png(header(1, 1, 8, 5), data, end),
      "4 bits": png(header(1, 1, 4, 0), data, end),
      "a palette of 16 bits": png(
        header(1, 1, 16, 3),
        chunk("PLTE", [0, 0, 0]),
        data,
        end,
      ),
      "a palette without PLTE": png(header(1, 1, 8, 3), data, end),
      interlaced: png(header(1, 1, 8, 6, 1), data, end),
      "no width": png(header(0, 1, 8, 6), data, end),
      "no height": png(header(1, 0, 8, 6), data, end),
      "too many pixels": png(header(10_000, 4_001, 8, 6), data, end),
      "no data": png(header(1, 1, 8, 6), end),
      "data that doesn't inflate": png(
        header(1, 1, 8, 6),
        chunk("IDAT", [1, 2, 3, 4, 5]),
        end,
      ),
      "too little data": png(header(2, 2, 8, 6), data, end),
    };
    for (const [what, bytes] of Object.entries(refused)) {
      assert.equal(decodePng(bytes), null, what);
    }
    assert.equal(MOST_PIXELS, 40_000_000);
  });

  it("reads pixels that lie within a larger buffer", () => {
    const bytes = plain(1, 1, 8, 6, [[9, 8, 7, 6]]);
    const padded = new Uint8Array(bytes.length + 7);
    padded.set(bytes, 3);
    assert.deepEqual(
      decodePng(padded.subarray(3, 3 + bytes.length))?.rgba,
      new Uint8Array([9, 8, 7, 6]),
    );
  });
});

describe("writing pixels as a PNG", () => {
  /** Pixels of a size whose bytes follow a pattern, opaque or not. */
  const picture = (width: number, height: number, opaque = false): Pixels => ({
    width,
    height,
    rgba: Uint8Array.from({ length: width * height * 4 }, (_, at) =>
      opaque && at % 4 === 3 ? 255 : (at * 37 + Math.floor(at / 7) * 11) & 0xff,
    ),
  });

  /** The rows of a PNG as it stores them, each with its filter first, and the bytes of a pixel. */
  const storedRows = (bytes: Uint8Array) => {
    const chunks = chunksOf(bytes);
    const head = chunks[0]?.body as Uint8Array;
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    const [width, height] = [view.getUint32(0), view.getUint32(4)];
    const step = head[9] === 2 ? 3 : 4;
    const stride = width * step + 1;
    const raw = unzlibSync(
      chunks.find(({ name }) => name === "IDAT")?.body as Uint8Array,
    );
    return {
      step,
      rows: Array.from({ length: height }, (_, y) =>
        Array.from(raw.subarray(y * stride, (y + 1) * stride)),
      ),
    };
  };

  it("writes RGBA of 8 bits that reads back exactly, in chunks with their checksums", () => {
    const pixels = picture(7, 5);
    const bytes = encodePng(pixels);
    assert.deepEqual(Array.from(bytes.subarray(0, 8)), SIGNATURE);
    const chunks = chunksOf(bytes);
    assert.deepEqual(
      chunks.map(({ name, checked }) => [name, checked]),
      [
        ["IHDR", true],
        ["IDAT", true],
        ["IEND", true],
      ],
    );
    assert.deepEqual(Array.from(chunks[0]?.body ?? []), [
      ...u32(7),
      ...u32(5),
      8,
      6,
      0,
      0,
      0,
    ]);
    assert.deepEqual(decodePng(bytes), pixels);
  });

  it("writes pixels that are all opaque as RGB, which reads back the same, and keeps the alpha of others", () => {
    const opaque = encodePng({
      width: 2,
      height: 1,
      rgba: Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]),
    });
    const size = pictureSize(opaque);
    assert.deepEqual([size?.type, size?.width, size?.height], ["png", 2, 1]);
    assert.deepEqual(storedRows(opaque), {
      step: 3,
      rows: [[0, 255, 0, 0, 0, 0, 255]],
    });
    const pixels = picture(9, 6, true);
    const rgb = encodePng(pixels);
    assert.equal(storedRows(rgb).step, 3);
    assert.deepEqual(decodePng(rgb), pixels);
    // One pixel not quite opaque keeps the alpha of all.
    assert.deepEqual(
      storedRows(
        encodePng({
          width: 1,
          height: 2,
          rgba: Uint8Array.from([1, 2, 3, 255, 5, 6, 7, 254]),
        }),
      ),
      {
        step: 4,
        rows: [
          [0, 1, 2, 3, 255],
          [2, 4, 4, 4, 255],
        ],
      },
    );
    // A mask for the API keeps its alpha though all of it is opaque.
    const mask = encodePng(pixels, true);
    assert.equal(storedRows(mask).step, 4);
    assert.deepEqual(decodePng(mask), pixels);
  });

  it("stores each row with the filter that leaves the least, the first of equals", () => {
    const filters = (pixels: Pixels) =>
      storedRows(encodePng(pixels)).rows.map((row) => row[0]);
    // A ramp leaves least to the left pixel; the same row again, to the one above.
    const ramp = Array.from({ length: 8 }, (_, x) => [
      x * 30,
      x * 30,
      x * 30,
      255,
    ]).flat();
    assert.deepEqual(
      filters({
        width: 8,
        height: 2,
        rgba: new Uint8Array([...ramp, ...ramp]),
      }),
      [1, 2],
    );
    // Nothing at all is the same for every filter: none.
    assert.deepEqual(
      filters({ width: 3, height: 2, rgba: new Uint8Array(24) }),
      [0, 0],
    );
  });

  it("stores each row as the lightest of all five filters would, in RGB and in RGBA", () => {
    // Rows that each filter suits: one colour, then the same again (Sub, Up); bytes
    // near 0 either way (None); halves of the pixel before below a black row
    // (Average); a slope across in one half and down in the other (Paeth).
    let seed = 3;
    const next = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed >>> 8;
    };
    const width = 24;
    const height = 40;
    const rgba = new Uint8Array(width * height * 4).fill(255);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        for (let channel = 0; channel < 3; channel += 1) {
          const kinds = [
            200,
            [0, 1, 2, 254, 255][next() % 5] as number,
            y % 2 === 0 ? 0 : 240 >> ((x + channel) % 5),
            x < 12 ? y * 40 + x + channel : x * 40 + y + channel,
            (x * y + (next() % 30)) & 0xff,
          ];
          rgba[(y * width + x) * 4 + channel] = kinds[
            Math.floor(y / 8)
          ] as number;
        }
      }
    }
    const pixels: Pixels = { width, height, rgba };
    const weight = (bytes: number[]) =>
      bytes.reduce((sum, byte) => sum + Math.min(byte, 256 - byte), 0);
    for (const alpha of [false, true]) {
      const step = alpha ? 4 : 3;
      const rows = Array.from({ length: height }, (_, y) =>
        Array.from(rgba.subarray(y * width * 4, (y + 1) * width * 4)).filter(
          (_, at) => alpha || at % 4 !== 3,
        ),
      );
      const lightest = rows.map((row, y) => {
        const each = [0, 1, 2, 3, 4].map((filter) =>
          filterRow(row, rows[y - 1], step, filter),
        );
        const weights = each.map(weight);
        const filter = weights.indexOf(Math.min(...weights));
        return [filter, ...(each[filter] as number[])];
      });
      const written = storedRows(encodePng(pixels, alpha));
      assert.equal(written.step, step);
      assert.deepEqual(written.rows, lightest);
      // Each filter wins some row, so that each is tried to its end.
      assert.deepEqual(
        [...new Set(lightest.map((row) => row[0]))].sort(),
        [0, 1, 2, 3, 4],
      );
      assert.deepEqual(decodePng(encodePng(pixels, alpha)), pixels);
    }
  });
});

describe("whether a picture has a clear background", () => {
  /** A picture whose pixels have the alpha that `alpha` gives for each place. */
  const alphaOf = (
    width: number,
    height: number,
    alpha: (x: number, y: number) => number,
  ): Pixels => {
    const rgba = new Uint8Array(width * height * 4).fill(200);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        rgba[(y * width + x) * 4 + 3] = alpha(x, y);
      }
    }
    return { width, height, rgba };
  };

  it("finds the motif alone on a clear background, not merely an alpha channel", () => {
    const motif = alphaOf(5, 4, (x, y) =>
      x > 0 && x < 4 && y > 0 && y < 3 ? 255 : 0,
    );
    assert.equal(hasClearBackground(motif), true);
    assert.equal(hasClearBackground(alphaOf(5, 4, () => 255)), false);
    // A clear middle doesn't make a clear background.
    const hole = alphaOf(5, 4, (x, y) =>
      x > 0 && x < 4 && y > 0 && y < 3 ? 0 : 255,
    );
    assert.equal(hasClearBackground(hole), false);
  });

  it("takes half the edge clear as enough, below an alpha of 32", () => {
    assert.equal(CLEAR_EDGE, 0.5);
    // A 4×4 picture has 12 pixels on its edge: its top row and two below it on
    // the left, 6 of them, are half.
    const half = (clear: number) =>
      alphaOf(4, 4, (x, y) => (y === 0 || (x === 0 && y < 3) ? clear : 255));
    assert.equal(hasClearBackground(half(31)), true);
    assert.equal(hasClearBackground(half(32)), false);
    const lessThanHalf = alphaOf(4, 4, (x, y) =>
      y === 0 || (x === 0 && y === 1) ? 0 : 255,
    );
    assert.equal(hasClearBackground(lessThanHalf), false);
    // A single row is all edge.
    assert.equal(
      hasClearBackground(alphaOf(3, 1, (x) => (x === 1 ? 255 : 0))),
      true,
    );
  });
});
