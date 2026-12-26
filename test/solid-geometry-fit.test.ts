import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  Joint,
  Placement,
  Vector,
} from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import {
  boxesHolding,
  FIT_LENGTH,
  FIT_SHARE,
  FIT_STEP,
  fitsWrong,
  heldInside,
  type PartFit,
  partFits,
  SQUARE_SHARE,
  slotsOf,
  squareShare,
} from "../src/shared/solid/fit.ts";
import {
  type BuiltGlue,
  type BuiltJoint,
  buildGlues,
  buildJoints,
  glueName,
  glueStep,
  groundSteps,
  JOINT_TOLERANCE,
  jointStep,
  jointStop,
  occurrenceOf,
  SWEEP_BUDGET,
  SWEEP_STEP,
  sweepSteps,
} from "../src/shared/solid/joints.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";
import { cpuClock } from "./cpu-time.ts";
import {
  BASE_PLACED,
  boxDesign,
  chosen,
  design,
  layer,
  moved,
  partsById,
  path,
  WALL_PLACED,
} from "./solid-geometry-fixtures.ts";

const PARTS = partsById(boxDesign());
const BASE = PARTS.base as SolidPart;
const WALL = PARTS.wall as SolidPart;

/** The fits of the base and the wall where they lie, in material of 3 mm. */
function fits(base: Placement, wall: Placement): PartFit[] {
  return partFits([chosen(BASE, base), chosen(WALL, wall)], 3);
}

/** A fit that is right, but for what a test changes. */
const RIGHT: PartFit = {
  name: "Part",
  slots: 40,
  empty: 0,
  inside: 0,
  below: 0,
  touches: true,
};

