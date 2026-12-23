import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Assembly,
  assemblyProblem,
  decalAngle,
  FACINGS,
  type Facing,
  FLIPS,
  faceFrame,
  frameOf,
  gluedRoot,
  JOINT_KINDS,
  type Joint,
  jointProblem,
  laidFlat,
  MAX_ASSEMBLY_PARTS,
  MAX_ASSEMBLY_THICKNESS,
  MAX_JOINT_NAME,
  MAX_JOINTS,
  MAX_LEFT_REASON,
  MAX_PART_ID,
  MAX_REACH,
  MIN_TILT_AXIS,
  type Placement,
  placementProblem,
  pointsBox,
  tiltedPoint,
  unitAxis,
  type Vector,
  worldBox,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import {
  documentFrom,
  packProject,
  unpackProject,
} from "../src/shared/document/file.ts";
import { createDocument, DocumentError } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";

/** A placement that faces a way, turned, its corner at the origin unless given. */
function placed(facing: Facing, turn = 0, at: Vector = [0, 0, 0]): Placement {
  return { at, facing, turn };
}

/** A right hinge of a lid on a box, about the back edge of its top. */
const HINGE: Joint = {
  kind: "hinge",
  part: "lid",
  base: "box",
  from: [0, 50, 40],
  to: [80, 50, 40],
  min: -110,
  max: 0,
};

/** Whether two vectors are the same but for the dust of sines. */
function near(actual: readonly number[], wanted: readonly number[]): void {
  assert.equal(actual.length, wanted.length);
  actual.forEach((value, at) => {
    assert.ok(
      Math.abs(value - (wanted[at] as number)) < 1e-9,
      `${JSON.stringify(actual)} is not ${JSON.stringify(wanted)}`,
    );
  });
}

/** A right placement of a box flat on the floor. */
const FLAT: Placement = { at: [0, 50, 3], facing: "up", turn: 0 };

describe("the lists of an assembly", () => {
  it("name the six facings, the two flips and the two kinds of joint", () => {
    assert.deepEqual(FACINGS, ["up", "down", "front", "back", "left", "right"]);
    assert.deepEqual(FLIPS, ["sideways", "upside-down"]);
    assert.deepEqual(JOINT_KINDS, ["hinge", "slide"]);
  });
});

