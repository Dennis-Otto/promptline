import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Joint, Placement } from "../src/shared/document/assembly.ts";
import type { Point } from "../src/shared/document/path-data.ts";
import type { ChosenPart } from "../src/shared/solid/build.ts";
import {
  freeMoves,
  glueGroups,
  holeShape,
  moveProblems,
} from "../src/shared/solid/moves.ts";
import type { SolidPart } from "../src/shared/solid/parts.ts";

/** A circle round a middle, as 32 short lines. */
function circle(x: number, y: number, radius: number): Point[] {
  return Array.from(
    { length: 32 },
    (_, at): Point => [
      x + radius * Math.cos((at * Math.PI) / 16),
      y + radius * Math.sin((at * Math.PI) / 16),
    ],
  );
}

/** A rectangle by its corner and size. */
function rectangle(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ] as Point[];
}

/** Points that count how often one goes over them. */
function counted(points: Point[]): { points: Point[]; times: () => number } {
  let times = 0;
  return {
    points: new Proxy(points, {
      get(target, key) {
        times += key === "0" ? 1 : 0;
        return Reflect.get(target, key);
      },
    }),
    times: () => times,
  };
}

/** A slot as long as given along x, round at its ends, about a middle. */
function slot(x: number, y: number, length: number, width: number): Point[] {
  const radius = width / 2;
  const end = (centre: number, from: number): Point[] =>
    Array.from(
      { length: 9 },
      (_, at): Point => [
        centre + radius * Math.cos(from + (at * Math.PI) / 8),
        y + radius * Math.sin(from + (at * Math.PI) / 8),
      ],
    );
  return [
    ...end(x + length / 2 - radius, -Math.PI / 2),
    ...end(x - length / 2 + radius, Math.PI / 2),
  ];
}