describe("the fit of the assembled parts", () => {
  it("names the parts that hold the fingers of one that lies wrong, and those it touches where none does", () => {
    // The wall 2 mm too deep, its edge in the base and the finger under it.
    const deep = { ...WALL_PLACED, at: [20, 0, 40] } as unknown as Placement;
    const placed = [
      chosen(BASE, BASE_PLACED),
      chosen(WALL, deep),
      chosen(BASE, { ...BASE_PLACED, at: [500, 0, 3] } as Placement, "Far"),
    ];
    assert.deepEqual(heldInside(placed, 1, 3), ["Base"]);
    assert.deepEqual(
      heldInside([chosen(BASE, BASE_PLACED), chosen(WALL, WALL_PLACED)], 1, 3),
      ["Base"],
    );
    assert.deepEqual(heldInside(placed, 2, 3), []);
  });

  it("takes points 1 mm apart, and counts 3 mm of misfit, of which a tenth of the slots may be empty", () => {
    assert.deepEqual([FIT_STEP, FIT_LENGTH, FIT_SHARE], [1, 3, 0.1]);
  });

  it("finds the finger of the wall in the slot of the base, and the base in the gaps of the wall", () => {
    const [base, wall] = fits(BASE_PLACED, WALL_PLACED);
    // The base's slot is 10 mm long; the wall's gaps beside its finger 20 mm each.
    assert.deepEqual(base, {
      name: "Base",
      slots: 10,
      empty: 0,
      inside: 0,
      below: 0,
      touches: true,
    });
    assert.deepEqual(wall, {
      name: "Wall",
      slots: 40,
      empty: 0,
      inside: 0,
      below: 0,
      touches: true,
    });
    assert.equal(fitsWrong(base as PartFit), false);
    assert.equal(fitsWrong(wall as PartFit), false);
  });

  it("finds a wall moved along the edge: the slot empty, the finger in the base", () => {
    const [base, wall] = fits(BASE_PLACED, { ...WALL_PLACED, at: [10, 0, 43] });
    assert.deepEqual(
      [
        base?.slots,
        base?.empty,
        base?.inside,
        wall?.slots,
        wall?.empty,
        wall?.inside,
      ],
      [10, 10, 10, 40, 20, 10],
    );
    assert.equal(fitsWrong(base as PartFit), true);
    assert.equal(fitsWrong(wall as PartFit), true);
  });

  it("finds a base turned the wrong way round: its slot at the back", () => {
    const [base, wall] = fits(
      { at: [50, 0, 3], facing: "up", turn: 180 },
      WALL_PLACED,
    );
    assert.deepEqual(
      [base?.empty, base?.inside, wall?.empty, wall?.inside],
      [10, 10, 0, 10],
    );
    assert.equal(fitsWrong(base as PartFit), true);
  });

  it("finds a wall that reaches below the floor, into the base", () => {
    const [base, wall] = fits(BASE_PLACED, { ...WALL_PLACED, at: [0, 0, 41] });
    assert.equal(wall?.below, 2);
    assert.equal(wall?.empty, 40);
    assert.ok((base?.inside as number) >= FIT_LENGTH);
    assert.equal(fitsWrong(wall as PartFit), true);
  });

  it("finds a stem in the middle of an edge inside another part, as those of the mirrors of a windscreen beside the notches of its walls", () => {
    // A plate with an ear on a stem, beyond its box's edges, and a wall with a hole
    // that the stem goes through, between the ear and the plate.
    const parts = partsById(
      design([
        [
          layer("cut", "cut"),
          [
            path("shield", "M10 0 H60 V20 H10 V12 H5 V18 H0 V2 H5 V8 H10 Z", {
              name: "Shield",
            }),
            path("wall", "M0 0 H40 V23 H0 Z M17.5 9.5 H22.5 V13.5 H17.5 Z", {
              name: "Wall",
              transform: moved(0, 40),
            }),
          ],
        ],
      ]),
    );
    const placed = (by: number) =>
      partFits(
        [
          chosen(parts.shield as SolidPart, {
            at: [-10, 20 + by, 13],
            facing: "up",
            turn: 0,
          }),
          chosen(parts.wall as SolidPart, {
            at: [-2, -10, 23],
            facing: "right",
            turn: 0,
          }),
        ],
        3,
      );
    const [shield, wall] = placed(0);
    assert.deepEqual(
      [shield?.inside, wall?.inside, shield?.touches],
      [0, 0, true],
    );
    // 4 mm along the wall, the stem lies in its material beside the hole.
    const [moved4] = placed(4);
    assert.ok((moved4?.inside as number) >= FIT_LENGTH, `${moved4?.inside}`);
    assert.equal(fitsWrong(moved4 as PartFit), true);
  });

  it("finds parts that touch nothing", () => {
    const [base, wall] = fits(BASE_PLACED, {
      ...WALL_PLACED,
      at: [200, 0, 43],
    });
    assert.equal(base?.touches, false);
    assert.equal(wall?.touches, false);
    assert.equal(fitsWrong(wall as PartFit), true);
    const [alone] = partFits([chosen(BASE, BASE_PLACED)], 3);
    assert.deepEqual(alone, {
      name: "Base",
      slots: 10,
      empty: 10,
      inside: 0,
      below: 0,
      touches: false,
    });
  });

  it("counts parts 0.2 mm apart as touching, but not farther", () => {
    const near = fits(BASE_PLACED, { ...WALL_PLACED, at: [50.2, 0, 43] });
    assert.equal(near[0]?.touches, true);
    const far = fits(BASE_PLACED, { ...WALL_PLACED, at: [50.3, 0, 43] });
    assert.equal(far[0]?.touches, false);
  });

  it("finds no slots on a round part, as a wheel: the corners of its box are none", () => {
    const circle = Array.from({ length: 64 }, (_, at): [number, number] => [
      10 + 10 * Math.cos((at / 64) * 2 * Math.PI),
      10 + 10 * Math.sin((at / 64) * 2 * Math.PI),
    ]);
    const wheel: SolidPart = {
      ...BASE,
      name: "Wheel",
      box: { x: 0, y: 0, width: 20, height: 20 },
      outline: circle,
      holeLines: [],
    };
    assert.ok(squareShare(circle) < SQUARE_SHARE);
    assert.equal(squareShare(BASE.outline), 1);
    const [fit] = partFits([chosen(wheel, BASE_PLACED)], 3);
    assert.equal(fit?.slots, 0);
    assert.equal(fit?.empty, 0);
  });

  it("finds no slots in the rounded corners of a base", () => {
    // A base of 100 by 60 mm whose corners round off by 6 mm.
    const corner = (cx: number, cy: number, from: number): Point[] =>
      Array.from({ length: 9 }, (_, at) => {
        const angle = ((from + at * 11.25) * Math.PI) / 180;
        return [cx + 6 * Math.cos(angle), cy + 6 * Math.sin(angle)];
      });
    const outline = [
      ...corner(94, 6, 270),
      ...corner(94, 54, 0),
      ...corner(6, 54, 90),
      ...corner(6, 6, 180),
    ];
    const rounded: SolidPart = {
      ...BASE,
      name: "Sockel",
      box: { x: 0, y: 0, width: 100, height: 60 },
      outline,
      holeLines: [],
    };
    assert.ok(squareShare(outline) >= SQUARE_SHARE);
    const [fit] = partFits([chosen(rounded, BASE_PLACED)], 3);
    assert.equal(fit?.slots, 0);
    assert.equal(fit?.empty, 0);
  });

  it("takes the name that the build gives a part", () => {
    const [fit] = partFits([chosen(BASE, BASE_PLACED, "Base 2")], 3);
    assert.equal(fit?.name, "Base 2");
  });
});

