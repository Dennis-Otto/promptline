/**
 * The work on the pixels of pictures against the plain loops that it was written as
 * first: the same bytes for random pictures, small enough that every edge comes in.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BACKGROUND_TOLERANCE,
  backgroundOf,
  clearedBackground,
} from "../src/shared/document/background.ts";
import { clipPixels } from "../src/shared/document/clip.ts";
import {
  adjust,
  engrave,
  greys,
  levelled,
  RASTER_MODES,
  type Raster,
  sharpened,
} from "../src/shared/document/dither.ts";

/** Numbers from 0 to 1 that look random, the same for the same start. */
function random(start: number): () => number {
  let seed = start;
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

/** A picture of random pixels in RGBA, many of them of one colour, some clear. */
function picture(
  next: () => number,
  width: number,
  height: number,
): Uint8Array {
  const plain = next() < 0.5;
  const base = [next() * 256, next() * 256, next() * 256];
  return Uint8Array.from({ length: width * height * 4 }, (_, at) =>
    at % 4 === 3
      ? next() < 0.8
        ? 255
        : next() < 0.5
          ? 0
          : next() * 256
      : plain && next() < 0.8
        ? Math.min(255, (base[at % 4] as number) + next() * 12)
        : next() * 256,
  );
}

/** The mean of the pixels around each and itself, and each moved away from it by an amount. */
function plainlySharpened(
  grey: Float32Array,
  width: number,
  height: number,
  amount: number,
): Float32Array {
  return grey.map((value, at) => {
    const [x, y] = [at % width, Math.floor(at / width)];
    let [sum, count] = [0, 0];
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          sum += grey[ny * width + nx] as number;
          count += 1;
        }
      }
    }
    return Math.min(255, Math.max(0, value + amount * (value - sum / count)));
  });
}

/** The neighbours that take the error of a pixel, with their shares, as the methods were published. */
const KERNELS: Partial<Record<Raster["mode"], [number, number, number][]>> = {
  "floyd-steinberg": [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ],
  atkinson: [
    [1, 0, 1 / 8],
    [2, 0, 1 / 8],
    [-1, 1, 1 / 8],
    [0, 1, 1 / 8],
    [1, 1, 1 / 8],
    [0, 2, 1 / 8],
  ],
  stucki: [
    [1, 0, 8 / 42],
    [2, 0, 4 / 42],
    ...[2, 4, 8, 4, 2].map(
      (share, at) => [at - 2, 1, share / 42] as [number, number, number],
    ),
    ...[1, 2, 4, 2, 1].map(
      (share, at) => [at - 2, 2, share / 42] as [number, number, number],
    ),
  ],
};

/** How deep the dots of a method are, by handing the error on pixel by pixel. */
function plainlyDiffused(
  grey: Float32Array,
  width: number,
  height: number,
  kernel: readonly [number, number, number][],
): number[] {
  return Array.from(grey, (_, at) => {
    const value = grey[at] as number;
    const level = value < 128 ? 0 : 255;
    for (const [dx, dy, share] of kernel) {
      const [nx, ny] = [(at % width) + dx, Math.floor(at / width) + dy];
      if (nx >= 0 && nx < width && ny < height) {
        const next = ny * width + nx;
        grey[next] = (grey[next] as number) + (value - level) * share;
      }
    }
    return 255 - level;
  });
}

