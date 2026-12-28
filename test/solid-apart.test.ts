import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as fc from "fast-check";
import type { Vector } from "../src/shared/document/assembly.ts";
import type { WorldBox } from "../src/shared/solid/aim.ts";
import { APART_REACH, apartMoves } from "../src/shared/solid/apart.ts";
import { cpuClock } from "./cpu-time.ts";
import { apartMovesBefore } from "./solid-apart-reference.ts";

/** A box from its two corners. */
function box(min: Vector, max: Vector): WorldBox {
  return { min, max };
}

/** The direction of a move, as one of the six ways, and how far it goes. */
function way(move: Vector | undefined): string {
  assert.ok(move);
  const axis = move.findIndex((value) => value !== 0);
  assert.equal(move.filter((value) => value !== 0).length, 1);
  return `${(move[axis] as number) > 0 ? "+" : "-"}${"xyz"[axis]}`;
}

function far(move: Vector | undefined): number {
  assert.ok(move);
  return Math.hypot(...move);
}

/**
 * A box of 3 mm plywood, 100 × 60 × 50 mm: its bottom, its walls standing on it with
 * their corners joined flush, and a lid on them.
 */
const BOX = new Map<string, WorldBox>([
  ["bottom", box([0, 0, 0], [100, 60, 3])],
  ["front", box([0, 0, 3], [100, 3, 47])],
  ["back", box([0, 57, 3], [100, 60, 47])],
  ["left", box([0, 0, 3], [3, 60, 47])],
  ["right", box([97, 0, 3], [100, 60, 47])],
  ["lid", box([0, 0, 47], [100, 60, 50])],
]);

