import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Assembly,
  type Placement,
  worldBox,
} from "../src/shared/document/assembly.ts";
import type { Document } from "../src/shared/document/model.ts";
import {
  modelReport,
  SHOWN_THICKNESS,
  solidModel,
} from "../src/shared/solid/model.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import {
  BASE_D,
  BASE_PLACED,
  boxDesign,
  circle,
  design,
  GRADIENT,
  layer,
  moved,
  PNG,
  path,
  picture,
  rect,
  WALL_D,
  WALL_PLACED,
} from "./solid-geometry-fixtures.ts";

/**
 * A box of a base and a wall, with a pin, a nut on the pin, a knob and a spare to cut,
 * and marks: a logo with a gradient and a photo on the base, a mark that lies on no part,
 * and the back of the base on the second plate.
 */
const MARKED = design(
  [
    [
      layer("cut", "cut"),
      [
        path("base", BASE_D, { name: "Base" }),
        path("wall", WALL_D, { name: "Wall", transform: moved(60, 0) }),
        circle("pin", 150, 20, 5),
        circle("nut", 170, 20, 4),
        circle("knob", 190, 20, 4),
        circle("spare", 210, 20, 4),
        rect("ring", 230, 10, 30, 30),
        circle("hole", 245, 25, 5),
      ],
    ],
    [
      layer("engrave", "engrave-vector"),
      [
        rect("logo", 10, 10, 20, 10, {
          style: {
            fill: "#000000",
            stroke: null,
            strokeWidth: 0,
            gradient: GRADIENT,
          },
        }),
        picture("photo", PNG, moved(15, 25)),
        rect("stray", 100, 160, 5, 5),
        rect("back-mark", 361, 60.5, 8, 1),
      ],
    ],
  ],
  2,
);

const PLACED: Assembly = {
  thickness: 3,
  parts: {
    base: {
      ...BASE_PLACED,
      back: { plate: 1, at: [10, 60], flip: "sideways" },
    },
    // Its back on the second plate holds nothing.
    wall: {
      ...WALL_PLACED,
      back: { plate: 1, at: [150, 100], flip: "upside-down" },
    },
    pin: { at: [20, 20, 3], facing: "up", turn: 0, on: "base" },
    nut: { at: [21, 21, 3], facing: "up", turn: 0, on: "pin" },
    // Glued on a part that the model doesn't have.
    knob: { at: [40, 20, 3], facing: "up", turn: 0, on: "spare" },
  },
  joints: {
    Lid: {
      kind: "hinge",
      part: "wall",
      base: null,
      from: [50, 0, 43],
      to: [0, 0, 43],
      min: 0,
      max: 110,
    },
    Slide: {
      kind: "slide",
      part: "pin",
      base: "base",
      from: [0, 0, 0],
      to: [10, 0, 0],
      min: -5,
      max: 5,
    },
    Ghost: {
      kind: "hinge",
      part: "spare",
      base: null,
      from: [0, 0, 0],
      to: [1, 0, 0],
      min: 0,
      max: 90,
    },
    Lost: {
      kind: "hinge",
      part: "knob",
      base: "spare",
      from: [0, 0, 0],
      to: [1, 0, 0],
      min: 0,
      max: 90,
    },
  },
};

function assembled(document: Document, assembly: Assembly): Document {
  return { ...document, assembly };
}

