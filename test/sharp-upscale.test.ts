import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  lanczosResized,
  MODEL_SCALE,
  MOST_UPSCALED,
  modelUpscale,
  placeTile,
  type RunTile,
  sharperUpscale,
  tilesOf,
  tileTensor,
  UPSCALE_OVERLAP,
  UPSCALE_TILE,
  unsharp,
  upscaleFactor,
} from "../src/shared/document/sharp-upscale.ts";
import type { Pixels } from "../src/shared/png.ts";

/** Pixels whose colour `colour` gives for each place. */
function picture(
  width: number,
  height: number,
  colour: (x: number, y: number) => readonly number[],
): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(colour(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

/** Pixels of one colour all over. */
const plain = (width: number, height: number, colour: readonly number[]) =>
  picture(width, height, () => colour);

/** The colour of a pixel. */
const at = (pixels: Pixels, x: number, y: number) =>
  Array.from(
    pixels.rgba.subarray(
      (y * pixels.width + x) * 4,
      (y * pixels.width + x) * 4 + 4,
    ),
  );

/**
 * A model that makes each tile four times larger by repeating each pixel, as the
 * worker would answer: the planes of red, green and blue from 0 to 1.
 */
const nearest: RunTile = async (tensor, width, height) => {
  const plane = width * height;
  const large = width * MODEL_SCALE;
  const out = new Float32Array(plane * MODEL_SCALE * MODEL_SCALE * 3);
  for (let channel = 0; channel < 3; channel += 1) {
    for (let y = 0; y < height * MODEL_SCALE; y += 1) {
      for (let x = 0; x < large; x += 1) {
        out[channel * plane * MODEL_SCALE * MODEL_SCALE + y * large + x] =
          tensor[
            channel * plane +
              Math.floor(y / MODEL_SCALE) * width +
              Math.floor(x / MODEL_SCALE)
          ] as number;
      }
    }
  }
  return out;
};

describe("the tiles that the model makes larger", () => {
  it("lays a grid of tiles over the picture, each with an overlap that the picture has", () => {
    assert.deepEqual([UPSCALE_TILE, UPSCALE_OVERLAP], [160, 12]);
    assert.deepEqual(tilesOf(300, 170), [
      {
        x: 0,
        y: 0,
        width: 172,
        height: 170,
        inner: { x: 0, y: 0, width: 160, height: 160 },
      },
      {
        x: 148,
        y: 0,
        width: 152,
        height: 170,
        inner: { x: 160, y: 0, width: 140, height: 160 },
      },
      {
        x: 0,
        y: 148,
        width: 172,
        height: 22,
        inner: { x: 0, y: 160, width: 160, height: 10 },
      },
      {
        x: 148,
        y: 148,
        width: 152,
        height: 22,
        inner: { x: 160, y: 160, width: 140, height: 10 },
      },
    ]);
  });

  it("keeps of the tiles every pixel of the picture exactly once", () => {
    const tiles = tilesOf(5, 3, 2, 1);
    assert.equal(tiles.length, 6);
    assert.deepEqual(tiles[1], {
      x: 1,
      y: 0,
      width: 4,
      height: 3,
      inner: { x: 2, y: 0, width: 2, height: 2 },
    });
    const kept = new Array<number>(15).fill(0);
    for (const { inner } of tiles) {
      for (let y = inner.y; y < inner.y + inner.height; y += 1) {
        for (let x = inner.x; x < inner.x + inner.width; x += 1) {
          kept[y * 5 + x] = (kept[y * 5 + x] as number) + 1;
        }
      }
    }
    assert.deepEqual(kept, new Array<number>(15).fill(1));
  });

  it("gives the model a tile as planes of red, green and blue from 0 to 1, without alpha", () => {
    const pixels = picture(3, 2, (x, y) => [x * 51, y * 51, 255, 9]);
    const tensor = tileTensor(pixels, { x: 1, y: 0, width: 2, height: 2 });
    assert.deepEqual(
      Array.from(tensor, (value) => Math.round(value * 255)),
      [51, 102, 51, 102, 0, 0, 51, 51, 255, 255, 255, 255],
    );
  });

  it("lays only the tile's own part of the answer into the larger picture, as bytes, its alpha as it was", () => {
    const out = plain(4, 2, [0, 0, 0, 77]);
    // The answer of a tile of 2 × 1 at twice the size: 4 × 2 values each plane.
    const values = new Float32Array([
      ...[0, 0, 0.2, 0.4, 0, 0, 0.6, 1.5],
      ...[0, 0, 0, 0, 0, 0, 0, 0],
      ...[0, 0, -0.5, 1, 0, 0, 1, 1],
    ]);
    placeTile(
      out,
      values,
      {
        x: 0,
        y: 0,
        width: 2,
        height: 1,
        inner: { x: 1, y: 0, width: 1, height: 1 },
      },
      2,
    );
    assert.deepEqual(
      [
        at(out, 0, 0),
        at(out, 1, 1),
        at(out, 2, 0),
        at(out, 3, 0),
        at(out, 2, 1),
        at(out, 3, 1),
      ],
      [
        [0, 0, 0, 77],
        [0, 0, 0, 77],
        [51, 0, 0, 77],
        [102, 0, 255, 77],
        [153, 0, 255, 77],
        [255, 0, 255, 77],
      ],
    );
  });
});

describe("a picture made larger here on the computer", () => {
  it("keeps a picture of the same size as it is", () => {
    const pixels = picture(5, 4, (x, y) => [
      x * 50,
      y * 60,
      (x * y * 13) % 256,
      200,
    ]);
    assert.deepEqual(lanczosResized(pixels, 5, 4), pixels);
  });

  it("keeps one colour one colour, larger or smaller", () => {
    const grey = plain(3, 2, [10, 20, 30, 40]);
    assert.deepEqual(lanczosResized(grey, 7, 5), plain(7, 5, [10, 20, 30, 40]));
    assert.deepEqual(lanczosResized(grey, 2, 1), plain(2, 1, [10, 20, 30, 40]));
  });

  it("makes an edge larger as a sharp edge, its ringing kept within the bytes", () => {
    const edge = picture(4, 1, (x) =>
      x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255],
    );
    const larger = lanczosResized(edge, 8, 1);
    assert.deepEqual([larger.width, larger.height], [8, 1]);
    const red = Array.from(
      { length: 8 },
      (_, x) => at(larger, x, 0)[0] as number,
    );
    // Dark before the edge, light after it, the step where it was; what Lanczos
    // overshoots stops at white.
    assert.ok(
      red.slice(0, 3).every((value) => value <= 16),
      String(red),
    );
    assert.ok(
      red.slice(5).every((value) => value >= 239),
      String(red),
    );
    assert.ok(
      (red[3] as number) < 128 && (red[4] as number) > 128,
      String(red),
    );
    assert.equal(red[5], 255);
    assert.equal(at(larger, 0, 0)[3], 255);
  });

  it("makes fine stripes smaller into their mean, as the filter widens so that none is skipped", () => {
    const stripes = picture(16, 1, (x) =>
      x % 2 === 0 ? [0, 0, 0, 255] : [255, 255, 255, 255],
    );
    const smaller = lanczosResized(stripes, 4, 1);
    for (let x = 0; x < 4; x += 1) {
      const [value, , , alpha] = at(smaller, x, 0);
      assert.ok(Math.abs((value as number) - 128) <= 12, `${value} at ${x}`);
      assert.equal(alpha, 255);
    }
  });

  it("sharpens each pixel away from the mean of its neighbours, its alpha as it is", () => {
    const dot = picture(3, 3, (x, y) =>
      x === 1 && y === 1 ? [190, 100, 100, 50] : [100, 100, 100, 50],
    );
    const sharp = unsharp(dot);
    assert.deepEqual(at(sharp, 1, 1), [230, 100, 100, 50]);
    assert.deepEqual(at(sharp, 0, 0), [95, 100, 100, 50]);
    assert.deepEqual(at(sharp, 1, 0), [95, 100, 100, 50]);
    // Sharper still, within the bytes.
    assert.deepEqual(at(unsharp(dot, 1), 1, 1), [255, 100, 100, 50]);
    assert.deepEqual(
      unsharp(plain(2, 2, [7, 8, 9, 10]), 3),
      plain(2, 2, [7, 8, 9, 10]),
    );
  });

  it("makes a picture larger by a factor with Lanczos, then a little sharper", () => {
    const grey = plain(3, 2, [60, 70, 80, 255]);
    assert.deepEqual(sharperUpscale(grey, 2), plain(6, 4, [60, 70, 80, 255]));
    const odd = sharperUpscale(grey, 2.5);
    assert.deepEqual([odd.width, odd.height], [8, 5]);
  });
});

describe("how much larger a picture is made", () => {
  it("takes the factor asked, a whole one from 2 to 4", () => {
    assert.equal(MODEL_SCALE, 4);
    assert.equal(upscaleFactor(100, 100, 3), 3);
    assert.equal(upscaleFactor(100, 100, 2.6), 3);
    assert.equal(upscaleFactor(100, 100, 1), 2);
    assert.equal(upscaleFactor(100, 100, 0.2), 2);
    assert.equal(upscaleFactor(100, 100, 9), 4);
  });

  it("takes a smaller one where the larger picture would have too many pixels, and 1 where even twice has", () => {
    assert.equal(MOST_UPSCALED, 24_000_000);
    assert.equal(upscaleFactor(1600, 1200, 4), 3);
    assert.equal(upscaleFactor(3000, 2000, 4), 2);
    assert.equal(upscaleFactor(3000, 2001, 2), 1);
  });
});

describe("a picture made larger by the model", () => {
  it("makes it four times larger tile by tile, telling how many are done, its alpha made larger too", async () => {
    const pixels = picture(170, 20, (x, y) => [
      x,
      (y * 12) % 256,
      (x * 7 + y) % 256,
      200,
    ]);
    const asked: [number, number][] = [];
    const heard: [number, number][] = [];
    const larger = await modelUpscale(
      pixels,
      4,
      (tensor, width, height) => {
        asked.push([width, height]);
        return nearest(tensor, width, height);
      },
      (done, total) => heard.push([done, total]),
    );
    assert.deepEqual(asked, [
      [170, 20],
      [22, 20],
    ]);
    assert.deepEqual(heard, [
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
    assert.ok(larger);
    assert.deepEqual([larger.width, larger.height], [680, 80]);
    for (const [x, y] of [
      [0, 0],
      [3, 3],
      [639, 79],
      [640, 40],
      [679, 0],
      [400, 13],
    ] as const) {
      assert.deepEqual(
        at(larger, x, y),
        at(pixels, Math.floor(x / 4), Math.floor(y / 4)),
        `${x}, ${y}`,
      );
    }
  });

  it("makes it smaller again where the factor is less than the model's, without being told of progress", async () => {
    const larger = await modelUpscale(
      plain(3, 2, [40, 80, 120, 255]),
      2,
      nearest,
    );
    assert.deepEqual(larger, plain(6, 4, [40, 80, 120, 255]));
  });

  it("gives nothing where the model fails on a tile", async () => {
    const heard: number[] = [];
    let calls = 0;
    const failed = await modelUpscale(
      plain(200, 1, [1, 2, 3, 4]),
      4,
      async (tensor, width, height) => {
        calls += 1;
        return calls === 2 ? null : nearest(tensor, width, height);
      },
      (done) => heard.push(done),
    );
    assert.equal(failed, null);
    assert.deepEqual(heard, [0, 1]);
  });
});