describe("the parts round a point of the world", () => {
  /** The boxes that hold a point, each looked at, as the fit looked before. */
  const eachBox = (
    boxes: readonly { min: Vector; max: Vector }[],
    [x, y, z]: Vector,
  ) =>
    boxes.flatMap(({ min, max }, at) =>
      x >= min[0] - 1e-6 &&
      x <= max[0] + 1e-6 &&
      y >= min[1] - 1e-6 &&
      y <= max[1] + 1e-6 &&
      z >= min[2] - 1e-6 &&
      z <= max[2] + 1e-6
        ? [at]
        : [],
    );

  it("are those whose boxes hold it, a hair round each, by a grid of the boxes", () => {
    let seed = 11;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const boxes = Array.from({ length: 300 }, () => {
      const min: Vector = [random() * 400, random() * 400, random() * 50];
      return {
        min,
        max: [
          min[0] + random() * 60,
          min[1] + random() * 3,
          min[2] + random() * 40,
        ] as Vector,
      };
    });
    // One round all of them, one at no place, and one along an edge of another.
    boxes.push({ min: [-10, -10, -10], max: [500, 500, 100] });
    boxes.push({ min: [Number.NaN, 0, 0], max: [1, 1, 1] });
    boxes.push({ min: [400, 0, 0], max: [410, 3, 3] });
    const holding = boxesHolding(boxes);
    const points: Vector[] = [
      ...Array.from(
        { length: 500 },
        (): Vector => [random() * 450, random() * 450, random() * 90],
      ),
      [400 - 5e-7, 1, 1],
      [410 + 5e-7, 3, 3],
      [410 + 2e-6, 3, 3],
      [Number.NaN, 0, 0],
    ];
    for (const point of points) {
      assert.deepEqual(holding(point), eachBox(boxes, point));
    }
    assert.deepEqual(boxesHolding([])([0, 0, 0]), []);
  });

  it("take as long for the parts of an assembly together as each alone, not their square", () => {
    // 150 walls lying flat in rows, each point of each in the plane of all the others:
    // before, each point was tested against every other part, 20 times as long.
    const placed = Array.from({ length: 150 }, (_, at) =>
      chosen(WALL, {
        at: [(at % 20) * 60, Math.floor(at / 20) * 60, 3],
        facing: "up",
        turn: 0,
      }),
    );
    // The quickest of two runs, as a busy computer slows one now and then.
    const best = (work: () => void) =>
      Math.min(
        ...[0, 1].map(() => {
          const spent = cpuClock();
          work();
          return spent();
        }),
      );
    const alone = best(() => {
      for (const one of placed) {
        partFits([one], 3);
      }
    });
    const together = best(() => partFits(placed, 3));
    assert.ok(
      together < alone * 4 + 50,
      `The fit of 150 parts took ${Math.round(together)} ms, each alone ${Math.round(alone)} ms.`,
    );
  });
});