describe("the 3D model of a design", () => {
  it("lays the parts flat as on their plates while none is placed, as thick as a guess", () => {
    const model = solidModel(boxDesign(), []);
    assert.deepEqual(
      model.parts.map((part) => [part.id, part.name, part.facing]),
      [
        ["base", "Base", "up"],
        ["wall", "Wall", "up"],
      ],
    );
    assert.equal(model.assembled, false);
    assert.equal(model.thicknessKnown, false);
    assert.equal(model.thickness, SHOWN_THICKNESS);
    const [base, wall] = model.parts;
    // Each outline from the top left corner of its box, the wall's moved back by 60.
    assert.deepEqual(base?.outline, solidParts(boxDesign())[0]?.outline);
    assert.deepEqual(
      Math.min(...(wall?.outline ?? []).map((point) => point[0])),
      0,
    );
    assert.deepEqual([wall?.width, wall?.height], [50, 43]);
    assert.deepEqual(base?.frame.origin, [0, 0, SHOWN_THICKNESS]);
    assert.deepEqual([base?.front, base?.back, base?.on], [null, null, null]);
    assert.deepEqual(model.min, [0, -50, 0]);
    assert.deepEqual(model.max, [110, 0, SHOWN_THICKNESS]);
    assert.deepEqual(model.joints, []);
  });

  it("keeps the holes of a part from the corner of its box", () => {
    const ring = solidModel(MARKED, []).parts.find(
      (part) => part.id === "ring",
    );
    const [hole] = ring?.holes ?? [];
    const xs = (hole ?? []).map((point) => point[0]);
    const ys = (hole ?? []).map((point) => point[1]);
    assert.ok(Math.abs(Math.min(...xs) - 10) < 0.01);
    assert.ok(Math.abs(Math.max(...ys) - 20) < 0.01);
  });

  it("takes the thickness of the assembly, else the material's, else a guess", () => {
    const named = {
      ...boxDesign(),
      material: { id: "ply", name: "Poplar plywood 4 mm" },
    };
    assert.equal(solidModel(named, []).thickness, 4);
    assert.equal(solidModel(named, []).thicknessKnown, true);
    assert.equal(
      solidModel(named, [{ id: "ply", thickness: 5.5 }]).thickness,
      5.5,
    );
    assert.equal(
      solidModel(assembled(named, { parts: {}, thickness: 6 }), []).thickness,
      6,
    );
  });

  it("places the parts where place_parts put them, each face with its marks as SVG", () => {
    const model = solidModel(assembled(MARKED, PLACED), []);
    assert.equal(model.assembled, true);
    assert.equal(model.thickness, 3);
    // The spare isn't placed, and stays out.
    assert.deepEqual(
      model.parts.map((part) => part.id),
      ["base", "wall", "pin", "nut", "knob"],
    );
    const byId = Object.fromEntries(model.parts.map((part) => [part.id, part]));
    const front = byId.base?.front ?? "";
    assert.match(
      front,
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="50mm" height="50mm" viewBox="0 0 50 50">/,
    );
    assert.match(front, /<linearGradient id="gradient-1"/);
    assert.match(front, /<rect id="logo"[^>]*fill="url\(#gradient-1\)"/);
    assert.match(front, /<image id="photo"[^>]*href="data:image\/png/);
    assert.doesNotMatch(front, /stray|back-mark/);
    assert.equal(byId.wall?.front, null);
    // The back of the base, on the second plate, turned over sideways.
    assert.equal(byId.base?.back?.flip, "sideways");
    assert.match(byId.base?.back?.svg ?? "", /<rect id="back-mark"/);
    // The back of the wall holds nothing.
    assert.equal(byId.wall?.back, null);
    assert.equal(byId.base?.facing, "up");
    assert.equal(byId.wall?.facing, "front");
    assert.deepEqual(byId.wall?.frame.normal, [0, -1, 0]);
    // Glue on placed parts holds; on one that the model lacks, none.
    assert.deepEqual(
      model.parts.map((part) => part.on),
      [null, null, "base", "pin", null],
    );
    // The joints whose parts the model has.
    assert.deepEqual(
      model.joints.map((joint) => [joint.name, joint.kind, joint.part]),
      [
        ["Lid", "hinge", "wall"],
        ["Slide", "slide", "pin"],
      ],
    );
    const parts = Object.fromEntries(
      solidParts(MARKED).map((part) => [part.id, part]),
    );
    const boxes = Object.entries(PLACED.parts).map(([id, placement]) =>
      worldBox(
        placement as Placement,
        (parts[id] as { box: { width: number; height: number } }).box,
        3,
      ),
    );
    assert.deepEqual(model.min, [
      Math.min(...boxes.map((box) => box.min[0])),
      Math.min(...boxes.map((box) => box.min[1])),
      Math.min(...boxes.map((box) => box.min[2])),
    ]);
    assert.deepEqual(model.max, [
      Math.max(...boxes.map((box) => box.max[0])),
      Math.max(...boxes.map((box) => box.max[1])),
      Math.max(...boxes.map((box) => box.max[2])),
    ]);
  });

  it("is empty for a design that the laser cuts nothing out of", () => {
    const model = solidModel(
      design([
        [layer("engrave", "engrave-vector"), [rect("logo", 0, 0, 5, 5)]],
      ]),
      [],
    );
    assert.deepEqual(model.parts, []);
    assert.deepEqual(
      [model.min, model.max],
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
    );
  });
});

describe("what the user sees of the 3D model", () => {
  it("says how many parts, how large, each marked face and the way it faces, and the joints with what they move", () => {
    const model = solidModel(assembled(MARKED, PLACED), []);
    const report = modelReport(model);
    assert.equal(report.parts, 5);
    assert.equal(report.assembled, true);
    assert.deepEqual(
      report.size,
      model.max.map(
        (value, axis) =>
          Math.round((value - (model.min[axis] as number)) * 10) / 10,
      ),
    );
    assert.equal(report.thickness, 3);
    assert.equal(report.thicknessKnown, true);
    assert.deepEqual(report.marked, [
      { part: "Base", face: "laser side", facing: "up" },
      { part: "Base", face: "back", facing: "down" },
    ]);
    assert.deepEqual(report.joints, [
      { name: "Lid", kind: "hinge", min: 0, max: 110, moves: ["Wall"] },
      // The nut glued on the pin moves with it.
      { name: "Slide", kind: "slide", min: -5, max: 5, moves: ["pin", "nut"] },
    ]);
  });

  it("names the back of a part that faces each way as the opposite way", () => {
    const facings = ["down", "front", "back", "left", "right"] as const;
    const opposite = ["up", "back", "front", "right", "left"];
    facings.forEach((facing, at) => {
      const model = solidModel(
        assembled(MARKED, {
          thickness: 3,
          parts: {
            base: {
              at: [0, 0, 0],
              facing,
              turn: 0,
              back: { plate: 1, at: [10, 60], flip: "sideways" },
            },
          },
        }),
        [],
      );
      assert.deepEqual(modelReport(model).marked[1], {
        part: "Base",
        face: "back",
        facing: opposite[at],
      });
    });
  });
});
