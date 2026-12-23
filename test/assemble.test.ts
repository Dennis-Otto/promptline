import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assemblyProblem,
  frameOf,
  type Placement,
  worldBox,
} from "../src/shared/document/assembly.ts";
import { type BoxSize, boxEdit } from "../src/shared/document/box.ts";
import {
  MECHANISM_DEFAULTS,
  type Mechanism,
  mechanismEdit,
} from "../src/shared/document/mechanism.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Matrix,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  ASSEMBLY_GAP,
  asCut,
  assembleParts,
  groupThickness,
  placementFrom,
  withAssembled,
} from "../src/shared/solid/assemble.ts";
import { buildParts } from "../src/shared/solid/build.ts";
import { featuresOf } from "../src/shared/solid/features.ts";
import { fitsWrong, partFits } from "../src/shared/solid/fit.ts";
import { modelReport, solidModel } from "../src/shared/solid/model.ts";
import { moveProblems } from "../src/shared/solid/moves.ts";
import {
  placedBox,
  type SolidPart,
  solidParts,
} from "../src/shared/solid/parts.ts";

const T = 3;

/** A document and a way to change it, step by step. */
function drawing() {
  let document: Document = createDocument();
  const layer = (document.layers[0] as { id: string }).id;
  let count = 0;
  const run = (operations: readonly Operation[]) => {
    document = applyAll(document, operations).document;
  };
  return {
    get document() {
      return document;
    },
    layer,
    run,
    box(size: Partial<BoxSize>, x = 0, y = 0) {
      const edit = boxEdit(
        document,
        {
          width: 120,
          depth: 90,
          height: 70,
          thickness: T,
          lid: true,
          outer: true,
          ...size,
        },
        { x, y, layer },
      );
      run(edit.operations);
      return edit;
    },
    kit(m: Mechanism, y: number) {
      const edit = mechanismEdit(document, m, { x: 0, y, layer });
      run(edit.operations);
      return edit;
    },
    path(name: string, d: string, x: number, y: number, transform?: Matrix) {
      count += 1;
      const id = `p${count}`;
      run([
        {
          type: "add-object",
          layer,
          index: document.layers[0]?.objects.length ?? 0,
          object: {
            id,
            kind: "path",
            name,
            d,
            transform: transform ?? [1, 0, 0, 1, x, y],
            style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
            process: "cut",
          } as DrawObject,
        },
      ]);
      return id;
    },
  };
}

const rect = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y} H${x + w} V${y + h} H${x} Z`;

/**
 * The outline of a disc of a radius round its middle, at its radius from the top left
 * corner, with slots as wide as the material, so deep, round the rim at equal angles.
 */
function wheel(radius: number, slots: number, depth: number): string {
  const points: [number, number][] = [];
  const at = (angle: number, out: number, aside: number) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    points.push([radius + c * out - s * aside, radius + s * out + c * aside]);
  };
  const half = T / 2;
  const rim = Math.sqrt(radius ** 2 - half ** 2);
  const step = (2 * Math.PI) / slots;
  for (let slot = 0; slot < slots; slot += 1) {
    const angle = slot * step;
    at(angle, rim, -half);
    at(angle, radius - depth, -half);
    at(angle, radius - depth, half);
    at(angle, rim, half);
    // The rim to the next slot, in steps of about 3 degrees.
    const gap = step - 2 * Math.asin(half / radius);
    const steps = Math.ceil(gap / ((3 * Math.PI) / 180));
    for (let each = 1; each < steps; each += 1) {
      at(angle + Math.asin(half / radius) + (gap * each) / steps, radius, 0);
    }
  }
  return `M${points.map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`).join(" L")} Z`;
}

/** The fits of assembled parts that show a part lying wrong, by name. */
function wrongOf(
  parts: readonly SolidPart[],
  placed: Record<string, Placement>,
) {
  const chosen = buildParts(parts, { parts: placed }, T);
  return partFits(chosen, T)
    .filter((fit) => fitsWrong(fit))
    .map((fit) => fit.name);
}

