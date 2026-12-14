import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Vector } from "../src/shared/document/assembly.ts";
import type { WorldBox } from "../src/shared/solid/aim.ts";
import { APART_REACH, apartMoves } from "../src/shared/solid/apart.ts";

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
});
