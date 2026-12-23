/**
 * The animations of the chat at the tempo of their slider: a GIF read as a browser reads
 * it (its palettes, its clear pixels, its disposals, interlaced rows, how often it plays,
 * and one cut short or gone wrong), its frames at the tempo, paused and played on, and
 * the bar under it in both languages.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import gifenc from "gifenc";
import {
  clampTempo,
  frameDelay,
  type Gif,
  GifPlayer,
  gifDataBytes,
  interlacedRows,
  LATE,
  lzwDecode,
  MAX_GIF_PIXELS,
  parseGif,
  playButton,
  TEMPO_STEPS,
  tempoBarHtml,
  tempoLabel,
  tempoOf,
  tempoStep,
} from "../src/renderer/gif-player.ts";
import { textOf } from "../src/shared/i18n.ts";

const { GIFEncoder } = gifenc;
const english = textOf("en");
const german = textOf("de");

/** Codes of LZW as a GIF packs them, each of its size, the first bit lowest. */
function packed(codes: readonly (readonly [number, number])[]): Uint8Array {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const [code, size] of codes) {
    buffer |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(buffer & 0xff);
      buffer >>>= 8;
      bits -= 8;
    }
  }
  if (bits > 0) {
    out.push(buffer & 0xff);
  }
  return Uint8Array.from(out);
}

/**
 * Indices as LZW codes that a GIF decoder reads, each a colour of its own, without
 * packing: the sizes of the codes grow as the decoder's table does, and the table
 * stays full where it is, without a clear; a clear at each place of `clears`.
 */
function literalCodes(
  minimumCode: number,
  indices: readonly number[],
  { clears = [] as readonly number[], end = true } = {},
): [number, number][] {
  const clear = 1 << minimumCode;
  const codes: [number, number][] = [];
  let size = minimumCode + 1;
  let next = clear + 2;
  let fresh = true;
  const write = (code: number) => {
    codes.push([code, size]);
    if (code === clear) {
      size = minimumCode + 1;
      next = clear + 2;
      fresh = true;
    } else if (fresh) {
      fresh = false;
    } else if (next < 4096) {
      next += 1;
      if (next === 1 << size && size < 12) {
        size += 1;
      }
    }
  };
  write(clear);
  indices.forEach((index, at) => {
    if (clears.includes(at)) {
      write(clear);
    }
    write(index);
  });
  if (end) {
    codes.push([clear + 1, size]);
  }
  return codes;
}

/** Data in blocks of at most 255 bytes, and the empty block that ends them. */
function blocks(data: Uint8Array): number[] {
  const out: number[] = [];
  for (let at = 0; at < data.length; at += 255) {
    const part = data.subarray(at, at + 255);
    out.push(part.length, ...part);
  }
  out.push(0);
  return out;
}

const word = (value: number) => [value & 0xff, value >> 8];

/** A table of colours as a GIF holds it: its flags' size, and its bytes, as long as a power of 2. */
function colourTable(colours: readonly (readonly number[])[]): {
  size: number;
  bytes: number[];
} {
  const size = Math.max(0, Math.ceil(Math.log2(colours.length)) - 1);
  const bytes = Array.from({ length: 2 << size }, (_, at) => [
    ...(colours[at] ?? [0, 0, 0]),
  ]).flat();
  return { size, bytes };
}

interface FrameSpec {
  readonly left?: number;
  readonly top?: number;
  readonly width: number;
  readonly height: number;
  readonly indices: readonly number[];
  readonly delay?: number;
  readonly disposal?: number;
  readonly transparent?: number;
  readonly local?: readonly (readonly number[])[];
  readonly interlaced?: boolean;
  /** No graphic control extension before it. */
  readonly bare?: boolean;
  readonly minimumCode?: number;
  /** The data of its pixels as they stand, in place of the codes of its indices. */
  readonly data?: Uint8Array;
}