describe("the frame of a placement", () => {
  it("lays the plate's x and its down along the world for each facing", () => {
    const frames = Object.fromEntries(
      FACINGS.map((facing) => {
        const { x, down, normal } = frameOf(placed(facing));
        return [facing, [x, down, normal]];
      }),
    );
    assert.deepEqual(frames, {
      up: [
        [1, 0, 0],
        [0, -1, 0],
        [0, 0, 1],
      ],
      down: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, -1],
      ],
      front: [
        [1, 0, 0],
        [0, 0, -1],
        [0, -1, 0],
      ],
      back: [
        [-1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      left: [
        [0, -1, 0],
        [0, 0, -1],
        [-1, 0, 0],
      ],
      right: [
        [0, 1, 0],
        [0, 0, -1],
        [1, 0, 0],
      ],
    });
  });

  it("has each laser side read as on the plate: x crossed with up is the normal", () => {
    for (const facing of FACINGS) {
      const { x, down, normal } = frameOf(placed(facing));
      const up = [-down[0], -down[1], -down[2]];
      const cross = [
        x[1] * (up[2] as number) - x[2] * (up[1] as number),
        x[2] * (up[0] as number) - x[0] * (up[2] as number),
        x[0] * (up[1] as number) - x[1] * (up[0] as number),
      ].map((value) => value + 0);
      assert.deepEqual(cross, [...normal], facing);
    }
  });

  it("turns anticlockwise about the normal, with no dust of sines", () => {
    const quarter = frameOf(placed("up", 90, [5, 6, 7]));
    assert.deepEqual(quarter.origin, [5, 6, 7]);
    assert.deepEqual(quarter.x, [0, 1, 0]);
    assert.deepEqual(quarter.down, [1, 0, 0]);
    assert.deepEqual(quarter.normal, [0, 0, 1]);
    const half = frameOf(placed("front", 180));
    assert.deepEqual(half.x, [-1, 0, 0]);
    assert.deepEqual(half.down, [0, 0, 1]);
    // No -0 is left where a sine leaves dust: deepEqual tells -0 from 0.
    for (const value of [...half.x, ...half.down, ...quarter.x]) {
      assert.equal(Object.is(value, -0), false);
    }
    const back = frameOf(placed("up", -90));
    assert.deepEqual(back.x, [0, -1, 0]);
  });

  it("turns to an angle between the axes exactly", () => {
    const eighth = frameOf(placed("up", 45));
    assert.ok(Math.abs((eighth.x[0] as number) - Math.SQRT1_2) < 1e-12);
    assert.ok(Math.abs((eighth.x[1] as number) - Math.SQRT1_2) < 1e-12);
    assert.equal(eighth.x[2], 0);
  });

  it("tilts after its facing and its turn about an axis through its corner, which stays", () => {
    // A lid flat on the floor, lifted by a quarter about its edge along x: it stands, its laser side to the front.
    const lifted: Placement = {
      ...placed("up", 0, [5, 6, 7]),
      tilt: { axis: [2, 0, 0], degrees: 90 },
    };
    const frame = frameOf(lifted);
    assert.deepEqual(frame, {
      origin: [5, 6, 7],
      x: [1, 0, 0],
      down: [0, 0, -1],
      normal: [0, -1, 0],
    });
    assert.deepEqual(frame, frameOf(placed("front", 0, [5, 6, 7])));
    // Its corner stays where it is, and its points go with the tilt.
    assert.deepEqual(worldPoint(frame, [0, 0]), [5, 6, 7]);
    assert.deepEqual(worldPoint(frame, [10, 20], 3), [15, 9, -13]);
    // Made once for each placement.
    assert.equal(frameOf(lifted), frame);
    // A roof that slopes by 30 degrees about the world's y: its laser side looks up and to the left.
    const roof = frameOf({
      ...placed("up"),
      tilt: { axis: [0, 1, 0], degrees: 30 },
    });
    near(roof.normal, [0.5, 0, Math.sqrt(3) / 2]);
    near(roof.x, [Math.sqrt(3) / 2, 0, -0.5]);
    near(roof.down, [0, -1, 0]);
  });
});

describe("a tilt", () => {
  it("turns a point anticlockwise about an axis through another, as one looks from its tip", () => {
    const quarter = { axis: [0, 0, 2] as Vector, degrees: 90 };
    assert.deepEqual(tiltedPoint([10, 0, 0], [0, 0, 0], quarter), [0, 10, 0]);
    assert.deepEqual(tiltedPoint([10, 5, 0], [5, 5, 0], quarter), [5, 10, 0]);
    // A point on the axis stays.
    assert.deepEqual(tiltedPoint([5, 5, 9], [5, 5, 0], quarter), [5, 5, 9]);
    // From a point off the axis on all three: 6, 2 and 7 mm from it, turned about z and x.
    assert.deepEqual(tiltedPoint([10, 3, 9], [4, 1, 2], quarter), [2, 7, 9]);
    assert.deepEqual(
      tiltedPoint([10, 3, 9], [4, 1, 2], { axis: [1, 0, 0], degrees: 90 }),
      [10, -6, 4],
    );
    // No -0 is left.
    for (const value of tiltedPoint([0, 10, 0], [0, 0, 0], quarter)) {
      assert.equal(Object.is(value, -0), false);
    }
  });

  it("keeps its axis of length 1, without the dust of sines", () => {
    assert.deepEqual(unitAxis([0, 0, 2]), [0, 0, 1]);
    assert.deepEqual(unitAxis([0, -3, 0]), [0, -1, 0]);
    near(unitAxis([1, 1, 0]), [Math.SQRT1_2, Math.SQRT1_2, 0]);
  });
});