describe("a fit that shows a part lying wrong", () => {
  it("is none for a part whose slots are full and which touches another", () => {
    assert.equal(fitsWrong(RIGHT), false);
  });

  it("has slots empty for 3 mm and more than a tenth of them", () => {
    assert.equal(fitsWrong({ ...RIGHT, empty: 2 }), false);
    // 3 mm of 40 is less than a tenth, as the rounded ends of slots leave.
    assert.equal(fitsWrong({ ...RIGHT, empty: 3 }), false);
    assert.equal(fitsWrong({ ...RIGHT, empty: 5 }), true);
    assert.equal(fitsWrong({ ...RIGHT, slots: 10, empty: 3 }), true);
  });

  it("has 3 mm inside another part, or reaches below the floor", () => {
    assert.equal(fitsWrong({ ...RIGHT, inside: 2 }), false);
    assert.equal(fitsWrong({ ...RIGHT, inside: 3 }), true);
    assert.equal(fitsWrong({ ...RIGHT, below: 0.2 }), false);
    assert.equal(fitsWrong({ ...RIGHT, below: 0.3 }), true);
  });

  it("touches no other part", () => {
    assert.equal(fitsWrong({ ...RIGHT, touches: false }), true);
  });
});

/** The lid of a box as a part of its own, the wall's outline under another id. */
const LID: SolidPart = { ...WALL, id: "lid", name: "Lid" };

/** The base, the wall and the lid, where they lie. */
const CHOSEN: readonly ChosenPart[] = [
  chosen(BASE, BASE_PLACED),
  chosen(WALL, WALL_PLACED),
  chosen(LID, { at: [0, 50, 46], facing: "up", turn: 0 }),
];

/** A hinge of the lid on the wall, about the wall's top edge, opening 110 degrees. */
const HINGE: Joint = {
  kind: "hinge",
  part: "lid",
  base: "wall",
  from: [0, 3, 43],
  to: [50, 3, 43],
  min: 0,
  max: 110,
};

/** A slide of the wall on the world, along y, 5 mm back and 20 forward. */
const SLIDE: Joint = {
  kind: "slide",
  part: "wall",
  base: null,
  from: [0, 0, 0],
  to: [0, 4, 3],
  min: -5,
  max: 20,
};

describe("the joints that the build makes", () => {
  it("name each placement of a part with its number", () => {
    assert.equal(occurrenceOf("Lid"), "Lid:1");
  });

  it("take the names of their parts, and a part that stays for the world", () => {
    const { built, left } = buildJoints({ hinge: HINGE, slide: SLIDE }, CHOSEN);
    assert.deepEqual(built, [
      { name: "hinge", joint: HINGE, part: "Lid", base: "Wall", glued: [] },
      { name: "slide", joint: SLIDE, part: "Wall", base: "Base", glued: [] },
    ]);
    assert.deepEqual(left, []);
  });

  it("leave out those whose parts aren't placed", () => {
    const { built, left } = buildJoints(
      {
        drawer: { ...SLIDE, part: "drawer" },
        loose: { ...HINGE, base: "shelf" },
        hinge: HINGE,
      },
      CHOSEN,
    );
    assert.deepEqual(
      built.map((each) => each.name),
      ["hinge"],
    );
    assert.deepEqual(left, [{ name: "drawer" }, { name: "loose" }]);
  });

  it("leave out a joint on the world where every part moves", () => {
    const { built, left } = buildJoints(
      {
        slide: SLIDE,
        lid: { ...HINGE, base: null },
        base: { ...SLIDE, part: "base" },
      },
      CHOSEN,
    );
    assert.deepEqual(built, []);
    assert.deepEqual(left, [
      { name: "slide" },
      { name: "lid" },
      { name: "base" },
    ]);
  });

  it("ground the parts that stay and free those that move", () => {
    const { built } = buildJoints({ hinge: HINGE }, CHOSEN);
    assert.deepEqual(groundSteps(CHOSEN, built), [
      {
        command: "occurrence.ground",
        params: { occurrence: "Base:1", grounded: true },
      },
      {
        command: "occurrence.ground",
        params: { occurrence: "Wall:1", grounded: true },
      },
      {
        command: "occurrence.ground",
        params: { occurrence: "Lid:1", grounded: false },
      },
    ]);
  });

  it("make a hinge turn about its axis and a slide move along it, held as built", () => {
    const { built } = buildJoints({ hinge: HINGE, slide: SLIDE }, CHOSEN);
    const [hinge, slide] = built as [BuiltJoint, BuiltJoint];
    assert.deepEqual(jointStep(hinge), {
      command: "joint.as_built",
      params: {
        type: "revolute",
        a: "Wall:1",
        b: "Lid:1",
        at: { occurrence: "Wall:1", point: [0, 3, 43], z: [1, 0, 0] },
        name: "hinge",
        limits: [[0, 110]],
        quiet: true,
      },
    });
    const step = jointStep(slide);
    assert.equal(step.params.type, "slider");
    assert.equal(step.params.a, "Base:1");
    // The axis of length 1, from 0, 0, 0 toward 0, 4, 3.
    assert.deepEqual((step.params.at as { z: number[] }).z, [0, 0.8, 0.6]);
    assert.deepEqual(step.params.limits, [[-5, 20]]);
    // From one point toward the other, wherever they lie: 6 mm left, 2 up, 3 back.
    const slanted = jointStep({
      ...hinge,
      joint: { ...HINGE, from: [10, 5, 7], to: [4, 8, 9] },
    });
    assert.deepEqual((slanted.params.at as { z: number[] }).z, [
      -6 / 7,
      3 / 7,
      2 / 7,
    ]);
  });
});