describe("placing a part by the directions of its plate", () => {
  it("finds the facing and the turn, and tilts a laser side that faces no way of the six from the nearest", () => {
    assert.deepEqual(placementFrom([1, 0, 0], [0, -1, 0], [0, 0], [1, 2, 3]), {
      at: [1, 2, 3],
      facing: "up",
      turn: 0,
    });
    const turned = placementFrom([0, 1, 0], [1, 0, 0], [10, 0], [0, 0, 0], 3);
    assert.equal(turned?.facing, "up");
    assert.equal(turned?.turn, 90);
    assert.deepEqual(turned?.at, [0, -10, 3]);
    const frame = frameOf(turned as Placement);
    assert.deepEqual(frame.x, [0, 1, 0]);
    assert.deepEqual(frame.down, [1, 0, 0]);
    const h = Math.SQRT1_2;
    const slanted = placementFrom([h, h, 0], [0, 0, -1], [0, 0], [0, 0, 0]);
    assert.deepEqual(slanted, {
      at: [0, 0, 0],
      facing: "front",
      turn: 0,
      tilt: { axis: [0, 0, 1], degrees: 45 },
    });
    const tilted = frameOf(slanted);
    for (const [axis, wanted] of [
      [tilted.x, [h, h, 0]],
      [tilted.down, [0, 0, -1]],
    ] as const) {
      axis.forEach((value, at) => {
        assert.ok(Math.abs(value - (wanted[at] as number)) < 1e-6);
      });
    }
  });

  it("makes a placement of a part as drawn one of the part as nesting turned or mirrored it", () => {
    const wanted: Placement = { at: [0, 0, 50], facing: "front", turn: 0 };
    // Not turned: as it was, moved to the corner of its box.
    assert.deepEqual(
      asCut(wanted, [0, 0], [1, 0, 0, 1, 100, 200], { x: 100, y: 200 }, T),
      { at: [0, 0, 50], facing: "front", turn: 0 },
    );
    // Turned by 90° on the plate: its box starts left of its own corner.
    const turned = asCut(
      wanted,
      [0, 0],
      [0, 1, -1, 0, 100, 200],
      { x: 60, y: 200 },
      T,
    ) as Placement;
    assert.equal(turned.facing, "front");
    const at = frameOf(turned);
    // Its own x, the plate's down now, still runs along x in the world.
    assert.deepEqual(at.down, [1, 0, 0]);
    // Mirrored: the other face out, its material where it was.
    assert.deepEqual(
      asCut(wanted, [0, 0], [-1, 0, 0, 1, 100, 200], { x: 0, y: 200 }, T),
      { at: [100, T, 50], facing: "back", turn: 0 },
    );
    // Scaled: no longer as its numbers say.
    assert.equal(
      asCut(wanted, [0, 0], [2, 0, 0, 2, 0, 0], { x: 0, y: 0 }, T),
      null,
    );
  });
});

describe("the features of a part", () => {
  it("finds mortises, open slots and tabs as wide as the material, and nothing else", () => {
    const sheet = drawing();
    sheet.path(
      "base",
      `${rect(0, 0, 100, 100)} ${rect(20, 48.5, 30, 3)} ${rect(60, 20, 10, 10)} ${rect(80, 40, 2, 40)}`,
      0,
      0,
    );
    sheet.path("card", "M0 0 H48.5 V30 H51.5 V0 H100 V60 H0 Z", 200, 0);
    sheet.path("shallow", "M0 0 H48.5 V1 H51.5 V0 H100 V60 H0 Z", 400, 0);
    sheet.path(
      "wall",
      "M0 0 H90 V50 H80 V53 H50 V50 H40 V53 H10 V50 H0 Z",
      0,
      200,
    );
    // A step, not a tab: its sides aren't as long as the material is thick.
    sheet.path("step", "M0 0 H90 V50 H80 V60 H10 V50 H0 Z", 200, 200);
    // A wide notch, no slot: its walls are 10 mm apart.
    sheet.path("gap", "M0 0 H40 V30 H50 V0 H100 V60 H0 Z", 400, 200);
    const parts = solidParts(sheet.document);
    const of = (name: string) =>
      featuresOf(parts.find((part) => part.name === name) as SolidPart, T);
    assert.deepEqual(of("base"), [
      {
        kind: "mortise",
        centre: [35, 50],
        along: [1, 0],
        length: 30,
        takes: 3,
      },
    ]);
    assert.deepEqual(of("card"), [
      {
        kind: "notch",
        mouth: [250, 0],
        into: [0, 1],
        depth: 30,
        width: 3,
        rest: 30,
        takes: 3,
      },
    ]);
    assert.deepEqual(of("shallow"), []);
    // Between its two tabs a gap as deep as the material, for a finger of another part.
    assert.deepEqual(
      of("wall").map((feature) => feature.kind),
      ["tab", "socket", "tab"],
    );
    assert.deepEqual(of("step"), []);
    assert.deepEqual(of("gap"), []);
  });

  it("reads an outline with points twice and on its straight sides", () => {
    const part = {
      id: "a",
      name: "a",
      plate: 0,
      box: { x: 0, y: 0, width: 100, height: 60 },
      area: 6000,
      holes: 0,
      inside: [1, 1],
      elements: [],
      outline: [
        [0, 0],
        [0, 0],
        [25, 0],
        [48.5, 0],
        [48.5, 30],
        [51.5, 30],
        [51.5, 0],
        [100, 0],
        [100, 60],
        [0, 60],
      ],
      holeLines: [],
      centroid: [50, 30],
      sources: [],
    } as unknown as SolidPart;
    assert.deepEqual(featuresOf(part, T), [
      {
        kind: "notch",
        mouth: [50, 0],
        into: [0, 1],
        depth: 30,
        width: 3,
        rest: 30,
        takes: 3,
      },
    ]);
  });
});