describe("a point of a placed part in the world", () => {
  it("lies on the laser side without a depth, and behind it with one", () => {
    const frame = frameOf({ at: [10, 50, 3], facing: "up", turn: 0 });
    assert.deepEqual(worldPoint(frame, [0, 0]), [10, 50, 3]);
    assert.deepEqual(worldPoint(frame, [40, 30]), [50, 20, 3]);
    assert.deepEqual(worldPoint(frame, [40, 30], 3), [50, 20, 0]);
  });

  it("goes down the world for a part that stands, and into it for its depth", () => {
    const frame = frameOf({ at: [0, 0, 43], facing: "front", turn: 0 });
    assert.deepEqual(worldPoint(frame, [25, 43], 1.5), [25, 1.5, 0]);
    const side = frameOf({ at: [50, 0, 40], facing: "right", turn: 0 });
    assert.deepEqual(worldPoint(side, [10, 40], 3), [47, 10, 0]);
  });

  it("is free of the dust of sines", () => {
    // Turned by a quarter, the plate's x runs along the world's y, its down along x.
    const frame = frameOf({ at: [1, 2, 3], facing: "up", turn: 90 });
    const point = worldPoint(frame, [0.1, 0.2], 0.3);
    assert.deepEqual(point, [1.2, 2.1, 2.7]);
    // Along x turned by 30 degrees √3 mm, and down it 1 mm: 2 mm to the right.
    const thirty = worldPoint(frameOf(placed("up", 30)), [Math.sqrt(3), 1]);
    assert.ok(Math.abs((thirty[0] as number) - 2) < 1e-9);
    assert.deepEqual(thirty.slice(1), [0, 0]);
  });
});

describe("the box of a placed part in the world", () => {
  it("holds a flat part from the floor up to its laser side", () => {
    assert.deepEqual(worldBox(FLAT, { width: 50, height: 50 }, 3), {
      min: [0, 0, 0],
      max: [50, 50, 3],
    });
  });

  it("holds a part that stands, its material behind its laser side", () => {
    assert.deepEqual(
      worldBox(
        { at: [0, 0, 43], facing: "front", turn: 0 },
        { width: 50, height: 43 },
        3,
      ),
      { min: [0, 0, 0], max: [50, 3, 43] },
    );
    assert.deepEqual(
      worldBox(
        { at: [0, 20, 0], facing: "left", turn: 90 },
        { width: 40, height: 20 },
        6,
      ),
      { min: [0, 0, 0], max: [6, 20, 40] },
    );
    // One that faces back runs to the left from its corner, its material before it.
    assert.deepEqual(
      worldBox(
        { at: [52, 60, 41], facing: "back", turn: 0 },
        { width: 50, height: 40 },
        3,
      ),
      { min: [2, 57, 1], max: [52, 60, 41] },
    );
  });
});

describe("the box of the points of a placed part in the world", () => {
  it("holds its points, and less than the box of its box once it turns between the axes", () => {
    const triangle: [number, number][] = [
      [0, 0],
      [10, 0],
      [0, 10],
    ];
    assert.deepEqual(pointsBox(placed("up", 0, [0, 0, 3]), triangle, 3), {
      min: [0, -10, 0],
      max: [10, 0, 3],
    });
    const leaning: Placement = {
      ...placed("up", 0, [0, 0, 3]),
      tilt: { axis: [0, 0, 1], degrees: 45 },
    };
    const box = pointsBox(leaning, triangle, 3);
    const h = 10 * Math.SQRT1_2;
    near(box.min, [0, -h, 0]);
    near(box.max, [h, h, 3]);
    // The box of its box takes the corner that the triangle hasn't.
    near(worldBox(leaning, { width: 10, height: 10 }, 3).max, [2 * h, h, 3]);
  });
});

describe("a part laid flat before the chat places it", () => {
  it("lies on the floor, its laser side up, where its plate shows it", () => {
    assert.deepEqual(laidFlat({ x: 12.5, y: 30, width: 40, height: 20 }, 3), {
      at: [12.5, -30, 3],
      facing: "up",
      turn: 0,
    });
  });

  it("has no -0 for a part at the top of its plate", () => {
    const flat = laidFlat({ x: 0, y: 0, width: 10, height: 10 }, 4);
    assert.equal(Object.is(flat.at[1], -0), false);
    assert.deepEqual(flat.at, [0, 0, 4]);
  });
});