/** A part of the plates by its outline and holes, as the build takes it. */
function part(id: string, outline: Point[], holes: Point[][] = []): SolidPart {
  const xs = outline.map((point) => point[0]);
  const ys = outline.map((point) => point[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return {
    id,
    name: id,
    plate: 0,
    box: {
      x,
      y,
      width: Math.max(...xs) - x,
      height: Math.max(...ys) - y,
    },
    outline,
    holeLines: holes,
  } as unknown as SolidPart;
}

/** A part placed face up with the top left corner of its box at a point, glued on another or not. */
function placed(each: SolidPart, at: Placement["at"], on?: string): ChosenPart {
  return {
    part: each,
    name: each.name,
    placement: { at, facing: "up", turn: 0, ...(on ? { on } : {}) },
  };
}

// A front of 6 mm, face up with its top at z = 6: a round hole whose middle lies at
// (30, 30) in the world, a slot along x round (70, 30), a mortise filled by a tab, and a
// square hole that holds a pin fast.
const FRONT = part("Front", rectangle(0, 0, 100, 60), [
  circle(30, 30, 7),
  slot(70, 30, 13.6, 6.6),
  rectangle(20, 44, 20, 6),
  rectangle(85, 5, 5, 5.5),
]);
const front = placed(FRONT, [0, 60, 6]);
// A hub round, 13.5 mm across, in the round hole; a pin 6 mm square at the left end of
// the slot; a tab that fills the mortise.
const hub = (on?: string) =>
  placed(part("Hub", circle(206.75, 6.75, 6.75)), [23.25, 36.75, 6], on);
const pin = placed(part("Pin", rectangle(300, 0, 6, 6)), [64, 33, 6]);
const tab = placed(part("Tab", rectangle(400, 0, 20, 6)), [20, 16, 6]);

/** A joint of a part on another, or on the world, from one point to another. */
function joint(
  kind: Joint["kind"],
  moving: string,
  from: Joint["from"],
  to: Joint["to"],
  range: [number, number],
  base: string | null = null,
): Joint {
  return { kind, part: moving, base, from, to, min: range[0], max: range[1] };
}

const TURN = joint("hinge", "Hub", [30, 30, 0], [30, 30, 10], [-180, 180]);
const SLIDE = joint("slide", "Pin", [0, 30, 3], [10, 30, 3], [0, 7.6]);

describe("the shapes of the holes", () => {
  it("knows a round hole, a slot along its way, and neither", () => {
    assert.deepEqual(holeShape(circle(30, 30, 7)), {
      kind: "round",
      centre: [30, 30],
      radius: 7,
    });
    const along = holeShape(slot(70, 30, 13.6, 6.6));
    assert.equal(along?.kind, "slot");
    assert.ok(
      along?.kind === "slot" &&
        Math.abs(along.length - 13.6) < 0.01 &&
        Math.abs(along.width - 6.6) < 0.1 &&
        Math.abs(Math.abs(along.along[0]) - 1) < 1e-9 &&
        Math.abs(along.centre[0] - 70) < 0.01,
    );
    // As far to the right as down makes no difference for one, but elsewhere it does.
    assert.deepEqual(holeShape(circle(40, 25, 7)), {
      kind: "round",
      centre: [40, 25],
      radius: 7,
    });
    // A slot turned by 30° about its middle keeps its middle and its size.
    const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    const tilted = holeShape(
      slot(0, 0, 20, 6).map(
        ([x, y]): Point => [50 + x * cos - y * sin, 20 + x * sin + y * cos],
      ),
    );
    assert.ok(tilted?.kind === "slot");
    for (const [value, wanted] of [
      [tilted.centre[0], 50],
      [tilted.centre[1], 20],
      [tilted.along[1] / tilted.along[0], sin / cos],
      [tilted.length, 20],
      [tilted.width, 6],
    ] as const) {
      assert.ok(Math.abs(value - wanted) < 0.1, `${value} for ${wanted}`);
    }
    // A slot turned by 45° runs that way.
    const turned = slot(0, 0, 20, 6).map(
      ([x, y]): Point => [(x - y) / Math.SQRT2, (x + y) / Math.SQRT2],
    );
    const diagonal = holeShape(turned);
    assert.ok(
      diagonal?.kind === "slot" &&
        Math.abs(Math.abs(diagonal.along[0]) - Math.SQRT1_2) < 0.01,
    );
    // A square, a short rectangle, a hairline and an L are neither.
    assert.equal(holeShape(rectangle(0, 0, 6, 6)), null);
    assert.equal(holeShape(rectangle(0, 0, 10, 8)), null);
    assert.equal(holeShape(rectangle(0, 0, 20, 0.5)), null);
    assert.equal(
      holeShape([
        [0, 0],
        [30, 0],
        [30, 4],
        [4, 4],
        [4, 30],
        [0, 30],
      ]),
      null,
    );
  });

  it("goes over the points of an outline once, however often it is asked", () => {
    const outline = counted(circle(30, 30, 7));
    const shape = holeShape(outline.points);
    const times = outline.times();
    assert.ok(times > 0);
    assert.equal(holeShape(outline.points), shape);
    assert.equal(outline.times(), times);
    // Neither round nor a slot is an answer as well.
    const neither = counted(rectangle(0, 0, 6, 6));
    assert.equal(holeShape(neither.points), null);
    const once = neither.times();
    assert.equal(holeShape(neither.points), null);
    assert.equal(neither.times(), once);
  });
});

describe("the parts glued together", () => {
  it("takes each chain of glue as one group", () => {
    const a = placed(part("a", rectangle(0, 0, 1, 1)), [0, 0, 0], "b");
    const b = placed(part("b", rectangle(0, 0, 1, 1)), [0, 0, 0], "c");
    const c = placed(part("c", rectangle(0, 0, 1, 1)), [0, 0, 0]);
    const d = placed(part("d", rectangle(0, 0, 1, 1)), [0, 0, 0], "c");
    const group = glueGroups([a, b, c, d]);
    assert.equal(group("a"), group("d"));
    assert.equal(group("b"), group("c"));
    assert.notEqual(group("a"), group("Front"));
  });
});

describe("the parts that move", () => {
  it("turns a part in a round hole and slides one in a slot, all the way, but not a tab", () => {
    const moves = freeMoves([front, hub(), pin, tab], 6);
    assert.deepEqual(
      moves.map((move) => [
        move.motion,
        move.part.name,
        move.base.name,
        move.at.map((value) => Math.round(value * 10) / 10),
        move.along.map((value) => Math.round(value * 100) / 100 + 0),
        move.reach,
      ]),
      [
        ["turn", "Hub", "Front", [30, 30, 3], [0, 0, 1], 360],
        ["slide", "Pin", "Front", [70, 30, 3], [1, 0, 0], 7.6],
      ],
    );
    // Glued in, it holds fast.
    assert.deepEqual(freeMoves([front, hub("Front")], 6), []);
  });

  it("names a part that moves without a joint, and a joint that moves it only part of the way", () => {
    assert.deepEqual(moveProblems([front, hub(), pin], 6, {}), [
      { kind: "turns-free", part: "Hub", base: "Front" },
      { kind: "slides-free", part: "Pin", base: "Front", length: 7.6 },
    ]);
    assert.deepEqual(
      moveProblems([front, hub(), pin], 6, { Wheel: TURN, Bolt: SLIDE }),
      [],
    );
    assert.deepEqual(
      moveProblems([front, hub(), pin], 6, {
        Wheel: { ...TURN, min: 0, max: 90 },
        Bolt: { ...SLIDE, max: 3 },
      }),
      [
        {
          kind: "joint-short",
          joint: "Wheel",
          part: "Hub",
          base: "Front",
          range: "90°",
          length: "360°",
        },
        {
          kind: "joint-short",
          joint: "Bolt",
          part: "Pin",
          base: "Front",
          range: "3 mm",
          length: "7.6 mm",
        },
      ],
    );
  });

  it("works the problems out once for the same design asked again", () => {
    // The material of the hub is asked at every point of the hole that it lies in.
    let asked = 0;
    const turning = hub();
    const watched: ChosenPart = {
      ...turning,
      part: new Proxy(turning.part, {
        get(target, key) {
          asked += key === "box" ? 1 : 0;
          return Reflect.get(target, key);
        },
      }),
    };
    const design = [front, watched];
    const problems = [{ kind: "turns-free", part: "Hub", base: "Front" }];
    assert.deepEqual(moveProblems(design, 6, {}), problems);
    const once = asked;
    assert.ok(once > 0);
    // The same parts in the same places, in another list, as each build lists them anew.
    assert.deepEqual(
      moveProblems(
        design.map((each) => ({ ...each })),
        6,
        {},
      ),
      problems,
    );
    assert.equal(asked, once);
    // Another joint, another place, another name, more parts: worked out again.
    assert.deepEqual(moveProblems(design, 6, { Wheel: TURN }), []);
    assert.ok(asked > once);
    assert.deepEqual(
      moveProblems([front, { ...watched, name: "Knob" }], 6, {}),
      [{ kind: "turns-free", part: "Knob", base: "Front" }],
    );
    const away = { ...watched.placement, at: [200, 0, 6] as const };
    assert.deepEqual(
      moveProblems([front, { ...watched, placement: away }], 6, {}),
      [],
    );
    assert.deepEqual(moveProblems([front], 6, {}), []);
  });

  it("takes only a joint of the right kind, along the hole, between the two", () => {
    const free = (joints: Record<string, Joint>) =>
      moveProblems([front, hub()], 6, joints).map((problem) => problem.kind);
    // The front turning about the hub does as well, and a hinge of the hub on the front.
    assert.deepEqual(
      free({
        Wheel: joint(
          "hinge",
          "Front",
          [30, 30, 0],
          [30, 30, 1],
          [-180, 180],
          "Hub",
        ),
      }),
      [],
    );
    assert.deepEqual(free({ Wheel: { ...TURN, base: "Front" } }), []);
    for (const wrong of [
      { ...TURN, kind: "slide" as const },
      { ...TURN, to: [40, 30, 0] as Joint["to"] },
      // Through the middle of the hole, but at a slant of 31° to its axis.
      {
        ...TURN,
        from: [27, 30, -2] as Joint["from"],
        to: [33, 30, 8] as Joint["to"],
      },
      {
        ...TURN,
        from: [80, 30, 0] as Joint["from"],
        to: [80, 30, 10] as Joint["to"],
      },
      { ...TURN, base: "Elsewhere" },
      { ...TURN, part: "Elsewhere" },
    ]) {
      assert.deepEqual(free({ Wheel: wrong }), ["turns-free"]);
    }
    // A slide goes along the slot, either way round, not across it nor at a slant.
    const sliding = (Bolt: Joint) =>
      moveProblems([front, pin], 6, { Bolt }).map((problem) => problem.kind);
    assert.deepEqual(sliding({ ...SLIDE, to: [-7, 30, 3] }), []);
    for (const wrong of [
      { ...SLIDE, kind: "hinge" as const },
      { ...SLIDE, to: [0, 40, 3] as Joint["to"] },
      { ...SLIDE, to: [10, 36, 3] as Joint["to"] },
      { ...SLIDE, to: [10, 30, 9] as Joint["to"] },
    ]) {
      assert.deepEqual(sliding(wrong), ["slides-free"]);
    }
  });

  it("takes one joint of an axle for both walls that hold it, unless one of them moves", () => {
    const back: ChosenPart = {
      ...placed(
        part("Back", rectangle(0, 0, 100, 60), [circle(30, 30, 7)]),
        [0, 60, 26],
      ),
    };
    // An axle upright through both holes, 12 mm wide and 40 mm long.
    const axle: ChosenPart = {
      part: part("Axle", rectangle(600, 0, 12, 40)),
      name: "Axle",
      placement: { at: [24, 27, 35], facing: "front", turn: 0 },
    };
    const design = [front, back, axle];
    const turn = { ...TURN, part: "Axle", base: "Front" };
    assert.deepEqual(moveProblems(design, 6, {}), [
      { kind: "turns-free", part: "Axle", base: "Front" },
      { kind: "turns-free", part: "Axle", base: "Back" },
    ]);
    assert.deepEqual(moveProblems(design, 6, { Turn: turn }), []);
    assert.deepEqual(
      moveProblems(design, 6, { Turn: { ...turn, base: "Back" } }),
      [],
    );
    // A back that comes off takes the axle along or leaves it: that needs its own word.
    const off = joint("slide", "Back", [0, 0, 0], [0, 0, 10], [0, 50]);
    assert.deepEqual(moveProblems(design, 6, { Turn: turn, Off: off }), [
      { kind: "turns-free", part: "Axle", base: "Back" },
    ]);
  });

  it("names the round part of a group in a hole, and once each", () => {
    // An axle glued in the hub, both in the hole: the hub turns all round.
    const axle = placed(
      part("Axle", rectangle(500, 0, 4, 4)),
      [28, 32, 6],
      "Hub",
    );
    assert.deepEqual(
      freeMoves([front, axle, hub()], 6).map((move) => [
        move.part.name,
        move.reach,
      ]),
      [["Hub", 360]],
    );
    // A sheet over two round holes of a plate turns in both, as one problem.
    const plate = placed(
      part("Plate", rectangle(0, 0, 60, 30), [
        circle(15, 15, 5),
        circle(45, 15, 5),
      ]),
      [0, 30, 6],
    );
    const sheet = placed(part("Sheet", rectangle(600, 0, 50, 10)), [5, 20, 6]);
    assert.deepEqual(
      freeMoves([plate, sheet], 6).map((move) => move.reach),
      [0, 0],
    );
    assert.deepEqual(moveProblems([plate, sheet], 6, {}), [
      { kind: "turns-free", part: "Sheet", base: "Plate" },
    ]);
  });
});
