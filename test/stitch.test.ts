import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  BOARD_SCALE,
  inverse,
  STUDIO_TONE,
  stitchBoard,
  toned,
  toneTable,
} from "../src/shared/camera/stitch.ts";

/** A strip whose pixels each say where they lie: red its row, green its column, blue the strip. */
function strip(width: number, height: number, index: number): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      data.set([row, column, index, 255], (row * width + column) * 4);
    }
  }
  return { data, width, height };
}

/** The pixel of a picture at a row and a column. */
const pixel = (image: Rgba, row: number, column: number) => [
  ...image.data.subarray(
    (row * image.width + column) * 4,
    (row * image.width + column) * 4 + 4,
  ),
];

describe("stitching the O1's strips", () => {
  it("inverts a matrix of 3 × 3, where it has an inverse", () => {
    assert.deepEqual(
      inverse([1, 0, 0, 0, 1, 0, 0, 0, 1]),
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
    );
    const matrix = [2, 0, 5, 0, 4, -3, 0, 0, 1];
    const [a, b, c, d, e, f] = inverse(matrix) as number[] as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    // The inverse undoes the matrix: a point there and back again.
    const [x, y] = [7, 11];
    const [u, v] = [2 * x + 5, 4 * y - 3];
    assert.ok(Math.abs(a * u + b * v + c - x) < 1e-9);
    assert.ok(Math.abs(d * u + e * v + f - y) < 1e-9);
    assert.equal(inverse([1, 2, 3, 2, 4, 6, 0, 0, 1]), null);
    assert.equal(inverse([Number.NaN, 0, 0, 0, 1, 0, 0, 0, 1]), null);
  });

  it("reads each pixel of the board from the first strip that reaches it, else from the nearest edge", () => {
    // A strip of 4 columns and 3 rows; its columns run down the board, its rows across
    // it, from the right: a board pixel (x, y) is the strip's column y, row 2 − x.
    const strips = [strip(4, 3, 0), strip(4, 3, 1)];
    const geometry = {
      perspective: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      stretch: 1,
      step: 0.4,
    };
    const board = stitchBoard(
      strips,
      geometry,
      { width: 0.5, height: 1 },
      BOARD_SCALE,
    ) as Rgba;
    assert.equal(board.width, 5);
    assert.equal(board.height, 10);
    // The first strip, then the second, 4 pixels further down.
    assert.deepEqual(pixel(board, 1, 0), [2, 1, 0, 255]);
    assert.deepEqual(pixel(board, 5, 1), [1, 1, 1, 255]);
    // Beyond both strips across the board: the first's edge, nearer than the second's.
    assert.deepEqual(pixel(board, 1, 4), [0, 1, 0, 255]);
    // Beyond both down the board: the second's last column.
    assert.deepEqual(pixel(board, 9, 0), [2, 3, 1, 255]);
    // At half the scale, each pixel of the board stands for two.
    const half = stitchBoard(strips, geometry, { width: 0.5, height: 1 }, 5);
    assert.equal(half?.width, 3);
    assert.deepEqual(pixel(half as Rgba, 0, 1), [0, 0, 0, 255]);
  });

  it("stretches the rows of a strip finer than its columns, as the scanner's dpi says", () => {
    const board = stitchBoard(
      [strip(2, 6, 0)],
      { perspective: [1, 0, 0, 0, 1, 0, 0, 0, 1], stretch: 2, step: 0 },
      { width: 0.3, height: 0.2 },
    ) as Rgba;
    // Row (6 / 2 − 1 − x) · 2: 4, 2 and 0 across the board.
    assert.deepEqual(
      [0, 1, 2].map((x) => pixel(board, 0, x)[0]),
      [4, 2, 0],
    );
  });

  it("stitches nothing without strips or an inverse", () => {
    const geometry = {
      perspective: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      stretch: 1,
      step: 0,
    };
    assert.equal(stitchBoard([], geometry, { width: 1, height: 1 }), null);
    assert.equal(
      stitchBoard(
        [strip(2, 2, 0)],
        { ...geometry, perspective: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
        { width: 1, height: 1 },
      ),
      null,
    );
  });

  it("makes the scan brighter by xTool Studio's curve", () => {
    const straight = toneTable([
      [0, 0],
      [255, 255],
    ]);
    assert.equal(straight[0], 0);
    assert.equal(straight[128], 128);
    assert.equal(straight[255], 255);
    const studio = toneTable(STUDIO_TONE);
    assert.equal(studio[0], 0);
    assert.equal(studio[24], 83);
    assert.equal(studio[30], 89);
    assert.equal(studio[184], 217);
    assert.equal(studio[255], 240);
    const image: Rgba = {
      data: new Uint8ClampedArray([24, 40, 255, 7]),
      width: 1,
      height: 1,
    };
    assert.equal(toned(image, studio), image);
    // Its colours through the curve; its alpha as it was.
    assert.deepEqual([...image.data], [83, 99, 240, 7]);
  });
});