describe("assembling the parts", () => {
  it("puts a box with a hinged lid together with its hinge, latch and lock on it, all moving", () => {
    const sheet = drawing();
    sheet.box({ hinged: true });
    sheet.kit(MECHANISM_DEFAULTS["pin-hinge"], 200);
    sheet.kit(MECHANISM_DEFAULTS.latch, 300);
    sheet.kit(MECHANISM_DEFAULTS["number-lock"], 400);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    assert.deepEqual(
      done.groups.map((group) => [group.name, group.by, group.on]),
      [
        ["Box 1", "box", undefined],
        ["Hinge 1", "kit", "Box 1"],
        ["Latch 1", "kit", "Box 1"],
        ["Lock 1", "kit", "Box 1"],
      ],
    );
    assert.deepEqual(Object.keys(done.joints), [
      "Hinge 1 lid",
      "Latch 1",
      "Lock 1 disc 1",
      "Lock 1 disc 2",
      "Lock 1 disc 3",
      "Lock 1 bar",
    ]);
    assert.equal(Object.keys(done.parts).length, parts.length);
    assert.deepEqual(done.loose, []);
    assert.deepEqual(done.wrong, []);
    assert.deepEqual(
      wrongOf(parts, done.parts as Record<string, Placement>),
      [],
    );
    const chosen = buildParts(parts, { parts: done.parts }, T);
    assert.deepEqual(moveProblems(chosen, T, done.joints), []);
    // The lid lies on the walls, which stand on the floor.
    const lid = parts.find((part) => part.name === "Box 1 lid") as SolidPart;
    assert.equal(done.parts[lid.id]?.facing, "up");
    assert.equal(done.parts[lid.id]?.at[2], 70);
  });

  it("tells the agent all that goes up with the lid, the discs and the bar of the lock on it too", () => {
    const sheet = drawing();
    sheet.box({ hinged: true });
    sheet.kit(MECHANISM_DEFAULTS["pin-hinge"], 200);
    sheet.kit(MECHANISM_DEFAULTS["number-lock"], 400);
    const done = assembleParts(sheet.document, solidParts(sheet.document), T);
    const assembly = withAssembled(undefined, done);
    const { joints } = modelReport(
      solidModel({ ...sheet.document, assembly }, []),
    );
    const moves = (name: string) =>
      joints.find((joint) => joint.name === name)?.moves.toSorted();
    assert.deepEqual(moves("Hinge 1 lid"), [
      "Box 1 lid",
      "Hinge 1 knuckle 1",
      "Hinge 1 knuckle 3",
      "Lock 1 axle",
      "Lock 1 bar",
      "Lock 1 disc 1 for digit 1",
      "Lock 1 disc 2 for digit 2",
      "Lock 1 disc 3 for digit 3",
      "Lock 1 side 1",
      "Lock 1 side 2",
      "Lock 1 washer 1",
      "Lock 1 washer 2",
      "Lock 1 washer 3",
      "Lock 1 washer 4",
    ]);
    assert.deepEqual(moves("Lock 1 disc 2"), ["Lock 1 disc 2 for digit 2"]);
  });

  it("puts a latch on a box with a glued lid, keeps a hinge apart, and lays a kit beside where asked", () => {
    const sheet = drawing();
    const box = sheet.box({});
    const hinge = sheet.kit(MECHANISM_DEFAULTS["pin-hinge"], 200);
    const latch = sheet.kit(MECHANISM_DEFAULTS.latch, 300);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    const of = (name: string) =>
      done.groups.find((group) => group.name === name);
    assert.equal(of("Latch 1")?.on, "Box 1");
    // A pin hinge goes on a lid without fingers only.
    assert.equal(of("Hinge 1")?.on, undefined);
    assert.deepEqual(done.wrong, []);
    const apart = assembleParts(sheet.document, parts, T, {
      on: { [latch.group]: null, [hinge.group]: box.group },
    });
    const again = (name: string) =>
      apart.groups.find((group) => group.name === name);
    assert.equal(again("Latch 1")?.on, undefined);
    assert.equal(again("Latch 1")?.alone, undefined);
    // Asked onto a box with a glued lid, the hinge goes on it, as asked.
    assert.equal(again("Hinge 1")?.on, "Box 1");
    // A box that the document doesn't have: on its own.
    const unknown = assembleParts(sheet.document, parts, T, {
      on: { [latch.group]: "group-none" },
    });
    assert.equal(
      unknown.groups.find((group) => group.name === "Latch 1")?.on,
      undefined,
    );
  });

  it("puts each kit on the first box with a place for it, and a second of a kind beside a box that has one", () => {
    const sheet = drawing();
    // A box too low for a latch, and two that take one.
    sheet.box({ hinged: true, width: 40, depth: 40, height: 30 });
    sheet.box({ hinged: true }, 0, 200);
    const last = sheet.box({ hinged: true }, 0, 500);
    const kinds = ["pin-hinge", "latch", "number-lock"] as const;
    const kits = [0, 1, 2].flatMap((round) =>
      kinds.map((kind, at) =>
        sheet.kit(MECHANISM_DEFAULTS[kind], 900 + round * 400 + at * 100),
      ),
    );
    const parts = solidParts(sheet.document);
    const kitsOf = (request = {}) =>
      Object.fromEntries(
        assembleParts(sheet.document, parts, T, request)
          .groups.filter((group) => group.by === "kit")
          .map((group) => [group.name, group.on ?? group.alone]),
      );
    const done = assembleParts(sheet.document, parts, T);
    assert.deepEqual(done.wrong, []);
    const { "Latch 3": beside, ...on } = kitsOf();
    assert.deepEqual(on, {
      "Hinge 1": "Box 1",
      "Latch 1": "Box 2",
      "Lock 1": "Box 1",
      "Hinge 2": "Box 2",
      "Latch 2": "Box 3",
      "Lock 2": "Box 2",
      "Hinge 3": "Box 3",
      "Lock 3": "Box 3",
    });
    assert.match(String(beside), /longer than the front wall is high/);
    // One that the request puts on a box takes its place before the others.
    const asked = kitsOf({ on: { [kits[3]?.group as string]: last.group } });
    assert.deepEqual(
      [asked["Hinge 1"], asked["Hinge 2"], asked["Hinge 3"]],
      ["Box 1", "Box 3", "Box 2"],
    );
    const none = kitsOf({
      on: Object.fromEntries(
        [0, 3].map((at) => [kits[at]?.group as string, last.group]),
      ),
    });
    assert.equal(none["Hinge 3"], "Box 1");
  });

  it("keeps a second latch beside the box that has one, and says so", () => {
    const sheet = drawing();
    sheet.box({});
    sheet.kit(MECHANISM_DEFAULTS.latch, 200);
    const second = sheet.kit(MECHANISM_DEFAULTS.latch, 300);
    const done = assembleParts(sheet.document, solidParts(sheet.document), T);
    assert.deepEqual(
      done.groups.map((group) => [group.name, group.on, group.alone]),
      [
        ["Box 1", undefined, undefined],
        ["Latch 1", "Box 1", undefined],
        ["Latch 2", undefined, "Box 1 has Latch 1 already, in the same place."],
      ],
    );
    assert.deepEqual(done.wrong, []);
    // Without its part, it is no kit and lies loose.
    sheet.run([{ type: "remove-object", id: second.parts[0] as string }]);
    assert.equal(
      assembleParts(sheet.document, solidParts(sheet.document), T).groups
        .length,
      2,
    );
  });

  it("stands a kit on the floor that nesting turned by some degrees", () => {
    for (const kind of ["pin-hinge", "latch", "number-lock"] as const) {
      const sheet = drawing();
      sheet.kit(MECHANISM_DEFAULTS[kind], 200);
      const [cos, sin] = [Math.cos(0.5), Math.sin(0.5)];
      sheet.run(
        Object.values(sheet.document.objects).map((object) => {
          const [a, b, c, d, e, f] = object.transform;
          return {
            type: "update-object",
            id: object.id,
            patch: {
              transform: [
                cos * a - sin * b,
                sin * a + cos * b,
                cos * c - sin * d,
                sin * c + cos * d,
                cos * e - sin * f + 400,
                sin * e + cos * f,
              ],
            },
          };
        }),
      );
      const parts = solidParts(sheet.document);
      const done = assembleParts(sheet.document, parts, T);
      assert.deepEqual([done.loose, done.wrong], [[], []]);
      const lowest = Math.min(
        ...parts.map(
          (part) => placedBox(part, done.parts[part.id] as Placement, T).min[2],
        ),
      );
      assert.ok(Math.abs(lowest) < 0.01, `${kind}: ${lowest}`);
    }
  });

  it("keeps a kit on its own where its box has no lid or is too small, and says why", () => {
    const sheet = drawing();
    const open = sheet.box({ lid: false });
    const small = sheet.box({ width: 30, depth: 30, height: 20 }, 0, 120);
    const lock = sheet.kit(MECHANISM_DEFAULTS["number-lock"], 200);
    const parts = solidParts(sheet.document);
    const noLid = assembleParts(sheet.document, parts, T, {
      on: { [lock.group]: open.group },
    });
    assert.deepEqual(noLid.groups[2], {
      name: "Lock 1",
      by: "kit",
      parts: noLid.groups[2]?.parts,
      alone: "Box 1 has no lid.",
    });
    const tooSmall = assembleParts(sheet.document, parts, T, {
      on: { [lock.group]: small.group },
    });
    assert.match(String(tooSmall.groups[2]?.alone), /more than the lid/);
    assert.deepEqual(tooSmall.wrong, []);
  });

  it("leaves the parts of a kit loose whose part is gone, on a box and on its own", () => {
    const sheet = drawing();
    sheet.box({});
    const lock = sheet.kit(MECHANISM_DEFAULTS["number-lock"], 200);
    sheet.run([{ type: "remove-object", id: lock.parts[0] as string }]);
    const parts = solidParts(sheet.document);
    const kits = (request = {}) =>
      assembleParts(sheet.document, parts, T, request).groups.filter(
        (group) => group.by === "kit",
      );
    assert.deepEqual(kits(), []);
    assert.deepEqual(kits({ on: { [lock.group]: null } }), []);
  });

  it("builds no box by its numbers where a panel is gone or engraved, but one of the panels left by their fingers, and leaves a kit with a part scaled loose", () => {
    const sheet = drawing();
    const short = sheet.box({});
    const engraved = sheet.box({}, 0, 300);
    sheet.box({ hinged: true }, 0, 600);
    const latch = sheet.kit(MECHANISM_DEFAULTS.latch, 900);
    sheet.run([
      { type: "remove-object", id: short.panels[2] as string },
      {
        type: "update-object",
        id: engraved.panels[1] as string,
        patch: { process: "score" },
      },
      {
        type: "update-object",
        id: latch.parts[0] as string,
        patch: { transform: [1.5, 0, 0, 1.5, 300, 900] },
      },
    ]);
    const done = assembleParts(sheet.document, solidParts(sheet.document), T);
    assert.deepEqual(
      done.groups.map((group) => [group.name, group.by]),
      [
        ["Box 3", "box"],
        ["Box 2 lid", "slots"],
      ],
    );
    // The two boxes are alike: what is left of them makes one box, by its fingers.
    assert.deepEqual([...(done.groups[1]?.parts ?? [])].sort(), [
      "Box 1 bottom",
      "Box 1 front",
      "Box 1 left",
      "Box 1 right",
      "Box 2 back",
      "Box 2 lid",
    ]);
    for (const name of ["Box 1 lid", "Box 2 bottom", "Latch 1 base"]) {
      assert.ok(done.loose.includes(name), name);
    }
    assert.deepEqual(done.wrong, []);
  });

  it("puts a box together whose panels nesting turned and mirrored", () => {
    const sheet = drawing();
    const box = sheet.box({});
    const [, front, , left] = box.panels as string[];
    sheet.run([
      {
        type: "update-object",
        id: front as string,
        patch: { transform: [0, 1, -1, 0, 400, 0] },
      },
      {
        type: "update-object",
        id: left as string,
        patch: { transform: [-1, 0, 0, 1, 600, 300] },
      },
    ]);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    assert.equal(done.groups[0]?.by, "box");
    assert.deepEqual(done.wrong, []);
  });

  it("takes the overlap of a press fit, the kerf of the sheet, as a fit", () => {
    for (const kerf of [0.1, 0.2, 0.3]) {
      const sheet = drawing();
      sheet.box({ kerf, outer: false });
      const done = assembleParts(sheet.document, solidParts(sheet.document), T);
      assert.deepEqual(done.wrong, [], `kerf ${kerf}`);
    }
  });

  it("says which parts lie wrong, as a panel drawn again without its fingers", () => {
    const sheet = drawing();
    const box = sheet.box({});
    sheet.run([
      {
        type: "update-object",
        id: box.panels[1] as string,
        patch: { d: rect(0, 0, 120, 70) },
      },
    ]);
    const done = assembleParts(sheet.document, solidParts(sheet.document), T);
    assert.ok(done.wrong.includes("Box 1 bottom"));
  });

  it("joins parts by their slots: a plane through its fuselage, crossed cards, a wall on a base", () => {
    const sheet = drawing();
    sheet.path(
      "fuselage",
      `${rect(0, 0, 200, 50)} ${rect(60, 20, 40, 3)} ${rect(160, 15, 25, 3)}`,
      0,
      0,
    );
    sheet.path("wing", rect(0, 0, 40, 180), 0, 100);
    sheet.path("tail", rect(0, 0, 80, 25), 60, 100);
    // A peg whose tab no mortise and no slot takes.
    sheet.path("peg", "M0 0 H12 V12 H9 V15 H3 V12 H0 Z", 750, 0);
    sheet.path("card a", "M0 0 H48.5 V30 H51.5 V0 H100 V60 H0 Z", 300, 0);
    sheet.path("card b", "M0 0 H100 V60 H51.5 V30 H48.5 V60 H0 Z", 300, 100);
    sheet.path(
      "base",
      `${rect(0, 0, 100, 100)} ${rect(20, 48.5, 30, 3)} ${rect(60, 48.5, 30, 3)}`,
      500,
      0,
    );
    sheet.path(
      "wall",
      "M0 0 H90 V50 H80 V53 H50 V50 H40 V53 H10 V50 H0 Z",
      500,
      150,
    );
    sheet.path("knob", rect(0, 0, 20, 20), 700, 0);
    sheet.path("Test square", rect(0, 0, 20, 20), 700, 50);
    sheet.path("wing 2", rect(0, 0, 40, 180), 700, 100);
    const parts = solidParts(sheet.document);
    const spare = parts.find((part) => part.name === "wing 2") as SolidPart;
    const document = {
      ...sheet.document,
      plateNames: ["Plane"],
      assembly: { parts: {}, left: { [spare.id]: "a spare" } },
    };
    const done = assembleParts(document, parts, T);
    assert.deepEqual(
      done.groups.map((group) => [group.name, group.by, group.parts]),
      [
        ["base", "slots", ["base", "wall"]],
        ["fuselage", "slots", ["fuselage", "wing", "tail"]],
        ["card a", "slots", ["card a", "card b"]],
      ],
    );
    assert.deepEqual(done.loose, ["peg", "knob"]);
    assert.deepEqual(done.tests, ["Test square"]);
    assert.equal(done.parts[spare.id], undefined);
    assert.deepEqual(done.wrong, []);
    const placed = Object.fromEntries(
      Object.entries(done.parts).filter(
        ([id]) =>
          !["knob", "peg"].includes(
            parts.find((part) => part.id === id)?.name as string,
          ),
      ),
    );
    assert.deepEqual(wrongOf(parts, placed), []);
    // The wing lies through the fuselage, which stands; the wall stands on the base.
    const of = (name: string) =>
      done.parts[(parts.find((part) => part.name === name) as SolidPart).id];
    assert.equal(of("fuselage")?.facing, "front");
    assert.equal(of("base")?.facing, "up");
    assert.ok(["front", "back"].includes(of("wall")?.facing as string));
    // Each thing lies beside the last, on the floor.
    assert.deepEqual(of("base")?.at, [0, 100, T]);
    assert.ok((of("fuselage")?.at[0] as number) >= 100 + ASSEMBLY_GAP);
  });

  it("puts a part where it runs into none, and leaves one loose that only a slanted mortise takes", () => {
    const sheet = drawing();
    // Two mortises at right angles, so placed that the walls in them cross.
    sheet.path(
      "base",
      `${rect(0, 0, 100, 110)} ${rect(20, 48.5, 30, 3)} ${rect(58.5, 55, 3, 30)} ${rect(82, 98.5, 15, 3)}`,
      0,
      0,
    );
    const wall = "M0 0 H70 V50 H50 V53 H20 V50 H0 Z";
    sheet.path("wall 1", wall, 0, 200);
    sheet.path("wall 2", wall, 100, 200);
    // A wall whose foot would stand out over the edge of the base, its slots empty.
    sheet.path("wall 3", "M0 0 H35 V50 H25 V53 H10 V50 H0 Z", 200, 200);
    // A mortise at 45°, which no part goes through upright.
    sheet.path(
      "slanted",
      "M300 0 H500 V60 H300 Z M380 30 L381.414 28.586 L409.698 56.870 L408.284 58.284 Z",
      0,
      0,
    );
    sheet.path("blade", rect(0, 0, 40, 100), 300, 200);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    assert.deepEqual(
      done.groups.map((group) => group.parts),
      [["base", "wall 1", "wall 2"]],
    );
    assert.deepEqual([...done.loose].sort(), ["blade", "slanted", "wall 3"]);
    // Upright on the base, the second wall would cross the first: it hangs below it.
    const box = (name: string) => {
      const part = parts.find((each) => each.name === name) as SolidPart;
      return worldBox(done.parts[part.id] as Placement, part.box, T);
    };
    assert.ok(box("wall 1").min[2] >= box("base").min[2]);
    assert.ok(box("wall 2").max[2] <= box("base").max[2]);
  });

  it("lays hundreds of single parts in rows, within reach and side by side", () => {
    const sheet = drawing();
    sheet.run([
      {
        type: "add-object",
        layer: sheet.layer,
        index: 0,
        object: {
          id: "tiles",
          kind: "path",
          name: "Tile",
          d: Array.from({ length: 460 }, (_, at) =>
            rect((at % 10) * 210, Math.floor(at / 10) * 65, 200, 60),
          ).join(""),
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
          process: "cut",
        },
      },
    ]);
    const parts = solidParts(sheet.document);
    assert.equal(parts.length, 460);
    const done = assembleParts(sheet.document, parts, T);
    assert.equal(done.loose.length, 460);
    assert.equal(assemblyProblem(withAssembled(undefined, done, T)), null);
    const boxes = parts.map((part) =>
      worldBox(done.parts[part.id] as Placement, part.box, T),
    );
    // About as deep as long, none on another, the first ones in a row from 0.
    const far = [0, 1].map((axis) =>
      Math.max(...boxes.map((box) => box.max[axis] as number)),
    ) as [number, number];
    assert.ok(far[0] < 3000 && far[1] < 3000, `${far}`);
    assert.deepEqual(
      boxes.slice(0, 2).map((box) => box.min),
      [
        [0, 0, 0],
        [200 + ASSEMBLY_GAP, 0, 0],
      ],
    );
    assert.equal(
      new Set(boxes.map(({ min }) => `${min[0]} ${min[1]}`)).size,
      460,
    );
  });

  it("leaves a part loose whose two tabs fit but whose foot runs into the base", () => {
    const made = drawing();
    made.path(
      "Base",
      `M0 0H120V80H0Z${rect(20, 38, 20, T)}${rect(80, 38, 20, T)}`,
      0,
      0,
    );
    // Both tabs lead to the same place, which one try refuses for both.
    made.path(
      "Foot",
      "M0 0H100V50H90V53H70V50H60V58H40V50H30V53H10V50H0Z",
      200,
      0,
    );
    const done = assembleParts(made.document, solidParts(made.document), T);
    assert.deepEqual(done.loose, ["Base", "Foot"]);
    assert.deepEqual(done.groups, []);
  });

  it("puts on a part that one finger didn't hold once another part holds it as well", () => {
    // A base with a mortise and a gap in its right edge; a wall in the mortise; a shelf
    // from the wall to an end, which stands in the gap and takes the tab of the shelf.
    const base = `M0 0H120V32.5H117V47.5H120V80H0Z${rect(10, 30, T, 20)}`;
    const wall = `M0 0H80V50H50V53H30V50H0Z${rect(28, 18.5, 24, T)}`;
    const shelf = "M3 0L107 5.5V6.5H110V21.5H107V22.5L3 28V26H0V2H3Z";
    const end = `M0 0H80V50H47.5V53H32.5V50H0Z${rect(32.5, 18.5, 15, T)}`;
    for (const turned of [false, true]) {
      const made = drawing();
      const plates: [string, string][] = [
        ["Base", base],
        ["Wall", wall],
        ["Shelf", shelf],
        ["End", end],
      ];
      for (const [at, [name, d]] of (turned
        ? plates.reverse()
        : plates
      ).entries()) {
        made.path(name, d, at * 150, 0);
      }
      const parts = solidParts(made.document);
      const done = assembleParts(made.document, parts, T);
      assert.deepEqual([done.loose, done.wrong], [[], []]);
      const boxes = Object.fromEntries(
        parts.map((part) => [
          part.name,
          worldBox(done.parts[part.id] as Placement, part.box, T),
        ]),
      );
      // The base lies on the floor, the wall and the end stand on it.
      assert.deepEqual(boxes.Base, { min: [0, 0, 0], max: [120, 80, 3] });
      assert.deepEqual(boxes.Wall, { min: [10, 0, 0], max: [13, 80, 53] });
      assert.deepEqual(boxes.End, { min: [117, 0, 0], max: [120, 80, 53] });
    }
  });

  it("takes a part off again whose gap waits for a part that never comes, and the parts on it", () => {
    const sheet = drawing();
    // A base with a mortise for a wall, and one for a part that the design has not.
    sheet.path(
      "base",
      `${rect(0, 0, 100, 100)} ${rect(20, 48.5, 30, 3)} ${rect(20, 80, 30, 3)}`,
      0,
      0,
    );
    // A wall on one tab, with a gap at its top for a finger of a lid, and a mortise for a peg.
    sheet.path(
      "wall",
      `M0 0 H40 V3 H50 V0 H90 V50 H50 V53 H20 V50 H0 Z ${rect(60, 20, 20, 3)}`,
      200,
      0,
    );
    sheet.path("peg", "M0 0 H24 V12 H22 V15 H2 V12 H0 Z", 0, 200);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    assert.deepEqual(done.groups, []);
    assert.deepEqual([...done.loose].sort(), ["base", "peg", "wall"]);
    assert.deepEqual(done.wrong, []);
  });

  it("puts the treads of a wheel in the ring of its discs, however nesting turned them, tilted between the axes", () => {
    const sheet = drawing();
    // Two discs of 30 mm with eight slots round the rim, 10 mm deep, every 45 degrees.
    const disc = wheel(30, 8, 10);
    sheet.path("disc 1", disc, 0, 0);
    sheet.path("disc 2", disc, 70, 0);
    // Eight treads of 30 × 14 mm whose two shallow slots take the discs 15 mm apart,
    // four of them nested turned.
    const tread = "M0 0 H30 V14 H24 V10 H21 V14 H9 V10 H6 V14 H0 Z";
    for (let at = 0; at < 4; at += 1) {
      sheet.path(`tread ${at + 1}`, tread, 150 + 35 * at, 0);
      sheet.path(`tread ${at + 5}`, tread, 0, 0, [
        0,
        1,
        -1,
        0,
        314 + 20 * at,
        0,
      ]);
    }
    // A wedge, with fewer than four corners, has no slot.
    sheet.path("wedge", "M0 0 H20 L0 20 Z", 0, 100);
    const parts = solidParts(sheet.document);
    const done = assembleParts(sheet.document, parts, T);
    assert.deepEqual(done.loose, ["wedge"]);
    assert.deepEqual(done.wrong, []);
    assert.equal(done.groups.length, 1);
    assert.deepEqual([...(done.groups[0]?.parts ?? [])].sort(), [
      "disc 1",
      "disc 2",
      ...Array.from({ length: 8 }, (_, at) => `tread ${at + 1}`),
    ]);
    const placed = Object.fromEntries(
      Object.entries(done.parts).filter(
        ([id]) => parts.find((part) => part.id === id)?.name !== "wedge",
      ),
    );
    assert.deepEqual(wrongOf(parts, placed), []);
    // The treads stand round the axle: four of them tilted between the axes.
    const treads = parts.filter((part) => part.name.startsWith("tread"));
    assert.equal(
      treads.filter((part) => done.parts[part.id]?.tilt !== undefined).length,
      4,
    );
  });
});