describe("the sweeps of a joint", () => {
  const { built } = buildJoints({ hinge: HINGE, slide: SLIDE }, CHOSEN);
  const [hinge, slide] = built as [BuiltJoint, BuiltJoint];

  it("go toward each limit that isn't 0, the part against the others only", () => {
    assert.deepEqual(sweepSteps(hinge, ["Base", "Wall", "Lid"]), [
      {
        side: "max",
        step: {
          command: "joint.sweep",
          params: {
            joint: "hinge",
            from: 0,
            to: 110,
            occurrences: ["Lid:1"],
            against: ["Base:1", "Wall:1"],
            step: SWEEP_STEP.hinge,
            refine: 0.05,
            budget_s: SWEEP_BUDGET,
          },
        },
      },
    ]);
  });

  it("go both ways for a joint that moves both ways, in steps of mm for a slide", () => {
    const steps = sweepSteps(slide, ["Base", "Wall", "Lid"]);
    assert.deepEqual(
      steps.map((each) => [
        each.side,
        each.step.params.to,
        each.step.params.step,
      ]),
      [
        ["min", -5, 1],
        ["max", 20, 1],
      ],
    );
    assert.deepEqual(steps[0]?.step.params.against, ["Base:1", "Lid:1"]);
    assert.deepEqual(SWEEP_STEP, { hinge: 0.5, slide: 1 });
  });

  it("are none for a joint held at 0 both ways", () => {
    assert.deepEqual(
      sweepSteps({ ...hinge, joint: { ...HINGE, max: 0 } }, ["Base"]),
      [],
    );
  });
});