describe("the frame of an image on a face", () => {
  it("reads each face from outside, its right and its up", () => {
    const frames = Object.fromEntries(
      FACINGS.map((facing) => [
        facing,
        faceFrame(frameOf(placed(facing)).normal),
      ]),
    );
    assert.deepEqual(frames, {
      up: { right: [1, 0, 0], up: [0, 1, 0] },
      down: { right: [1, 0, 0], up: [0, -1, 0] },
      front: { right: [1, 0, 0], up: [0, 0, 1] },
      back: { right: [-1, 0, 0], up: [0, 0, 1] },
      left: { right: [0, -1, 0], up: [0, 0, 1] },
      right: { right: [0, 1, 0], up: [0, 0, 1] },
    });
    for (const { up } of Object.values(frames)) {
      for (const value of up) {
        assert.equal(Object.is(value, -0), false);
      }
    }
  });

  it("takes a normal near an axis nearly as that axis", () => {
    const frame = faceFrame([0.02, -0.01, 0.99]);
    const up = faceFrame([0, 0, 1]);
    for (const axis of ["right", "up"] as const) {
      frame[axis].forEach((value, at) => {
        assert.ok(Math.abs(value - (up[axis][at] as number)) < 0.05);
      });
    }
  });

  it("runs the right of a tilted face along x where it looks up, else level", () => {
    // A roof that slopes a little: its right still along x, its up along the slope.
    const slope = (10 * Math.PI) / 180;
    const roof = faceFrame([0, -Math.sin(slope), Math.cos(slope)]);
    near(roof.right, [1, 0, 0]);
    near(roof.up, [0, Math.cos(slope), Math.sin(slope)]);
    // One that slopes to the right: its right goes down the slope, its up stays along y.
    const side = faceFrame([Math.sin(slope), 0, Math.cos(slope)]);
    near(side.right, [Math.cos(slope), 0, -Math.sin(slope)]);
    near(side.up, [0, 1, 0]);
    // A wall turned by 45 degrees between the front and the right: its right level, its up along z.
    const h = Math.SQRT1_2;
    const wall = faceFrame([h, -h, 0]);
    near(wall.right, [h, h, 0]);
    near(wall.up, [0, 0, 1]);
    // A window that leans back: its right level, crosswise to its normal.
    const pane = faceFrame([0, -h, h]);
    near(pane.right, [1, 0, 0]);
    near(pane.up, [0, h, h]);
    // The turn of a tilted part comes back as the angle of its x on its face.
    const tilted = frameOf({
      ...placed("front", 30),
      tilt: { axis: [0, 0, 1], degrees: 45 },
    });
    assert.ok(Math.abs(decalAngle(tilted.x, tilted.normal) - 30) < 1e-9);
  });

  it("turns an image by the angle of its right from the face's right", () => {
    const up: Vector = [0, 0, 1];
    assert.equal(decalAngle([1, 0, 0], up), 0);
    assert.equal(decalAngle([0, 1, 0], up), 90);
    assert.equal(decalAngle([-1, 0, 0], up), 180);
    assert.equal(decalAngle([0, -1, 0], up), -90);
    assert.equal(decalAngle([0, 0, 1], [1, 0, 0]), 90);
    assert.equal(decalAngle([1, 0, 0], [0, 0, -1]), 0);
  });

  it("gives the turn of a placement back as the angle of its x on its face", () => {
    for (const facing of FACINGS) {
      for (const turn of [0, 90, -90, 180]) {
        const frame = frameOf(placed(facing, turn));
        assert.equal(
          decalAngle(frame.x, frame.normal),
          turn,
          `${facing} ${turn}`,
        );
      }
      const thirty = frameOf(placed(facing, 30));
      assert.ok(
        Math.abs(decalAngle(thirty.x, thirty.normal) - 30) < 1e-9,
        facing,
      );
    }
  });
});

