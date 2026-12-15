/**
 * The small parts of finding a blank, where the scenes don't reach them: the cells
 * beside a cell at the grid's edge, which regions lie inside a blank, a loop with a
 * point twice, and a rim along a scan that shows none.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resampled, rimAlong } from "../src/shared/camera/blank-edge.ts";
import {
  besideOf,
  insideRegions,
  type Region,
} from "../src/shared/camera/blank-find.ts";

describe("the parts of finding a blank", () => {
  it("takes the cells beside a cell as far as the grid goes", () => {
    assert.deepEqual(besideOf(0, 3, 2), [1, 3]);
    assert.deepEqual(besideOf(4, 3, 2), [3, 5, 1]);
    assert.deepEqual(besideOf(2, 3, 2), [1, 5]);
  });

  it("puts inside a blank its material, and a clear blank's inside, but no hole, speck or gap", () => {
    const region = (
      cells: number,
      material: number,
      support = 0,
      border = false,
    ): Region => ({ cells, material, support, border });
    const regions = [
      region(1000, 0, 0, true), // 0: the board round all
      region(200, 0.9), // 1: a blank of material
      region(30, 0), // 2: a hole in it
      region(200, 0, 0.8), // 3: the inside of a clear blank
      region(5, 0, 0.8), // 4: a speck of dust's ring
      region(200, 0, 0.3), // 5: a ring of print with gaps
      region(100, 0.9), // 6: material that meets nothing
      region(50, 0), // 7: the board's look that meets nothing
      region(1200, 0), // 8: a large stretch of the board away from the edges
    ];
    const meets = new Set(["0 1", "1 2", "0 3", "0 4", "0 5"]);
    assert.deepEqual(
      [...insideRegions(regions, meets, 20)],
      [0, 1, 0, 1, 0, 0, 1, 0, 0],
    );
  });

  it("resamples a loop that has a point twice", () => {
    const points = resampled(
      [
        [0, 0],
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      1,
    );
    assert.equal(points.length, 34);
    assert.deepEqual(points[0], [0, 0]);
    assert.ok(points.every(([x, y]) => Number.isFinite(x + y)));
  });

  it("finds no rim along a scan of the bare board", () => {
    const [width, height] = [400, 400];
    const rim = rimAlong(
      {
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4).fill(84),
      },
      10,
      [
        [10, 10],
        [30, 10],
        [30, 30],
        [10, 30],
      ],
      { along: [1 / 3, 1 / 3, 1 / 3], board: [84, 84, 84], colourful: false },
      { rows: new Float32Array(height), columns: new Float32Array(width) },
    );
    assert.deepEqual(rim.points, []);
  });
});
