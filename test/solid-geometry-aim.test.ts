import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Vector } from "../src/shared/document/assembly.ts";
import {
  aimAt,
  eyeOf,
  HIDDEN_SHARE,
  OUTLINE_BGR,
  OUTLINE_PIXELS,
  outlined,
  ROUND_SHARE,
  radiusOf,
  rayHits,
  unionOf,
  WHOLE_SHARE,
  type WorldBox,
} from "../src/shared/solid/aim.ts";
import { ISO_PITCH, LOOK_ANGLES } from "../src/shared/solid/views.ts";

/** A box from its two corners. */
function box(min: Vector, max: Vector): WorldBox {
  return { min, max };
}

/** A closed box of 100 × 60 × 50 mm, its walls 3 mm thick, as SolidCraft measures its bodies. */
const BOTTOM = box([0, 0, 0], [100, 60, 3]);
const FRONT = box([0, 0, 0], [100, 3, 50]);
const BACK = box([0, 57, 0], [100, 60, 50]);
const LEFT = box([0, 0, 0], [3, 60, 50]);
const RIGHT = box([97, 0, 0], [100, 60, 50]);
const LID = box([0, 0, 50], [100, 60, 53]);
const WALLS = [BOTTOM, FRONT, BACK, LEFT, RIGHT, LID];

/** A lock inside the box, on the inner face of its front wall. */
const LOCK = box([40, 3, 20], [60, 6, 40]);

function near(actual: readonly number[], expected: readonly number[]) {
  assert.equal(actual.length, expected.length);
  for (const [at, value] of expected.entries()) {
    assert.ok(
      Math.abs((actual[at] as number) - value) < 1e-9,
      `${actual.join(", ")} is not ${expected.join(", ")}`,
    );
  }
}

describe("where the camera of a step of a guide looks", () => {
  it("looks from the heading and pitch of SolidCraft's camera toward the model", () => {
    const corner = 1 / Math.sqrt(3);
    near(eyeOf(...LOOK_ANGLES["front-right"]), [corner, -corner, corner]);
    near(eyeOf(...LOOK_ANGLES.front), [0, -1, 0]);
    near(eyeOf(...LOOK_ANGLES.left), [-1, 0, 0]);
    near(eyeOf(...LOOK_ANGLES.top), [0, 0, 1]);
  });

  it("finds the parts in front of a point, but those that it only touches", () => {
    const wall = box([0, 0, 0], [100, 3, 50]);
    // Straight through the wall, from behind it; not away from it.
    assert.equal(rayHits([50, 10, 20], [0, -1, 0], wall), true);
    assert.equal(rayHits([50, 10, 20], [0, 1, 0], wall), false);
    // Along the wall, within it and beside it.
    assert.equal(rayHits([-10, 1.5, 20], [1, 0, 0], wall), true);
    assert.equal(rayHits([-10, 10, 20], [1, 0, 0], wall), false);
    // From its face, out of it, as a part that lies on it.
    assert.equal(rayHits([50, 3, 20], [0, 1, 0], wall), false);
    // Past its corner.
    assert.equal(rayHits([150, 10, 20], [-1, -1, 0], wall), false);
  });

  it("looks into a closed box at a lock from the back corner, through the lid", () => {
    const aim = aimAt([LOCK], WALLS);
    // The lock faces the back: the camera stands at the back right, above, as the
    // isometric view, and looks through the lid that hides it.
    assert.deepEqual([aim.yaw, aim.pitch], LOOK_ANGLES["back-right"]);
    assert.deepEqual(aim.through, [5]);
    // At the lock, with what lies round it, within the box.
    const whole = radiusOf(unionOf([LOCK, ...WALLS]));
    const room = Math.max(
      ROUND_SHARE * radiusOf(LOCK) * 2,
      WHOLE_SHARE * whole * 2,
    );
    // Within the box: no lower than its floor, no higher than its lid.
    const framed = box(
      [40 - room, Math.max(0, 3 - room), Math.max(0, 20 - room)],
      [60 + room, 6 + room, Math.min(53, 40 + room)],
    );
    near(aim.target, [
      50,
      (framed.min[1] + framed.max[1]) / 2,
      (framed.min[2] + framed.max[2]) / 2,
    ]);
    assert.ok(Math.abs(aim.radius - radiusOf(framed)) < 1e-9);
    assert.ok(aim.radius < whole);
  });

  it("looks from a look that is given, through what hides the new part from there", () => {
    // From the back, through a board across the box and the back wall, in order.
    const across = box([0, 30, 0], [100, 33, 50]);
    const aim = aimAt([LOCK], [...WALLS, across], LOOK_ANGLES.back);
    assert.deepEqual([aim.yaw, aim.pitch], LOOK_ANGLES.back);
    assert.deepEqual(aim.through, [2, 6]);
    // From the front it shows nowhere, as it lies against the front wall: nothing to
    // look through.
    assert.deepEqual(aimAt([LOCK], WALLS, LOOK_ANGLES.front).through, []);
  });

  it("looks at a wall that stands free from a corner above, through nothing", () => {
    const aim = aimAt([FRONT], [BOTTOM]);
    assert.deepEqual([aim.yaw, aim.pitch], LOOK_ANGLES["front-right"]);
    assert.equal(aim.pitch, ISO_PITCH);
    assert.deepEqual(aim.through, []);
    // A lid seen at a slant counts as one seen from straight above: from a corner.
    const lid = aimAt([LID], [BOTTOM, FRONT, BACK, LEFT, RIGHT]);
    assert.equal(lid.pitch, ISO_PITCH);
    assert.deepEqual(lid.through, []);
  });

  it("looks from a corner above at a part covered on every side, through what covers it", () => {
    // A filler in a frame, between two plates.
    const filler = box([20, 20, 3], [80, 40, 6]);
    const around = [
      box([0, 0, 0], [100, 60, 3]),
      box([0, 0, 3], [100, 20, 6]),
      box([0, 40, 3], [100, 60, 6]),
      box([0, 20, 3], [20, 40, 6]),
      box([80, 20, 3], [100, 40, 6]),
      box([0, 0, 6], [100, 60, 9]),
    ];
    const aim = aimAt([filler], around);
    assert.equal(aim.pitch, ISO_PITCH);
    assert.ok(Math.abs(Math.sin(2 * aim.yaw)) > 0.5);
    // The plate on top is in the way, not the one that it lies on.
    assert.ok(aim.through.includes(5));
    assert.ok(!aim.through.includes(0));
  });

  it("shows nothing see-through where others hide little of the new part", () => {
    // A strip in front of the lower edge of a board hides less than the share.
    const board = box([0, 20, 0], [100, 23, 50]);
    const strip = box([0, 0, 0], [100, 3, 4]);
    const aim = aimAt([board], [strip], LOOK_ANGLES.front);
    assert.deepEqual(aim.through, []);
    assert.ok(4 / 50 < HIDDEN_SHARE);
  });

  it("frames the box round boxes, and half its diagonal", () => {
    assert.deepEqual(unionOf([LOCK, LID]), box([0, 0, 20], [100, 60, 53]));
    assert.equal(radiusOf(box([0, 0, 0], [6, 8, 0])), 5);
  });
});