describe("the problems of a placement", () => {
  it("are none for a right one, with or without a back", () => {
    assert.equal(placementProblem(FLAT), null);
    assert.equal(placementProblem({ ...FLAT, turn: -360 }), null);
    assert.equal(
      placementProblem({
        ...FLAT,
        back: { plate: 1, at: [5, 5], flip: "sideways" },
      }),
      null,
    );
    assert.equal(
      placementProblem({
        ...FLAT,
        back: { plate: 999, at: [-MAX_REACH, MAX_REACH], flip: "upside-down" },
      }),
      null,
    );
  });

  it("say what is wrong with its corner", () => {
    for (const at of [
      undefined,
      "0,0,0",
      [0, 0],
      [0, 0, 0, 0],
      [0, Number.NaN, 0],
      [0, 0, Number.POSITIVE_INFINITY],
      [MAX_REACH + 1, 0, 0],
      [0, "1", 0],
    ]) {
      assert.match(
        String(placementProblem({ ...FLAT, at })),
        /its corner is three numbers of mm, x, y and z, each within 100000/,
        JSON.stringify(at),
      );
    }
    assert.match(String(placementProblem(null)), /its corner/);
    assert.match(String(placementProblem(undefined)), /its corner/);
  });

  it("say what is wrong with its tilt, and none for a right one", () => {
    assert.equal(
      placementProblem({
        ...FLAT,
        tilt: { axis: [0, 0, MIN_TILT_AXIS], degrees: -360 },
      }),
      null,
    );
    for (const axis of [
      undefined,
      [0, 0],
      [0, 0, 0],
      [0, 0, MIN_TILT_AXIS / 2],
      [0, Number.NaN, 1],
      [MAX_REACH + 1, 0, 0],
      [1, "0", 0],
    ]) {
      assert.equal(
        placementProblem({ ...FLAT, tilt: { axis, degrees: 10 } }),
        "the axis of its tilt is three numbers, x, y and z, not all 0",
        JSON.stringify(axis),
      );
    }
    assert.match(String(placementProblem({ ...FLAT, tilt: null })), /axis/);
    for (const degrees of [361, "10", undefined]) {
      assert.equal(
        placementProblem({ ...FLAT, tilt: { axis: [1, 0, 0], degrees } }),
        "it tilts by a number of degrees from -360 to 360",
        String(degrees),
      );
    }
  });

  it("say which ways it may face and how far it may turn", () => {
    assert.equal(
      placementProblem({ ...FLAT, facing: "sideways" }),
      "it faces up, down, front, back, left, right",
    );
    assert.equal(
      placementProblem({ ...FLAT, facing: undefined }),
      "it faces up, down, front, back, left, right",
    );
    for (const turn of [361, -361, "90", Number.NaN, undefined]) {
      assert.equal(
        placementProblem({ ...FLAT, turn }),
        "it turns by a number of degrees from -360 to 360",
        String(turn),
      );
    }
  });

  it("say what is wrong with the part that it is glued on", () => {
    for (const on of ["a", "lid", "x".repeat(MAX_PART_ID)]) {
      assert.equal(placementProblem({ ...FLAT, on }), null);
    }
    for (const on of ["", "x".repeat(MAX_PART_ID + 1), 5, null]) {
      assert.equal(
        placementProblem({ ...FLAT, on }),
        `the part that it is glued on is an id of 1 to ${MAX_PART_ID} characters`,
        String(on),
      );
    }
  });

  it("follow the parts that a part is glued on to the one glued on none", () => {
    const parts: Record<string, Placement> = {
      lid: FLAT,
      hook: { ...FLAT, on: "lid" },
      block: { ...FLAT, on: "hook" },
      loose: { ...FLAT, on: "shelf" },
      a: { ...FLAT, on: "b" },
      b: { ...FLAT, on: "a" },
      self: { ...FLAT, on: "self" },
    };
    assert.equal(gluedRoot(parts, "lid"), "lid");
    assert.equal(gluedRoot(parts, "block"), "lid");
    // Glued on a part that isn't placed: it holds on its own.
    assert.equal(gluedRoot(parts, "loose"), "loose");
    assert.equal(gluedRoot(parts, "a"), null);
    assert.equal(gluedRoot(parts, "self"), null);
    assert.equal(gluedRoot(parts, "none"), "none");
  });

  it("say what is wrong with its back", () => {
    const plate = "the plate of its back is a whole number from 0";
    for (const back of [
      null,
      {},
      { plate: 1.5, at: [0, 0], flip: "sideways" },
      { plate: -1, at: [0, 0], flip: "sideways" },
      { plate: 1000, at: [0, 0], flip: "sideways" },
      { plate: "1", at: [0, 0], flip: "sideways" },
    ]) {
      assert.equal(
        placementProblem({ ...FLAT, back }),
        plate,
        JSON.stringify(back),
      );
    }
    for (const at of [
      undefined,
      [0, 0, 0],
      [0],
      [MAX_REACH + 1, 0],
      [0, "0"],
    ]) {
      assert.equal(
        placementProblem({ ...FLAT, back: { plate: 0, at, flip: "sideways" } }),
        "the corner of its back is two numbers of mm, x and y",
        JSON.stringify(at),
      );
    }
    assert.equal(
      placementProblem({
        ...FLAT,
        back: { plate: 0, at: [0, 0], flip: "over" },
      }),
      "its back is turned over sideways or upside-down",
    );
  });
});

