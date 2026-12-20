import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Block,
  type Columns,
  oneSpan,
  type Piece,
} from "../src/shared/crystal/columns.ts";
import {
  crystalPoints,
  dithered,
  hash,
  heartOutline,
  MOST_POINTS,
  openRuns,
} from "../src/shared/crystal/points.ts";
import {
  distanceInside,
  filled,
  type Grid,
} from "../src/shared/crystal/raster.ts";

/** A block of 20 mm each way, its points 0.5 mm apart, so that the tests stay quick. */
const block: Block = {
  width: 20,
  height: 20,
  depth: 20,
  margin: 2,
  pitch: 0.5,
  layer: 0.5,
};

/** The grid of the whole front of the block. */
const whole: Grid = { x: 0, y: 0, columns: 40, rows: 40, pitch: 0.5 };

/** Columns of one span in every cell of a grid, from a front to a back, of a tone. */
function slab(grid: Grid, front: number, back: number, tone = 1): Columns {
  const cells = grid.columns * grid.rows;
  return oneSpan(
    grid,
    new Float32Array(cells).fill(front),
    new Float32Array(cells).fill(back),
    new Float32Array(cells).fill(tone),
  );
}

/** Columns of a grid, each cell its own spans, as a model of 3D crosses a column several times. */
function spans(grid: Grid, cells: readonly (readonly number[])[]): Columns {
  const start = new Uint32Array(cells.length + 1);
  const all: number[] = [];
  cells.forEach((each, cell) => {
    start[cell] = all.length / 2;
    all.push(...each);
  });
  start[cells.length] = all.length / 2;
  return {
    grid,
    start,
    spans: Float32Array.from(all),
    tone: new Float32Array(cells.length).fill(1),
  };
}

/** A piece of columns, as pieceOf makes one of a shape. */
function piece(columns: Columns, more: Partial<Piece> = {}): Piece {
  return {
    id: "piece",
    name: "Piece",
    columns,
    fill: "shell",
    dither: false,
    layers: 1,
    gap: 0.3,
    ...more,
  };
}

/** The layers of the points, each with how many points it has, from the front. */
function layers(points: Float32Array, count: number): Map<number, number> {
  const found = new Map<number, number>();
  for (let at = 0; at < count; at += 1) {
    const k = Math.round((points[at * 3 + 2] as number) / block.layer);
    found.set(k, (found.get(k) ?? 0) + 1);
  }
  return new Map([...found].sort(([one], [other]) => one - other));
}

/** The cells of the front that hold points, by their column and row. */
function cellsOf(points: Float32Array, count: number): Set<string> {
  const cells = new Set<string>();
  for (let at = 0; at < count; at += 1) {
    cells.add(
      `${Math.floor((points[at * 3] as number) / block.pitch)},${Math.floor(
        (points[at * 3 + 1] as number) / block.pitch,
      )}`,
    );
  }
  return cells;
}

describe("the numbers that scatter the points", () => {
  it("are the same for the same numbers, from 0 to 1, and others for another seed", () => {
    assert.equal(hash(1, 2, 3, 4), hash(1, 2, 3, 4));
    assert.notEqual(hash(1, 2, 3, 4), hash(1, 2, 3, 5));
    const many = Array.from({ length: 1000 }, (_, at) => hash(at, 7, 3, 1));
    assert.ok(many.every((value) => value >= 0 && value < 1));
    // Spread evenly: about half of them below a half.
    const low = many.filter((value) => value < 0.5).length;
    assert.ok(low > 450 && low < 550, `${low}`);
  });
});

