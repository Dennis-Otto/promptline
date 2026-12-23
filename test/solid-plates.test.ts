import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { frameOf, type Vector } from "../src/shared/document/assembly.ts";
import {
  freeDistance,
  inPlate,
  partBox,
  pegClear,
  pegsOf,
  plateDistance,
  plateHit,
  platePieces,
  SIGHT_START,
  WAY_INSET,
} from "../src/shared/solid/plates.ts";
import { flat, plate, square, standing } from "./plates-fakes.ts";

/** A board of 10 × 10 mm on the floor with a hole of 2 × 2 mm in its middle. */
const BOARD = plate("board", flat([0, 0, 0], 10), 10, 10, [square(2, 2, 4, 4)]);

/** A wheel of 20 × 20 mm standing at y 0 to 3, with a hole of 4 × 4 mm in its middle. */
const WHEEL = plate("wheel", standing([0, 0, 0], 20), 20, 20, [
  square(4, 4, 8, 8),
]);

/** An axle of 2 × 30 mm lying flat through the hole of the wheel, from y -10 to 20. */
const AXLE = plate("axle", flat([9, -10, 9], 30), 2, 30);

const DOWN: Vector = [0, 0, -1];
const UP: Vector = [0, 0, 1];
const RIGHT: Vector = [1, 0, 0];

