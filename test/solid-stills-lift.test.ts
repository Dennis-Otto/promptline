import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame, Vector } from "../src/shared/document/assembly.ts";
import type { ModelPart } from "../src/shared/solid/model.ts";
import {
  LEAST_LIFT,
  MOST_ALIKE,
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

/** A drum on legs, and staves round it, each standing off it at its own place. */
const DRUM = plate("drum", flat([-40, -40, 60], 80), 80, 80);
const LEG = plate("leg", standing([0, 0, 0], 60), 6, 60);
const STAVES = Array.from({ length: MOST_ALIKE + 2 }, (_, at) => ({
  ...plate(`stave-${at}`, flat([-36 + at * 9, -10, 63], 20), 5, 20),
  form: "stave",
}));

/** The plan of a step of a guide, which looks closely at small parts. */
function guideStep(
  parts: readonly ModelPart[],
  focus: readonly number[],
  more: Partial<StillAsk> = {},
) {
  const model = plateModel(parts);
  return stillPlan(
    model,
    stillOrder(
      model,
      parts.map((part) => part.id),
    ),
    { ...ASK, focus, detail: true, ...more },
  );
}

describe("many new parts of one shape", () => {
  const places = (count: number) =>
    Array.from({ length: count }, (_, at) => at + 3);

  it("show one lifted with its arrows, the others in their places, once they are more than a few", () => {
    const parts = [LEG, DRUM, ...STAVES];
    const plan = step(parts, places(STAVES.length));
    // All of them new, one of them lifted, and only its arrows.
    assert.equal(plan.focus.length, STAVES.length);
    const [lifted, ...more] = Object.keys(plan.moves);
    assert.deepEqual(more, []);
    assert.match(lifted ?? "", /^stave-\d$/);
    assert.ok(plan.arrows.length > 0 && plan.arrows.length <= 2);
    // The floor lies under what shows, not under where the others would have been.
    assert.equal(plan.floor, 0);
  });

  it("show the one that comes most toward the camera and up, as of the profiles round a tyre", () => {
    // Bars round a disc, four of each side, which go in from below, a side and above.
    const disc = plate("disc", standing([0, 20, 0], 60), 60, 60);
    const bar = (id: string, at: Vector, on: boolean) => ({
      ...plate(
        id,
        on ? flat(at, 20) : standing(at, 6),
        on ? 6 : 6,
        on ? 20 : 6,
      ),
      form: "bar",
    });
    const bars = [
      ...[0, 1, 2, 3].map((at) =>
        bar(`low-${at}`, [6 + at * 12, 10, -3], true),
      ),
      ...[0, 1, 2, 3].map((at) =>
        bar(`top-${at}`, [6 + at * 12, 10, 60], true),
      ),
    ];
    const plan = step([disc, ...bars], [2, 3, 4, 5, 6, 7, 8, 9]);
    const [lifted, ...more] = Object.keys(plan.moves);
    assert.deepEqual(more, []);
    assert.match(lifted ?? "", /^top-/);
    // From a corner above, as the tyre of a wheel, not right at its front.
    assert.equal(Math.abs(Math.abs(plan.yaw % (Math.PI / 2)) - Math.PI / 4), 0);
    assert.ok(((plan.moves[lifted as string] as Vector)[2] as number) > 0);
  });

  it("are all lifted while they are few, and those of another shape always", () => {
    const few = step(
      [LEG, DRUM, ...STAVES.slice(0, MOST_ALIKE)],
      places(MOST_ALIKE),
    );
    assert.equal(Object.keys(few.moves).length, MOST_ALIKE);
    const lid = plate("lid", flat([-40, 20, 63], 20), 80, 20);
    const both = step([LEG, DRUM, ...STAVES, lid], places(STAVES.length + 1));
    assert.equal(Object.keys(both.moves).length, 2);
    assert.ok("lid" in both.moves);
  });

  it("take what is glued on the resting ones with them", () => {
    const knobs = STAVES.map((stave, at) => ({
      ...plate(`knob-${at}`, flat([-35 + at * 9, 0, 66], 3), 3, 3),
      on: stave.id,
    }));
    const plan = step([LEG, DRUM, ...STAVES, ...knobs], places(STAVES.length));
    const moved = Object.keys(plan.moves).sort();
    assert.equal(moved.length, 2);
    assert.equal(moved[0]?.replace("knob", ""), moved[1]?.replace("stave", ""));
  });
});

describe("a close look at a small new part", () => {
  const PIN = plate("pin", flat([20, 20, 63], 5), 5, 5);

  it("shows it with its place, near to it, with a finer arrow, where the picture shows it small", () => {
    const parts = [LEG, DRUM, PIN];
    const plan = guideStep(parts, [3]);
    assert.ok(plan.detail);
    const move = plan.moves.pin as Vector;
    // Lifted straight up by its own size, not by that of the drum.
    assert.ok(move[2] >= LEAST_LIFT);
    const wide = step(parts, [3]);
    assert.ok(move[2] <= (wide.moves.pin as Vector)[2]);
    assert.ok(plan.detail.radius < plan.radius / 2);
    assert.ok(
      Math.abs(plan.detail.target[2] - (63 + 63 + move[2] + 3) / 2) < 3,
      `${plan.detail.target}`,
    );
    const [fine] = plan.arrows;
    const [coarse] = wide.arrows;
    assert.ok(fine && coarse && fine.thick <= coarse.thick);
    // Only where it was asked for, as render_3d doesn't.
    assert.equal(wide.detail, null);
  });

  it("is of the one nearest to the camera, in place where nothing is lifted", () => {
    const far = plate("far-pin", flat([-30, 30, 63], 5), 5, 5);
    const plan = guideStep([LEG, DRUM, far, PIN], [3, 4], {
      lift: false,
      look: "front-right",
    });
    const near = plan.detail?.target as Vector;
    // The pin at the right, which the camera from the front right is nearer to,
    // whichever comes first.
    assert.ok(near[0] > 0, `${near}`);
    const turned = guideStep([LEG, DRUM, PIN, far], [3, 4], {
      lift: false,
      look: "front-right",
    });
    assert.deepEqual(turned.detail, plan.detail);
  });

  it("is none of a part that shows large, and none that would show hardly more than the picture", () => {
    assert.equal(guideStep([LEG, DRUM], [2]).detail, null);
    // A chip on a strip of 44 mm: with its way, more than a third of all that shows.
    const chip = plate("chip", flat([0, 0, 3], 2), 2, 2);
    const strip = plate("strip", flat([-21, -2, 0], 6), 44, 6);
    assert.equal(guideStep([strip, chip], [2]).detail, null);
  });
});

describe("a look that shows the parts by their edges alone", () => {
  it("is told, whether of the new parts or of those that they go onto", () => {
    const wall = plate("wall", standing([0, 0, 0], 40), 40, 40);
    const shelf = plate("shelf", flat([0, 3, 20], 30), 40, 30);
    // From above, the wall is a line; from the front, the shelf is.
    assert.equal(guideStep([wall, shelf], [2], { look: "top" }).edgeOn, true);
    assert.equal(guideStep([wall, shelf], [2], { look: "front" }).edgeOn, true);
    assert.equal(
      guideStep([wall, shelf], [2], { look: "front-right" }).edgeOn,
      false,
    );
    assert.equal(guideStep([wall, shelf], [2]).edgeOn, false);
    // The first part alone goes onto nothing.
    assert.equal(guideStep([shelf], [1], { look: "top" }).edgeOn, false);
  });
});