describe("the outline of a heart", () => {
  it("fills its box, the dip at the top and the tip at the bottom in its middle", () => {
    const outline = heartOutline(40, 30);
    assert.equal(outline.length, 240);
    const xs = outline.map(([x]) => x);
    const ys = outline.map(([, y]) => y);
    assert.equal(Math.min(...xs), 0);
    assert.equal(Math.max(...xs), 40);
    assert.equal(Math.min(...ys), 0);
    assert.equal(Math.max(...ys), 30);
    // Its first point is the dip between the lobes, the middle one its tip.
    const [dipX, dipY] = outline[0] as [number, number];
    const [tipX, tipY] = outline[120] as [number, number];
    assert.ok(Math.abs(dipX - 20) < 1e-9 && dipY > 3);
    assert.ok(Math.abs(tipX - 20) < 1e-9 && Math.abs(tipY - 30) < 1e-9);
  });
});

describe("the dither of a tone", () => {
  it("keeps as many cells as the tone says, all of them for 1 and none for 0", () => {
    const count = (tone: number, seed: number) =>
      dithered(10, 10, new Float32Array(100).fill(tone), seed).reduce(
        (sum, value) => sum + value,
        0,
      );
    assert.equal(count(1, 0), 100);
    assert.equal(count(0, 0), 0);
    assert.ok(Math.abs(count(0.25, 0) - 25) <= 2);
    assert.ok(Math.abs(count(0.25, 9) - 25) <= 3);
  });

  it("is the same for the same seed, and another for another seed", () => {
    const tone = new Float32Array(400).fill(0.5);
    assert.deepEqual(dithered(20, 20, tone, 3), dithered(20, 20, tone, 3));
    assert.notDeepEqual(dithered(20, 20, tone, 0), dithered(20, 20, tone, 3));
  });
});

describe("the open runs of a neighbour", () => {
  const grid: Grid = { x: 0, y: 0, columns: 2, rows: 1, pitch: 0.5 };
  // The first cell from 2 to 4 mm, the second from 2.5 to 3 mm and from 3.5 to 3.5 mm.
  const columns = spans(grid, [
    [2, 4],
    [2.5, 3, 3.5, 3.5],
  ]);

  it("are all the layers between a front and a back where the neighbour lies off the grid", () => {
    assert.deepEqual(openRuns(columns, -1, 0, 4, 8, 0.5), [[5, 7]]);
    assert.deepEqual(openRuns(columns, 0, 1, 4, 8, 0.5), [[5, 7]]);
  });

  it("leave out what the spans of the neighbour cover", () => {
    assert.deepEqual(openRuns(columns, 1, 0, 4, 10, 0.5), [[8, 9]]);
    assert.deepEqual(openRuns(columns, 1, 0, 3, 10, 0.5), [
      [4, 4],
      [8, 9],
    ]);
    assert.deepEqual(openRuns(columns, 0, 0, 4, 8, 0.5), []);
  });

  it("are none where the neighbour begins beyond the back", () => {
    assert.deepEqual(openRuns(columns, 1, 0, 1, 2, 0.5), []);
  });
});

