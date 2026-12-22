import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Bed, BedPhoto } from "../src/shared/document/bed.ts";
import { boxOf, checkDocument } from "../src/shared/document/check.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  MAX_PLATES,
  type PlateBack,
  plateCorner,
} from "../src/shared/document/model.ts";
import { nestEdit } from "../src/shared/document/nest.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import {
  backEdit,
  insertPlateEdit,
  oneSideEdit,
  twoSidedProblem,
} from "../src/shared/document/plate-sides.ts";
import {
  plateDocument,
  plateLeft,
  plateNestEdit,
  plateObjects,
  plateOf,
  plateSummaries,
  platesOf,
  removePlateEdit,
} from "../src/shared/document/plates.ts";
import {
  axisOf,
  backOf,
  blankOf,
  DEFAULT_BLANK_MARGIN,
  frontCuts,
  frontOf,
  isTwoSided,
  madeOn,
  offBlank,
  sidedNames,
  turnedFront,
  turnMatrix,
} from "../src/shared/document/sides.ts";
import {
  TURN_PICTURE,
  turnPicture,
  turnStepText,
} from "../src/shared/document/turn-step.ts";
import { startVariantsEdit } from "../src/shared/document/variants.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { decodePng } from "../src/shared/png.ts";

/** A square of a side at a place, on the process of its layer unless given. */
function square(
  id: Id,
  x: number,
  y: number,
  side: number,
  more: Partial<DrawObject> = {},
): DrawObject {
  return {
    id,
    kind: "rect",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
    width: side,
    height: side,
    cornerRadius: 0,
    ...more,
  } as DrawObject;
}

/** A text whose letters are not drawn yet, so that it has no box nor outline. */
function bareText(id: Id, x: number, y: number): DrawObject {
  return {
    id,
    kind: "text",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    style: { fill: "#000000", stroke: null, strokeWidth: 0 },
    process: null,
    text: "A",
    fontFamily: "Inter",
    fontSize: 8,
  } as unknown as DrawObject;
}

/** Where the second plate of the X1 begins. */
const X1 = plateCorner({ width: 615, height: 320 }, 1)[0];

/**
 * A drawing on the X1 with layers that cut, engrave and do nothing, the objects of each
 * as given, and as many plates as asked.
 */
function drawing(
  objects: { cut?: DrawObject[]; engrave?: DrawObject[]; none?: DrawObject[] },
  plates = 1,
  more: Operation[] = [],
): Document {
  const welcome = welcomeDocument();
  const [cut, engrave] = welcome.layers.map((layer) => layer.id) as [
    string,
    string,
  ];
  const add = (layer: string, list: DrawObject[] = []) =>
    list.map(
      (object, index) =>
        ({ type: "add-object", layer, index, object }) as Operation,
    );
  return applyAll(welcome, [
    {
      type: "set-artboard",
      artboard: { width: 615, height: 320, machine: "x1" },
    },
    ...Object.keys(welcome.objects).map(
      (id) => ({ type: "remove-object", id }) as Operation,
    ),
    {
      type: "update-layer",
      id: cut,
      patch: {
        process: "cut",
        laser: { power: 60, speed: 12, passes: 1 },
        module: "20@blue",
      },
    },
    { type: "update-layer", id: engrave, patch: { process: "engrave-vector" } },
    {
      type: "add-layer",
      layer: {
        id: "notes",
        name: "Notes",
        visible: true,
        locked: false,
        process: "none",
        objects: [],
      },
      index: 2,
    },
    ...add(cut, objects.cut),
    ...add(engrave, objects.engrave),
    ...add("notes", objects.none),
    ...(plates > 1 ? [{ type: "set-plates", plates } as Operation] : []),
    ...more,
  ]).document;
}

/** The drawing after an edit. */
function after(
  document: Document,
  edit: { operations: readonly Operation[] } | null,
): Document {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
}