describe("where a joint stops", () => {
  const { built } = buildJoints({ hinge: HINGE, slide: SLIDE }, CHOSEN);
  const [hinge, slide] = built as [BuiltJoint, BuiltJoint];

  it("is nowhere where it reaches its limit, or within the tolerance of it", () => {
    assert.equal(JOINT_TOLERANCE, 0.5);
    assert.equal(jointStop(hinge, "max", {}), null);
    assert.equal(jointStop(hinge, "max", { stopped_at: null }), null);
    assert.equal(jointStop(hinge, "max", { stopped_at: 110 }), null);
    assert.equal(jointStop(hinge, "max", { stopped_at: 109.5 }), null);
    assert.equal(jointStop(slide, "min", { stopped_at: -4.6 }), null);
  });

  it("says how far it got and the part that it ran into, whichever side SolidCraft names", () => {
    assert.deepEqual(
      jointStop(hinge, "max", {
        stopped_at: 87.46,
        stopped_by: { a: "Lid:1", b: "Base:1" },
      }),
      { side: "max", reached: 87.5, by: "Base" },
    );
    assert.deepEqual(
      jointStop(slide, "min", {
        stopped_at: -2.04,
        stopped_by: { a: "Lid:1", b: "Wall:1" },
      }),
      { side: "min", reached: -2, by: "Lid" },
    );
  });

  it("names no part where SolidCraft ran out of time or names none it knows", () => {
    for (const stopped_by of [
      null,
      undefined,
      "Base:1",
      { a: 5, b: "Base:1" },
      { a: "Lid:1", b: 7 },
      {},
    ]) {
      assert.deepEqual(
        jointStop(hinge, "max", { stopped_at: 30, stopped_by }),
        { side: "max", reached: 30, by: null },
        JSON.stringify(stopped_by),
      );
    }
  });
});

describe("the parts glued on others", () => {
  /** A hook glued on the lid, a block glued on the hook, and the lid hinged on the wall. */
  const HOOK: SolidPart = { ...WALL, id: "hook", name: "Hook" };
  const BLOCK: SolidPart = { ...WALL, id: "block", name: "Block" };
  const GLUED: readonly ChosenPart[] = [
    chosen(BASE, BASE_PLACED),
    chosen(HOOK, { at: [10, 10, 40], facing: "front", turn: 0, on: "lid" }),
    chosen(WALL, WALL_PLACED),
    chosen(LID, { at: [0, 50, 46], facing: "up", turn: 0 }),
    chosen(BLOCK, { at: [10, 16, 40], facing: "down", turn: 0, on: "hook" }),
  ];

  it("hold each by a joint of its own name, on the part that it is glued on", () => {
    const { built, left } = buildGlues(GLUED);
    assert.deepEqual(built, [
      { name: "Glued Hook", part: "Hook", base: "Lid" },
      { name: "Glued Block", part: "Block", base: "Hook" },
    ]);
    assert.deepEqual(left, []);
    assert.equal(glueName("Hook"), "Glued Hook");
    assert.deepEqual(glueStep(built[0] as BuiltGlue), {
      command: "joint.as_built",
      params: {
        type: "rigid",
        a: "Lid:1",
        b: "Hook:1",
        name: "Glued Hook",
        quiet: true,
      },
    });
  });

  it("leave out a part glued on a part that isn't built, or on itself", () => {
    const { built, left } = buildGlues([
      chosen(BASE, { ...BASE_PLACED, on: "shelf" }),
      chosen(LID, { at: [0, 50, 46], facing: "up", turn: 0, on: "lid" }),
    ]);
    assert.deepEqual(built, []);
    assert.deepEqual(left, [{ name: "Glued Base" }, { name: "Glued Lid" }]);
  });

  it("move with the part that a joint moves, and stay free of the ground", () => {
    const glues = buildGlues(GLUED).built;
    const { built } = buildJoints(
      { hinge: HINGE, slide: { ...SLIDE, part: "base" } },
      GLUED,
      glues,
    );
    const [hinge, slide] = built as [BuiltJoint, BuiltJoint];
    // The parts glued on the lid, and on those in turn.
    assert.deepEqual(hinge.glued, ["Hook", "Block"]);
    // The base moves on the world: the wall stays for it, not a glued part.
    assert.equal(slide.base, "Wall");
    assert.deepEqual(slide.glued, []);
    assert.deepEqual(
      groundSteps(GLUED, built, glues).map((step) => step.params.grounded),
      [false, false, true, false, false],
    );
    // The lid sweeps with what is glued on it, against the others.
    const [sweep] = sweepSteps(hinge, ["Base", "Hook", "Wall", "Lid", "Block"]);
    assert.deepEqual(sweep?.step.params.occurrences, [
      "Lid:1",
      "Hook:1",
      "Block:1",
    ]);
    assert.deepEqual(sweep?.step.params.against, ["Base:1", "Wall:1"]);
    // Listed before the part that it is glued on, a part goes along all the same.
    assert.deepEqual(
      buildJoints({ hinge: HINGE }, GLUED, [...glues].reverse()).built[0]
        ?.glued,
      ["Hook", "Block"],
    );
    // What a glued part runs into stops the lid.
    assert.deepEqual(
      jointStop(hinge, "max", {
        stopped_at: 3,
        stopped_by: { a: "Hook:1", b: "Wall:1" },
      }),
      { side: "max", reached: 3, by: "Wall" },
    );
  });

  it("make no rings of their own, glued round on each other", () => {
    const ring = buildGlues([
      chosen(HOOK, { at: [0, 0, 0], facing: "up", turn: 0, on: "block" }),
      chosen(BLOCK, { at: [0, 0, 0], facing: "up", turn: 0, on: "hook" }),
      chosen(LID, { at: [0, 50, 46], facing: "up", turn: 0 }),
    ]).built;
    const { built } = buildJoints(
      { hinge: { ...HINGE, part: "hook", base: null } },
      [
        chosen(HOOK, { at: [0, 0, 0], facing: "up", turn: 0, on: "block" }),
        chosen(BLOCK, { at: [0, 0, 0], facing: "up", turn: 0, on: "hook" }),
        chosen(LID, { at: [0, 50, 46], facing: "up", turn: 0 }),
      ],
      ring,
    );
    assert.deepEqual(built[0]?.glued, ["Block"]);
    assert.equal(built[0]?.base, "Lid");
  });
});