describe("the points of a crystal", () => {
  it("make one plane of points at the depth of a flat object, inside the margin", () => {
    const made = crystalPoints(block, [piece(slab(whole, 10, 10))]);
    assert.deepEqual([...layers(made.points, made.count)], [[20, 1024]]);
    // 32 × 32 cells lie 2 mm from the sides; the rest of the 40 × 40 are left out.
    assert.equal(made.count, 32 * 32);
    assert.equal(made.outside, 40 * 40 - 32 * 32);
    assert.deepEqual(made.pieces, [
      { id: "piece", name: "Piece", count: 1024, outside: 576 },
    ]);
    assert.equal(made.full, false);
    for (let at = 0; at < made.count; at += 1) {
      const [x, y, z] = made.points.subarray(at * 3, at * 3 + 3) as unknown as [
        number,
        number,
        number,
      ];
      // Shifted at random by at most 0.3 of the pitch side by side, a quarter of the layer in depth.
      assert.ok(x >= 2 && x <= 18 && y >= 2 && y <= 18, `${x}, ${y}`);
      assert.ok(Math.abs(z - 10) <= 0.125, `${z}`);
    }
  });

  it("are the same each time, and shifted off the straight rows of the lattice", () => {
    const one = crystalPoints(block, [piece(slab(whole, 10, 10))]);
    const other = crystalPoints(block, [piece(slab(whole, 10, 10))]);
    assert.deepEqual(one.points, other.points);
    const xs = new Set(
      Array.from({ length: one.count }, (_, at) => one.points[at * 3]),
    );
    assert.ok(xs.size > one.count / 2);
  });

  it("make a front, a back and walls of an extrusion, and nothing inside it", () => {
    const grid: Grid = { x: 5, y: 5, columns: 20, rows: 20, pitch: 0.5 };
    const made = crystalPoints(block, [piece(slab(grid, 7, 13))]);
    const found = layers(made.points, made.count);
    assert.equal(found.get(14), 400);
    assert.equal(found.get(26), 400);
    // Each layer between, its walls alone: the 76 cells round the rim of 20 × 20.
    for (let k = 15; k < 26; k += 1) {
      assert.equal(found.get(k), 76);
    }
    assert.deepEqual(
      [...found.keys()],
      [...Array(13).keys()].map((k) => k + 14),
    );
    assert.equal(made.outside, 0);
  });

  it("keep every point of a wide block, whose cells of the lattice share the slots of their hash", () => {
    // 80 × 40 cells in each layer: the front at layer 10 and the back at layer 30 of
    // cells 16 columns and 19 rows apart are 65536 cells of the lattice apart.
    const wide: Block = { ...block, width: 40 };
    const grid: Grid = { x: 0, y: 0, columns: 80, rows: 40, pitch: 0.5 };
    const made = crystalPoints(wide, [piece(slab(grid, 5, 15))]);
    assert.equal(made.count, 72 * 32 * 2);
    // Left out: the rest of the front and the back, and the walls round the rim, in each
    // of the 19 layers between, closer to the sides than the margin; a corner once for
    // each of its two sides.
    assert.equal(made.outside, 80 * 40 * 2 - 72 * 32 * 2 + (80 + 40) * 2 * 19);
  });

  it("fill a solid throughout where its fill is volume", () => {
    const grid: Grid = { x: 5, y: 5, columns: 4, rows: 4, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(slab(grid, 7, 9), { fill: "volume" }),
    ]);
    assert.deepEqual(
      [...layers(made.points, made.count)],
      [14, 15, 16, 17, 18].map((k) => [k, 16]),
    );
  });

  it("give a flat object as many planes as its layers, a gap apart round its depth", () => {
    const grid: Grid = { x: 5, y: 5, columns: 4, rows: 4, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(slab(grid, 10, 10), { layers: 3, gap: 1 }),
    ]);
    assert.deepEqual(
      [...layers(made.points, made.count)],
      [18, 20, 22].map((k) => [k, 16]),
    );
  });

  it("keep points by the tone, at random on a solid and by the dither on a picture's front", () => {
    const grid: Grid = { x: 2, y: 2, columns: 32, rows: 32, pitch: 0.5 };
    const random = crystalPoints(block, [piece(slab(grid, 10, 10, 0.25))]);
    const dither = crystalPoints(block, [
      piece(slab(grid, 10, 10, 0.25), { dither: true }),
    ]);
    for (const made of [random, dither]) {
      assert.ok(Math.abs(made.count - 256) < 40, `${made.count}`);
    }
    // The dither spreads them evenly: far fewer squares of 2 × 2 cells without a point.
    const empty = (made: { points: Float32Array; count: number }) => {
      const cells = cellsOf(made.points, made.count);
      let found = 0;
      for (let row = 4; row < 36; row += 2) {
        for (let column = 4; column < 36; column += 2) {
          if (
            ![0, 1].some((dr) =>
              [0, 1].some((dc) => cells.has(`${column + dc},${row + dr}`)),
            )
          ) {
            found += 1;
          }
        }
      }
      return found;
    };
    assert.ok(
      empty(dither) * 4 < empty(random),
      `${empty(dither)}, ${empty(random)}`,
    );
    // None at all for a tone of 0.
    assert.equal(crystalPoints(block, [piece(slab(grid, 10, 10, 0))]).count, 0);
  });

  it("dither each layer of a picture by a seed of its own, so that they keep other cells", () => {
    const grid: Grid = { x: 2, y: 2, columns: 32, rows: 32, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(slab(grid, 10, 10, 0.5), { dither: true, layers: 2, gap: 1 }),
    ]);
    const front: string[] = [];
    const back: string[] = [];
    for (let at = 0; at < made.count; at += 1) {
      const cell = `${Math.floor((made.points[at * 3] as number) / 0.5)},${Math.floor(
        (made.points[at * 3 + 1] as number) / 0.5,
      )}`;
      (made.points[at * 3 + 2] as number) < 10
        ? front.push(cell)
        : back.push(cell);
    }
    const shared = front.filter((cell) => back.includes(cell)).length;
    assert.ok(front.length > 400 && back.length > 400);
    assert.ok(shared < front.length * 0.9, `${shared} of ${front.length}`);
  });

  it("close a steep sheet by half the step towards each neighbour", () => {
    // Two cells side by side at 5 and 8 mm, as a relief that steps 6 layers.
    const grid: Grid = { x: 5, y: 5, columns: 2, rows: 1, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(
        spans(grid, [
          [5, 5],
          [8, 8],
        ]),
      ),
    ]);
    const byCell = new Map<number, number[]>();
    for (let at = 0; at < made.count; at += 1) {
      const column = Math.floor((made.points[at * 3] as number) / 0.5);
      const k = Math.round((made.points[at * 3 + 2] as number) / 0.5);
      byCell.set(
        column,
        [...(byCell.get(column) ?? []), k].sort((a, b) => a - b),
      );
    }
    assert.deepEqual(byCell.get(10), [10, 11, 12, 13]);
    assert.deepEqual(byCell.get(11), [13, 14, 15, 16]);
  });

  it("step towards the nearest sheet of a neighbour that has several, and not for a step of one layer", () => {
    const grid: Grid = { x: 5, y: 5, columns: 3, rows: 1, pitch: 0.5 };
    // The middle cell at 5 mm; the left one at 2 and at 7 mm, the right one at 5.5 mm.
    const made = crystalPoints(block, [
      piece(
        spans(grid, [
          [2, 2, 7, 7],
          [5, 5],
          [5.5, 5.5],
        ]),
      ),
    ]);
    const middle: number[] = [];
    for (let at = 0; at < made.count; at += 1) {
      if (Math.floor((made.points[at * 3] as number) / 0.5) === 11) {
        middle.push(Math.round((made.points[at * 3 + 2] as number) / 0.5));
      }
    }
    assert.deepEqual(
      middle.sort((a, b) => a - b),
      [10, 11, 12],
    );
  });

  it("let the first of two objects that overlap keep the cells, so that the glass never crowds", () => {
    const grid: Grid = { x: 5, y: 5, columns: 4, rows: 4, pitch: 0.5 };
    const made = crystalPoints(block, [
      { ...piece(slab(grid, 10, 10)), id: "top", name: "Top" },
      { ...piece(slab(grid, 10, 10)), id: "below", name: "Below" },
    ]);
    assert.equal(made.count, 16);
    assert.deepEqual(made.pieces, [
      { id: "top", name: "Top", count: 16, outside: 0 },
      { id: "below", name: "Below", count: 0, outside: 0 },
    ]);
  });

  it("leave out and count what lies off the block or closer to a face than its margin", () => {
    // Columns that start off the top left of the front, and reach in front of and behind the block.
    const off: Grid = { x: -1, y: -1, columns: 2, rows: 2, pitch: 0.5 };
    const beyond: Grid = { x: 19.5, y: 19.5, columns: 2, rows: 2, pitch: 0.5 };
    const inside: Grid = { x: 9, y: 9, columns: 1, rows: 1, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(slab(off, 10, 10)),
      piece(slab(beyond, 10, 10)),
      piece(slab(inside, -1, -1)),
      piece(slab(inside, 30, 30)),
      piece(slab(inside, 1, 1)),
      piece(slab(inside, 19, 19)),
      piece(slab(inside, 10, 10)),
    ]);
    assert.equal(made.count, 1);
    assert.equal(made.outside, 4 + 4 + 1 + 1 + 1 + 1);
    assert.deepEqual(
      made.pieces.map((each) => each.outside),
      [4, 4, 1, 1, 1, 1, 0],
    );
  });

  it("never come closer to a side than the margin, shifted or of a cloud, where the margin lies within a cell", () => {
    const odd: Block = { ...block, margin: 2.24 };
    const cloud = new Float32Array(3 * 40 * 40);
    for (let cell = 0; cell < 40 * 40; cell += 1) {
      // A point of a cloud at the edge of each cell, towards the nearer side.
      const column = cell % 40;
      const row = Math.floor(cell / 40);
      cloud.set(
        [
          (column + (column < 20 ? 0.01 : 0.99)) * 0.5,
          (row + (row < 20 ? 0.01 : 0.99)) * 0.5,
          5,
        ],
        cell * 3,
      );
    }
    for (const made of [
      crystalPoints(odd, [piece(slab(whole, 10, 10), { fill: "volume" })]),
      crystalPoints(odd, [piece(slab(whole, 0, 0), { cloud })]),
      crystalPoints({ ...odd, shape: "heart" }, [piece(slab(whole, 10, 10))]),
    ]) {
      assert.ok(made.count > 0);
      for (let at = 0; at < made.count; at += 1) {
        const x = made.points[at * 3] as number;
        const y = made.points[at * 3 + 1] as number;
        assert.ok(Math.min(x, y, 20 - x, 20 - y) >= 2.24, `${x}, ${y}`);
      }
    }
  });

  it("keep the points of a heart inside its outline, its margin in from it", () => {
    const heart: Block = { ...block, shape: "heart" };
    const made = crystalPoints(heart, [piece(slab(whole, 10, 10))]);
    const cuboid = crystalPoints(block, [piece(slab(whole, 10, 10))]);
    assert.ok(made.count > 300 && made.count < cuboid.count);
    assert.equal(made.count + made.outside, 1600);
    const inside = distanceInside(whole, filled(whole, [heartOutline(20, 20)]));
    for (const cell of cellsOf(made.points, made.count)) {
      const [column, row] = cell.split(",").map(Number) as [number, number];
      assert.ok(
        (inside[row * 40 + column] as number) * 0.5 >= 2,
        `${column}, ${row}`,
      );
    }
    // The corners of the block, beside the lobes and the tip, keep no points.
    for (const corner of ["4,4", "35,4", "4,35", "35,35"]) {
      assert.ok(!cellsOf(made.points, made.count).has(corner), corner);
      assert.ok(cellsOf(cuboid.points, cuboid.count).has(corner), corner);
    }
  });

  it("come deepest first, as the laser makes them through the front", () => {
    const grid: Grid = { x: 5, y: 5, columns: 6, rows: 6, pitch: 0.5 };
    const made = crystalPoints(block, [
      piece(slab(grid, 4, 4)),
      piece(slab(grid, 6, 14), { fill: "volume" }),
    ]);
    for (let at = 1; at < made.count; at += 1) {
      const before = Math.round((made.points[at * 3 - 1] as number) / 0.5);
      const now = Math.round((made.points[at * 3 + 2] as number) / 0.5);
      assert.ok(before >= now, `${before} before ${now}`);
    }
    assert.ok((made.points[2] as number) > 13.5);
    assert.ok((made.points[made.count * 3 - 1] as number) < 4.5);
  });

  it("take the points of a cloud as they are, one in each cell of the lattice", () => {
    const cloud = new Float32Array([
      // Two in the same cell of the lattice: the second is left out.
      5.1, 5.1, 10, 5.2, 5.2, 10.1,
      // One closer to the front than the margin, one closer to the back, and four off the sides.
      8,
      8, 1, 8, 8, 19, -1, 8, 10, 8, -1, 10, 21, 8, 10, 8, 21, 10,
      // One beside a side, within the margin.
      1, 8, 10, 7.25, 6.5, 12.75,
    ]);
    const made = crystalPoints(block, [
      piece(
        slab(
          { x: 0, y: 0, columns: 1, rows: 1, pitch: 0.5 },
          Number.NaN,
          Number.NaN,
        ),
        {
          cloud,
        },
      ),
    ]);
    assert.equal(made.count, 2);
    assert.equal(made.outside, 7);
    const kept = Array.from(made.points.subarray(0, 6));
    // The deepest first: each point exactly where the cloud has it.
    assert.deepEqual(
      kept,
      Array.from(new Float32Array([7.25, 6.5, 12.75, 5.1, 5.1, 10])),
    );
  });

  it("keep the share of a cloud's points that its density says", () => {
    const cloud = new Float32Array(3 * 1000);
    for (let at = 0; at < 1000; at += 1) {
      cloud.set(
        [
          3 + (at % 25) * 0.5,
          3 + (Math.floor(at / 25) % 20) * 0.5,
          8 + Math.floor(at / 500) * 2,
        ],
        at * 3,
      );
    }
    const none = { x: 0, y: 0, columns: 1, rows: 1, pitch: 0.5 };
    const empty = slab(none, Number.NaN, Number.NaN);
    const all = crystalPoints(block, [piece(empty, { cloud })]);
    const half = crystalPoints(block, [piece(empty, { cloud, density: 0.5 })]);
    assert.equal(all.count, 1000);
    assert.ok(Math.abs(half.count - 500) < 60, `${half.count}`);
  });

  it("stop at the most points and say that more would have come", () => {
    const made = crystalPoints(block, [piece(slab(whole, 10, 10))], 100);
    assert.equal(made.count, 100);
    assert.equal(made.full, true);
    assert.equal(made.points.length, 300);
    assert.equal(made.pieces[0]?.count, 100);
    const cloud = new Float32Array([5, 5, 10, 6, 6, 10, 7, 7, 10]);
    const none = slab(
      { x: 0, y: 0, columns: 1, rows: 1, pitch: 0.5 },
      Number.NaN,
      Number.NaN,
    );
    const clouded = crystalPoints(
      block,
      [piece(none, { cloud }), piece(slab(whole, 10, 10))],
      2,
    );
    assert.equal(clouded.count, 2);
    assert.equal(clouded.full, true);
    assert.deepEqual(
      clouded.pieces.map((each) => each.count),
      [2, 0],
    );
    assert.equal(MOST_POINTS, 6_000_000);
  });

  it("take as many points as a large solid fills, and a large cloud too", () => {
    const large: Block = {
      width: 30,
      height: 30,
      depth: 30,
      margin: 0.5,
      pitch: 0.5,
      layer: 0.5,
    };
    const grid: Grid = { x: 0, y: 0, columns: 60, rows: 60, pitch: 0.5 };
    const solid = crystalPoints(large, [
      piece(slab(grid, 0, 30), { fill: "volume" }),
    ]);
    // 58 × 58 cells inside the margin, each in the 57 layers 1 to 57 and in two of 0.5 mm of jitter.
    assert.ok(solid.count > 58 * 58 * 57, `${solid.count}`);
    const cloud = new Float32Array(3 * 58 * 58 * 21);
    let at = 0;
    for (let k = 4; k < 25; k += 1) {
      for (let row = 1; row < 59; row += 1) {
        for (let column = 1; column < 59; column += 1) {
          cloud.set([(column + 0.5) * 0.5, (row + 0.5) * 0.5, k * 0.5], at);
          at += 3;
        }
      }
    }
    const none = slab(
      { x: 0, y: 0, columns: 1, rows: 1, pitch: 0.5 },
      Number.NaN,
      Number.NaN,
    );
    const clouded = crystalPoints(large, [piece(none, { cloud })]);
    assert.equal(clouded.count, 58 * 58 * 21);
    assert.equal(clouded.outside, 0);
  });
});