describe("the assembly with the parts assembled", () => {
  it("takes their places and joints, keeps the parts left out and the thickness", () => {
    const done = {
      parts: { a: { at: [0, 0, 0], facing: "up", turn: 0 } as Placement },
      joints: {},
      groups: [],
      loose: [],
      tests: [],
      wrong: [],
    };
    assert.deepEqual(withAssembled(undefined, done), { parts: done.parts });
    const joints = {
      Lid: {
        kind: "hinge" as const,
        part: "a",
        base: null,
        from: [0, 0, 0] as const,
        to: [1, 0, 0] as const,
        min: 0,
        max: 90,
      },
    };
    assert.deepEqual(
      withAssembled(
        {
          parts: { b: { at: [0, 0, 0], facing: "up", turn: 0 } },
          thickness: 4,
          left: { c: "a spare" },
        },
        { ...done, joints },
      ),
      { parts: done.parts, thickness: 4, joints, left: { c: "a spare" } },
    );
    assert.equal(withAssembled(undefined, done, 3).thickness, 3);
  });
});

describe("the thickness of the boxes and kits", () => {
  it("is that of the first box or kit, or none", () => {
    const sheet = drawing();
    assert.equal(groupThickness(sheet.document), undefined);
    sheet.run([{ type: "add-group", group: { id: "g", name: "Plain" } }]);
    sheet.kit({ ...MECHANISM_DEFAULTS.latch, thickness: 4 }, 0);
    assert.equal(groupThickness(sheet.document), 4);
  });
});
