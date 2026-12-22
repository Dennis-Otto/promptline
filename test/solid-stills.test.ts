import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Vector } from "../src/shared/document/assembly.ts";
import { type SolidModel, solidModel } from "../src/shared/solid/model.ts";
import { partBox } from "../src/shared/solid/plates.ts";
import {
  ARROW_SHARE,
  LEAST_ARROW,
  LEAST_LIFT,
  LIFT_SHARE,
  MOST_LIFT,
  type StillAsk,
  stillOrder,
  stillPlan,
} from "../src/shared/solid/stills.ts";
import { LOOK_ANGLES } from "../src/shared/solid/views.ts";
import { assembledBox } from "./solidcraft-fakes.ts";

/** The box of the fakes: its bottom, its front standing on it and its lid on top. */
const BOX = solidModel(assembledBox(), []);

/** The order of the box, as place_parts placed it. */
const ORDER = stillOrder(BOX, ["bottom", "front", "lid"]);

/** A picture of all the parts, assembled, from where it shows best. */
const ASK: StillAsk = {
  parts: null,
  focus: [],
  look: null,
  pose: {},
  apart: false,
  lift: true,
};

/** The box with a part glued on another, as a handle on the lid. */
function glued(part: string, on: string, model: SolidModel = BOX): SolidModel {
  return {
    ...model,
    parts: model.parts.map((each) =>
      each.id === part ? { ...each, on } : each,
    ),
  };
}

/** Whether two numbers are the same within a millionth. */
function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);
}

function nearVector(actual: Vector | undefined, expected: Vector) {
  assert.ok(actual);
  for (const axis of [0, 1, 2]) {
    near(actual[axis] as number, expected[axis] as number);
  }
}