describe("the parts of the model as the plates that they are", () => {
  it("takes the box of a part once for a thickness, and anew for another", () => {
    const box = partBox(BOARD, 3);
    assert.deepEqual(box, { min: [0, 0, 0], max: [10, 10, 3] });
    assert.equal(partBox(BOARD, 3), box);
    assert.deepEqual(partBox(BOARD, 6), { min: [0, 0, -3], max: [10, 10, 3] });
    assert.deepEqual(partBox(BOARD, 3), box);
  });

  it("finds a point in its material, not in a hole, on a face or beside it, also where it moved", () => {
    assert.equal(inPlate(BOARD, 3, [2, 2, 1.5]), true);
    assert.equal(inPlate(BOARD, 3, [5, 5, 1.5]), false);
    assert.equal(inPlate(BOARD, 3, [2, 2, 0]), false);
    assert.equal(inPlate(BOARD, 3, [2, 2, 3]), false);
    assert.equal(inPlate(BOARD, 3, [20, 2, 1.5]), false);
    assert.equal(inPlate(BOARD, 3, [12, 2, 1.5], [10, 0, 0]), true);
  });

  it("finds the same in a wall that faces to the side, its material behind its face", () => {
    // From x 7 to 10, y 0 to 20 and z 0 to 20, with a hole of 4 × 4 mm in its middle.
    const wall = plate(
      "wall",
      frameOf({ at: [10, 0, 20], facing: "right", turn: 0 }),
      20,
      20,
      [square(4, 4, 8, 8)],
    );
    for (const [point, inside] of [
      [[8.5, 2, 5], true],
      [[7.1, 19, 5], true],
      [[8.5, 10, 10], false],
      [[6.5, 2, 5], false],
      [[10.5, 2, 5], false],
      [[8.5, 21, 5], false],
    ] as const) {
      assert.equal(inPlate(wall, 3, point), inside, point.join());
    }
    const left: Vector = [-1, 0, 0];
    const still: Vector = [0, 0, 0];
    const way = plateDistance(wall, 3, still, [30, 2, 5], left, 0.5);
    assert.ok(way >= 20 && way < 21, `${way}`);
    const through = plateDistance(wall, 3, still, [30, 10, 10], left, 0.5);
    assert.equal(through, Infinity);
  });

  it("finds how far a line runs to its material, past its holes, beyond a length and short of another", () => {
    const above = plateDistance(BOARD, 3, [0, 0, 0], [2, 2, 10], DOWN, 0.5);
    assert.ok(above >= 7 && above < 8, `${above}`);
    assert.equal(plateHit(BOARD, 3, [0, 0, 0], [2, 2, 10], DOWN, 0.5), true);
    // Through its hole, beside it, or not as far as it.
    for (const [from, toward, beyond, upTo] of [
      [[5, 5, 10], DOWN, 0.5, Infinity],
      [[50, 50, 10], DOWN, 0.5, Infinity],
      [[2, 2, 4], DOWN, 10, Infinity],
      [[2, 2, 10], DOWN, 0.5, 5],
    ] as const) {
      assert.equal(
        plateDistance(BOARD, 3, [0, 0, 0], from, toward, beyond, upTo),
        Infinity,
      );
    }
    assert.equal(plateHit(BOARD, 3, [0, 0, 0], [5, 5, 10], DOWN, 0.5), false);
    // Along the plate within it, and not where the line runs along its face.
    const along = plateDistance(BOARD, 3, [0, 0, 0], [-5, 2, 1.5], RIGHT, 0.5);
    assert.ok(along >= 5 && along < 6, `${along}`);
    assert.equal(
      plateDistance(BOARD, 3, [0, 0, 0], [-5, 2, 0.005], RIGHT, 0.5),
      Infinity,
    );
    // Moved with it.
    const moved = plateDistance(BOARD, 3, [0, 0, 4], [2, 2, 10], DOWN, 0.5);
    assert.ok(moved >= 3 && moved < 4, `${moved}`);
  });

  it("counts only the material a length deep, where it asks for it", () => {
    // A line 0.2 mm inside the edge of the board meets it, but not 0.3 mm deep.
    const edge: Vector = [-5, 0.2, 1.5];
    assert.ok(plateDistance(BOARD, 3, [0, 0, 0], edge, RIGHT, 0.5) < Infinity);
    assert.equal(
      plateDistance(BOARD, 3, [0, 0, 0], edge, RIGHT, 0.5, Infinity, 0.3),
      Infinity,
    );
    // Nor 0.2 mm under its face.
    assert.equal(
      plateDistance(
        BOARD,
        3,
        [0, 0, 0],
        [-5, 2, 2.8],
        RIGHT,
        0.5,
        Infinity,
        0.3,
      ),
      Infinity,
    );
    const deep = plateDistance(
      BOARD,
      3,
      [0, 0, 0],
      [2, 2, 10],
      DOWN,
      0.5,
      Infinity,
      0.3,
    );
    assert.ok(deep >= 7.3 && deep < 8.3, `${deep}`);
  });

  it("takes the pieces of both faces where the material is, of its edge facing out, fewer by a share", () => {
    const pieces = platePieces(BOARD, 3);
    const faces = pieces.filter((piece) => piece.normal[2] !== 0);
    const edges = pieces.filter((piece) => piece.normal[2] === 0);
    // The grid of 5 × 5 misses the hole in the middle, on both faces.
    assert.equal(faces.length, 48);
    assert.ok(
      faces.some((piece) => piece.normal[2] === 1 && piece.at[2] === 3),
    );
    assert.ok(
      faces.some((piece) => piece.normal[2] === -1 && piece.at[2] === 0),
    );
    assert.equal(edges.length, 32);
    // Each piece of the edge faces out of the board, halfway through it.
    for (const piece of edges) {
      assert.equal(piece.at[2], 1.5);
      const out =
        (piece.at[0] - 5) * piece.normal[0] +
        (piece.at[1] - 5) * piece.normal[1];
      assert.ok(out > 0);
    }
    // Each lies on the edge, and together they are as large as it: 40 mm by 3.
    for (const { at } of edges) {
      const [x, y] = at;
      assert.ok(x >= 0 && x <= 10 && y >= 0 && y <= 10, at.join());
      assert.ok(
        [x, y].some((value) => value === 0 || value === 10),
        at.join(),
      );
    }
    assert.equal(new Set(edges.map(({ at }) => at.join())).size, edges.length);
    assert.equal(
      Math.round(edges.reduce((sum, { area }) => sum + area, 0)),
      120,
    );
    const moved = platePieces(BOARD, 3, [0, 0, 10]);
    assert.equal(moved[0]?.at[2], (pieces[0]?.at[2] as number) + 10);
    assert.ok(platePieces(BOARD, 3, [0, 0, 0], 0.25).length < pieces.length);
  });

  it("takes the pieces of a thin ring finer, of an outline either way round, past a point given twice", () => {
    const ring = plate("ring", flat([0, 0, 0], 10), 10, 10, [
      square(9, 9, 0.5, 0.5),
    ]);
    assert.ok(platePieces(ring, 3).some((piece) => piece.normal[2] === 1));
    const back = plate(
      "back",
      flat([0, 0, 0], 10),
      10,
      10,
      [],
      [
        [0, 0],
        [0, 10],
        [10, 10],
        [10, 10],
        [10, 0],
      ],
    );
    const edges = platePieces(back, 3).filter((piece) => piece.normal[2] === 0);
    assert.ok(edges.length > 0);
    for (const piece of edges) {
      const out =
        (piece.at[0] - 5) * piece.normal[0] +
        (piece.at[1] - 5) * piece.normal[1];
      assert.ok(out > 0);
    }
  });

  it("finds a part through a hole of another whose plate faces along an axis, each pair once", () => {
    // Two holes of the wheel hold the axle: one peg.
    const twice = plate("twice", standing([0, 0, 0], 20), 20, 20, [
      square(4, 4, 8, 8),
      square(2, 2, 9, 12),
    ]);
    assert.deepEqual(pegsOf([WHEEL, AXLE], 3), [
      { one: "wheel", other: "axle", axis: 1 },
    ]);
    assert.deepEqual(pegsOf([twice, AXLE], 3), [
      { one: "twice", other: "axle", axis: 1 },
    ]);
    // A hole that holds nothing, one too thin to look into, or a plate at a slant.
    const empty = plate("empty", standing([40, 0, 0], 20), 20, 20, [
      square(4, 4, 8, 8),
    ]);
    const line = plate("line", standing([0, 0, 0], 20), 20, 20, [
      [
        [8, 8],
        [12, 8],
        [10, 8],
      ],
    ]);
    const slant = plate(
      "slant",
      {
        origin: [0, 0, 20],
        x: [1, 0, 0],
        down: [0, 0.6, -0.8],
        normal: [0, -0.8, -0.6],
      },
      20,
      20,
      [square(4, 4, 8, 8)],
    );
    assert.deepEqual(pegsOf([empty, line, slant, AXLE], 3), []);
  });

  it("finds how far a part goes along a peg before it comes off, the wheel past the end of the axle, the axle out of the hole", () => {
    const peg = { one: "wheel", other: "axle", axis: 1 as const };
    const parts = new Map([
      ["wheel", WHEEL],
      ["axle", AXLE],
    ]);
    // From halfway through the wheel at y 1.5 to the ends of the axle at 20 and -10.
    const out = pegClear(peg, parts, 3, "wheel", 1);
    assert.ok(out >= 19.5 && out <= 20, `${out}`);
    const back = pegClear(peg, parts, 3, "wheel", -1);
    assert.ok(back >= 12.5 && back <= 13, `${back}`);
    // The axle goes the other way round.
    assert.equal(pegClear(peg, parts, 3, "axle", 1), back);
    // Nothing passes through a hole that holds nothing.
    const free = plate("free", standing([40, 0, 0], 20), 20, 20, [
      square(4, 4, 8, 8),
    ]);
    assert.equal(
      pegClear(
        { one: "free", other: "axle", axis: 1 },
        new Map([
          ["free", free],
          ["axle", AXLE],
        ]),
        3,
        "free",
        1,
      ),
      0,
    );
  });

  it("finds how far a part goes before its material meets that of another, past a touch, a press fit and what lies beside it", () => {
    const low = plate("low", flat([0, 0, 0], 10), 10, 10);
    const high = plate("high", flat([0, 0, 10], 10), 10, 10);
    const still: Vector = [0, 0, 0];
    const up = freeDistance(low, [{ part: high, move: still }], 3, UP);
    // From 0.3 mm under its top face at 2.7 to 0.3 mm into the other at 10.3.
    assert.ok(up >= 7.6 - 1 && up <= 7.6 + 1, `${up}`);
    assert.equal(
      freeDistance(low, [{ part: high, move: still }], 3, DOWN),
      Infinity,
    );
    assert.equal(
      freeDistance(low, [{ part: high, move: still }], 3, DOWN, 50),
      50,
    );
    // Moved up by 10 mm, the other lies 10 mm farther.
    const farther = freeDistance(
      low,
      [{ part: high, move: [0, 0, 10] }],
      3,
      UP,
    );
    assert.ok(Math.abs(farther - up - 10) < 1.5, `${farther}`);
    // Beside the way, it lies in none.
    const beside = plate("beside", flat([20, 0, 10], 10), 10, 10);
    assert.equal(
      freeDistance(low, [{ part: beside, move: still }], 3, UP),
      Infinity,
    );
    // Pressed into it by half a mm, it still meets it with the rest of its material.
    const pressed = plate("pressed", flat([0, 0, 2.5], 10), 10, 10);
    assert.ok(freeDistance(low, [{ part: pressed, move: still }], 3, UP) < 3);
    // Lying on it, side by side, it slides along it.
    const side = plate("side", flat([10 - WAY_INSET / 2, 0, 0], 10), 10, 10);
    assert.equal(
      freeDistance(low, [{ part: side, move: still }], 3, [0, 1, 0]),
      Infinity,
    );
    // A thinner material takes its points anew.
    assert.ok(
      freeDistance(low, [{ part: high, move: still }], 2, UP) < Infinity,
    );
  });

  it("doesn't look at a part beyond the length that it looks up to", () => {
    const still: Vector = [0, 0, 0];
    const low = plate("low", flat([0, 0, 0], 10), 10, 10);
    let asked = 0;
    const high = new Proxy(plate("high", flat([0, 0, 50], 10), 10, 10), {
      get(target, key) {
        asked += key === "frame" ? 1 : 0;
        return Reflect.get(target, key);
      },
    });
    const free = (upTo: number, move = still) =>
      freeDistance(low, [{ part: high, move }], 3, UP, upTo);
    // Its box, worked out the first time.
    partBox(high, 3);
    asked = 0;
    assert.equal(free(40), 40);
    assert.equal(asked, 0);
    // Within the length it meets it, as also where it moved nearer, and downward as upward.
    const way = free(60);
    assert.ok(way > 46 && way < 49, `${way}`);
    assert.ok(asked > 0);
    assert.ok(Math.abs(free(40, [0, 0, -20]) - (way - 20)) < 1);
    asked = 0;
    assert.equal(
      freeDistance(low, [{ part: high, move: [0, 0, -100] }], 3, DOWN, 40),
      40,
    );
    assert.equal(asked, 0);
  });

  it("meets what passes through a hole of the part with the edge of the hole", () => {
    // A pin standing in the hole of the board: the board meets it within the hole's width.
    const pin = plate("pin", standing([4.5, 4.5, -5], 15), 1, 15);
    const way = freeDistance(BOARD, [{ part: pin, move: [0, 0, 0] }], 3, RIGHT);
    assert.ok(way >= SIGHT_START && way < 2, `${way}`);
  });
});
