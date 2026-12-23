import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Vector } from "../src/shared/document/assembly.ts";
import type { WorldBox } from "../src/shared/solid/aim.ts";
import {
  apartMoves,
  firstWays,
  type InWayToo,
  type Peg,
} from "../src/shared/solid/apart.ts";

/** A box from its two corners. */
function box(min: Vector, max: Vector): WorldBox {
  return { min, max };
}

/** Some boxes by their ids. */
function boxes(each: Record<string, WorldBox>): Map<string, WorldBox> {
  return new Map(Object.entries(each));
}

/** A wheel of 20 mm standing across y on an axle that ends at its outer face. */
const WHEEL = box([0, 0, 0], [20, 3, 20]);
const AXLE = box([9, -10, 9], [11, 3, 11]);
const ON_AXLE: Peg[] = [{ one: "wheel", other: "axle", axis: 1 }];

describe("the way each new part of a step comes off first", () => {
  it("takes a wheel off the end of its axle, not off its face", () => {
    const ways = firstWays(
      ["wheel"],
      boxes({ wheel: WHEEL, axle: AXLE }),
      ON_AXLE,
    );
    assert.deepEqual(ways.get("wheel"), [0, 1, 0]);
  });

  it("takes a part that holes hold along two axes along the one that most of them share, the first where as many do", () => {
    const parts = boxes({
      part: box([0, 0, 0], [10, 10, 10]),
      a: box([20, 0, 0], [30, 10, 10]),
      b: box([0, 20, 0], [10, 30, 10]),
      c: box([0, -20, 0], [10, -10, 10]),
    });
    const two: Peg[] = [
      { one: "part", other: "a", axis: 0 },
      { one: "part", other: "b", axis: 1 },
      { one: "c", other: "part", axis: 1 },
    ];
    assert.equal(firstWays(["part"], parts, two).get("part")?.[0], 0);
    assert.notEqual(firstWays(["part"], parts, two).get("part")?.[1], 0);
    const tie = two.slice(0, 2);
    assert.notEqual(firstWays(["part"], parts, tie).get("part")?.[0], 0);
  });

  it("takes a wheel past a part in its way, the way that its axle lets it, where none lets it go", () => {
    const parts = boxes({
      wheel: WHEEL,
      axle: AXLE,
      fender: box([0, 5, 0], [20, 8, 20]),
      brace: box([0, -5, 0], [20, -2, 20]),
    });
    assert.deepEqual(
      firstWays(["wheel"], parts, ON_AXLE).get("wheel"),
      [0, 1, 0],
    );
    // Where the brace has an opening for the wheel, along the axle as it lets it, as
    // the caller finds in their shapes: the fender beyond it, the axle never.
    const open: InWayToo = (_, other, way) =>
      other === "fender" && way[1] === 1;
    assert.deepEqual(
      firstWays(["wheel"], parts, ON_AXLE, open).get("wheel"),
      [0, -1, 0],
    );
  });

  it("takes a wheel past parts that close it in, the way that its axle lets it, by their material as well", () => {
    const parts = boxes({
      wheel: WHEEL,
      axle: AXLE,
      fender: box([0, 5, 0], [20, 8, 20]),
      brace: box([0, -5, 0], [20, -2, 20]),
    });
    // The fender and the brace in the way, the axle in it beyond its inner face.
    const shut: InWayToo = (_, other, way) =>
      other === "fender" ? way[1] === 1 : way[1] === -1;
    assert.deepEqual(
      firstWays(["wheel"], parts, ON_AXLE, shut).get("wheel"),
      [0, 1, 0],
    );
  });

  it("takes a wheel off all the same where its axle holds it on both sides, as a rivet does, and others close it in", () => {
    const parts = boxes({
      wheel: WHEEL,
      rivet: AXLE,
      fender: box([0, 5, 0], [20, 8, 20]),
    });
    const pegs: Peg[] = [{ one: "wheel", other: "rivet", axis: 1 }];
    // The heads of the rivet lie in its way along it and its shaft every other way,
    // the fender on one side too: off the other face, past the rivet alone.
    assert.deepEqual(
      firstWays(["wheel"], parts, pegs, (_, other, way) =>
        other === "fender" ? way[1] === 1 : true,
      ).get("wheel"),
      [0, -1, 0],
    );
    // A brace on the other side as well: through as few parts as any way takes.
    const shut = boxes({
      ...Object.fromEntries(parts),
      brace: box([0, -5, 0], [20, -2, 20]),
    });
    const way = firstWays(["wheel"], shut, pegs, () => true).get("wheel");
    assert.equal(way?.[1], 0);
    assert.equal(way?.filter((each) => each !== 0).length, 1);
  });

  it("takes a disc off the face of the part that it lies on, past those that it reaches into a little or touches at an edge", () => {
    const parts = boxes({
      disc: box([0, 0, 0], [10, 3, 10]),
      block: box([0, 3, 0], [10, 13, 10]),
      corner: box([9.5, 2.5, 0], [20, 13, 10]),
      edge: box([10, -5, 10], [20, 5, 20]),
    });
    assert.deepEqual(firstWays(["disc"], parts).get("disc"), [0, -1, 0]);
  });

  it("counts the material of a part in its way within its own box, where the caller knows it, as an axle in the slot of a clip", () => {
    const parts = boxes({
      clip: box([0, 0, 0], [10, 3, 10]),
      axle: box([4, -10, 4], [6, 20, 6]),
    });
    // The slot opens to the right: the axle's material lies every other way.
    const slot: InWayToo = (_, other, way) => other === "axle" && way[0] !== 1;
    assert.deepEqual(
      firstWays(["clip"], parts, [], slot).get("clip"),
      [1, 0, 0],
    );
  });

  it("takes a part that the parts round it close in out through the fewest of them", () => {
    const walls = {
      card: box([40, 20, 10], [60, 40, 13]),
      bottom: box([0, 0, 0], [100, 60, 3]),
      under: box([0, 0, -6], [100, 60, -3]),
      lid: box([0, 0, 43], [100, 60, 46]),
      cover: box([0, 0, 49], [100, 60, 52]),
      front: box([0, 0, 3], [100, 3, 43]),
      guard: box([0, -6, 3], [100, -3, 43]),
      back: box([0, 57, 3], [100, 60, 43]),
      rail: box([0, 63, 3], [100, 66, 43]),
      right: box([97, 3, 3], [100, 57, 43]),
      plate: box([103, 3, 3], [106, 57, 43]),
      left: box([0, 3, 3], [3, 57, 43]),
    };
    assert.deepEqual(firstWays(["card"], boxes(walls)).get("card"), [-1, 0, 0]);
  });

  it("takes parts apart that holes hold to each other along three axes, as their boxes let them", () => {
    const parts = boxes({
      a: box([0, 0, 0], [10, 10, 10]),
      b: box([10, 0, 0], [20, 10, 10]),
      c: box([0, 10, 0], [10, 20, 10]),
    });
    const moves = apartMoves(parts, [
      { one: "a", other: "b", axis: 0 },
      { one: "b", other: "c", axis: 1 },
      { one: "a", other: "c", axis: 2 },
    ]);
    assert.deepEqual([...moves.keys()].sort(), ["a", "b", "c"]);
    for (const move of moves.values()) {
      assert.ok(Math.hypot(...move) > 0);
    }
  });
});
