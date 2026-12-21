import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame, Vector } from "../src/shared/document/assembly.ts";
import type { ModelPart } from "../src/shared/solid/model.ts";
import {
  LEAST_LIFT,
  type StillAsk,
  stillOrder,
  stillPlan,
} from "../src/shared/solid/stills.ts";
import { flat, plate, plateModel, square, standing } from "./plates-fakes.ts";

const ASK: StillAsk = {
  parts: null,
  focus: [],
  look: null,
  pose: {},
  apart: false,
  lift: true,
};

/** A floor far under a small cart, many times larger than its parts. */
const FLOOR = plate("floor", flat([-200, -200, 0], 400), 400, 400);

/** The base of the cart, 40 × 20 mm, its axle under it along y and a wheel at each end. */
const BASE = plate("base", flat([0, 0, 20], 20), 40, 20);
const AXLE = plate("axle", flat([19, -10, 14], 40), 2, 40);

/** A wheel of 12 mm standing across y, with a hole round the axle. */
function wheel(id: string, y: number): ModelPart {
  return plate(id, standing([14, y, 9.5], 12), 12, 12, [square(4, 5, 4, 3.5)]);
}
const LEFT_WHEEL = wheel("left-wheel", -6);
const RIGHT_WHEEL = wheel("right-wheel", 23);

/** A windscreen of 20 × 10 mm at a slant, its laser side up and to the front. */
const SLANT: Frame = {
  origin: [50, 0, 40],
  x: [0, 1, 0],
  down: [0.8, 0, -0.6],
  normal: [0.6, 0, 0.8],
};
const SCREEN = plate("screen", SLANT, 20, 10);

/** The windscreen the other way up, its laser side down and to the back. */
const UPTURNED = plate(
  "upturned",
  {
    origin: [58, 0, 34],
    x: [0, 1, 0],
    down: [-0.8, 0, 0.6],
    normal: [-0.6, 0, -0.8],
  },
  20,
  10,
);

/** A roof just over the windscreen and a sill just under it, which close it in. */
const ROOF = plate("roof", flat([40, -10, 42], 40), 30, 40);
const SILL = plate("sill", flat([40, -10, 28], 40), 30, 40);

const CART = plateModel([FLOOR, BASE, AXLE, LEFT_WHEEL, RIGHT_WHEEL, SCREEN]);

/** The plan of a step whose new parts are those at some places, with the parts up to some place, else all. */
function step(
  parts: readonly ModelPart[],
  focus: readonly number[],
  shown: number | null = null,
) {
  const model = plateModel(parts);
  return stillPlan(
    model,
    stillOrder(
      model,
      parts.map((part) => part.id),
    ),
    { ...ASK, parts: shown, focus },
  );
}

describe("the new parts of a step lifted out of their places", () => {
  it("takes a wheel off the end of its axle, beyond it by the gap", () => {
    const plan = step(CART.parts, [4]);
    const move = plan.moves["left-wheel"] as Vector;
    assert.deepEqual(move.slice(0, 1).concat(move.slice(2)), [0, 0]);
    // Out past the axle's end at y -10, from its middle at -4.5, and the gap beyond.
    assert.ok(move[1] < -(5.5 + LEAST_LIFT), `${move}`);
    assert.deepEqual(plan.blocked, []);
    // Each arrow runs along the axle, toward the wheel's place.
    for (const arrow of plan.arrows) {
      assert.ok(arrow.to[1] > arrow.from[1]);
      assert.equal(arrow.to[0], arrow.from[0]);
      assert.equal(arrow.to[2], arrow.from[2]);
    }
  });

  it("lifts a part at a slant off its face, out of the model", () => {
    const plan = step(CART.parts, [6]);
    const move = plan.moves.screen as Vector;
    const far = Math.hypot(...move);
    assert.ok(far >= LEAST_LIFT);
    for (const [axis, value] of SLANT.normal.entries()) {
      assert.ok(Math.abs((move[axis] as number) / far - value) < 1e-9);
    }
    assert.deepEqual(plan.blocked, []);
    // The other way up, out of the model all the same.
    const upturned = step([...CART.parts.slice(0, 5), UPTURNED], [6]);
    assert.deepEqual(upturned.moves.upturned, move);
  });

  it("takes an axle out through the holes of the wheels placed after it, where they show", () => {
    const parts = [FLOOR, BASE, AXLE, LEFT_WHEEL, RIGHT_WHEEL];
    const move = step(parts, [3]).moves.axle as Vector;
    assert.equal(move[0], 0);
    assert.equal(move[2], 0);
    assert.ok(Math.abs(move[1]) >= LEAST_LIFT);
  });

  it("slides a part at a slant up along itself where a roof lies over its face", () => {
    const low = plate("low-roof", flat([52, -10, 44], 40), 38, 40);
    const plan = step([FLOOR, low, SCREEN], [3]);
    const move = plan.moves.screen as Vector;
    // Along its plate, up the slope: back and up, not off its face.
    assert.ok(move[0] < 0 && move[2] > 0, `${move}`);
    assert.ok(
      Math.abs(move[0] * SLANT.normal[0] + move[2] * SLANT.normal[2]) < 1e-9,
    );
  });

  it("says which parts placed before it a part goes in only through, as a windscreen under its roof", () => {
    const plan = step([FLOOR, SILL, ROOF, SCREEN], [4]);
    assert.deepEqual(plan.blocked, [{ part: "screen", by: ["roof"] }]);
    // Shown off its face all the same, as nothing lets it go.
    const move = plan.moves.screen as Vector;
    assert.ok(move[0] > 0 && move[2] > 0, `${move}`);
    // Put in before the roof, it goes in, and the roof placed after it is no reason
    // where it shows as well.
    assert.deepEqual(step([FLOOR, SILL, SCREEN, ROOF], [3], 3).blocked, []);
    assert.deepEqual(step([FLOOR, SILL, SCREEN, ROOF], [3]).blocked, []);
  });
});