describe("the problems of a joint", () => {
  it("are none for a right hinge or slide, on a part or on the world", () => {
    assert.equal(jointProblem(HINGE), null);
    assert.equal(jointProblem({ ...HINGE, base: null }), null);
    assert.equal(jointProblem({ ...HINGE, min: -360, max: 360 }), null);
    assert.equal(
      jointProblem({
        kind: "slide",
        part: "drawer",
        base: "box",
        from: [0, 0, 0],
        to: [0, -1, 0],
        min: 0,
        max: 1000,
      }),
      null,
    );
  });

  it("says which kinds there are", () => {
    for (const raw of [undefined, null, {}, { ...HINGE, kind: "spin" }]) {
      assert.equal(jointProblem(raw), "its kind is one of hinge, slide");
    }
  });

  it("says that it names its parts, and that a part moves on another", () => {
    const names =
      "it names the part that moves and the part that it moves on, or null";
    for (const wrong of [
      { part: 5 },
      { part: "" },
      { part: undefined },
      { base: undefined },
      { base: "" },
      { base: 3 },
    ]) {
      assert.equal(
        jointProblem({ ...HINGE, ...wrong }),
        names,
        JSON.stringify(wrong),
      );
    }
    assert.equal(
      jointProblem({ ...HINGE, part: "box", base: "box" }),
      "a part moves on another",
    );
  });

  it("says what its axis is and how long it is at least", () => {
    const points = `from and to are points x, y and z within ${MAX_REACH} mm`;
    for (const wrong of [
      { from: [0, 0] },
      { from: "0,0,0" },
      { to: [0, 0, MAX_REACH + 1] },
      { to: undefined },
    ]) {
      assert.equal(
        jointProblem({ ...HINGE, ...wrong }),
        points,
        JSON.stringify(wrong),
      );
    }
    assert.equal(
      jointProblem({ ...HINGE, from: [0, 0, 0], to: [0.05, 0.05, 0] }),
      "from and to lie at least 0.1 mm apart",
    );
    assert.equal(
      jointProblem({ ...HINGE, from: [0, 0, 0], to: [0.1, 0, 0] }),
      null,
    );
    // The same point twice, far from the corner of the world.
    assert.equal(
      jointProblem({ ...HINGE, from: [10, 20, 30], to: [10, 20, 30] }),
      "from and to lie at least 0.1 mm apart",
    );
  });

  it("says how far a hinge turns, in degrees, and a slide moves, in mm", () => {
    for (const wrong of [
      { min: 10 },
      { max: -10 },
      { min: -361 },
      { max: 361 },
      { min: "-90" },
      { max: Number.NaN },
    ]) {
      assert.equal(
        jointProblem({ ...HINGE, ...wrong }),
        "min is at most 0 and max at least 0, within 360 degrees",
        JSON.stringify(wrong),
      );
    }
    const slide = { ...HINGE, kind: "slide" };
    assert.equal(jointProblem({ ...slide, max: 5000 }), null);
    assert.equal(
      jointProblem({ ...slide, min: 1 }),
      `min is at most 0 and max at least 0, within ${MAX_REACH} mm`,
    );
  });
});