/** A GIF of frames as written here, each of its own place, palette and disposal. */
function gifBytes({
  width,
  height,
  colours,
  frames,
  loops,
  before = [],
  version = "GIF89a",
}: {
  width: number;
  height: number;
  colours?: readonly (readonly number[])[];
  frames: readonly FrameSpec[];
  /** The count of the NETSCAPE extension; none unless given. */
  loops?: number;
  /** Blocks before the first frame. */
  before?: readonly number[];
  version?: string;
}): Uint8Array {
  const global = colours ? colourTable(colours) : null;
  const out: number[] = [
    ...[...version].map((each) => each.charCodeAt(0)),
    ...word(width),
    ...word(height),
    global ? 0x80 | 0x70 | global.size : 0,
    0,
    0,
    ...(global?.bytes ?? []),
  ];
  if (loops !== undefined) {
    out.push(
      0x21,
      0xff,
      11,
      ...[..."NETSCAPE2.0"].map((each) => each.charCodeAt(0)),
      3,
      1,
      ...word(loops),
      0,
    );
  }
  out.push(...before);
  for (const frame of frames) {
    if (!frame.bare) {
      const transparent = frame.transparent ?? -1;
      out.push(
        0x21,
        0xf9,
        4,
        ((frame.disposal ?? 0) << 2) | (transparent >= 0 ? 1 : 0),
        ...word(frame.delay ?? 10),
        Math.max(0, transparent),
        0,
      );
    }
    const local = frame.local ? colourTable(frame.local) : null;
    out.push(
      0x2c,
      ...word(frame.left ?? 0),
      ...word(frame.top ?? 0),
      ...word(frame.width),
      ...word(frame.height),
      (local ? 0x80 | local.size : 0) | (frame.interlaced ? 0x40 : 0),
      ...(local?.bytes ?? []),
    );
    const minimumCode = frame.minimumCode ?? 2;
    out.push(
      minimumCode,
      ...blocks(frame.data ?? packed(literalCodes(minimumCode, frame.indices))),
    );
  }
  out.push(0x3b);
  return Uint8Array.from(out);
}

const RED = [255, 0, 0];
const GREEN = [0, 255, 0];
const BLUE = [0, 0, 255];
const WHITE = [255, 255, 255];

/** The colour of a pixel of a player, red, green, blue and alpha. */
function pixel(player: GifPlayer, width: number, x: number, y: number) {
  const at = (y * width + x) * 4;
  return [...player.pixels.subarray(at, at + 4)];
}

/** The colours of all pixels of a player, a letter each: r, g, b, w, or . for clear. */
function picture(player: GifPlayer, width: number): string {
  const names: Record<string, string> = {
    "255,0,0,255": "r",
    "0,255,0,255": "g",
    "0,0,255,255": "b",
    "255,255,255,255": "w",
    "0,0,0,0": ".",
  };
  const rows: string[] = [];
  for (let at = 0; at < player.pixels.length; at += 4 * width) {
    let row = "";
    for (let x = 0; x < width; x += 1) {
      row +=
        names[[...player.pixels.subarray(at + x * 4, at + x * 4 + 4)].join()] ??
        "?";
    }
    rows.push(row);
  }
  return rows.join("/");
}

const parsed = (bytes: Uint8Array): Gif => {
  const gif = parseGif(bytes);
  assert.ok(gif);
  return gif;
};