describe("the pictures of the model that Promptline renders", () => {
  it("takes each part as its box in the world, as thick as the material", () => {
    const byId = new Map(BOX.parts.map((part) => [part.id, part]));
    assert.deepEqual(partBox(byId.get("bottom") as never, 3), {
      min: [0, 0, 0],
      max: [100, 60, 3],
    });
    assert.deepEqual(partBox(byId.get("front") as never, 3), {
      min: [0, 0, 3],
      max: [100, 3, 43],
    });
  });

  it("orders the parts as place_parts placed them, then the others, without ids it doesn't know", () => {
    assert.deepEqual(ORDER, ["bottom", "front", "lid"]);
    assert.deepEqual(stillOrder(BOX, ["lid", "gone"]), [
      "lid",
      "bottom",
      "front",
    ]);
    assert.deepEqual(stillOrder(BOX, []), ["bottom", "lid", "front"]);
  });

  it("shows all the parts from the front at the right, or from the look given, round their middle", () => {
    const plan = stillPlan(BOX, ORDER, ASK);
    assert.deepEqual(plan.shown, ORDER);
    assert.deepEqual(plan.focus, []);
    assert.deepEqual(plan.moves, {});
    assert.deepEqual(plan.arrows, []);
    assert.deepEqual(plan.through, []);
    assert.deepEqual([plan.yaw, plan.pitch], LOOK_ANGLES["front-right"]);
    assert.deepEqual(plan.target, [50, 30, 23]);
    near(plan.radius, Math.hypot(50, 30, 23));
    assert.equal(plan.floor, 0);
    const front = stillPlan(BOX, ORDER, { ...ASK, look: "front", parts: 2 });
    assert.deepEqual(front.shown, ["bottom", "front"]);
    assert.deepEqual([front.yaw, front.pitch], LOOK_ANGLES.front);
    assert.deepEqual(front.target, [50, 30, 21.5]);
  });

  it("takes the parts apart as an exploded view, its floor under the lowest", () => {
    const plan = stillPlan(BOX, ORDER, { ...ASK, apart: true });
    assert.deepEqual(Object.keys(plan.moves).sort(), [
      "bottom",
      "front",
      "lid",
    ]);
    assert.ok((plan.moves.lid?.[2] as number) > 0);
    assert.ok((plan.moves.bottom?.[2] as number) < 0);
    assert.ok((plan.moves.front?.[1] as number) < 0);
    assert.equal(plan.floor, plan.moves.bottom?.[2]);
    assert.deepEqual(plan.arrows, []);
  });

  it("gives an animation the ways of the new parts alone, without aiming a camera at them", () => {
    const ask = { ...ASK, parts: 3, focus: [2, 3] };
    const aimed = stillPlan(BOX, ORDER, ask);
    const plan = stillPlan(BOX, ORDER, { ...ask, each: true });
    assert.deepEqual(Object.keys(plan.moves).sort(), ["front", "lid"]);
    assert.deepEqual(plan.moves, aimed.moves);
    assert.deepEqual(plan.shown, aimed.shown);
    assert.deepEqual(plan.focus, ["front", "lid"]);
    // From where a camera that nobody aims looks, at all that shows as it comes in.
    assert.deepEqual([plan.yaw, plan.pitch], LOOK_ANGLES["front-right"]);
    assert.ok(plan.radius > Math.hypot(50, 30, 23));
    assert.deepEqual(plan.arrows, []);
    assert.deepEqual(plan.through, []);
  });

  it("lifts the new part out of its place the way it goes in, with arrows beside it to where it goes", () => {
    const plan = stillPlan(BOX, ORDER, { ...ASK, focus: [3] });
    assert.deepEqual(plan.focus, ["lid"]);
    const radius = Math.hypot(50, 30, 23);
    const gap = Math.min(
      MOST_LIFT,
      Math.max(LEAST_LIFT, LIFT_SHARE * 2 * radius),
    );
    // Up by the gap, as it lies on the walls, so that the gap lies between it and them.
    nearVector(plan.moves.lid, [0, 0, gap]);
    assert.deepEqual(Object.keys(plan.moves), ["lid"]);
    // From the front at the right, beside its right side and beside its front, where
    // the camera sees them, not under the lid; down from it to the box.
    const thick = Math.max(LEAST_ARROW, ARROW_SHARE * 2 * radius);
    const [right, front] = plan.arrows;
    assert.ok(right && front);
    assert.equal(plan.arrows.length, 2);
    assert.equal(right.thick, thick);
    nearVector(right.from, [100 + 3.5 * thick, 30, 43 + 0.85 * gap]);
    nearVector(right.to, [100 + 3.5 * thick, 30, 43 + 0.12 * gap]);
    nearVector(front.from, [50, -3.5 * thick, 43 + 0.85 * gap]);
    nearVector(front.to, [50, -3.5 * thick, 43 + 0.12 * gap]);
    // Its shadow falls on the floor, where the box stands.
    assert.equal(plan.floor, 0);
    // The camera frames both where it comes from and where it goes.
    assert.ok(plan.target[2] > 23);
    // A wall that stands on the bottom comes onto it from above, and from the front
    // where the lid lies on it already.
    const wall = stillPlan(BOX, ORDER, { ...ASK, parts: 2, focus: [2] });
    assert.ok((wall.moves.front?.[2] as number) > 0);
    assert.deepEqual(wall.moves.front?.slice(0, 2), [0, 0]);
    const closed = stillPlan(BOX, ORDER, { ...ASK, focus: [2] });
    assert.ok((closed.moves.front?.[1] as number) < 0);
    assert.equal(closed.moves.front?.[2], 0);
  });

  it("puts an arrow beside the side that faces the camera most, where none faces it well", () => {
    // From straight above, the lid would hide an arrow under it: beside its front then.
    const above = stillPlan(BOX, ORDER, { ...ASK, focus: [3], look: "top" });
    assert.equal(above.arrows.length, 1);
    assert.ok((above.arrows[0]?.from[1] as number) < 0);
    // Straight from the front, the front comes toward the camera, under the lid:
    // beside its right side.
    const ahead = stillPlan(BOX, ORDER, { ...ASK, focus: [2], look: "front" });
    assert.equal(ahead.arrows.length, 1);
    assert.ok((ahead.arrows[0]?.from[0] as number) > 100);
  });

  it("leaves the first part where it lies, as it comes onto nothing", () => {
    const first = stillPlan(BOX, ORDER, { ...ASK, parts: 1, focus: [1] });
    assert.deepEqual(first.focus, ["bottom"]);
    assert.deepEqual(first.moves, {});
    assert.deepEqual(first.arrows, []);
  });

  it("lifts what is glued on a new part with it, once, where it comes in this step or after it", () => {
    const handle = glued("lid", "front");
    const plan = stillPlan(handle, ORDER, { ...ASK, focus: [2, 3] });
    assert.deepEqual(plan.focus, ["front", "lid"]);
    // The lid goes with the front, which it is glued on, not up of its own, and the
    // arrows are the front's, down to the bottom.
    assert.deepEqual(plan.moves.lid, plan.moves.front);
    assert.equal(plan.arrows.length, 2);
    assert.ok(
      plan.arrows.every(
        (arrow) => (arrow.to[2] as number) < (arrow.from[2] as number),
      ),
    );
    // Placed after the front, it goes with it as well, where it shows.
    const after = stillPlan(handle, ORDER, { ...ASK, focus: [2] });
    assert.deepEqual(after.moves.lid, after.moves.front);
    const shown = stillPlan(handle, ORDER, { ...ASK, parts: 2, focus: [2] });
    assert.deepEqual(Object.keys(shown.moves), ["front"]);
    // A part placed before the new one lies where it lies, glued on it or not, as the
    // frame of a car under a plate glued on it.
    const before = stillPlan(glued("bottom", "front"), ORDER, {
      ...ASK,
      focus: [2],
    });
    assert.deepEqual(Object.keys(before.moves), ["front"]);
  });

  it("leaves the new parts in place without lift, and looks through the parts that hide them", () => {
    const plan = stillPlan(BOX, ORDER, {
      ...ASK,
      focus: [1],
      look: "top",
      lift: false,
    });
    assert.deepEqual(plan.moves, {});
    assert.deepEqual(plan.arrows, []);
    assert.deepEqual(plan.through, ["lid"]);
    assert.deepEqual([plan.yaw, plan.pitch], LOOK_ANGLES.top);
    const aimed = stillPlan(BOX, ORDER, { ...ASK, focus: [1], lift: false });
    assert.deepEqual(aimed.through, []);
    assert.notDeepEqual([aimed.yaw, aimed.pitch], LOOK_ANGLES["front-right"]);
  });

  it("takes each new part once and leaves out those beyond what shows", () => {
    assert.deepEqual(stillPlan(BOX, ORDER, { ...ASK, focus: [2, 2] }).focus, [
      "front",
    ]);
    const beyond = stillPlan(BOX, ORDER, { ...ASK, parts: 1, focus: [3] });
    assert.deepEqual(beyond.focus, []);
    assert.deepEqual(beyond.moves, {});
  });

  it("keeps the pose of the joints for the window", () => {
    assert.deepEqual(
      stillPlan(BOX, ORDER, { ...ASK, pose: { Lid: 90 } }).pose,
      { Lid: 90 },
    );
    assert.deepEqual(
      stillPlan(BOX, ORDER, { ...ASK, focus: [3], pose: { Lid: 45 } }).pose,
      { Lid: 45 },
    );
  });
});
