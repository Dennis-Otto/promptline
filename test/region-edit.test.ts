import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Pixels } from "../src/shared/png.ts";
import {
  apiMask,
  boxRegion,
  composited,
  FEATHER,
  feathered,
  MARK,
  markedRegion,
  regionBox,
  regionOf,
  regionWords,
  resized,
} from "../src/shared/region-edit.ts";

/** Pixels of a row of colours, each [r, g, b, a]. */
const row = (...colours: number[][]): Pixels => ({
  width: colours.length,
  height: 1,
  rgba: new Uint8Array(colours.flat()),
});

/** A weight of each pixel as a byte, so that floats compare. */
const bytes = (weight: Float32Array) =>
  Array.from(weight, (value) => Math.round(value * 255));

/** A region as rows of 0 and 1, to read as a picture. */
const grid = (weight: Float32Array, width: number) =>
  Array.from({ length: weight.length / width }, (_, y) =>
    Array.from(weight.subarray(y * width, (y + 1) * width)).join(""),
  );

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];

describe("the region of a picture that the user marks", () => {
  it("takes the alpha of a mask as the weight of each pixel", () => {
    const mask = row([9, 9, 9, 0], [9, 9, 9, 51], [9, 9, 9, 255]);
    assert.deepEqual(bytes(regionOf(mask, 3, 1)), [0, 51, 255]);
  });

  it("takes the brightness of a mask that is opaque all over, as a white brush on black", () => {
    const mask = row(BLACK, [51, 51, 51, 255], WHITE, [255, 0, 0, 255]);
    assert.deepEqual(bytes(regionOf(mask, 4, 1)), [0, 51, 255, 85]);
  });

  it("makes a mask of another size as large as the picture", () => {
    assert.deepEqual(
      bytes(regionOf(row(BLACK, WHITE), 4, 1)),
      [0, 64, 191, 255],
    );
  });

  it("makes a box that the agent names into a rectangle or the ellipse in it", () => {
    const square = boxRegion(4, 4, {
      x: 0.25,
      y: 0.25,
      width: 0.5,
      height: 0.5,
    });
    assert.deepEqual(grid(square, 4), ["0000", "0110", "0110", "0000"]);
    const round = boxRegion(5, 5, { x: 0, y: 0, width: 1, height: 1 }, true);
    assert.deepEqual(grid(round, 5), [
      "01110",
      "11111",
      "11111",
      "11111",
      "01110",
    ]);
    // A box of no width or no height holds no ellipse.
    for (const box of [
      { x: 0.5, y: 0, width: 0, height: 1 },
      { x: 0, y: 0.5, width: 1, height: 0 },
    ]) {
      assert.deepEqual(grid(boxRegion(3, 3, box, true), 3), [
        "000",
        "000",
        "000",
      ]);
    }
  });

  it("finds where a region lies as shares of the picture, and nothing for an empty one", () => {
    const region = new Float32Array([0, 0.4, 0, 0, 0, 0, 1, 0]);
    assert.deepEqual(regionBox(region, 4), {
      x: 0.25,
      y: 0,
      width: 0.5,
      height: 1,
    });
    assert.equal(regionBox(new Float32Array(8), 4), null);
  });
});

