/**
 * Tests of what the views of a guide say about its steps: the parts of each step and
 * how many, the parts that no step puts on or that a picture shows before their step,
 * and the new parts that nothing holds yet, with the part that holds them later.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorldBox } from "../src/shared/solid/aim.ts";
import type { Contact } from "../src/shared/solid/contact.ts";
import {
  newParts,
  orderGaps,
  stepLetters,
  unheldParts,
} from "../src/shared/solid/step-checks.ts";

const box = (
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): WorldBox => ({ min: [...min], max: [...max] });

/**
 * Parts that touch where their boxes do, but for the pairs of `apart`, whose boxes meet
 * without the parts, as that of a windscreen at a slant.
 */
function contacts(
  boxes: ReadonlyMap<string, WorldBox>,
  apart: readonly string[] = [],
): Contact {
  const at = (id: string) => boxes.get(id) as WorldBox;
  const near = (one: string, other: string) =>
    ([0, 1, 2] as const).every(
      (axis) =>
        at(other).min[axis] <= at(one).max[axis] + 0.2 &&
        at(one).min[axis] <= at(other).max[axis] + 0.2,
    );
  return {
    floor: (id) => at(id).min[2] <= 0.2,
    near,
    touches: (one, other) =>
      near(one, other) && !apart.includes([one, other].sort().join(" ")),
  };
}

/**
 * A wheel off the floor: its axle, the disc on its end, a ring in front of the disc with a
 * gap, the tyre that holds the ring, and a part far off that holds nothing.
 */
const WHEEL = new Map<string, WorldBox>([
  ["axle", box([0, 0, 10], [4, 13.5, 14])],
  ["disc", box([-10, 10, 2], [14, 13, 22])],
  ["ring", box([-10, 14, 2], [14, 17, 22])],
  ["tyre", box([-12, 9, 0], [16, 18, 24])],
  ["far", box([100, 100, 50], [110, 110, 60])],
]);
const ORDER = ["axle", "disc", "ring", "tyre", "far"];

describe("the checks of the steps of a guide", () => {
  it("take the new parts of a view by their places, once each, and count their letters", () => {
    assert.deepEqual(newParts(ORDER, { focus: [2, 3, 2, 9], shown: 3 }), [
      "disc",
      "ring",
    ]);
    const letterOf = new Map([
      ["axle", "A"],
      ["disc", "B"],
      ["ring", "B"],
      ["tyre", "C"],
    ]);
    assert.deepEqual(stepLetters(["ring", "far", "tyre", "disc"], letterOf), [
      { letter: "B", count: 2 },
      { letter: "C", count: 1 },
    ]);
  });

  it("find the parts that no view puts on, and those that a view showed before their step", () => {
    // The axle, then the disc and the ring, the tyre left out; the last view shows the
    // ring again, as the second shows it in place already.
    assert.deepEqual(
      orderGaps(ORDER, [
        { focus: [1], shown: 1 },
        null,
        { focus: [2, 3], shown: 3 },
        { focus: [3, 5], shown: 5 },
      ]),
      { unput: ["tyre"], again: [{ step: 3, ids: ["ring"], before: 2 }] },
    );
    assert.deepEqual(
      orderGaps(ORDER, [
        { focus: [1, 2], shown: 2 },
        { focus: [3, 4, 5], shown: 5 },
      ]),
      { unput: [], again: [] },
    );
    // Two parts that views showed before, by the first of these; a view that shows its
    // parts in place, without lifting them, takes none for new.
    const views = [
      { focus: [1], shown: 1 },
      { focus: [2, 3], shown: 3 },
      { focus: [3, 1], shown: 4 },
    ];
    assert.deepEqual(orderGaps(ORDER, views).again, [
      { step: 2, ids: ["ring", "axle"], before: 0 },
    ]);
    assert.deepEqual(
      orderGaps(ORDER, [
        ...views.slice(0, 2),
        { focus: [3, 1], shown: 4, lifted: false },
      ]).again,
      [],
    );
  });

  it("find the new parts that nothing holds yet, each with the part that holds it later", () => {
    const wheel = contacts(WHEEL);
    // The disc lies against the axle; the ring holds only once the tyre is on.
    assert.deepEqual(
      unheldParts(ORDER, { focus: [2, 3], shown: 3 }, 1, wheel),
      [{ ids: ["ring"], by: "tyre" }],
    );
    // With the tyre in the same step, nothing is loose.
    assert.deepEqual(
      unheldParts(ORDER, { focus: [2, 3, 4], shown: 4 }, 1, wheel),
      [],
    );
    // A part that nothing holds, also with all the parts on.
    assert.deepEqual(unheldParts(ORDER, { focus: [5], shown: 5 }, 1, wheel), [
      { ids: ["far"], by: null },
    ]);
    // The first parts of a piece lie where one lays them.
    assert.deepEqual(
      unheldParts(["far", "axle"], { focus: [1, 2], shown: 2 }, 2, wheel),
      [],
    );
  });

  it("take a part on the floor as held, and a later part that holds only through another", () => {
    const boxes = new Map<string, WorldBox>([
      ["base", box([0, 0, 5], [10, 10, 8])],
      ["foot", box([20, 0, 0], [24, 4, 4])],
      ["pin", box([30, 0, 20], [32, 2, 30])],
      ["bridge", box([32, 0, 25], [40, 2, 27])],
      ["post", box([40, 0, 8], [42, 2, 27])],
      ["plate", box([0, 0, 8], [42, 2, 8.1])],
    ]);
    const order = ["base", "foot", "pin", "bridge", "post", "plate"];
    // The foot stands on the floor; the pin holds once the bridge, the post and the
    // plate under the post are on, by the plate, the last of them.
    assert.deepEqual(
      unheldParts(order, { focus: [2, 3], shown: 3 }, 1, contacts(boxes)),
      [{ ids: ["pin"], by: "plate" }],
    );
  });

  it("go by what touches, not by boxes: the hinges, then the door on them, hold by the wall", () => {
    // The box of a windscreen at a slant reaches the hinge and the door, and it doesn't.
    const boxes = new Map<string, WorldBox>([
      ["frame", box([0, 0, 0], [40, 40, 5])],
      ["screen", box([0, 0, 5], [40, 40, 40])],
      ["hinge", box([38, 41, 10], [40, 43, 12])],
      ["door", box([10, 40, 10], [38, 43, 30])],
      ["wall", box([0, 43, 0], [40, 46, 30])],
    ]);
    const order = [...boxes.keys()];
    const contact = contacts(boxes, ["hinge screen", "door screen"]);
    assert.deepEqual(unheldParts(order, { focus: [3], shown: 3 }, 1, contact), [
      { ids: ["hinge"], by: "wall" },
    ]);
    // The door lies on a hinge that nothing holds yet itself.
    assert.deepEqual(unheldParts(order, { focus: [4], shown: 4 }, 1, contact), [
      { ids: ["door"], by: "wall" },
    ]);
    assert.deepEqual(
      unheldParts(order, { focus: [5], shown: 5 }, 1, contact),
      [],
    );
    // A part whose box alone meets the others, as one with much play: nothing is said.
    const loose = contacts(boxes, ["hinge screen", "door hinge", "hinge wall"]);
    assert.deepEqual(
      unheldParts(order, { focus: [3], shown: 3 }, 1, loose),
      [],
    );
  });
});