/** A front with a part to cut and an engraving on it, made two-sided. */
function twoSided(wish: Parameters<typeof backEdit>[2] = {}): Document {
  const front = drawing({
    cut: [square("part", 100, 50, 60)],
    engrave: [square("face", 110, 60, 20)],
  });
  return after(front, backEdit(front, 0, wish));
}

describe("a plate of two sides", () => {
  it("puts an empty plate for the back after the front, on the same machine", () => {
    const made = twoSided();
    assert.equal(platesOf(made), 2);
    assert.deepEqual(made.plateBacks, [
      { plate: 1, flip: "sideways", align: "jig" },
    ]);
    assert.deepEqual(backOf(made, 0), made.plateBacks?.[0]);
    assert.equal(backOf(made, 1), undefined);
    assert.equal(frontOf(made, 1), 0);
    assert.equal(frontOf(made, 0), null);
    assert.ok(isTwoSided(made, 0));
    assert.ok(isTwoSided(made, 1));
    assert.deepEqual(plateObjects(made, 1), []);
    assert.deepEqual(
      plateSummaries(made).map((plate) => plate.side),
      ["front", "back"],
    );
  });

  it("finds the blank round what the front makes, with the margin, kept on the plate", () => {
    const made = twoSided();
    const back = made.plateBacks?.[0] as PlateBack;
    assert.deepEqual(blankOf(made, back), {
      x: 100 - DEFAULT_BLANK_MARGIN,
      y: 50 - DEFAULT_BLANK_MARGIN,
      width: 60 + 2 * DEFAULT_BLANK_MARGIN,
      height: 60 + 2 * DEFAULT_BLANK_MARGIN,
    });
    // A margin of its own, kept on the plate at its edge.
    const edge = drawing({ cut: [square("corner", 2, 2, 20)] });
    const wide = after(edge, backEdit(edge, 0, { margin: 10 }));
    assert.deepEqual(blankOf(wide, wide.plateBacks?.[0] as PlateBack), {
      x: 0,
      y: 0,
      width: 32,
      height: 32,
    });
    // One given takes its place.
    const given = { x: 1, y: 2, width: 3, height: 4 };
    assert.equal(blankOf(made, { ...back, blank: given }), given);
    // A front that makes nothing has none: notes, helpers, hidden layers and texts without letters.
    const nothing = drawing({
      cut: [
        square("helper", 10, 10, 10, { helper: true }),
        bareText("t", 20, 20),
      ],
      none: [square("note", 30, 30, 10)],
    });
    const empty = after(nothing, backEdit(nothing, 0));
    assert.deepEqual(madeOn(empty, 0), ["t"]);
    assert.equal(blankOf(empty, empty.plateBacks?.[0] as PlateBack), null);
    assert.equal(turnedFront(empty, 1), null);
    assert.equal(turnPicture(empty, empty.plateBacks?.[0] as PlateBack), null);
  });

  it("turns the front over about the middle of the blank, sideways or upside-down", () => {
    const blank = { x: 10, y: 20, width: 100, height: 40 };
    assert.deepEqual(turnMatrix(blank, "sideways"), [-1, 0, 0, 1, 120, 0]);
    assert.deepEqual(turnMatrix(blank, "upside-down"), [1, 0, 0, -1, 0, 80]);
    assert.deepEqual(axisOf(blank, "sideways"), [
      [60, 20],
      [60, 60],
    ]);
    assert.deepEqual(axisOf(blank, "upside-down"), [
      [10, 40],
      [110, 40],
    ]);
  });

  it("shows the front's parts turned over on the plate of the back, where the back lands", () => {
    const made = twoSided();
    assert.equal(turnedFront(made, 0), null);
    const turned = turnedFront(made, 1);
    assert.ok(turned);
    assert.deepEqual(turned.blank, {
      x: X1 + 95,
      y: 45,
      width: 70,
      height: 70,
    });
    assert.deepEqual(turned.axis, [
      [X1 + 130, 45],
      [X1 + 130, 115],
    ]);
    // The square of the part, turned about x = 130, lies where it lay: it is square.
    const [outline] = turned.outlines;
    assert.ok(outline);
    assert.equal(outline.length, 5);
    const xs = outline.map(([x]) => x);
    assert.equal(Math.min(...xs), X1 + 100);
    assert.equal(Math.max(...xs), X1 + 160);
    // A part off the middle lands on the other side.
    const off = drawing({
      cut: [square("left", 100, 50, 10), square("right", 200, 50, 10)],
    });
    const sides = after(off, backEdit(off, 0, { flip: "sideways" }));
    const [left] = turnedFront(sides, 1)?.outlines ?? [];
    assert.equal(Math.min(...(left ?? []).map(([x]) => x)), X1 + 200);
  });

  it("keeps the front turned over and the jobs of both sides until the front changes", () => {
    const made = twoSided();
    const [turned, front, back] = [
      turnedFront(made, 1),
      plateDocument(made, 0),
      plateDocument(made, 1),
    ];
    // Something drawn on another plate, as a frame of a drag there.
    const layer = made.layers[1]?.id as Id;
    const elsewhere = applyAll(made, [
      { type: "set-plates", plates: 3, backs: made.plateBacks ?? [] },
      {
        type: "add-object",
        layer,
        index: 1,
        object: square("other", 2 * X1 + 10, 10, 20),
      },
    ]).document;
    assert.equal(turnedFront(elsewhere, 1), turned);
    const more = applyAll(elsewhere, [
      { type: "remove-object", id: "other" },
    ]).document;
    // The number of plates is of every job, so those of three plates are their own.
    assert.equal(plateDocument(more, 0), plateDocument(elsewhere, 0));
    assert.equal(plateDocument(more, 1), plateDocument(elsewhere, 1));
    assert.deepEqual(
      [plateDocument(more, 0), plateDocument(more, 1)],
      [front, back],
    );
    // The front's part moved: the back cuts it where it lies now.
    const moved = applyAll(elsewhere, [
      {
        type: "update-object",
        id: "part",
        patch: { transform: [1, 0, 0, 1, 120, 50] },
      },
    ]).document;
    assert.notEqual(turnedFront(moved, 1), turned);
    assert.deepEqual(
      plateDocument(moved, 1).objects["part-turned"]?.transform,
      [-1, 0, 0, 1, 170, 50],
    );
    // Turned the other way, or its layer hidden, it is worked out anew too.
    const upside = after(made, backEdit(made, 0, { flip: "upside-down" }));
    assert.notDeepEqual(turnedFront(upside, 1), turned);
    const hidden = applyAll(made, [
      {
        type: "update-layer",
        id: made.layers[0]?.id as Id,
        patch: { visible: false },
      },
    ]).document;
    assert.deepEqual(turnedFront(hidden, 1)?.outlines, []);
  });

  it("makes the front's job without its cuts, the blank cut out last, and the back's with them turned over", () => {
    const made = twoSided();
    const front = plateDocument(made, 0);
    assert.equal(front.objects.part, undefined);
    assert.ok(front.objects.face);
    const last = front.layers[front.layers.length - 1];
    assert.equal(last?.process, "cut");
    assert.equal(last?.name, "Blank");
    // The values and the module of the layer that cuts.
    assert.deepEqual(last?.laser, { power: 60, speed: 12, passes: 1 });
    assert.equal(last?.module, "20@blue");
    const blank = front.objects[last?.objects[0] as string] as DrawObject & {
      d: string;
    };
    assert.equal(blank.d, "M95 45H165V115H95Z");
    const back = plateDocument(made, 1);
    const turned = back.objects["part-turned"] as DrawObject;
    assert.deepEqual(turned.transform, [-1, 0, 0, 1, 160, 50]);
    assert.equal(back.artboard, made.artboard);
    // A frame scores four corners round the blank, on a layer of its own.
    const framed = after(made, backEdit(made, 0, { align: "frame" }));
    const job = plateDocument(framed, 0);
    const frame = job.layers[job.layers.length - 1];
    assert.equal(frame?.process, "score");
    assert.equal(frame?.laser, undefined);
    const corners = job.objects[frame?.objects[0] as string] as DrawObject & {
      d: string;
    };
    assert.equal(corners.d.split("M").length - 1, 4);
    assert.match(corners.d, /^M94 54V44H104M156 44H166V54/);
  });

  it("cuts the front's parts on the back, layer by layer, under names of their own", () => {
    const front = drawing({
      cut: [square("a", 100, 50, 10), square("b", 120, 50, 10)],
      engrave: [square("c", 140, 50, 10, { process: "cut" })],
    });
    const made = applyAll(after(front, backEdit(front, 0)), [
      {
        type: "add-object",
        layer: front.layers[1]?.id as Id,
        index: 1,
        object: square("b-turned", X1 + 110, 60, 5),
      },
    ]).document;
    const job = plateDocument(made, 1);
    assert.deepEqual(
      job.layers.map((layer) => layer.objects),
      [["a-turned", "b-turned-2"], ["b-turned", "c-turned"], []],
    );
    assert.deepEqual(
      job.objects["c-turned"]?.transform,
      [-1, 0, 0, 1, 110, 50],
    );
  });

  it("keeps the frame of a blank at the edge of the plate on the plate", () => {
    const frameOf = (part: DrawObject, wish = {}) => {
      const front = drawing({ cut: [part] });
      const job = plateDocument(
        after(front, backEdit(front, 0, { align: "frame", ...wish })),
        0,
      );
      const id = job.layers[job.layers.length - 1]?.objects[0] as Id;
      return boxOf(job.objects[id] as DrawObject);
    };
    // Its blank begins at the corner of the plate: the frame no longer lies at -1 mm.
    assert.deepEqual(frameOf(square("corner", 3, 3, 60)), {
      x: 0,
      y: 0,
      width: 69,
      height: 69,
    });
    assert.deepEqual(frameOf(square("far", 552, 257, 60)), {
      x: 546,
      y: 251,
      width: 69,
      height: 69,
    });
    // A blank said to reach beyond the plate has its frame round it all the same.
    const blank = { x: -5, y: -5, width: 700, height: 400 };
    assert.deepEqual(frameOf(square("a", 10, 10, 60), { blank }), blank);
  });

  it("gives the job's own objects and layers names that the plate doesn't take", () => {
    const front = drawing({
      cut: [square("part", 100, 50, 60)],
      engrave: [square("blank-line", 110, 60, 20)],
    });
    const made = after(front, backEdit(front, 0));
    // An engraving of the back named as the copy would be.
    const named = applyAll(made, [
      {
        type: "add-object",
        layer: made.layers[1]?.id as string,
        index: 1,
        object: square("part-turned", X1 + 110, 60, 5),
      },
      {
        type: "add-layer",
        layer: {
          id: "blank",
          name: "Mine",
          visible: true,
          locked: false,
          process: "none",
          objects: [],
        },
        index: 3,
      },
    ]).document;
    const job = plateDocument(named, 0);
    assert.ok(job.objects["blank-line"]);
    assert.ok(job.layers.some((layer) => layer.id === "blank-2"));
    assert.ok(job.objects["blank-2-line"]);
    const back = plateDocument(named, 1);
    assert.ok(back.objects["part-turned"]);
    assert.ok(back.objects["part-turned-2"]);
  });

  it("leaves a plate of one side, and the front of a back that makes nothing, as they are", () => {
    const plain = drawing({ cut: [square("a", 10, 10, 10)] }, 2);
    assert.deepEqual(Object.keys(plateDocument(plain, 0).objects), ["a"]);
    const nothing = drawing({ none: [square("n", 10, 10, 10)] });
    const empty = after(nothing, backEdit(nothing, 0));
    assert.deepEqual(Object.keys(plateDocument(empty, 0).objects), ["n"]);
    assert.deepEqual(Object.keys(plateDocument(empty, 1).objects), []);
  });

  it("warns of what the back engraves off the blank, and the front off a blank given", () => {
    const made = twoSided();
    const engrave = made.layers[1]?.id as string;
    const drawn = applyAll(made, [
      {
        type: "add-object",
        layer: engrave,
        index: 1,
        object: square("on", X1 + 110, 60, 10),
      },
      {
        type: "add-object",
        layer: engrave,
        index: 2,
        object: square("beside", X1 + 300, 60, 10),
      },
      {
        type: "add-object",
        layer: engrave,
        index: 3,
        object: bareText("bare", X1 + 300, 200),
      },
    ]).document;
    assert.deepEqual(offBlank(drawn), ["beside"]);
    const findings = checkDocument(drawn).filter(
      (each) => each.kind === "off-blank",
    );
    assert.deepEqual(
      findings.map((each) => [each.severity, each.ids]),
      [["warning", ["beside"]]],
    );
    // A blank given: what the front makes off it too, each edge.
    const given = after(
      drawn,
      backEdit(drawn, 0, { blank: { x: 105, y: 55, width: 50, height: 50 } }),
    );
    assert.deepEqual(offBlank(given).sort(), ["beside", "part"]);
    for (const [x, y] of [
      [X1 + 90, 60],
      [X1 + 110, 40],
      [X1 + 150, 60],
      [X1 + 110, 100],
    ] as const) {
      const one = applyAll(given, [
        { type: "remove-object", id: "on" },
        { type: "remove-object", id: "beside" },
        {
          type: "add-object",
          layer: engrave,
          index: 1,
          object: square("edge", x, y, 10),
        },
      ]).document;
      assert.ok(offBlank(one).includes("edge"), `${x} ${y}`);
    }
    // Without a blank, none.
    const nothing = drawing({ none: [square("n", 10, 10, 10)] });
    assert.deepEqual(offBlank(after(nothing, backEdit(nothing, 0))), []);
    assert.deepEqual(offBlank(drawing({})), []);
  });
});