describe("the new pixels laid into the region", () => {
  it("fades them in over FEATHER pixels from the edge of the region", () => {
    assert.equal(FEATHER, 6);
    // A row whose first pixel lies outside: 3 thirds of a pixel per step.
    const region = new Float32Array([0, 1, 1, 1, 1, 1, 1, 1]);
    assert.deepEqual(
      bytes(feathered(region, 8, 1, 2)),
      [0, 128, 255, 255, 255, 255, 255, 255],
    );
    // In thirds of a pixel of the full FEATHER.
    assert.deepEqual(
      Array.from(feathered(region, 8, 1), (value) =>
        Math.round(value * 3 * FEATHER),
      ),
      [0, 3, 6, 9, 12, 15, 18, 18],
    );
    // From the right as well as from the left.
    assert.deepEqual(
      bytes(feathered(new Float32Array([1, 1, 1, 0]), 4, 1, 2)),
      [255, 255, 128, 0],
    );
  });

  it("keeps a region whole where it reaches the edge of the picture, and its own soft weights", () => {
    assert.deepEqual(
      bytes(feathered(new Float32Array(4).fill(1), 2, 2, 2)),
      [255, 255, 255, 255],
    );
    assert.deepEqual(
      bytes(feathered(new Float32Array([0.5, 0.5, 0.5]), 3, 1, 2)),
      [128, 128, 128],
    );
  });

  it("measures the way diagonally too, a step of 4 thirds", () => {
    // A 3×3 region around a pixel outside it in its middle.
    const region = new Float32Array([1, 1, 1, 1, 0, 1, 1, 1, 1]);
    const weight = feathered(region, 3, 3, 4);
    assert.deepEqual(bytes(weight), [85, 64, 85, 64, 0, 64, 85, 64, 85]);
  });

  it("makes pixels another size, each from the four nearest", () => {
    assert.deepEqual(
      resized(row(BLACK, WHITE), 4, 1),
      row(BLACK, [64, 64, 64, 255], [191, 191, 191, 255], WHITE),
    );
    assert.deepEqual(
      resized(
        row([0, 0, 0, 0], [100, 0, 0, 0], [200, 0, 0, 0], [255, 0, 0, 0]),
        2,
        1,
      ),
      row([50, 0, 0, 0], [228, 0, 0, 0]),
    );
    const one = resized(row([10, 20, 30, 40]), 2, 3);
    assert.deepEqual(one, {
      width: 2,
      height: 3,
      rgba: new Uint8Array(
        Array.from({ length: 6 }, () => [10, 20, 30, 40]).flat(),
      ),
    });
  });

  it("keeps the colour of what lies beside clear pixels, which are black", () => {
    const CLEAR = [0, 0, 0, 0];
    // White on a clear ground, made larger: its edge fades out white, not grey.
    assert.deepEqual(
      resized(row(CLEAR, WHITE), 4, 1),
      row(CLEAR, [255, 255, 255, 64], [255, 255, 255, 191], WHITE),
    );
    // Higher only: each new pixel lies on one column of the old ones.
    assert.deepEqual(
      resized(row(CLEAR, WHITE), 2, 2).rgba,
      new Uint8Array([...CLEAR, ...WHITE, ...CLEAR, ...WHITE]),
    );
    // New white pixels that fade in over a clear ground, and over red half clear.
    assert.deepEqual(
      composited(
        row(CLEAR, CLEAR, [200, 0, 0, 100], CLEAR),
        row(WHITE, WHITE, [0, 200, 0, 200], CLEAR),
        new Float32Array([0.25, 1, 0.5, 0.5]),
      ),
      row([255, 255, 255, 64], WHITE, [67, 133, 0, 150], CLEAR),
    );
  });

  it("mixes each pixel by its weight, so that one of weight 0 stays exactly", () => {
    const original = row(RED, BLUE);
    assert.deepEqual(
      composited(original, row(GREEN, GREEN), new Float32Array([0, 0.5])),
      row(RED, [0, 128, 128, 255]),
    );
    // A new picture of another size is made as large as the old one first.
    assert.deepEqual(
      composited(original, row(GREEN), new Float32Array([1, 0])),
      row(GREEN, BLUE),
    );
    // The original itself is left alone.
    assert.deepEqual(original, row(RED, BLUE));
  });
});

describe("the region as the picture model gets it", () => {
  it("gives the API of OpenAI a mask clear where it may change and opaque elsewhere", () => {
    const mask = apiMask(new Float32Array([0, 0.3, 1, 0]), 2, 2);
    assert.deepEqual(mask, {
      width: 2,
      height: 2,
      rgba: new Uint8Array([
        0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255,
      ]),
    });
  });

  it("gives Codex the picture with the region tinted half in magenta, opaque", () => {
    assert.deepEqual(MARK, [255, 0, 255]);
    const original = row(WHITE, [0, 0, 0, 0], RED);
    assert.deepEqual(
      markedRegion(original, new Float32Array([0, 1, 0.2])),
      row(WHITE, [128, 0, 128, 255], [255, 0, 128, 255]),
    );
    assert.deepEqual(original, row(WHITE, [0, 0, 0, 0], RED));
  });

  it("tells it what changes in the region, where it lies, and that nothing else may", () => {
    const box = { x: 0.25, y: 0.1, width: 0.5, height: 0.333 };
    assert.equal(
      regionWords("a red hat", box, false),
      "Change only the masked region, about 25 % to 75 % from the left and 10 % to 43 % from the top. Keep everything outside it exactly as it is: the same framing, size, colours, light and style, so that the new part blends in seamlessly. What changes there: a red hat",
    );
    const marked = regionWords("a red hat", box, true);
    assert.match(
      marked,
      /^Change only the region that the second attached picture marks in magenta, about 25 % to 75 % from the left and 10 % to 43 % from the top, in the first attached picture, and make the result as the whole first picture without any magenta\. Keep everything outside it exactly/,
    );
    assert.match(marked, /What changes there: a red hat$/);
  });
});
