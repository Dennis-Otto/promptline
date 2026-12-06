import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DOT_OFFSET,
  dotOffsetOf,
  FORCE,
  forceOf,
  headFor,
  liftFor,
  REACH,
  reaches,
  thicknessOf,
} from "../src/main/x1/measure.ts";

describe("the arithmetic of a measurement by the red dot", () => {
  it("takes the X1's constants within xTool Studio's ranges, and its own otherwise", () => {
    for (const file of [null, {}, { CO2: "odd" }, { CO2: null }]) {
      assert.deepEqual(forceOf(file), FORCE);
    }
    // The offset of b counts with it.
    assert.deepEqual(forceOf({ CO2: { a: 2, b: 150, c: 1, delta: 1.5 } }), {
      a: 2,
      b: 151.5,
      c: 1,
    });
    // Each beyond its range comes back to its edge.
    assert.deepEqual(forceOf({ CO2: { a: 9, b: 100, c: -1 } }), {
      a: 5,
      b: 116,
      c: 0,
    });
    assert.deepEqual(forceOf({ CO2: { a: -9, b: 200, c: 99, delta: "x" } }), {
      a: -2,
      b: 154,
      c: 60,
    });
    // What isn't a number is none: the usual counts, never zero.
    assert.deepEqual(
      forceOf({ CO2: { a: "2", b: null, c: null, delta: 3 } }),
      FORCE,
    );
  });

  it("finds where the red dot lies beside the laser, and how far it reaches", () => {
    assert.deepEqual(dotOffsetOf({}), DOT_OFFSET);
    assert.deepEqual(
      dotOffsetOf({ laserDotCo2OffsetX: 70, laserDotCo2OffsetY: 45 }),
      [70, 45],
    );
    // Older X1s spell it smaller; what isn't a number is no offset.
    assert.deepEqual(
      dotOffsetOf({ laserDotCo2offsetX: 71, laserDotCo2offsetY: "45" }),
      [71, 0],
    );
    assert.deepEqual(
      dotOffsetOf({ laserDotCo2OffsetX: "70", laserDotCo2OffsetY: Number.NaN }),
      DOT_OFFSET,
    );
    assert.equal(reaches([REACH.left, REACH.top]), true);
    assert.equal(reaches([REACH.right, REACH.bottom]), true);
    assert.equal(reaches([REACH.left - 1, 100]), false);
    assert.equal(reaches([REACH.right + 1, 100]), false);
    assert.equal(reaches([100, REACH.top - 1]), false);
    assert.equal(reaches([100, REACH.bottom + 1]), false);
  });

  it("sends the head beside the point, never below zero", () => {
    assert.deepEqual(headFor([150, 100], DOT_OFFSET), [226.6, 150.3]);
    assert.deepEqual(headFor([-80, -60], DOT_OFFSET), [0, 0]);
    assert.deepEqual(headFor([1.234, 2], [0, 0]), [1.23, 2]);
  });

  it("raises the bed to within the precise range, and reckons the thickness", () => {
    // 3 mm on a bed 176.845 mm below the dot, the block 30 mm below it.
    assert.equal(liftFor(176.845, 30, 0), 143);
    assert.equal(thicknessOf(33.845, 30, 143), 3);
    // The height counts from where the bed stood when the dot measured.
    assert.equal(liftFor(176.845, 30, 10), 153);
    // The X1's own constants count.
    const own = { a: 2.347, b: 150, c: 1.192 };
    assert.equal(thicknessOf(33.845, 30, 143, own), 2);
    assert.equal(liftFor(177, 30, 0, { ...own, c: 2.347 }), 142);
  });
});