describe("a GIF read", () => {
  it("takes what gifenc writes: its size, its frames, their delays and how often it plays", () => {
    const encoder = GIFEncoder();
    const palette = [RED, GREEN, BLUE, WHITE];
    // A first frame of noise, whose codes grow to their largest and fill the table of
    // LZW, which gifenc clears, then a frame of one colour, whose runs make the code
    // that is being made.
    const width = 256;
    const height = 200;
    let seed = 7;
    const noise = Uint8Array.from({ length: width * height }, () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % 4;
    });
    encoder.writeFrame(noise, width, height, {
      palette,
      delay: 120,
      repeat: 0,
    });
    const flat = new Uint8Array(width * height).fill(2);
    encoder.writeFrame(flat, width, height, {
      delay: 40,
      transparent: true,
      transparentIndex: 3,
      dispose: 1,
    });
    encoder.finish();
    const gif = parsed(encoder.bytes());
    assert.equal(gif.width, width);
    assert.equal(gif.height, height);
    assert.equal(gif.plays, 0);
    assert.equal(gif.frames.length, 2);
    const [first, second] = gif.frames;
    assert.ok(first && second);
    assert.equal(first.delay, 120);
    assert.equal(first.transparent, -1);
    assert.equal(second.delay, 40);
    assert.equal(second.transparent, 3);
    assert.equal(second.disposal, 1);
    assert.deepEqual(
      lzwDecode(first.minimumCode, first.data, width * height),
      noise,
    );
    assert.deepEqual(
      lzwDecode(second.minimumCode, second.data, width * height),
      flat,
    );
    // Drawn, the second frame of one colour covers the first whole.
    const player = new GifPlayer(gif, 0);
    assert.deepEqual(pixel(player, width, 5, 5), [
      ...(palette[noise[5 * width + 5] as number] as number[]),
      255,
    ]);
    assert.equal(player.tick(120), true);
    assert.equal(picture(player, width).replaceAll(/[b/]/g, ""), "");
  });

  it("takes GIF87a, a palette of each frame, and frames without one", () => {
    const gif = parsed(
      gifBytes({
        version: "GIF87a",
        width: 2,
        height: 1,
        frames: [
          { width: 2, height: 1, indices: [0, 1], local: [GREEN, BLUE] },
          { width: 2, height: 1, indices: [1, 0], bare: true },
        ],
      }),
    );
    assert.equal(gif.plays, 1);
    const [first, second] = gif.frames;
    assert.deepEqual([...(first?.palette ?? [])], [...GREEN, ...BLUE]);
    // Without a palette of its own or of the GIF, a frame draws nothing.
    assert.equal(second?.palette.length, 0);
    // Without its control, a frame shows as long as browsers show it.
    assert.equal(second?.delay, 100);
    assert.equal(second?.transparent, -1);
    const player = new GifPlayer(gif, 0);
    assert.equal(picture(player, 2), "gb");
    player.tick(100);
    assert.equal(picture(player, 2), "gb");
  });

  it("reads how often it plays, past other blocks", () => {
    const frames = [{ width: 1, height: 1, indices: [0] }];
    const colours = [RED];
    assert.equal(
      parsed(gifBytes({ width: 1, height: 1, colours, frames, loops: 2 }))
        .plays,
      3,
    );
    // A comment, another application, and a NETSCAPE block of buffering, not of loops.
    const other = [
      0x21,
      0xfe,
      3,
      ...[..."hey"].map((each) => each.charCodeAt(0)),
      0,
      0x21,
      0xff,
      11,
      ...[..."XMP DataXMP"].map((each) => each.charCodeAt(0)),
      2,
      9,
      9,
      0,
      0x21,
      0xff,
      11,
      ...[..."NETSCAPE2.0"].map((each) => each.charCodeAt(0)),
      5,
      2,
      0,
      0,
      0,
      0,
      0,
    ];
    assert.equal(
      parsed(gifBytes({ width: 1, height: 1, colours, frames, before: other }))
        .plays,
      1,
    );
  });

  it("is null for other bytes, for a GIF without frames, without a size or too large", () => {
    assert.equal(parseGif(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null);
    assert.equal(parseGif(new Uint8Array(0)), null);
    assert.equal(
      parseGif(gifBytes({ width: 2, height: 2, colours: [RED], frames: [] })),
      null,
    );
    const frames = [{ width: 1, height: 1, indices: [0] }];
    assert.equal(
      parseGif(gifBytes({ width: 0, height: 2, colours: [RED], frames })),
      null,
    );
    assert.equal(
      parseGif(gifBytes({ width: 2, height: 0, colours: [RED], frames })),
      null,
    );
    // One that would take a canvas of gigabytes stays the picture as it is.
    assert.equal(
      parseGif(
        gifBytes({ width: 65535, height: 65535, colours: [RED], frames }),
      ),
      null,
    );
    assert.ok(
      parseGif(gifBytes({ width: 4096, height: 4096, colours: [RED], frames })),
    );
    assert.equal(MAX_GIF_PIXELS, 4096 * 4096);
    // So does one whose frame is far larger than itself, as a broken file may say.
    assert.equal(
      parseGif(
        gifBytes({
          width: 2,
          height: 2,
          colours: [RED],
          frames: [...frames, { width: 65535, height: 65535, indices: [0] }],
        }),
      ),
      null,
    );
  });

  it("keeps the frames before a block that no GIF has, and those of a GIF cut short", () => {
    const whole = gifBytes({
      width: 1,
      height: 1,
      colours: [RED, GREEN],
      frames: [
        { width: 1, height: 1, indices: [0] },
        { width: 1, height: 1, indices: [1] },
      ],
    });
    const broken = Uint8Array.from(whole);
    // The introducer of the second frame's control, made a block of no kind.
    const second = broken.lastIndexOf(0x21);
    broken[second] = 0x99;
    assert.equal(parsed(broken).frames.length, 1);
    assert.equal(parsed(whole.subarray(0, whole.length - 3)).frames.length, 2);
  });
});

