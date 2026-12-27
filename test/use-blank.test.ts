/**
 * A blank taken for a drawing and left again, a drawing kept as a blank, and the outline of
 * what is selected as that of a blank.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BlankRecord,
  blankFrom,
} from "../src/shared/blanks/blank-record.ts";
import {
  blankMachine,
  blankOfDocument,
  leaveBlankEdit,
  shapeOfObjects,
  takeBlankEdit,
} from "../src/shared/blanks/use-blank.ts";
import { blankOn } from "../src/shared/document/document-blank.ts";
import {
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
} from "../src/shared/document/materials.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  plateCornerOf,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { boundsOf } from "../src/shared/document/region.ts";

const birch = MATERIALS.find((each) => each.laser.cut) as Material;

const record = (more: object = {}): BlankRecord =>
  blankFrom({
    id: "slate",
    name: "Schiefer Probe",
    kind: "flat",
    width: 100,
    height: 60,
    ...more,
  }) as BlankRecord;

const glass = record({
  id: "glass",
  name: "Weinglas 350 ml",
  kind: "cup",
  height: 95,
  cup: { top: 64, bottom: 80 },
});

const cutting = (): Document => {
  const document = createDocument({ width: 300, height: 200, machine: "x1" });
  return {
    ...document,
    layers: document.layers.map((layer) => ({ ...layer, process: "cut" })),
  };
};

const shape = (id: string, d: string, x = 0, y = 0): DrawObject =>
  ({
    id,
    kind: "path",
    name: id,
    transform: [1, 0, 0, 1, x, y],
    d,
    style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
    process: null,
  }) as DrawObject;

const holding = (document: Document, ...objects: DrawObject[]): Document => ({
  ...document,
  objects: Object.fromEntries(objects.map((each) => [each.id, each])),
  layers: document.layers.map((layer) => ({
    ...layer,
    objects: objects.map(({ id }) => id),
  })),
});

const taking = { library: MATERIALS, locale: "de" } as const;

describe("a blank taken for a drawing", () => {
  it("brings its size, its machine and its material with the values of the layers, in one step", () => {
    const before = cutting();
    const { label, operations, machine } = takeBlankEdit(
      before,
      record({
        material: { id: birch.id, name: "Birke" },
        thickness: 4,
        price: 2,
      }),
      { ...taking, modules: DEFAULT_MODULES },
    );
    assert.equal(label, "Take the blank Schiefer Probe");
    // The drawing's machine takes it, so it stays there.
    assert.equal(machine, "x1");
    const { document, inverses } = applyAll(before, operations);
    assert.deepEqual(document.artboard, {
      width: 100,
      height: 60,
      machine: "x1",
    });
    assert.deepEqual(document.material, { id: birch.id, name: birch.name.de });
    assert.ok(document.layers[0]?.laser);
    assert.equal(blankOn(document)?.price, 2);
    assert.equal(
      JSON.stringify(applyAll(document, inverses).document),
      JSON.stringify(before),
    );
  });

  it("keeps the name of a material that this library lacks, and the drawing's where it says none", () => {
    const { document } = applyAll(
      cutting(),
      takeBlankEdit(
        cutting(),
        record({ material: { id: "own-slate", name: "Schiefer" } }),
        taking,
      ).operations,
    );
    assert.deepEqual(document.material, { id: "own-slate", name: "Schiefer" });
    const kept: Document = {
      ...cutting(),
      material: { id: birch.id, name: "Birke" },
    };
    assert.equal(
      applyAll(kept, takeBlankEdit(kept, record(), taking).operations).document
        .material?.id,
      birch.id,
    );
  });

  it("takes the photo of the bed away for what doesn't lie on it", () => {
    const bed = {
      photo: null,
      zone: [],
    } as unknown as NonNullable<Document["bed"]>;
    const before: Document = { ...cutting(), bed };
    const cup = applyAll(
      before,
      takeBlankEdit(before, glass, taking).operations,
    );
    assert.equal(cup.document.bed, undefined);
    assert.equal(cup.document.artboard.machine, "o1-rotary");
    const flat = applyAll(
      before,
      takeBlankEdit(before, record(), taking).operations,
    );
    assert.ok(flat.document.bed);
  });

  it("goes on the machine asked for, the drawing's, or its usual one", () => {
    const { artboard } = cutting();
    assert.equal(blankMachine(record(), artboard), "x1");
    assert.equal(blankMachine(record(), artboard, "c1"), "c1");
    assert.equal(blankMachine(record(), artboard, "o1-rotary"), "x1");
    assert.equal(blankMachine(record(), { width: 9, height: 9 }), "o1");
    assert.equal(blankMachine(glass, artboard), "o1-rotary");
    assert.equal(blankMachine(glass, artboard, "x1-rotary"), "x1-rotary");
  });

  it("is left with its size and its material staying", () => {
    assert.equal(leaveBlankEdit(cutting()), null);
    const on = applyAll(
      cutting(),
      takeBlankEdit(cutting(), record(), taking).operations,
    ).document;
    const edit = leaveBlankEdit(on);
    assert.equal(edit?.label, "Leave the blank Schiefer Probe");
    const left = applyAll(on, edit?.operations ?? []).document;
    assert.equal(left.blank, undefined);
    assert.deepEqual(left.artboard, on.artboard);
  });
});

describe("a drawing kept as a blank", () => {
  it("gives its size, its machine and its material with a price by the piece", () => {
    const priced: Material = {
      ...birch,
      price: { per: "piece", amount: 3 },
    };
    const document: Document = {
      ...cutting(),
      material: { id: birch.id, name: "Birke" },
    };
    assert.deepEqual(blankOfDocument(document, [priced]), {
      kind: "flat",
      width: 300,
      height: 200,
      thickness: birch.thickness,
      machines: ["x1"],
      material: { id: birch.id, name: "Birke" },
      price: 3,
    });
    // A sheet that parts are cut from has no price by the piece.
    assert.equal(
      blankOfDocument(document, [
        { ...birch, price: { per: "m2", amount: 30 } },
      ]).price,
      undefined,
    );
    assert.deepEqual(
      blankOfDocument(createDocument({ width: 80, height: 60 }), []),
      { kind: "flat", width: 80, height: 60 },
    );
  });

  it("goes round for a cup and inside for a crystal", () => {
    const cup = blankOfDocument(
      applyAll(cutting(), takeBlankEdit(cutting(), glass, taking).operations)
        .document,
      [],
    );
    assert.equal(cup.kind, "cup");
    assert.equal(cup.cup?.top, 64);
    assert.deepEqual(cup.machines, ["o1-rotary"]);
    const crystal = record({
      kind: "crystal",
      width: 50,
      height: 80,
      crystal: { depth: 50 },
    });
    const block = blankOfDocument(
      applyAll(cutting(), takeBlankEdit(cutting(), crystal, taking).operations)
        .document,
      [],
    );
    assert.equal(block.kind, "crystal");
    assert.equal(block.crystal?.depth, 50);
    assert.equal(block.thickness, undefined);
  });

  it("starts from the blank that it lies on", () => {
    const light = record({
      kind: "light",
      outline: [
        [
          [0, 0],
          [100, 0],
          [50, 60],
        ],
      ],
      area: [
        [
          [40, 10],
          [60, 10],
          [50, 30],
        ],
      ],
      thickness: 4,
      price: 6,
    });
    const again = blankOfDocument(
      applyAll(cutting(), takeBlankEdit(cutting(), light, taking).operations)
        .document,
      [],
    );
    assert.equal(again.kind, "light");
    assert.deepEqual(again.outline, light.outline);
    assert.deepEqual(again.area, light.area);
    assert.equal(again.price, 6);
    assert.equal(again.thickness, 4);
  });
});

describe("the outline of what is selected", () => {
  const triangle = "M20 30L60 30L60 50Z";

  it("starts at the corner of its box for a blank, and at that of its plate for an area", () => {
    const document = holding(cutting(), shape("a", triangle));
    const outline = shapeOfObjects(document, ["a"], "corner");
    assert.equal(outline.width, 40);
    assert.equal(outline.height, 20);
    assert.deepEqual(boundsOf(outline.shape), {
      x: 0,
      y: 0,
      width: 40,
      height: 20,
    });
    const area = shapeOfObjects(document, ["a"], "artboard");
    assert.deepEqual(boundsOf(area.shape), {
      x: 20,
      y: 30,
      width: 40,
      height: 20,
    });
    const two: Document = { ...document, plates: 2 };
    const [left, top] = plateCornerOf(two, 1);
    const second = holding(two, shape("b", triangle, left, top));
    assert.deepEqual(
      shapeOfObjects(second, ["b"], "artboard").shape,
      area.shape,
    );
  });

  it("keeps no more points than its curves need", () => {
    const circle = Array.from({ length: 4000 }, (_, at) => {
      const turn = (at / 4000) * 2 * Math.PI;
      return `${at ? "L" : "M"}${50 + 40 * Math.cos(turn)} ${50 + 40 * Math.sin(turn)}`;
    }).join("");
    const { shape: round } = shapeOfObjects(
      holding(cutting(), shape("a", `${circle}Z`)),
      ["a"],
      "corner",
    );
    const points = round[0]?.length ?? 0;
    assert.ok(points > 20 && points < 200, String(points));
  });

  it("is none of an open line", () => {
    assert.throws(
      () =>
        shapeOfObjects(
          holding(cutting(), shape("a", "M20 30L60 30")),
          ["a"],
          "corner",
        ),
      /None of the objects has a closed outline/,
    );
  });
});
