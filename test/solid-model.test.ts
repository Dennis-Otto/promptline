import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Assembly,
  type Joint,
  type Placement,
  worldBox,
} from "../src/shared/document/assembly.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { apply } from "../src/shared/document/operations.ts";
import { canvasPictureKey } from "../src/shared/phone.ts";
import { plateMarks } from "../src/shared/solid/marks.ts";
import {
  type ModelPart,
  modelReport,
  SHOWN_THICKNESS,
  type SolidModel,
  solidModel,
} from "../src/shared/solid/model.ts";
import { solidParts } from "../src/shared/solid/parts.ts";
import { productDocument, withOpacity } from "../src/shared/solid/product.ts";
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
import { assembledBox } from "./solidcraft-fakes.ts";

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
  it("looks like its material once the user chose one, its engravings in the colour of the burn", () => {
    const design = assembledBox();
    const { material: _, ...without } = design;
    assert.equal(solidModel(without as Document, []).look, undefined);
    const slate = solidModel(
      { ...design, material: { id: "slate", name: "Slate" } },
      [],
    );
    assert.deepEqual(slate.look, {
      sheet: "#3b4045",
      edge: "#3b4045",
      clear: false,
    });
    const front = (model: typeof slate) =>
      JSON.stringify(model.parts.find((part) => part.id === "front")?.front);
    assert.match(front(slate), /#c4c9ce/);
    assert.doesNotMatch(front(solidModel(without as Document, [])), /#c4c9ce/);
    const acrylic = {
      ...design,
      material: { id: "acrylic-3", name: "Acrylic" },
    };
    assert.equal(solidModel(acrylic, []).look?.clear, true);
    // Burnt already, as for the pictures of a guide, it comes out the same.
    assert.equal(
      productDocument(productDocument(acrylic)),
      productDocument(acrylic),
    );
    assert.equal(withOpacity("#10ff03", 0.5), "rgba(16, 255, 3, 0.5)");
  });

  it("is as large as its parts, not as the boxes of turned ones", () => {
    const wheel = design([
      [layer("cut", "cut"), [circle("wheel", 50, 50, 30)]],
    ]);
    const turned = solidModel(
      {
        ...wheel,
        assembly: {
          parts: { wheel: { at: [0, 0, 100], facing: "front", turn: 45 } },
          thickness: 3,
        },
      },
      [],
    );
    assert.deepEqual(modelReport(turned).size, [60, 3, 60]);
  });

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

  it("takes the box and the pictures of a part that lies away from the corner of its plate", () => {
    const model = solidModel(
      design([
        [layer("cut", "cut"), [rect("board", 40, 30, 60, 20)]],
        [
          layer("engrave", "engrave-raster"),
          [picture("cat", PNG, moved(45, 37))],
        ],
      ]),
      [],
    );
    assert.deepEqual(
      [model.min, model.max],
      [
        [40, -50, 0],
        [100, -30, SHOWN_THICKNESS],
      ],
    );
    assert.deepEqual(modelReport(model).size, [60, 20, SHOWN_THICKNESS]);
    const [cat] = model.parts[0]?.front ?? [];
    assert.deepEqual(
      cat?.kind === "picture" && cat.transform,
      [1, 0, 0, 1, 5, 7],
    );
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

  it("places the parts where place_parts put them, each face with its drawings as SVG and its pictures by their keys", () => {
    const model = solidModel(assembled(MARKED, PLACED), []);
    assert.equal(model.assembled, true);
    assert.equal(model.thickness, 3);
    // The spare isn't placed, and stays out.
    assert.deepEqual(
      model.parts.map((part) => part.id),
      ["base", "wall", "pin", "nut", "knob"],
    );
    const byId = Object.fromEntries(model.parts.map((part) => [part.id, part]));
    const [logo, photo, ...more] = byId.base?.front ?? [];
    assert.deepEqual(more, []);
    assert.equal(logo?.kind, "svg");
    const svg = logo?.kind === "svg" ? logo.svg : "";
    assert.match(
      svg,
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="50mm" height="50mm" viewBox="0 0 50 50">/,
    );
    assert.match(svg, /<linearGradient id="gradient-1-1"/);
    assert.match(svg, /<rect id="logo"[^>]*fill="url\(#gradient-1-1\)"/);
    assert.doesNotMatch(svg, /<image|stray|back-mark/);
    // The photo above it by its key, where it lies from the corner of the base's box,
    // without its data, which the view takes from the drawing or loads by the key.
    const base = solidParts(MARKED).find((part) => part.id === "base");
    assert.deepEqual(photo, {
      kind: "picture",
      id: "photo",
      key: canvasPictureKey(PNG),
      width: 20,
      height: 10,
      transform: [1, 0, 0, 1, 15 - (base?.box.x ?? 0), 25 - (base?.box.y ?? 0)],
      // As the laser burns it into birch plywood, for a layer that engraves.
      burn: "#5b3a1f",
    });
    assert.doesNotMatch(JSON.stringify(model), /data:image/);
    assert.equal(byId.wall?.front, null);
    // The back of the base, on the second plate, turned over sideways.
    assert.equal(byId.base?.back?.flip, "sideways");
    const [back] = byId.base?.back?.layers ?? [];
    assert.match(back?.kind === "svg" ? back.svg : "", /<rect id="back-mark"/);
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

describe("the 3D model after an edit", () => {
  const document = assembled(MARKED, PLACED);
  const edited = (
    before: Document,
    id: string,
    patch: Partial<DrawObject>,
  ): Document =>
    apply(before, { type: "update-object", id, patch: patch as never })
      .document;
  const byId = (model: SolidModel) =>
    Object.fromEntries(model.parts.map((part) => [part.id, part]));

  it("makes again only the parts that the edit changed, and each as it is made new", () => {
    const first = byId(solidModel(document, []));
    const again = byId(solidModel(document, []));
    assert.deepEqual(Object.keys(again), Object.keys(first));
    for (const [id, part] of Object.entries(again)) {
      assert.equal(part, first[id]);
    }
    // A mark that lies on no part, on the first plate: its parts are made again, the
    // same, and those whose faces lie on the second plate alone are kept.
    const strayed = edited(document, "stray", {
      transform: moved(101, 160),
    });
    const afterStray = byId(solidModel(strayed, []));
    assert.notEqual(afterStray.base, first.base);
    assert.deepEqual(afterStray.base, first.base);
    // The back of the base on the second plate: the base is made again with it.
    const backMoved = edited(strayed, "back-mark", {
      transform: moved(362, 60.5),
    });
    const afterBack = byId(solidModel(backMoved, []));
    assert.equal(afterBack.pin, afterStray.pin);
    assert.notEqual(afterBack.base, afterStray.base);
    assert.notDeepEqual(afterBack.base?.back, afterStray.base?.back);
    assert.deepEqual(afterBack.base?.front, afterStray.base?.front);
    // A part moved where it lies: it alone, with a new key, as its shape lies elsewhere.
    const pinMoved = {
      ...backMoved,
      assembly: {
        ...PLACED,
        parts: {
          ...PLACED.parts,
          pin: { at: [25, 20, 3], facing: "up", turn: 0, on: "base" },
        },
      } as Assembly,
    };
    const afterPin = byId(solidModel(pinMoved, []));
    assert.equal(afterPin.base, afterBack.base);
    assert.notEqual(afterPin.pin?.key, afterBack.pin?.key);
    assert.deepEqual(afterPin.pin?.frame.origin, [25, 20, 3]);
    // A part of another size in the same place has another shape, so another key.
    const wider = byId(
      solidModel(edited(pinMoved, "pin", { radiusX: 6, radiusY: 6 }), []),
    );
    assert.deepEqual(wider.pin?.frame, afterPin.pin?.frame);
    assert.notEqual(wider.pin?.key, afterPin.pin?.key);
    assert.equal(wider.base, afterPin.base);
    // A wider artboard moves the plate of the back, and with it the face on it.
    const drawn = (model: Record<string, ModelPart>) =>
      model.base?.back?.layers.map((each) =>
        each.kind === "svg" ? /translate\([^)]*\)/.exec(each.svg)?.[0] : null,
      );
    assert.deepEqual(drawn(afterPin), ["translate(-340 -60)"]);
    const broad = { ...pinMoved, artboard: { width: 310, height: 200 } };
    assert.deepEqual(drawn(byId(solidModel(broad, []))), [
      "translate(-350 -60)",
    ]);
    // Thicker: every part is new, its shape too.
    const thicker = solidModel(
      { ...pinMoved, assembly: { ...pinMoved.assembly, thickness: 4 } },
      [],
    );
    assert.ok(
      thicker.parts.every(
        (part) =>
          part.key !== afterPin[part.id]?.key && part !== afterPin[part.id],
      ),
    );
  });

  it("costs an edit of one part of a large design a part, not the design", () => {
    // 1500 parts on one plate, flat: before, each edit made the model of all again.
    const side = 40;
    const many = {
      ...design([
        [
          layer("cut", "cut"),
          Array.from({ length: 1500 }, (_, at) =>
            path(`p${at}`, "M0 0 H8 V8 H5 V6 H3 V8 H0 Z", {
              transform: moved((at % side) * 10, Math.floor(at / side) * 10),
            }),
          ),
        ],
      ]),
      artboard: { width: 1000, height: 1000 },
    };
    const first = solidModel(many, []);
    assert.equal(first.parts.length, 1500);
    for (const at of [7, 9, 1499]) {
      const shifted = edited(many, `p${at}`, {
        transform: moved((at % side) * 10 + 1, Math.floor(at / side) * 10 + 1),
      });
      const { parts } = solidModel(shifted, []);
      // Counted, not timed, as a busy computer lengthens the time of either: all the
      // parts that the edit left are the very same.
      assert.deepEqual(
        parts.flatMap((part, index) =>
          part === first.parts[index] ? [] : [part.id],
        ),
        [`p${at}`],
      );
      assert.equal(parts.length, 1500);
      assert.deepEqual(parts[at]?.outline, first.parts[at]?.outline);
      assert.notEqual(parts[at]?.key, first.parts[at]?.key);
    }
  });

  it("keeps the marks of a plate whose marks are the same, after an edit of a cut", () => {
    // The marks of a document that no other came between.
    const start = edited(document, "spare", { transform: moved(211, 20) });
    const marks = plateMarks(start, 0);
    assert.equal(plateMarks(start, 0), marks);
    const cut = edited(start, "spare", { transform: moved(212, 20) });
    assert.equal(plateMarks(cut, 0), marks);
    assert.deepEqual(
      marks.map((mark) => [mark.object.id, mark.process]),
      [
        ["logo", "engrave-vector"],
        ["photo", "engrave-vector"],
        ["stray", "engrave-vector"],
      ],
    );
    const hidden = {
      ...cut,
      layers: cut.layers.map((each) =>
        each.id === "engrave" ? { ...each, process: "score" as const } : each,
      ),
    };
    assert.notEqual(plateMarks(hidden, 0), marks);
    assert.deepEqual(
      plateMarks(hidden, 0).map((mark) => mark.process),
      ["score", "score", "score"],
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
    // With a joint of its own on the wall, the nut goes with the wall, whatever it is
    // glued on.
    const Spin = { ...PLACED.joints?.Lid, part: "nut", base: "wall" } as Joint;
    assert.deepEqual(
      modelReport(
        solidModel(
          assembled(MARKED, { ...PLACED, joints: { ...PLACED.joints, Spin } }),
          [],
        ),
      ).joints.map((joint) => [joint.name, joint.moves]),
      [
        ["Lid", ["Wall", "nut"]],
        ["Slide", ["pin"]],
        ["Spin", ["nut"]],
      ],
    );
  });

  it("says where the marked faces of a tilted part look besides the way it faced", () => {
    const model = solidModel(
      assembled(MARKED, {
        thickness: 3,
        parts: {
          base: {
            at: [0, 0, 0],
            facing: "up",
            turn: 0,
            tilt: { axis: [1, 0, 0], degrees: 30 },
            back: { plate: 1, at: [10, 60], flip: "sideways" },
          },
        },
      }),
      [],
    );
    assert.deepEqual(modelReport(model).marked, [
      {
        part: "Base",
        face: "laser side",
        facing: "up",
        normal: [0, -0.5, 0.866],
      },
      { part: "Base", face: "back", facing: "down", normal: [0, 0.5, -0.866] },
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