describe("LZW", () => {
  it("unpacks codes that grow to their largest, a table that stays full, and clears", () => {
    // 5000 colours of 2 bits each: the codes grow from 3 bits to 12, the table fills
    // at 4096 and stays full without a clear; then a clear starts it again.
    const indices = Array.from({ length: 5000 }, (_, at) => (at * 7) % 4);
    const codes = literalCodes(2, indices, { clears: [4500] });
    assert.ok(codes.some(([, size]) => size === 12));
    assert.deepEqual([...lzwDecode(2, packed(codes), 5000)], indices);
  });

  it("stops where its data ends, at the end code, or as many as asked", () => {
    const codes = literalCodes(2, [1, 2, 3, 0]);
    const data = packed(codes);
    // Cut in its third code.
    assert.deepEqual([...lzwDecode(2, data.subarray(0, 1), 10)], [1]);
    assert.deepEqual([...lzwDecode(2, data, 10)], [1, 2, 3, 0]);
    assert.deepEqual([...lzwDecode(2, data, 2)], [1, 2]);
    // Without a clear at its start.
    assert.deepEqual(
      [...lzwDecode(2, packed(codes.slice(1)), 10)],
      [1, 2, 3, 0],
    );
    // A string longer than what is left: as much as fits.
    const runs = packed([
      [4, 3],
      [1, 3],
      [6, 3],
      [7, 3],
      [5, 4],
    ]);
    assert.deepEqual([...lzwDecode(2, runs, 10)], [1, 1, 1, 1, 1, 1]);
    assert.deepEqual([...lzwDecode(2, runs, 4)], [1, 1, 1, 1]);
  });

  it("stops at a code that it can't know", () => {
    // After a clear, a code of the table, which is empty.
    assert.deepEqual(
      [
        ...lzwDecode(
          2,
          packed([
            [4, 3],
            [6, 3],
          ]),
          4,
        ),
      ],
      [],
    );
    // A code beyond the one being made.
    assert.deepEqual(
      [
        ...lzwDecode(
          2,
          packed([
            [4, 3],
            [1, 3],
            [7, 3],
          ]),
          4,
        ),
      ],
      [1],
    );
    // A size of codes that no GIF has.
    assert.equal(lzwDecode(0, Uint8Array.from([0]), 4).length, 0);
    assert.equal(lzwDecode(12, Uint8Array.from([0]), 4).length, 0);
  });

  it("puts the rows of an interlaced frame in their order", () => {
    assert.deepEqual(interlacedRows(10), [0, 8, 4, 2, 6, 1, 3, 5, 7, 9]);
    assert.deepEqual(interlacedRows(1), [0]);
  });
});

