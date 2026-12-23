import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  distanceInside,
  filled,
  type Grid,
  gridOver,
  stroked,
} from "../src/shared/crystal/raster.ts";
import type { Point } from "../src/shared/document/region.ts";

/** The cells of a cover as rows of # and ., for a test to read at a glance. */
function picture(grid: Grid, cover: ArrayLike<number>): string[] {
  return Array.from({ length: grid.rows }, (_, row) =>
    Array.from({ length: grid.columns }, (_, column) =>
      cover[row * grid.columns + column] ? "#" : ".",
    ).join(""),
  );
}

/** A square loop of a side from its top left corner, running clockwise on the page. */
function square(x: number, y: number, side: number): Point[] {
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
}

const grid: Grid = { x: 0, y: 0, columns: 6, rows: 6, pitch: 1 };

describe("the grid on the front of a crystal", () => {
  it("covers a box with whole cells, aligned to the corner of the front", () => {
    assert.deepEqual(gridOver({ x: 1.2, y: 0.7, width: 3, height: 2 }, 0.5), {
      x: 1,
      y: 0.5,
      columns: 7,
      rows: 5,
      pitch: 0.5,
    });
  });

  it("takes one cell at least, even for a box of no size", () => {
    assert.deepEqual(gridOver({ x: 2, y: 3, width: 0, height: 0 }, 0.5), {
      x: 2,
      y: 3,
      columns: 1,
      rows: 1,
      pitch: 0.5,
    });
  });
});

describe("the fill of closed outlines", () => {
  it("covers the cells whose middles lie inside a loop", () => {
    assert.deepEqual(picture(grid, filled(grid, [square(1, 1, 3)])), [
      "......",
      ".###..",
      ".###..",
      ".###..",
      "......",
      "......",
    ]);
  });

  it("leaves a hole clear that turns the other way, as the hole of a letter", () => {
    const hole = square(2, 2, 2).reverse();
    assert.deepEqual(picture(grid, filled(grid, [square(1, 1, 4), hole])), [
      "......",
      ".####.",
      ".#..#.",
      ".#..#.",
      ".####.",
      "......",
    ]);
  });

  it("fills shapes that overlap once, and leaves the gap between two apart", () => {
    const cover = filled(grid, [
      square(0, 0, 2),
      square(1, 1, 2),
      square(4, 0, 2),
    ]);
    assert.deepEqual(picture(grid, cover), [
      "##..##",
      "###.##",
      ".##...",
      "......",
      "......",
      "......",
    ]);
    assert.ok(cover.every((value) => value === 0 || value === 1));
  });

  it("adds to a cover that it is given, and leaves out what lies off the grid", () => {
    const into = new Uint8Array(36);
    into[35] = 1;
    filled(grid, [square(-3, -3, 4.2)], into);
    assert.deepEqual(picture(grid, into), [
      "#.....",
      "......",
      "......",
      "......",
      "......",
      ".....#",
    ]);
  });
});

describe("the stroke of lines", () => {
  it("covers the band along a line as wide as its stroke", () => {
    assert.deepEqual(
      picture(
        grid,
        stroked(
          grid,
          [
            [
              [0.5, 3],
              [5.5, 3],
            ],
          ],
          2,
        ),
      ),
      ["......", "......", "######", "######", "......", "......"],
    );
  });

  it("takes a row of cells for a hairline, and a dot for a line of no length", () => {
    const fine: Grid = { x: 0, y: 0, columns: 5, rows: 3, pitch: 1 };
    assert.deepEqual(
      picture(
        fine,
        stroked(
          fine,
          [
            [
              [0.5, 0.5],
              [4.5, 0.5],
            ],
            [
              [2.5, 2.5],
              [2.5, 2.5],
            ],
          ],
          0,
        ),
      ),
      ["#####", ".....", "..#.."],
    );
  });

  it("adds to a cover that it is given", () => {
    const into = new Uint8Array(36).fill(1);
    stroked(
      grid,
      [
        [
          [0, 0],
          [1, 1],
        ],
      ],
      0.1,
      into,
    );
    assert.ok(into.every((value) => value === 1));
  });
});

describe("the distance inside a cover", () => {
  it("counts the cells to the nearest that it doesn't cover, 0 outside", () => {
    const wide: Grid = { x: 0, y: 0, columns: 7, rows: 7, pitch: 1 };
    const distance = distanceInside(wide, filled(wide, [square(1, 1, 5)]));
    assert.equal(distance[0], 0);
    assert.equal(distance[1 * 7 + 1], 1);
    assert.equal(distance[2 * 7 + 3], 2);
    assert.equal(distance[3 * 7 + 3], 3);
    // Across, by the chamfer of 4 for a step of the diagonal.
    assert.equal(distance[2 * 7 + 2], 2);
  });

  it("counts a step across as four thirds, whichever way the nearest cell outside lies", () => {
    // Covered but for the cell in its middle.
    const wide: Grid = { x: 0, y: 0, columns: 15, rows: 15, pitch: 1 };
    const cover = new Uint8Array(15 * 15).fill(1);
    cover[7 * 15 + 7] = 0;
    const distance = distanceInside(wide, cover);
    for (const [column, row] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      for (const far of [1, 2]) {
        const at = (7 + row * far) * 15 + 7 + column * far;
        assert.equal(distance[at], Math.fround((far * 4) / 3));
      }
    }
  });

  it("takes what lies beyond the grid as uncovered", () => {
    const small: Grid = { x: 0, y: 0, columns: 3, rows: 3, pitch: 1 };
    const distance = distanceInside(small, new Uint8Array(9).fill(1));
    assert.deepEqual(Array.from(distance), [1, 1, 1, 1, 2, 1, 1, 1, 1]);
  });
});
