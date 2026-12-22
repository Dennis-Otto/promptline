import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  frameOf,
  type Joint,
  type Placement,
  type Vector,
  worldBox,
  worldPoint,
} from "../src/shared/document/assembly.ts";
import {
  type BoxContext,
  MECHANISM_DEFAULTS,
  type Mechanism,
  mechanismAssembly,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { buildParts, type ChosenPart } from "../src/shared/solid/build.ts";
import { fitsWrong, partFits } from "../src/shared/solid/fit.ts";
import {
  freeMoves,
  holeShape,
  moveProblems,
} from "../src/shared/solid/moves.ts";
import { type SolidPart, solidParts } from "../src/shared/solid/parts.ts";

const T = 3;
const HINGE = MECHANISM_DEFAULTS["pin-hinge"];
const LATCH = MECHANISM_DEFAULTS.latch;
const LOCK = MECHANISM_DEFAULTS["number-lock"];

/** The box that the kits go on: 100 × 80 mm outside, its lid on walls of 57 mm. */
const W = 100;
const D = 80;
const TOP = 60;
const WALLS = TOP - T;

/** A rectangle of a panel of the box, to cut. */
function panel(
  id: string,
  x: number,
  width: number,
  height: number,
): DrawObject {
  return {
    id,
    name: id,
    kind: "rect",
    width,
    height,
    cornerRadius: 0,
    transform: [1, 0, 0, 1, x, 300],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
  };
}

/** Where the panels of the box lie, as a finger box would: plain rectangles, without fingers. */
const PANELS: Record<string, Placement> = {
  bottom: { at: [0, 0, 0], facing: "down", turn: 0 },
  front: { at: [0, 0, WALLS], facing: "front", turn: 0 },
  back: { at: [W, D, WALLS], facing: "back", turn: 0 },
  left: { at: [0, D, WALLS], facing: "left", turn: 0 },
  right: { at: [W, 0, WALLS], facing: "right", turn: 0 },
  lid: { at: [0, D, TOP], facing: "up", turn: 0 },
};

const BOX: BoxContext = {
  width: W,
  depth: D,
  top: TOP,
  walls: WALLS,
  lid: "lid",
  back: "back",
  front: "front",
};

/** A document of 1000 × 500 mm with a layer that cuts, and the panels of the box on it where asked. */
function sheet(boxed: boolean): Document {
  const empty = { ...createDocument({ width: 1000, height: 500 }), layers: [] };
  const sizes: [string, number, number][] = [
    ["bottom", W, D],
    ["front", W, WALLS],
    ["back", W, WALLS],
    ["left", D, WALLS],
    ["right", D, WALLS],
    ["lid", W, D],
  ];
  return applyAll(empty, [
    {
      type: "add-layer",
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
      index: 0,
    },
    ...(boxed ? sizes : []).map(
      ([id, width, height], at): Operation => ({
        type: "add-object",
        layer: "cut",
        index: at,
        object: panel(id, at * 110, width, height),
      }),
    ),
  ]).document;
}

/** A kit added to a document, alone or with the box, its parts and where they lie, built as SolidCraft builds them. */
function built(m: Mechanism, boxed: boolean) {
  const before = sheet(boxed);
  const edit = mechanismEdit(before, m, { x: 10, y: 10, layer: "cut" });
  const document = applyAll(before, edit.operations).document;
  const parts = solidParts(document);
  const byId = new Map(parts.map((part) => [part.id, part]));
  const kit = edit.parts.map((id) => byId.get(id) as SolidPart);
  const assembly = mechanismAssembly(
    m,
    edit.parts,
    kit.map((part) => part.box),
    T,
    boxed ? BOX : undefined,
  );
  const chosen = buildParts(
    parts,
    { parts: { ...(boxed ? PANELS : {}), ...assembly.parts } },
    T,
  );
  return { edit, kit, assembly, chosen };
}

/** The placed part of an id. */
function placedOf(chosen: readonly ChosenPart[], id: string): ChosenPart {
  return chosen.find((each) => each.part.id === id) as ChosenPart;
}

/** The middle of a hole of a placed part, half through it, in the world. */
function holeMiddle(chosen: ChosenPart, hole = 0): Vector {
  const line = chosen.part.holeLines[hole] ?? [];
  const xs = line.map((point) => point[0]);
  const ys = line.map((point) => point[1]);
  return worldPoint(
    frameOf(chosen.placement),
    [
      (Math.min(...xs) + Math.max(...xs)) / 2 - chosen.part.box.x,
      (Math.min(...ys) + Math.max(...ys)) / 2 - chosen.part.box.y,
    ],
    T / 2,
  );
}

/** How far a point lies from the line of a joint. */
function offLine(point: Vector, joint: Joint): number {
  const line = joint.to.map(
    (value, axis) => value - (joint.from[axis] as number),
  );
  const size = Math.hypot(...line);
  const unit = line.map((value) => value / size);
  const off = point.map((value, axis) => value - (joint.from[axis] as number));
  const along = off.reduce(
    (sum, value, axis) => sum + value * (unit[axis] as number),
    0,
  );
  return Math.sqrt(
    Math.max(
      0,
      off.reduce((sum, value) => sum + value * value, 0) - along ** 2,
    ),
  );
}

/** The kit parts whose fit shows that they lie wrong. */
function wrongOnes(
  chosen: readonly ChosenPart[],
  ids: readonly string[],
): string[] {
  const names = new Set(
    chosen
      .filter((each) => ids.includes(each.part.id))
      .map((each) => each.name),
  );
  return partFits(chosen, T)
    .filter((fit) => names.has(fit.name) && fitsWrong(fit))
    .map((fit) => fit.name);
}

const KITS: [string, Mechanism][] = [
  ["a pin hinge with a square pin", HINGE],
  ["a pin hinge on a bought pin", { ...HINGE, pin: 4, knuckles: 4 }],
  [
    "a pin hinge of 7 knuckles that makes up for the kerf",
    { ...HINGE, knuckles: 7, kerf: 0.2 },
  ],
  ["a latch", LATCH],
  [
    "a latch that makes up for the kerf",
    { ...LATCH, kerf: 0.2, clearance: 0.3 },
  ],
  ["a number lock", LOCK],
  [
    "a number lock of 0 and 5 that makes up for the kerf",
    { ...LOCK, code: "05", kerf: 0.2 },
  ],
];

describe("a mechanism in 3D", () => {
  for (const [what, m] of KITS) {
    for (const boxed of [false, true]) {
      it(`builds ${what} ${boxed ? "on the box" : "on its own"}: each part that moves has its joint, none lies wrong`, () => {
        const { edit, assembly, chosen } = built(m, boxed);
        assert.equal(chosen.length, edit.parts.length + (boxed ? 6 : 0));
        assert.deepEqual(moveProblems(chosen, T, assembly.joints), []);
        assert.deepEqual(wrongOnes(chosen, edit.parts), []);
        // Without its joints, the parts that move would move free.
        const moves = freeMoves(chosen, T);
        if (moves.length > 0) {
          assert.notDeepEqual(moveProblems(chosen, T, {}), []);
        }
        // The size is that of the kit's parts.
        const boxes = edit.parts.map((id, at) =>
          worldBox(
            assembly.parts[id] as Placement,
            chosen.find((each) => each.part.id === id)?.part.box ?? {
              width: at,
              height: 0,
            },
            T,
          ),
        );
        for (const axis of [0, 1, 2]) {
          assert.ok(
            Math.abs(
              Math.min(...boxes.map((box) => box.min[axis] as number)) -
                (assembly.size.min[axis] as number),
            ) < 1e-6,
          );
        }
        if (!boxed) {
          assert.equal(assembly.size.min[0], 0);
          assert.equal(assembly.size.min[2], 0);
          assert.equal(
            m.kind === "latch" ? assembly.size.max[1] : assembly.size.min[1],
            0,
          );
        }
      });
    }
  }

  it("turns the lid on the pin through the middles of the knuckles, the lid's glued on it, the box's on the back", () => {
    const { edit, assembly, chosen } = built(HINGE, true);
    const [first, second, third, pin] = edit.parts as [
      string,
      string,
      string,
      string,
    ];
    assert.deepEqual(
      [first, second, third, pin].map((id) => assembly.parts[id]?.on),
      ["lid", "back", "lid", second],
    );
    const joint = assembly.joints.Lid as Joint;
    assert.deepEqual(joint, {
      kind: "hinge",
      part: "lid",
      base: null,
      from: [55.6, 84.9, 64.9],
      to: [44.4, 84.9, 64.9],
      min: 0,
      max: 110,
    });
    for (const id of [first, second, third]) {
      assert.ok(offLine(holeMiddle(placedOf(chosen, id)), joint) < 0.01, id);
    }
    // The lid's knuckles have round holes; the box's a square one that holds the pin.
    assert.equal(
      holeShape(placedOf(chosen, first).part.holeLines[0] ?? [])?.kind,
      "round",
    );
    assert.equal(
      holeShape(placedOf(chosen, second).part.holeLines[0] ?? []),
      null,
    );
    // Moved by the joint, the lid's edges stay above the walls and behind the back,
    // over the box's knuckles: it opens without touching the box.
    const radius = 4.6;
    const turn = (point: Vector, degrees: number): Vector => {
      const angle = (degrees * Math.PI) / 180;
      const [y, z] = [point[1] - joint.from[1], point[2] - joint.from[2]];
      return [
        point[0],
        joint.from[1] + y * Math.cos(angle) + z * Math.sin(angle),
        joint.from[2] - y * Math.sin(angle) + z * Math.cos(angle),
      ];
    };
    for (let degrees = 0; degrees <= joint.max; degrees += 5) {
      for (const corner of [
        [0, 0, WALLS],
        [0, 0, TOP],
        [0, D, WALLS],
        [0, D, TOP],
      ] as Vector[]) {
        const [, y, z] = turn(corner, degrees);
        assert.ok(z >= WALLS - 1e-9, `${degrees}° ${corner}`);
        assert.ok(
          y <= D + 1e-9 || z >= TOP + 2 * radius - 1e-9,
          `${degrees}° ${corner}`,
        );
      }
    }
    // A positive angle lifts the front of the lid.
    assert.ok((turn([0, 0, TOP], 30)[2] as number) > TOP);
  });

  it("stands a hinge on its own on its first two knuckles, the others and the pin glued on them", () => {
    const { edit, assembly, chosen } = built(
      { ...HINGE, knuckles: 4, opening: undefined },
      false,
    );
    const ids = edit.parts;
    assert.deepEqual(
      ids.map((id) => assembly.parts[id]?.on),
      [undefined, undefined, ids[0], ids[1], ids[1]],
    );
    const joint = assembly.joints.Lid as Joint;
    assert.equal(joint.part, ids[0]);
    assert.equal(joint.max, 110);
    for (const id of ids.slice(0, 4)) {
      assert.ok(offLine(holeMiddle(placedOf(chosen, id)), joint) < 0.01);
    }
  });

  it("rests a latch shut, its bolt in the keeper, and slides it open along the track", () => {
    const { edit, assembly, chosen } = built(LATCH, true);
    const [base, bolt, cover, knob, grip, keeper] = edit.parts as string[];
    assert.deepEqual(
      [base, bolt, cover, knob, grip, keeper].map(
        (id) => assembly.parts[id as string]?.on,
      ),
      ["front", undefined, base, bolt, knob, "lid"],
    );
    const joint = assembly.joints.Latch as Joint;
    assert.equal(joint.kind, "slide");
    assert.equal(joint.part, bolt);
    assert.deepEqual([joint.min, joint.max], [-12, 0]);
    // On the box it slides up, from the front wall into the keeper on the lid.
    assert.deepEqual(
      joint.to.map((value, axis) => value - (joint.from[axis] as number)),
      [0, 0, 10],
    );
    const boxOf = (id: string) =>
      worldBox(
        assembly.parts[id] as Placement,
        placedOf(chosen, id).part.box,
        T,
      );
    assert.equal(boxOf(base as string).max[2], WALLS);
    assert.equal(boxOf(keeper as string).min[2], WALLS);
    assert.equal(boxOf(bolt as string).max[2], WALLS + 12);
    assert.deepEqual(boxOf(grip as string).min[1], -3 * T);
    // On its own, the bolt slides along x, the kit in front of a wall at y = 0.
    const alone = built(LATCH, false).assembly;
    const along = alone.joints.Latch as Joint;
    assert.deepEqual(
      along.to.map((value, axis) => value - (along.from[axis] as number)),
      [10, 0, 0],
    );
    assert.deepEqual(alone.size, { min: [0, -9, 0], max: [68.2, 0, 16.2] });
  });

  it("turns each disc of a lock on the axle and drops the bar, which rests on the rims", () => {
    const { edit, assembly, chosen } = built(LOCK, false);
    const ids = edit.parts;
    const [side1, side2, axle, bar] = ids.slice(7) as string[];
    assert.deepEqual(
      ids.map((id) => assembly.parts[id]?.on),
      [
        undefined,
        undefined,
        undefined,
        side1,
        side1,
        side1,
        side1,
        undefined,
        axle,
        side1,
        undefined,
      ],
    );
    assert.deepEqual(Object.keys(assembly.joints), [
      "Disc 1",
      "Disc 2",
      "Disc 3",
      "Bar",
    ]);
    for (const [at, id] of ids.slice(0, 3).entries()) {
      const joint = assembly.joints[`Disc ${at + 1}`] as Joint;
      assert.equal(joint.part, id);
      assert.deepEqual([joint.min, joint.max], [-180, 180]);
      assert.ok(
        offLine(holeMiddle(placedOf(chosen, id as string)), joint) < 0.01,
      );
      assert.ok(
        offLine(holeMiddle(placedOf(chosen, side1 as string)), joint) < 0.01,
      );
      assert.ok(
        offLine(holeMiddle(placedOf(chosen, side2 as string)), joint) < 0.01,
      );
    }
    const drop = assembly.joints.Bar as Joint;
    assert.equal(drop.part, bar);
    assert.deepEqual([drop.min, drop.max], [0, 3]);
    assert.deepEqual(
      drop.to.map((value, axis) => value - (drop.from[axis] as number)),
      [0, 0, -10],
    );
    // The bar lies on the rims: as high as the axle and the radius of a disc.
    const barBox = worldBox(
      assembly.parts[bar as string] as Placement,
      placedOf(chosen, bar as string).part.box,
      T,
    );
    assert.equal(barBox.min[2], 31);
    assert.deepEqual(assembly.size, { min: [0, 0, 0], max: [27.8, 36, 40] });
    // On a box, it stands on the lid, glued on it.
    const boxed = built(LOCK, true).assembly;
    assert.equal(boxed.parts[side1 as string]?.on, "lid");
    assert.equal(boxed.size.min[2], TOP);
    // Its discs and its bar move on that side plate, so that they go up with the lid.
    assert.deepEqual(
      Object.values(boxed.joints).map((joint) => joint.base),
      [side1, side1, side1, side1],
    );
  });

  it("refuses a box that the kit doesn't fit on, and ids that aren't those of its parts", () => {
    const sizes = (count: number) =>
      Array.from({ length: count }, () => ({ width: 10, height: 10 }));
    const ids = (count: number) =>
      Array.from({ length: count }, (_, at) => `part-${at}`);
    assert.throws(
      () =>
        mechanismAssembly(HINGE, ids(4), sizes(4), T, { ...BOX, width: 10 }),
      /The hinge is 11\.2 mm long, longer than the box is wide \(10 mm\)\./,
    );
    assert.throws(
      () =>
        mechanismAssembly(HINGE, ids(4), sizes(4), T, {
          ...BOX,
          top: 10,
          walls: 7,
        }),
      /The knuckles reach 12\.8 mm down the back, more than the box is high \(10 mm\)\./,
    );
    assert.throws(
      () =>
        mechanismAssembly(LATCH, ids(6), sizes(6), T, { ...BOX, walls: 40 }),
      /The base of the latch is 53 mm long, longer than the front wall is high \(40 mm\)\./,
    );
    assert.throws(
      () =>
        mechanismAssembly(LATCH, ids(6), sizes(6), T, { ...BOX, width: 10 }),
      /The latch is 16\.2 mm wide, wider than the box \(10 mm\)\./,
    );
    assert.throws(
      () =>
        mechanismAssembly(LOCK, ids(11), sizes(11), T, { ...BOX, depth: 20 }),
      /The lock takes 27\.8 × 36 mm, more than the lid of 100 × 20 mm\./,
    );
    assert.throws(
      () =>
        mechanismAssembly(LOCK, ids(11), sizes(11), T, { ...BOX, width: 20 }),
      RangeError,
    );
    assert.throws(
      () => mechanismAssembly(HINGE, ids(3), sizes(4), T),
      /The hinge has 4 parts, in the order of its kit: knuckle 1, knuckle 2, knuckle 3, pin\./,
    );
    assert.throws(
      () => mechanismAssembly(LATCH, ids(6), sizes(5), T),
      RangeError,
    );
    assert.throws(
      () => mechanismAssembly({ ...LOCK, code: "x" }, ids(11), sizes(11), T),
      RangeError,
    );
  });
});
