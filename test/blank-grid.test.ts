/**
 * The small parts of finding a blank, where the scenes don't reach them: the cells
 * beside a cell at the grid's edge, which regions lie inside a blank, a loop with a
 * point twice, a rim along a scan that shows none, and a blank of which only a hole shows.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blankOf } from "../src/shared/camera/blank.ts";
import {
  type Rim,
  resampled,
  rimAlong,
} from "../src/shared/camera/blank-edge.ts";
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
      borderMaterial = 0,
    ): Region => ({ cells, material, support, border, borderMaterial });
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
      region(900, 0.6, 0, true, 0.1), // 9: coasters and the board round them, parted by no edge
      region(300, 0.9, 0, true, 0.8), // 10: a sheet over the edge of the board
    ];
    const meets = new Set(["0 1", "1 2", "0 3", "0 4", "0 5"]);
    assert.deepEqual(
      [...insideRegions(regions, meets, 20)],
      [0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1],
    );
  });

  it("takes no hole for the outline of a blank whose own rim doesn't show", () => {
    // A light sheet with a dark hole of 5 mm, seen whole.
    const [width, height] = [200, 200];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let at = 0; at < width * height; at += 1) {
      const off = Math.hypot(
        (at % width) - 99.5,
        Math.floor(at / width) - 99.5,
      );
      const value = off < 50 ? 84 : 200;
      data.set([value, value, value, 255], at * 4);
    }
    const photo = { data, width, height };
    const stripes = {
      rows: new Float32Array(200),
      columns: new Float32Array(200),
    };
    const round = (radius: number): [number, number][] =>
      Array.from({ length: 120 }, (_, at) => [
        10 + radius * Math.cos((at * Math.PI) / 60),
        10 + radius * Math.sin((at * Math.PI) / 60),
      ]);
    const rough = {
      loops: [round(9), round(5)],
      way: {
        along: [1 / 3, 1 / 3, 1 / 3] as const,
        board: [84, 84, 84] as const,
        colourful: false,
      },
      grey: 200,
      clear: false,
    };
    const outline: Rim = { points: round(9).slice(0, 5), support: 0.05 };
    const hole: Rim = { points: round(5), support: 1 };
    assert.equal(blankOf(photo, 10, rough, [outline, hole], stripes), null);
    assert.equal(blankOf(photo, 10, rough, [], stripes), null);
    assert.ok(blankOf(photo, 10, rough, [hole], stripes));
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