describe("the problems of an assembly", () => {
  const right: Assembly = {
    parts: { box: FLAT, lid: { at: [0, 50, 43], facing: "up", turn: 0 } },
    thickness: 3,
    joints: { lid: HINGE },
  };

  it("are none for a right one, with or without a thickness or joints", () => {
    assert.equal(assemblyProblem(right), null);
    assert.equal(assemblyProblem({ parts: {} }), null);
    // From a veneer or a cardboard thinner than a mm to the thickest.
    for (const thickness of [0.4, MAX_ASSEMBLY_THICKNESS]) {
      assert.equal(assemblyProblem({ parts: {}, thickness }), null);
    }
    assert.equal(assemblyProblem({ parts: {}, joints: {} }), null);
  });

  it("say that it places its parts by their ids", () => {
    for (const raw of [
      null,
      undefined,
      "parts",
      7,
      {},
      { parts: null },
      { parts: 5 },
      { parts: [FLAT] },
    ]) {
      assert.equal(
        assemblyProblem(raw),
        "it places its parts by their ids",
        JSON.stringify(raw),
      );
    }
  });

  it("say how many parts it places at most, and how long their ids are", () => {
    const many = Object.fromEntries(
      Array.from({ length: MAX_ASSEMBLY_PARTS + 1 }, (_, at) => [
        `p${at}`,
        FLAT,
      ]),
    );
    assert.equal(
      assemblyProblem({ parts: many }),
      "it places at most 2000 parts",
    );
    const most = Object.fromEntries(Object.entries(many).slice(1));
    assert.equal(assemblyProblem({ parts: most }), null);
    for (const id of ["", "x".repeat(201)]) {
      assert.equal(
        assemblyProblem({ parts: { [id]: FLAT } }),
        "the id of each part is 1 to 200 characters",
      );
    }
    assert.equal(assemblyProblem({ parts: { ["x".repeat(200)]: FLAT } }), null);
  });

  it("say which part lies wrong and why", () => {
    assert.equal(
      assemblyProblem({ parts: { box: FLAT, lid: { ...FLAT, facing: "in" } } }),
      "the part lid is wrong: it faces up, down, front, back, left, right",
    );
  });

  it("say how thick its material is", () => {
    for (const thickness of [
      0,
      -3,
      MAX_ASSEMBLY_THICKNESS + 1,
      "3",
      Number.NaN,
      null,
    ]) {
      assert.equal(
        assemblyProblem({ parts: {}, thickness }),
        "its thickness is more than 0 and at most 500 mm",
        String(thickness),
      );
    }
  });

  it("say what is wrong with its joints", () => {
    for (const joints of [null, "lid", [HINGE]]) {
      assert.equal(
        assemblyProblem({ ...right, joints }),
        "its joints are named",
        JSON.stringify(joints),
      );
    }
    const many = Object.fromEntries(
      Array.from({ length: MAX_JOINTS + 1 }, (_, at) => [`j${at}`, HINGE]),
    );
    assert.equal(
      assemblyProblem({ ...right, joints: many }),
      "it has at most 100 joints",
    );
    const { j0: _, ...most } = many;
    assert.equal(assemblyProblem({ ...right, joints: most }), null);
    assert.equal(
      assemblyProblem({
        ...right,
        joints: { ["x".repeat(MAX_JOINT_NAME)]: HINGE },
      }),
      null,
    );
    for (const name of [" ", "x".repeat(MAX_JOINT_NAME + 1)]) {
      assert.equal(
        assemblyProblem({ ...right, joints: { [name]: HINGE } }),
        "the name of each joint is 1 to 60 characters",
      );
    }
    assert.equal(
      assemblyProblem({
        ...right,
        joints: { lid: HINGE, drawer: { ...HINGE, part: "drawer", min: 5 } },
      }),
      "the joint drawer is wrong: min is at most 0 and max at least 0, within 360 degrees",
    );
  });

  it("say what is wrong with the parts that it leaves out", () => {
    assert.equal(
      assemblyProblem({ ...right, left: { spare: "Ersatzteil" } }),
      null,
    );
    assert.equal(
      assemblyProblem({
        ...right,
        left: { ["x".repeat(200)]: "y".repeat(200) },
      }),
      null,
    );
    for (const left of [null, "spare", ["spare"]]) {
      assert.equal(
        assemblyProblem({ ...right, left }),
        "it leaves parts out by their ids",
        JSON.stringify(left),
      );
    }
    const many = Object.fromEntries(
      Array.from({ length: MAX_ASSEMBLY_PARTS + 1 }, (_, at) => [
        `p${at}`,
        "spare",
      ]),
    );
    assert.equal(
      assemblyProblem({ ...right, left: many }),
      "it leaves out at most 2000 parts",
    );
    for (const id of ["", "x".repeat(201)]) {
      assert.equal(
        assemblyProblem({ ...right, left: { [id]: "spare" } }),
        "the id of each part is 1 to 200 characters",
      );
    }
    for (const why of [3, " ", "y".repeat(MAX_LEFT_REASON + 1)]) {
      assert.equal(
        assemblyProblem({ ...right, left: { spare: why } }),
        "the part spare stays out with why, in 1 to 200 characters",
        JSON.stringify(why),
      );
    }
  });
});