describe("changing the sides of a plate", () => {
  it("changes how the back turns over, how it is found and its blank, as one step each", () => {
    const made = twoSided();
    const flipped = after(made, backEdit(made, 0, { flip: "upside-down" }));
    assert.equal(flipped.plateBacks?.[0]?.flip, "upside-down");
    assert.equal(platesOf(flipped), 2);
    assert.equal(backEdit(flipped, 0, { flip: "upside-down" }), null);
    const given = after(
      flipped,
      backEdit(flipped, 0, {
        blank: { x: 0, y: 0, width: 300, height: 300 },
        margin: 2,
      }),
    );
    assert.deepEqual(given.plateBacks?.[0]?.blank, {
      x: 0,
      y: 0,
      width: 300,
      height: 300,
    });
    // null takes the blank given away again, the margin stays.
    const again = after(given, backEdit(given, 0, { blank: null }));
    assert.equal(again.plateBacks?.[0]?.blank, undefined);
    assert.equal(again.plateBacks?.[0]?.margin, 2);
    // The other backs stay as they are.
    const three = applyAll(again, [
      { type: "set-plates", plates: 3, backs: again.plateBacks },
    ]).document;
    const more = after(three, backEdit(three, 2));
    assert.equal(more.plateBacks?.length, 2);
    const changed = after(more, backEdit(more, 0, { align: "frame" }));
    assert.deepEqual(
      changed.plateBacks?.map((back) => back.align),
      ["frame", "jig"],
    );
  });

  it("refuses a plate that isn't, a back, the O1, the C1 with a jig, variants and the most plates", () => {
    const made = twoSided();
    assert.match(twoSidedProblem(made, 5, "jig") ?? "", /no plate 6/);
    assert.match(twoSidedProblem(made, -1, "jig") ?? "", /no plate 0/);
    assert.match(twoSidedProblem(made, 0.5, "jig") ?? "", /no plate/);
    assert.match(twoSidedProblem(made, 1, "jig") ?? "", /back of plate 1/);
    assert.throws(() => backEdit(made, 1), DocumentError);
    const o1 = applyAll(made, [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 420, machine: "o1" },
      },
    ]).document;
    assert.match(twoSidedProblem(o1, 0, "frame") ?? "", /O1/);
    const c1 = applyAll(made, [
      {
        type: "set-artboard",
        artboard: { width: 304.8, height: 304.8, machine: "c1" },
      },
    ]).document;
    assert.match(twoSidedProblem(c1, 0, "jig") ?? "", /C1/);
    assert.equal(twoSidedProblem(c1, 0, "frame"), null);
    const paper = applyAll(made, [
      { type: "set-artboard", artboard: { width: 100, height: 100 } },
    ]).document;
    assert.equal(twoSidedProblem(paper, 0, "jig"), null);
    const plain = drawing({ cut: [square("a", 10, 10, 10)] });
    const variants = startVariantsEdit(plain, [], 2);
    assert.ok(typeof variants !== "string");
    const drafted = after(plain, variants);
    assert.match(twoSidedProblem(drafted, 0, "jig") ?? "", /variants/);
    assert.equal(insertPlateEdit(drafted, 0, "x"), null);
    const full = drawing({}, MAX_PLATES);
    assert.match(twoSidedProblem(full, 0, "jig") ?? "", /most plates/);
    assert.equal(insertPlateEdit(full, 0, "x"), null);
  });

  it("moves the plates after it one place on, with their names, machines, backs, photo and assembly", () => {
    const photo: BedPhoto = {
      src: "data:image/png;base64,AAAA",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      taken: "2026-12-14T10:00:00.000Z",
      camera: "far",
      thickness: 3,
    };
    const bed: Bed = { photo, shown: true, kept: true, plate: 2 };
    const made = drawing(
      {
        cut: [
          square("a", 10, 10, 10),
          square("c", 2 * X1 + 10, 10, 10),
          square("d", 3 * 0 + 10, 320 + 200, 10),
        ],
      },
      4,
      [
        {
          type: "set-plates",
          plates: 4,
          names: ["A", "B", "C"],
          machines: ["", "c1", "", ""],
          backs: [{ plate: 3, flip: "sideways", align: "frame" }],
        },
        { type: "set-bed", bed },
      ],
    );
    const withAssembly = applyAll(made, [
      {
        type: "set-assembly",
        assembly: {
          parts: {
            a: {
              at: [0, 0, 0],
              facing: "up",
              turn: 0,
              back: { plate: 2, at: [0, 0], flip: "sideways" },
            },
            c: { at: [0, 0, 0], facing: "up", turn: 0 },
            d: {
              at: [0, 0, 0],
              facing: "up",
              turn: 0,
              back: { plate: 0, at: [0, 0], flip: "sideways" },
            },
          },
        },
      } as Operation,
    ]).document;
    const inserted = after(
      withAssembly,
      backEdit(withAssembly, 1, { align: "frame" }),
    );
    assert.equal(platesOf(inserted), 5);
    assert.deepEqual(inserted.plateNames, ["A", "B", "", "C"]);
    assert.deepEqual(inserted.plateMachines, ["", "c1"]);
    assert.deepEqual(
      inserted.plateBacks?.map((back) => back.plate),
      [4, 2],
    );
    assert.equal(inserted.bed?.plate, 3);
    assert.equal(inserted.assembly?.parts.a?.back?.plate, 3);
    assert.equal(inserted.assembly?.parts.d?.back?.plate, 0);
    assert.deepEqual(plateObjects(inserted, 3), ["c"]);
    // One side again: the empty plate goes, everything moves back.
    const undone = after(inserted, oneSideEdit(inserted, 1));
    assert.equal(platesOf(undone), 4);
    assert.deepEqual(undone.plateNames, ["A", "B", "C"]);
    assert.deepEqual(undone.plateMachines, ["", "c1"]);
    assert.deepEqual(undone.plateBacks, [
      { plate: 3, flip: "sideways", align: "frame" },
    ]);
    assert.equal(undone.bed?.plate, 2);
    assert.equal(undone.assembly?.parts.a?.back?.plate, 2);
    assert.deepEqual(plateObjects(undone, 2), ["c"]);
    // An assembly without backs after it stays, and one without parts that move too.
    const simple = drawing({ cut: [square("a", 10, 10, 10)] }, 2, [
      {
        type: "set-assembly",
        assembly: { parts: { a: { at: [0, 0, 0], facing: "up", turn: 0 } } },
      } as Operation,
    ]);
    const twice = backEdit(simple, 1);
    assert.ok(
      twice?.operations.every((operation) => operation.type !== "set-assembly"),
    );
    assert.ok(
      insertPlateEdit(drawing({}), 0, "x")?.operations.every(
        (operation) => operation.type === "set-plates",
      ),
    );
  });

  it("makes a plate one of one side again, keeping a back that holds something", () => {
    const made = twoSided();
    assert.equal(oneSideEdit(made, 1), null);
    const drawn = applyAll(made, [
      {
        type: "add-object",
        layer: made.layers[1]?.id as string,
        index: 1,
        object: square("back", X1 + 110, 60, 10),
      },
    ]).document;
    const one = after(drawn, oneSideEdit(drawn, 0));
    assert.equal(platesOf(one), 2);
    assert.equal(one.plateBacks, undefined);
    // An empty back after another plate of two sides goes, the earlier back stays.
    const first = twoSided();
    const third = applyAll(first, [
      {
        type: "add-object",
        layer: first.layers[0]?.id as string,
        index: 1,
        object: square("later", 2 * X1 + 10, 10, 20),
      },
      { type: "set-plates", plates: 3, backs: first.plateBacks ?? [] },
    ]).document;
    const both = after(third, backEdit(third, 2));
    assert.deepEqual(
      both.plateBacks?.map((back) => back.plate),
      [1, 3],
    );
    const firstOnly = after(both, oneSideEdit(both, 2));
    assert.deepEqual(firstOnly.plateBacks, first.plateBacks);
    assert.equal(platesOf(firstOnly), 3);
    // Changing the later back leaves the earlier as it is.
    const upside = after(both, backEdit(both, 2, { flip: "upside-down" }));
    assert.deepEqual(
      upside.plateBacks?.map((back) => back.flip),
      ["sideways", "upside-down"],
    );
    // A plate of one side without names or machines loses its empty back plate alone.
    const plain = after(made, oneSideEdit(made, 0));
    assert.equal(platesOf(plain), 1);
    assert.equal(plain.plateNames, undefined);
  });

  it("goes with the plates as one is removed, and the nesting leaves it as it is", () => {
    const made = twoSided();
    // The empty back removed: the front is a plate of one side again.
    const removed = after(made, removePlateEdit(made, 1));
    assert.equal(removed.plateBacks, undefined);
    // A plate after it removed: the back stays where it is.
    const plus = after(made, {
      operations: [
        {
          type: "set-plates",
          plates: 3,
          backs: made.plateBacks ?? [],
        },
      ],
    });
    assert.deepEqual(
      after(plus, removePlateEdit(plus, 2)).plateBacks,
      made.plateBacks,
    );
    // A plate before it removed: the back moves with its plate.
    const later = drawing({ cut: [square("p", X1 + 100, 50, 60)] }, 2);
    const two = after(later, backEdit(later, 1));
    const front = after(two, removePlateEdit(two, 0));
    assert.deepEqual(front.plateBacks, [
      { plate: 1, flip: "sideways", align: "jig" },
    ]);
    assert.ok(isTwoSided(front, 0));
    // Nesting fills the plates of one side only: a loose part goes onto a third plate.
    const loose = applyAll(made, [
      {
        type: "add-object",
        layer: made.layers[0]?.id as string,
        index: 1,
        object: square("loose", 3000, 3000, 30),
      },
    ]).document;
    const nested = plateNestEdit(loose, [["loose"]], (view, ids) =>
      nestEdit(view, ids, (object) => boxOf(object), 2, false, false),
    );
    assert.ok(nested);
    const laid = applyAll(loose, nested.operations).document;
    assert.equal(plateOf(laid, "loose"), 2);
    assert.equal(plateLeft(two, 2), 2 * X1);
  });

  it("names the sides of the plates as the window and the files do", () => {
    assert.equal(sidedNames(drawing({}), "front", "back"), undefined);
    const named = drawing({}, 2, [
      { type: "set-plates", plates: 2, names: ["Oak"] },
    ]);
    assert.deepEqual(sidedNames(named, "front", "back"), ["Oak"]);
    const made = after(named, backEdit(named, 0));
    assert.deepEqual(sidedNames(made, "front", "back"), [
      "Oak (front)",
      "back",
      "",
    ]);
  });
});