describe("the outline of the new parts of a step", () => {
  const WIDTH = 20;
  const HEIGHT = 10;
  /** A picture of a colour, with pixels of other colours. */
  const picture = (
    colour: readonly number[],
    others: readonly [x: number, y: number, colour: readonly number[]][] = [],
  ) => {
    const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    for (let at = 0; at < WIDTH * HEIGHT; at += 1) {
      pixels.set([...colour, 255], at * 4);
    }
    for (const [x, y, other] of others) {
      pixels.set([...other, 255], (y * WIDTH + x) * 4);
    }
    return pixels;
  };
  const pixelAt = (pixels: Uint8Array, x: number, y: number) => [
    ...pixels.subarray((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 4),
  ];

  it("draws round the new parts alone, their holes filled and specks left out", () => {
    const wood = [40, 90, 160];
    const grey = [200, 200, 200];
    // The new part: a board from 2,2 to 10,8, a hole at 6,5; a speck at 16,1.
    const part: [number, number, number[]][] = [];
    for (let y = 2; y <= 8; y += 1) {
      for (let x = 2; x <= 10; x += 1) {
        if (!(x === 6 && y === 5)) {
          part.push([x, y, wood]);
        }
      }
    }
    const shown = picture([10, 20, 30]);
    const out = outlined(
      shown,
      picture(grey, [...part, [16, 1, wood]]),
      picture(grey),
      WIDTH,
      HEIGHT,
    );
    const blue = [...OUTLINE_BGR, 255];
    const kept = [10, 20, 30, 255];
    // Round the board, as wide as the outline, and no farther.
    assert.deepEqual(pixelAt(out, 1, 5), blue);
    assert.deepEqual(pixelAt(out, 0, 5), blue);
    assert.deepEqual(pixelAt(out, 10 + OUTLINE_PIXELS, 5), blue);
    assert.deepEqual(pixelAt(out, 11 + OUTLINE_PIXELS, 5), kept);
    assert.deepEqual(pixelAt(out, 0, 0), blue);
    // Not on the board, nor in its hole, nor round the speck.
    assert.deepEqual(pixelAt(out, 2, 2), kept);
    assert.deepEqual(pixelAt(out, 6, 5), kept);
    assert.deepEqual(pixelAt(out, 16, 1), kept);
    assert.deepEqual(pixelAt(out, 18, 1), kept);
    // The picture itself stays as it was.
    assert.deepEqual(pixelAt(shown, 1, 5), kept);
  });

  it("draws nothing where the new parts don't show", () => {
    const grey = picture([200, 200, 200]);
    const shown = picture([10, 20, 30]);
    assert.deepEqual(
      [...outlined(shown, grey, grey, WIDTH, HEIGHT)],
      [...shown],
    );
  });
});