describe("the work on the pixels of a picture", () => {
  it("engraves in dots as the plain loops do, to the byte", () => {
    const next = random(77);
    for (let run = 0; run < 120; run += 1) {
      const [width, height] = [
        1 + Math.floor(next() * 14),
        1 + Math.floor(next() * 14),
      ];
      const rgba = picture(next, width, height);
      for (const [mode, kernel] of Object.entries(KERNELS)) {
        const raster: Raster = {
          mode: mode as Raster["mode"],
          levels: next() < 0.5,
          sharpen: next() * 3,
          contrast: next() * 60 - 30,
          invert: next() < 0.5,
        };
        const read = greys(rgba, width, height, raster.invert ? 0 : 255);
        // What is clear stays so, whatever the greys around it.
        const grey = adjust(
          plainlySharpened(
            raster.levels ? levelled(read, rgba) : read,
            width,
            height,
            raster.sharpen as number,
          ),
          raster,
        ).map((value, at) => (rgba[at * 4 + 3] === 0 ? 255 : value));
        const made = engrave(rgba, width, height, raster);
        assert.deepEqual(
          Array.from(made).filter((_, at) => at % 4 === 3),
          plainlyDiffused(grey, width, height, kernel),
          `${mode} of ${width} × ${height}`,
        );
        assert.ok(made.every((value, at) => at % 4 === 3 || value === 0));
      }
    }
  });

  it("sharpens a picture of one pixel or one row by the pixels that are there", () => {
    for (const [width, height] of [
      [1, 1],
      [5, 1],
      [1, 5],
      [4, 3],
    ] as const) {
      const grey = Float32Array.from(
        { length: width * height },
        (_, at) => (at * 90) % 256,
      );
      assert.deepEqual(
        sharpened(grey.slice(), width, height, 1.5),
        plainlySharpened(grey, width, height, 1.5),
      );
    }
  });

  it("cuts a picture to outlines, and leaves what lies outside white and clear", () => {
    const next = random(5);
    const [width, height] = [24, 18];
    const rgba = picture(next, width, height);
    const { rgba: made, shown } = clipPixels(rgba, width, height, [
      [
        [4, 3],
        [20, 3],
        [20, 15],
        [4, 15],
      ],
    ]);
    let left = 0;
    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const [x, y] = [pixel % width, Math.floor(pixel / width)];
      const before = Array.from(rgba.subarray(pixel * 4, pixel * 4 + 4));
      const inside = x >= 4 && x < 20 && y >= 3 && y < 15 && before[3] !== 0;
      left += inside ? 1 : 0;
      assert.deepEqual(
        Array.from(made.subarray(pixel * 4, pixel * 4 + 4)),
        inside ? before : [255, 255, 255, 0],
      );
    }
    assert.equal(shown, left);
  });

  it("clears a plain background as a search from the edge does, to the byte", () => {
    const next = random(11);
    let cleared = 0;
    for (let run = 0; run < 300; run += 1) {
      const [width, height] = [
        1 + Math.floor(next() * 12),
        1 + Math.floor(next() * 12),
      ];
      const rgba = picture(next, width, height);
      const made = clearedBackground(rgba, width, height);
      const reach = BACKGROUND_TOLERANCE * 255;
      const colour = backgroundOf(rgba, width, height, reach);
      if (!colour) {
        assert.equal(made, null);
        continue;
      }
      assert.ok(made);
      cleared += 1;
      const alpha = (pixel: number) => rgba[pixel * 4 + 3] as number;
      const off = (pixel: number) =>
        Math.max(
          ...colour.map((value, channel) =>
            Math.abs((rgba[pixel * 4 + channel] as number) - value),
          ),
        );
      const beside = (pixel: number) => {
        const [x, y] = [pixel % width, Math.floor(pixel / width)];
        return [
          ...(x > 0 ? [pixel - 1] : []),
          ...(x < width - 1 ? [pixel + 1] : []),
          ...(y > 0 ? [pixel - width] : []),
          ...(y < height - 1 ? [pixel + width] : []),
        ];
      };
      // What goes: from the edge on, as long as something more does.
      const gone = new Set<number>();
      for (let before = -1; before !== gone.size; ) {
        before = gone.size;
        for (let pixel = 0; pixel < width * height; pixel += 1) {
          const plain = alpha(pixel) < 8 || off(pixel) <= reach;
          const edge = beside(pixel).length < 4;
          if (plain && (edge || beside(pixel).some((each) => gone.has(each)))) {
            gone.add(pixel);
          }
        }
      }
      const expected = Uint8Array.from(rgba);
      for (let pixel = 0; pixel < width * height; pixel += 1) {
        if (gone.has(pixel)) {
          expected[pixel * 4 + 3] = 0;
        } else if (beside(pixel).some((each) => gone.has(each))) {
          const share = Math.min(1, (off(pixel) - reach) / reach);
          expected[pixel * 4 + 3] = Math.round(alpha(pixel) * share);
        }
      }
      assert.deepEqual(made.rgba, expected);
      const went = [...gone].filter((pixel) => alpha(pixel) >= 8).length;
      assert.equal(made.share, went / (width * height));
    }
    assert.ok(cleared > 50, `${cleared}`);
  });

  it("engraves by every method, as deep as each says", () => {
    const rgba = picture(random(3), 9, 7);
    for (const mode of RASTER_MODES) {
      const made = engrave(rgba, 9, 7, { mode });
      const depths = new Set(made.filter((_, at) => at % 4 === 3));
      assert.equal(depths.size > 2, mode === "grey", mode);
    }
  });
});