describe("a GIF that plays", () => {
  /** Three frames of 4 × 1: red, then green over its middle, then blue at its end. */
  const three = (
    disposal: number,
    options: { loops?: number; transparent?: boolean } = {},
  ) =>
    parsed(
      gifBytes({
        width: 4,
        height: 1,
        colours: [RED, GREEN, BLUE, WHITE],
        ...(options.loops === undefined ? {} : { loops: options.loops }),
        frames: [
          { width: 4, height: 1, indices: [0, 0, 0, 0], delay: 10 },
          {
            left: 1,
            width: 2,
            height: 1,
            indices: [1, 3],
            delay: 20,
            disposal,
            ...(options.transparent ? { transparent: 3 } : {}),
          },
          { left: 3, width: 1, height: 1, indices: [2], delay: 30 },
        ],
      }),
    );

  it("draws each frame over those before, its clear pixels leaving them", () => {
    const player = new GifPlayer(three(1, { transparent: true, loops: 0 }), 0);
    assert.equal(player.frame, 0);
    assert.equal(player.frames, 3);
    assert.equal(picture(player, 4), "rrrr");
    assert.equal(player.tick(99), false);
    assert.equal(player.tick(100), true);
    assert.equal(player.frame, 1);
    assert.equal(picture(player, 4), "rgrr");
    player.tick(300);
    assert.equal(picture(player, 4), "rgrb");
    // Round again: from a clear picture.
    player.tick(600);
    assert.equal(player.frame, 0);
    assert.equal(picture(player, 4), "rrrr");
  });

  it("clears a frame of disposal 2, and puts back what one of disposal 3 covered", () => {
    const cleared = new GifPlayer(three(2), 0);
    cleared.tick(100);
    assert.equal(picture(cleared, 4), "rgwr");
    cleared.tick(300);
    assert.equal(picture(cleared, 4), "r..b");
    const restored = new GifPlayer(three(3), 0);
    restored.tick(100);
    restored.tick(300);
    assert.equal(picture(restored, 4), "rrrb");
  });

  it("leaves what lies off the GIF, and colours that its palette lacks", () => {
    const gif = parsed(
      gifBytes({
        width: 2,
        height: 2,
        colours: [RED, GREEN],
        frames: [
          { width: 2, height: 2, indices: [0, 0, 0, 0] },
          {
            left: 1,
            top: 1,
            width: 2,
            height: 2,
            indices: [1, 1, 1, 1],
            disposal: 2,
          },
          { width: 1, height: 1, indices: [3] },
        ],
      }),
    );
    const player = new GifPlayer(gif, 0);
    player.tick(100);
    assert.equal(picture(player, 2), "rr/rg");
    // Its disposal clears what of it lies on the GIF.
    player.tick(200);
    assert.equal(picture(player, 2), "rr/r.");
  });

  it("draws the rows of an interlaced frame where they belong", () => {
    const gif = parsed(
      gifBytes({
        width: 1,
        height: 5,
        colours: [RED, GREEN, BLUE, WHITE],
        frames: [
          {
            width: 1,
            height: 5,
            // Rows 0 and 4 first, then 2, then 1 and 3.
            indices: [0, 1, 2, 3, 0],
            interlaced: true,
          },
          { width: 1, height: 1, indices: [0] },
        ],
      }),
    );
    assert.equal(picture(new GifPlayer(gif, 0), 1), "r/w/b/r/g");
  });

  it("plays as often as the GIF says, rests on its last frame, and plays again from its start", () => {
    const player = new GifPlayer(three(1, { loops: 1 }), 0);
    player.tick(100);
    player.tick(300);
    player.tick(600);
    // Twice: the first time, and once again.
    assert.equal(player.frame, 0);
    player.tick(700);
    player.tick(900);
    assert.equal(player.frame, 2);
    assert.equal(player.tick(1199), false);
    assert.equal(player.tick(1200), false);
    assert.equal(player.playing, false);
    assert.equal(player.ended, true);
    assert.equal(player.frame, 2);
    assert.equal(player.tick(5000), false);
    player.play(5000);
    assert.equal(player.playing, true);
    assert.equal(player.ended, false);
    assert.equal(player.frame, 0);
    assert.equal(picture(player, 4), "rrrr");
    player.tick(5100);
    assert.equal(player.frame, 1);
  });

  it("plays once without a NETSCAPE block", () => {
    const player = new GifPlayer(three(1), 0);
    player.tick(100);
    player.tick(300);
    assert.equal(player.tick(600), false);
    assert.equal(player.frame, 2);
    assert.equal(player.ended, true);
  });

  it("pauses with what is left of its frame, plays on with it, and starts paused where asked", () => {
    const player = new GifPlayer(three(1, { loops: 0 }), 0);
    player.pause(40);
    player.pause(50);
    assert.equal(player.playing, false);
    assert.equal(player.tick(1000), false);
    player.play(1000);
    player.play(1010);
    assert.equal(player.tick(1059), false);
    assert.equal(player.tick(1060), true);
    player.toggle(1100);
    assert.equal(player.playing, false);
    player.toggle(1200);
    assert.equal(player.playing, true);
    // Late for its frame as it paused: nothing left of it.
    player.pause(5000);
    player.play(6000);
    assert.equal(player.tick(6000), true);
    const waiting = new GifPlayer(three(1), 0, { playing: false, factor: 2 });
    assert.equal(waiting.playing, false);
    assert.equal(waiting.factor, 2);
    waiting.play(10);
    assert.equal(waiting.tick(59), false);
    assert.equal(waiting.tick(60), true);
  });

  it("plays each frame as long as its delay divided by the tempo, also as the tempo changes", () => {
    const player = new GifPlayer(three(1, { loops: 0 }), 0, { factor: 4 });
    assert.equal(player.tick(24), false);
    assert.equal(player.tick(25), true);
    // Half of the second frame's 50 ms left at 4×: at ¼×, 16 times as long.
    player.setFactor(0.25, 50);
    assert.equal(player.factor, 0.25);
    assert.equal(player.tick(449), false);
    assert.equal(player.tick(450), true);
    assert.equal(player.frame, 2);
    // Paused, what is left of the frame changes with the tempo too.
    player.pause(450);
    player.setFactor(1, 500);
    player.play(1000);
    assert.equal(player.tick(1299), false);
    assert.equal(player.tick(1300), true);
    player.setFactor(100, 1300);
    assert.equal(player.factor, 4);
  });

  it("plays several frames in one step where their time came, and plays on from now where it fell far behind", () => {
    const player = new GifPlayer(three(1, { loops: 0 }), 0);
    assert.equal(player.tick(310), true);
    assert.equal(player.frame, 2);
    // Far behind: the next frame now, and the one after as long as it shows.
    player.tick(600 + LATE + 1000);
    assert.equal(player.frame, 0);
    assert.equal(player.tick(600 + LATE + 1000 + 99), false);
    assert.equal(player.tick(600 + LATE + 1000 + 100), true);
    assert.equal(player.frame, 1);
  });
});