describe("the slots along an edge", () => {
  const T = true;
  const F = false;
  const all = () => true;
  it("are gaps between fingers, or open toward a corner, with straight walls", () => {
    // Between two fingers.
    assert.deepEqual(slotsOf([F, F, T, T, F, F], [T, T, F, F, T, T], all), [
      F,
      F,
      T,
      T,
      F,
      F,
    ]);
    // Open toward a corner whose notch the other edge has.
    assert.deepEqual(slotsOf([F, T, T, F], [F, F, F, T], all), [F, T, T, F]);
    // An edge that is all gap.
    assert.deepEqual(slotsOf([T, T], [F, F], all), [T, T]);
  });

  it("leave out the gaps of a rounded corner, which the material comes back to slowly", () => {
    // Material at the middle of the edge's depth, but none right at the edge yet.
    assert.deepEqual(
      slotsOf([T, T, F, F], [F, F, T, T], (at) => at >= 3),
      [F, F, F, F],
    );
    // A run past a point without material that the material comes back before.
    assert.deepEqual(slotsOf([F, F, T, F], [T, F, F, T], all), [F, F, F, F]);
  });
});

describe("the parts that go along with a joint", () => {
  const chosen = ["Box", "Lid", "Knob", "Cap"].map((name) => ({
    name,
    part: { id: name.toLowerCase() },
  })) as unknown as Parameters<typeof buildJoints>[1];
  const lid = {
    kind: "hinge",
    part: "lid",
    base: "box",
    from: [10, 20, 30],
    to: [10, 60, 0],
    min: 0,
    max: 90,
  } as unknown as Joint;

  it("are those glued on its part, and on those in turn, in whatever order they come", () => {
    // The cap on the knob comes before the knob on the lid.
    const { built, left } = buildJoints({ Hinge: lid }, chosen, [
      { name: "Glue 1", part: "Cap", base: "Knob" },
      { name: "Glue 2", part: "Knob", base: "Lid" },
    ]);
    assert.deepEqual(left, []);
    assert.deepEqual(built[0]?.glued.toSorted(), ["Cap", "Knob"]);
  });

  it("turn about the way from one end of the axis to the other, wherever it begins", () => {
    const [built] = buildJoints({ Hinge: lid }, chosen).built;
    assert.ok(built);
    const { at } = jointStep(built).params as {
      at: { point: readonly number[]; z: readonly number[] };
    };
    assert.deepEqual(at.point, [10, 20, 30]);
    assert.deepEqual(at.z, [0, 0.8, -0.6]);
  });
});
