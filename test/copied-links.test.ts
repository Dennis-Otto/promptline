import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alignedEdit,
  markGroups,
  marksEdit,
  printedAlready,
} from "../src/shared/document/align-marks.ts";
import { LEFT_OUT } from "../src/shared/document/copied-links.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Picture,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { depthMapOf } from "../src/shared/document/plate-passes.ts";
import {
  insertTemplateEdit,
  templateOf,
} from "../src/shared/document/templates.ts";
import {
  pickVariantEdit,
  startVariantsEdit,
} from "../src/shared/document/variants.ts";

const rect = (id: Id, x: number, fill: string | null): DrawObject => ({
  id,
  kind: "rect",
  name: id,
  transform: [1, 0, 0, 1, x, 60],
  style: { fill, stroke: fill ? null : "#ff0000", strokeWidth: 0.1 },
  process: null,
  width: 60,
  height: 40,
  cornerRadius: 0,
});

const picture = (id: Id, depthFrom?: Id): Picture => ({
  id,
  kind: "image",
  name: id,
  transform: [1, 0, 0, 1, 60, 120],
  style: { fill: null, stroke: null, strokeWidth: 0 },
  process: null,
  width: 50,
  height: 50,
  src: "data:image/png;base64,iVBORw0KGgo=",
  ...(depthFrom ? { depth: { from: depthFrom, method: "local" } } : {}),
});

/** A drawing on the O1 with a layer that prints and one that cuts, and objects on them. */
function drawing(printed: DrawObject[], cut: DrawObject[]): Document {
  return applyAll(createDocument({ width: 330, height: 420, machine: "o1" }), [
    {
      type: "update-layer",
      id: "layer-1",
      patch: { name: "Print", process: "print-and-cut" },
    },
    {
      type: "add-layer",
      index: 1,
      layer: {
        id: "cut",
        name: "Cut",
        visible: true,
        locked: false,
        process: "cut",
        objects: [],
      },
    },
    ...printed.map((object, index) => ({
      type: "add-object" as const,
      layer: "layer-1",
      index,
      object,
    })),
    ...cut.map((object, index) => ({
      type: "add-object" as const,
      layer: "cut",
      index,
      object,
    })),
  ]).document;
}

/** A print of the O1 that the X1 cuts out, with the marks that lay the cut onto it. */
function marked(): Document {
  const document = drawing(
    [rect("rect-1", 60, "#00aa00")],
    [rect("rect-2", 60, null)],
  );
  const marks = marksEdit(document, 0);
  assert.ok(marks.result === "placed");
  return applyAll(document, marks.operations).document;
}

/** The ids of the rectangles among ids. */
const rects = (ids: Iterable<Id>) =>
  [...ids].filter((id) => id.startsWith("rect"));

describe("a design copied as a whole", () => {
  /** The step that puts all of a drawing into another as a template. */
  const insert = (into: Document, source: Document, ids: Id[] = []) => {
    const made = insertTemplateEdit(
      into,
      { name: "Schild", document: templateOf(source, ids) },
      {},
      () => null,
    );
    assert.ok(typeof made !== "string", made as string);
    return {
      ids: made.ids,
      document: applyAll(into, made.operations).document,
    };
  };

  it("keeps its alignment marks on its own print and cut as a template, whatever ids the drawing has", () => {
    const into = drawing(
      [rect("rect-1", 200, "#0000aa")],
      [rect("rect-2", 200, null)],
    );
    const { document } = insert(into, marked());
    const [marks] = markGroups(document);
    assert.ok(marks);
    assert.deepEqual(marks.frames, ["rect-3", "rect-4"]);
    // The marks as found on the print move the cut of the design, and nothing else.
    const { moved } = alignedEdit(document, marks, [1, 0, 0, 1, 5, 3]);
    assert.deepEqual(rects(moved), ["rect-3", "rect-4"]);
    assert.deepEqual(rects(printedAlready(document)), ["rect-3"]);
  });

  it("has marks no more where a template leaves out what they frame", () => {
    const source = marked();
    const marks = Object.values(source.objects)
      .filter((object) => object.group)
      .map((object) => object.id);
    const { document } = insert(drawing([], []), source, marks);
    assert.equal(Object.keys(document.objects).length, marks.length);
    assert.deepEqual(markGroups(document), []);
  });

  it("keeps its alignment marks on its own print and cut as a variant", () => {
    const source = marked();
    const started = startVariantsEdit(source, [], 2);
    assert.ok(typeof started !== "string");
    const two = applyAll(source, started.operations).document;
    const picked = pickVariantEdit(two, "B");
    assert.ok(typeof picked !== "string");
    const document = applyAll(two, picked.operations).document;
    assert.deepEqual(rects(Object.keys(document.objects)), [
      "rect-3",
      "rect-4",
    ]);
    assert.deepEqual(
      markGroups(document).map((marks) => marks.frames),
      [["rect-3", "rect-4"]],
    );
  });

  it("keeps the depth map of a picture with it, and gives it to no other picture", () => {
    const into = drawing([picture("image-1")], []);
    const source = drawing(
      [picture("image-1"), picture("image-2", "image-1")],
      [],
    );
    const { ids, document } = insert(into, source);
    assert.deepEqual(ids, ["image-2", "image-3"]);
    const mapOf = (id: Id) =>
      depthMapOf(document, document.objects[id] as Picture)?.id;
    assert.equal(mapOf("image-2"), "image-3");
    assert.equal(mapOf("image-1"), undefined);
    // Without its picture it stays a depth map, of none that the drawing has or gets.
    const alone = insert(into, source, ["image-2"]);
    const map = alone.document.objects["image-2"] as Picture;
    assert.deepEqual(map.depth, { from: LEFT_OUT, method: "local" });
    // As a variant, beside its picture and without it.
    const both = startVariantsEdit(source, [], 2);
    const one = startVariantsEdit(source, ["image-2"], 2);
    assert.ok(typeof both !== "string" && typeof one !== "string");
    const beside = applyAll(source, both.operations).document;
    assert.equal((beside.objects["image-4"] as Picture).depth?.from, "image-3");
    const kept = applyAll(source, one.operations).document;
    assert.equal((kept.objects["image-3"] as Picture).depth?.from, "image-1");
  });
});