describe("the tempo", () => {
  it("shows as long as browsers show a frame", () => {
    assert.equal(frameDelay(0), 100);
    assert.equal(frameDelay(1), 100);
    assert.equal(frameDelay(2), 20);
    assert.equal(frameDelay(10), 100);
  });

  it("goes by steps from ¼× to 4×, 1× at the step of the slider in between", () => {
    assert.deepEqual(TEMPO_STEPS, [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]);
    assert.equal(tempoStep(1), 3);
    assert.equal(tempoStep(1.4), 4);
    assert.equal(tempoStep(2.6), 6);
    assert.equal(tempoStep(100), 7);
    assert.equal(tempoStep(0.01), 0);
    assert.equal(tempoOf("5"), 2);
    assert.equal(tempoOf(0), 0.25);
    assert.equal(tempoOf(-3), 0.25);
    assert.equal(tempoOf(99), 4);
    assert.equal(tempoOf("not"), 0.25);
    assert.equal(clampTempo(0.1), 0.25);
    assert.equal(clampTempo(1.5), 1.5);
    assert.equal(clampTempo(9), 4);
  });

  it("writes the tempo as each language does", () => {
    assert.equal(tempoLabel(1, "en", english), "1×");
    assert.equal(tempoLabel(1.5, "en", english), "1.5×");
    assert.equal(tempoLabel(1.5, "de", german), "1,5×");
    assert.equal(tempoLabel(0.25, "de", german), "0,25×");
  });

  it("has a bar under the animation: Pause or Play, the slider and the tempo", () => {
    const bar = tempoBarHtml(1.5, true, "de", german);
    assert.match(
      bar,
      /^<div class="gif-tempo" role="group" aria-label="Tempo">/,
    );
    assert.match(
      bar,
      /<button type="button" class="gif-play" aria-label="Anhalten" title="Anhalten"><svg/,
    );
    assert.match(
      bar,
      /<input type="range" class="gif-speed" min="0" max="7" step="1" value="4" aria-label="Tempo" aria-valuetext="1,5×" title="Tempo">/,
    );
    assert.match(
      bar,
      /<output class="gif-factor" aria-live="off">1,5×<\/output><\/div>$/,
    );
    const paused = tempoBarHtml(1, false, "en", english);
    assert.match(paused, /aria-label="Speed"/);
    assert.match(paused, /aria-label="Play"/);
    assert.match(paused, /value="3"/);
    assert.notEqual(
      playButton(true, english).icon,
      playButton(false, english).icon,
    );
    assert.equal(playButton(true, english).label, "Pause");
  });
});

describe("a GIF in a data URL", () => {
  it("gives its bytes, and none for another picture or data that is no base64", () => {
    const bytes = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 255]);
    assert.deepEqual(
      gifDataBytes(
        `data:image/gif;base64,${Buffer.from(bytes).toString("base64")}`,
      ),
      bytes,
    );
    assert.equal(gifDataBytes("data:image/png;base64,iVBORw0KGgo="), null);
    assert.equal(gifDataBytes("/api/picture?key=1"), null);
    assert.equal(gifDataBytes("data:image/gif;base64,@@@"), null);
  });
});