describe("the step that turns the blank over in the guide", () => {
  it("draws the blank twice with its parts, the axis and an arrow, one picture for each back", () => {
    const made = twoSided();
    const back = made.plateBacks?.[0] as PlateBack;
    const bytes = turnPicture(made, back);
    assert.ok(bytes);
    const pixels = decodePng(bytes);
    assert.ok(pixels);
    assert.equal(pixels.width, TURN_PICTURE.width);
    assert.equal(pixels.height, TURN_PICTURE.height);
    assert.ok(pixels.rgba.some((value) => value < 100));
    const upside = turnPicture(made, { ...back, flip: "upside-down" });
    assert.notDeepEqual(upside, bytes);
    // Another plate draws another picture, by its marks.
    assert.notDeepEqual(turnPicture(made, { ...back, plate: 3 }), bytes);
    // A part without an outline adds none, an open line its line alone.
    const bare = drawing({
      cut: [
        square("part", 100, 50, 60),
        bareText("t", 120, 70),
        {
          id: "line",
          kind: "path",
          name: "line",
          transform: [1, 0, 0, 1, 110, 60],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: "M0 0L20 10",
        } as DrawObject,
      ],
    });
    const turned = after(bare, backEdit(bare, 0));
    assert.ok(turnPicture(turned, turned.plateBacks?.[0] as PlateBack));
    const outlines = turnedFront(turned, 1)?.outlines ?? [];
    assert.deepEqual(
      outlines.map((outline) => outline.length),
      [5, 2],
    );
    assert.deepEqual(frontCuts(turned, 0), ["part", "t", "line"]);
    // A back whose front makes nothing has no picture to turn over.
    const nothing = drawing({ none: [square("note", 10, 10, 5)] });
    const blankless = after(nothing, backEdit(nothing, 0));
    assert.equal(
      turnPicture(blankless, blankless.plateBacks?.[0] as PlateBack),
      null,
    );
  });

  it("says in the guide's language how to turn the blank over and lay it back", () => {
    const jig: PlateBack = { plate: 1, flip: "sideways", align: "jig" };
    const en = turnStepText(jig, "en");
    assert.match(en.text, /^Laser plate 1, the front/);
    assert.match(en.text, /sideways, left to right/);
    assert.match(en.text, /back into its hole/);
    assert.match(en.text, /plate 2, the back/);
    assert.match(en.tip, /Tape/);
    const de = turnStepText(
      { plate: 3, flip: "upside-down", align: "frame" },
      "de",
    );
    assert.match(de.text, /^Platte 3 lasern/);
    assert.match(de.text, /kopfüber/);
    assert.match(de.text, /Ecken/);
    assert.match(de.text, /Platte 4 lasern/);
    assert.match(de.tip, /festkleben/);
  });
});