describe("the assembly of a document", () => {
  const assembly: Assembly = {
    parts: { box: FLAT },
    thickness: 3,
    joints: { lid: { ...HINGE, part: "box", base: null } },
  };

  it("is set by one operation, and undone by its inverse", () => {
    const document = createDocument({ width: 300, height: 200 });
    const set = apply(document, { type: "set-assembly", assembly });
    assert.deepEqual(set.document.assembly, assembly);
    assert.deepEqual(set.inverse, { type: "set-assembly", assembly: null });
    const undone = apply(set.document, set.inverse);
    assert.equal("assembly" in undone.document, false);
    assert.deepEqual(undone.inverse, { type: "set-assembly", assembly });
  });

  it("replaces one that was there, which its inverse brings back", () => {
    const document = apply(createDocument(), {
      type: "set-assembly",
      assembly,
    }).document;
    const other: Assembly = { parts: { lid: FLAT } };
    const set = apply(document, { type: "set-assembly", assembly: other });
    assert.deepEqual(set.document.assembly, other);
    assert.deepEqual(set.inverse, { type: "set-assembly", assembly });
  });

  it("goes when it is set to none", () => {
    const document = apply(createDocument(), {
      type: "set-assembly",
      assembly,
    }).document;
    const none = apply(document, { type: "set-assembly", assembly: null });
    assert.equal("assembly" in none.document, false);
    // None where there was none stays none.
    const still = apply(none.document, {
      type: "set-assembly",
      assembly: null,
    });
    assert.equal("assembly" in still.document, false);
    assert.deepEqual(still.inverse, { type: "set-assembly", assembly: null });
  });

  it("is refused where it is wrong, with what is wrong", () => {
    const document = createDocument();
    assert.throws(
      () =>
        apply(document, {
          type: "set-assembly",
          assembly: { parts: { box: { ...FLAT, turn: 400 } } },
        }),
      (error: unknown) =>
        error instanceof DocumentError &&
        error.message ===
          "The assembly is wrong: the part box is wrong: it turns by a number of degrees from -360 to 360.",
    );
  });

  it("goes with the project file and comes back from it", () => {
    const document = apply(createDocument(), {
      type: "set-assembly",
      assembly,
    }).document;
    const opened = unpackProject(packProject(document, "test"));
    assert.deepEqual(opened.assembly, assembly);
    const plain = documentFrom(JSON.parse(JSON.stringify(createDocument())));
    assert.equal("assembly" in plain, false);
  });

  it("makes a file with a wrong one no project", () => {
    const saved = JSON.parse(
      JSON.stringify({ ...createDocument(), assembly: { parts: [] } }),
    );
    assert.throws(
      () => documentFrom(saved),
      /The assembly is wrong: it places its parts by their ids/,
    );
  });
});