describe("the model taken apart", () => {
  it("is nothing without parts", () => {
    assert.equal(apartMoves(new Map()).size, 0);
  });

  it("takes each part of a box off the way it comes off, all at once, as far as they go", () => {
    const moves = apartMoves(BOX);
    assert.deepEqual(
      Object.fromEntries([...moves].map(([id, move]) => [id, way(move)])),
      {
        bottom: "-z",
        front: "-y",
        back: "+y",
        left: "-x",
        right: "+x",
        lid: "+z",
      },
    );
    // Half the longest side, 100 mm, by the reach.
    for (const move of moves.values()) {
      assert.equal(far(move), 50 * APART_REACH);
    }
  });

  it("takes a divider out of its box after the walls round it, up and less far", () => {
    const divided = new Map(BOX);
    // Its tabs reach into the front and the back, and it stands on the bottom.
    divided.set("divider", box([48, 1, 3], [51, 59, 44]));
    const moves = apartMoves(divided);
    assert.equal(way(moves.get("divider")), "+z");
    assert.ok(far(moves.get("divider")) < far(moves.get("lid")));
    assert.equal(far(moves.get("divider")), (50 * APART_REACH) / 2);
    assert.equal(far(moves.get("front")), 50 * APART_REACH);
  });

  it("moves every part of a plane, the body in the middle and the wing through its slot too", () => {
    const plane = new Map<string, WorldBox>([
      // The body stands upright along x, the wing lies across it through a slot, and
      // the tail plane through the body at its end.
      ["body", box([0, -1.5, 0], [300, 1.5, 60])],
      ["wing", box([90, -200, 20], [150, 200, 23])],
      ["tail", box([260, -50, 30], [290, 50, 33])],
    ]);
    const moves = apartMoves(plane);
    assert.equal(moves.size, 3);
    for (const move of moves.values()) {
      assert.ok(far(move) > 0);
    }
    // The body goes up out of the slots, the wing and the tail sideways out of it.
    assert.equal(way(moves.get("body")), "+z");
    assert.match(way(moves.get("wing")), /^[+-]y$/);
    assert.match(way(moves.get("tail")), /^[+-]y$/);
  });

  it("takes two boxes side by side apart each round its own middle", () => {
    const two = new Map(BOX);
    for (const [id, each] of BOX) {
      two.set(`${id} 2`, {
        min: [each.min[0] + 120, each.min[1], each.min[2]],
        max: [each.max[0] + 120, each.max[1], each.max[2]],
      });
    }
    const moves = apartMoves(two);
    assert.equal(way(moves.get("right")), "+x");
    assert.equal(way(moves.get("left 2")), "-x");
    assert.equal(far(moves.get("right")), 50 * APART_REACH);
  });

  it("takes two layers glued on each other off to their own sides", () => {
    const moves = apartMoves(
      new Map<string, WorldBox>([
        ["lower", box([0, 0, 0], [40, 40, 3])],
        ["upper", box([0, 0, 3], [40, 40, 6])],
      ]),
    );
    assert.equal(way(moves.get("lower")), "-z");
    assert.equal(way(moves.get("upper")), "+z");
  });

  it("gives the very moves of every part against all the others, in their order", async () => {
    // Boxes on a coarse grid of places, so that many touch, reach into each other or lie
    // a hair apart, about the NEAR and TOUCH of apart.ts.
    const place = fc.oneof(
      fc.integer({ min: -4, max: 12 }).map((at) => at * 5),
      fc.integer({ min: -40, max: 120 }).map((at) => at / 2),
      fc.constantFrom(0.1, 0.09, 0.11, 0.01, 0.0099, 0.0101, -0.1),
    );
    const size = fc.oneof(
      fc.integer({ min: 0, max: 6 }).map((at) => at * 5),
      fc.double({ min: 0.5, max: 70, noNaN: true }),
    );
    const boxes = fc.array(fc.tuple(place, place, place, size, size, size), {
      maxLength: 60,
      size: "max",
    });
    await fc.assert(
      fc.property(boxes, (list) => {
        const map = new Map<string, WorldBox>(
          list.map(([x, y, z, w, h, d], at) => [
            `part ${at}`,
            box([x, y, z], [x + w, y + h, z + d]),
          ]),
        );
        assert.deepEqual([...apartMoves(map)], [...apartMovesBefore(map)]);
      }),
      { numRuns: 300 },
    );
  });

  it("gives the same moves for pieces of a puzzle that touch, a stack and boxes at no place", () => {
    const cases: Map<string, WorldBox>[] = [];
    for (const gap of [0, 0.05, 0.1, 0.2, 2]) {
      const puzzle = new Map<string, WorldBox>();
      for (let at = 0; at < 400; at += 1) {
        const [x, y] = [(at % 20) * (5 + gap), Math.floor(at / 20) * (5 + gap)];
        puzzle.set(`piece ${at}`, box([x, y, 0], [x + 5, y + 5, 3]));
      }
      cases.push(puzzle);
    }
    const stack = new Map<string, WorldBox>();
    for (let at = 0; at < 200; at += 1) {
      stack.set(`layer ${at}`, box([at % 3, 0, at * 3], [50, 40, at * 3 + 3]));
    }
    cases.push(stack);
    // A comb, its teeth on its back: the cells beside the last tooth stay empty. A rail
    // with blocks far apart along it: a way along it crosses more cells than the grid has.
    const comb = new Map<string, WorldBox>([
      ["back", box([0, 0, 0], [100, 5, 3])],
    ]);
    const rail = new Map<string, WorldBox>([
      ["rail", box([0, 0, 0], [2000, 5, 3])],
    ]);
    for (let at = 0; at < 20; at += 1) {
      comb.set(`tooth ${at}`, box([at * 5, 0, 3], [at * 5 + 1, 5, 20]));
      rail.set(`block ${at}`, box([at * 100, 0, 3], [at * 100 + 5, 5, 8]));
    }
    cases.push(comb, rail);
    // Boxes at no place, too large for the cells, far beyond them: each looked at.
    const odd = new Map<string, WorldBox>(BOX);
    for (let at = 0; at < 20; at += 1) {
      odd.set(`wheel ${at}`, box([at * 7, 70, 0], [at * 7 + 6, 76, 3]));
    }
    odd.set("nowhere", box([Number.NaN, 0, 0], [Number.NaN, 5, 3]));
    odd.set("endless", box([0, 0, 0], [Number.POSITIVE_INFINITY, 5, 3]));
    odd.set("base", box([-500, -500, -3], [500, 500, 0]));
    odd.set("far", box([9e6, 0, 0], [9e6 + 5, 5, 3]));
    cases.push(odd);
    // Only boxes at no place: no cell of the grid takes any.
    cases.push(
      new Map(
        Array.from({ length: 20 }, (_, at): [string, WorldBox] => [
          `lost ${at}`,
          box([Number.NaN, at, 0], [Number.NaN, at + 5, 3]),
        ]),
      ),
    );
    for (const boxes of cases) {
      assert.deepEqual([...apartMoves(boxes)], [...apartMovesBefore(boxes)]);
    }
  });

  it("takes a puzzle of 10,000 pieces that touch apart in a moment, as the 3D view does", () => {
    // Each piece against all the others took 16 s, a design of 10,000 parts flat on its
    // plates 1.3 s, on the page each time that the model changed.
    const puzzle = new Map<string, WorldBox>();
    for (let at = 0; at < 10_000; at += 1) {
      const [x, y] = [(at % 100) * 5, Math.floor(at / 100) * 5];
      puzzle.set(`piece ${at}`, box([x, y, 0], [x + 5, y + 5, 3]));
    }
    const spent = cpuClock();
    const moves = apartMoves(puzzle);
    const took = spent();
    assert.equal(moves.size, 10_000);
    assert.ok(took < 2000, `${Math.round(took)} ms`);
  });
});
