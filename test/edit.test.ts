import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arranged,
  arrangeEdit,
  COPY_OFFSET,
  copyOf,
  duplicateEdit,
  pasteEdit,
  selectAll,
  selectSame,
} from "../src/renderer/tools/edit.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import type { Document, Ellipse, Rect } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
const after = (edit: Edit | null | undefined, document = welcome): Document => {
  assert.ok(edit, "No step");
  return applyAll(document, edit.operations).document;
};
const lock = (document: Document, id: string): Document =>
  applyAll(document, [{ type: "update-layer", id, patch: { locked: true } }])
    .document;

describe("duplicate, copy and paste", () => {
  it("duplicate the selection a little beside it, on its layer, with ids of their own", () => {
    const made = duplicateEdit(welcome, ["frame", "circle", "gone"]);
    assert.equal(made?.edit.label, "Duplicate 2 objects");
    assert.deepEqual(made?.ids, ["rect-1", "ellipse-1"]);
    const document = after(made?.edit);
    const copy = document.objects["rect-1"] as Rect;
    const frame = welcome.objects.frame as Rect;
    assert.equal(copy.transform[4], frame.transform[4] + COPY_OFFSET);
    assert.equal(copy.transform[5], frame.transform[5] + COPY_OFFSET);
    assert.equal(copy.name, "rect-1");
    assert.equal(document.layers[0]?.objects.at(-1), "rect-1");
    assert.equal(document.layers[1]?.objects.at(-1), "ellipse-1");
    assert.equal(
      duplicateEdit(welcome, ["frame"])?.edit.label,
      "Duplicate Frame",
    );
    assert.equal(duplicateEdit(welcome, []), null);
    // The offset of the settings, which may also be none.
    const inPlace = after(duplicateEdit(welcome, ["frame"], 0)?.edit);
    assert.deepEqual(
      (inPlace.objects["rect-1"] as Rect).transform,
      (welcome.objects.frame as Rect).transform,
    );
    const far = after(pasteEdit(welcome, copyOf(welcome, ["frame"]), 20)?.edit);
    assert.equal(
      (far.objects["rect-1"] as Rect).transform[4],
      (welcome.objects.frame as Rect).transform[4] + 20,
    );
  });

  it("copy keeps the selection from the bottom up, and paste puts it back beside it", () => {
    const copied = copyOf(welcome, ["circle", "frame"]);
    assert.deepEqual(
      copied.map(({ object, layer }) => [object.id, layer]),
      [
        ["frame", "layer-1"],
        ["circle", "engrave"],
      ],
    );
    const made = pasteEdit(welcome, copied);
    assert.equal(made?.edit.label, "Paste 2 objects");
    const twice = after(
      pasteEdit(after(made?.edit), copied)?.edit,
      after(made?.edit),
    );
    assert.ok(twice.objects["rect-2"] && twice.objects["ellipse-2"]);
    assert.equal(pasteEdit(welcome, []), null);
    // The second lies beside the first, not on it, where both would be cut as one.
    const [x, y] = (welcome.objects.circle as Ellipse).transform.slice(4);
    for (const [id, by] of [
      ["ellipse-1", COPY_OFFSET],
      ["ellipse-2", 2 * COPY_OFFSET],
    ] as const) {
      assert.deepEqual((twice.objects[id] as Ellipse).transform.slice(4), [
        (x as number) + by,
        (y as number) + by,
      ]);
    }
    // In place, each lies where the original does.
    const still = after(pasteEdit(twice, copied, 0)?.edit, twice);
    assert.deepEqual(
      still.objects["ellipse-3"]?.transform,
      welcome.objects.circle?.transform,
    );
  });

  it("paste onto the top open layer where the layer of the original is locked or gone", () => {
    const copied = copyOf(welcome, ["frame"]);
    const locked = lock(welcome, "layer-1");
    const made = pasteEdit(locked, copied);
    assert.equal(after(made?.edit, locked).layers[1]?.objects.at(-1), "rect-1");
    const gone = pasteEdit(welcome, [{ ...copied[0], layer: "nope" } as never]);
    assert.equal(after(gone?.edit).layers[1]?.objects.at(-1), "rect-1");
    const closed = lock(locked, "engrave");
    assert.equal(pasteEdit(closed, copied), null);
  });

  it("copy a whole group as a group of its own, and some of one or a gone one loose", () => {
    const grouped = applyAll(welcome, [
      { type: "add-group", group: { id: "pair", name: "Pair 1" } },
      { type: "update-object", id: "frame", patch: { group: "pair" } },
      { type: "update-object", id: "circle", patch: { group: "pair" } },
    ]).document;
    const whole = duplicateEdit(grouped, ["frame", "circle"]);
    const doubled = after(whole?.edit, grouped);
    const [one, two] = (whole?.ids ?? []).map((id) => doubled.objects[id]);
    assert.equal(one?.group, "group-1");
    assert.equal(two?.group, "group-1");
    assert.equal(doubled.groups?.["group-1"]?.name, "Pair 2");
    assert.equal(doubled.objects.frame?.group, "pair");
    // One of the pair alone comes loose.
    const some = duplicateEdit(grouped, ["frame"]);
    const loose = after(some?.edit, grouped).objects[some?.ids[0] as string];
    assert.equal(loose?.group, undefined);
    // A group that is gone by the time of the paste leaves the copies loose.
    const copied = copyOf(grouped, ["frame", "circle"]);
    const ungrouped = applyAll(grouped, [
      { type: "update-object", id: "frame", patch: { group: null } },
      { type: "update-object", id: "circle", patch: { group: null } },
      { type: "remove-group", id: "pair" },
    ]).document;
    const pasted = pasteEdit(ungrouped, copied);
    const back = after(pasted?.edit, ungrouped);
    assert.deepEqual(
      pasted?.ids.map((id) => back.objects[id]?.group),
      [undefined, undefined],
    );
  });
});

describe("the order of the objects", () => {
  const order = ["a", "b", "c", "d"];

  it("brings the chosen to the front or the back, keeping their order", () => {
    assert.deepEqual(arranged(order, new Set(["a", "c"]), "front"), [
      "b",
      "d",
      "a",
      "c",
    ]);
    assert.deepEqual(arranged(order, new Set(["b", "d"]), "back"), [
      "b",
      "d",
      "a",
      "c",
    ]);
  });

  it("moves the chosen one step, each past the next one that isn't chosen", () => {
    assert.deepEqual(arranged(order, new Set(["a"]), "forward"), [
      "b",
      "a",
      "c",
      "d",
    ]);
    assert.deepEqual(arranged(order, new Set(["c", "d"]), "forward"), order);
    assert.deepEqual(arranged(order, new Set(["b", "c"]), "forward"), [
      "a",
      "d",
      "b",
      "c",
    ]);
    assert.deepEqual(arranged(order, new Set(["d"]), "backward"), [
      "a",
      "b",
      "d",
      "c",
    ]);
    assert.deepEqual(arranged(order, new Set(["a"]), "backward"), order);
  });

  it("is one step within each layer, which undo takes back, or none when nothing moves", () => {
    const back = arrangeEdit(welcome, ["circle"], "back");
    assert.equal(back?.label, "Send Circle to the back");
    const document = after(back);
    assert.equal(document.layers[1]?.objects[0], "circle");
    const { inverses } = applyAll(welcome, back?.operations ?? []);
    assert.deepEqual(applyAll(document, inverses).document, welcome);
    assert.equal(
      arrangeEdit(welcome, ["frame", "circle"], "forward")?.label,
      "Bring 2 objects forward",
    );
    assert.equal(arrangeEdit(welcome, ["frame"], "front"), null);
    assert.equal(arrangeEdit(welcome, [], "front"), null);
  });
});

describe("select all", () => {
  it("selects what a click could: on the layers that are visible and not locked", () => {
    assert.deepEqual(selectAll(welcome), ["frame", "star", "circle", "title"]);
    assert.deepEqual(selectAll(lock(welcome, "engrave")), ["frame"]);
  });

  it("selects the same colors or the same process as the first of the selection", () => {
    // The star, the circle and the text are engraved; only the frame is cut.
    assert.deepEqual(selectSame(welcome, ["star"], "process"), [
      "star",
      "circle",
      "title",
    ]);
    assert.deepEqual(selectSame(welcome, ["frame", "star"], "process"), [
      "frame",
    ]);
    // Each has colours of its own, until the circle takes those of the star.
    assert.deepEqual(selectSame(welcome, ["star"], "color"), ["star"]);
    const alike = applyAll(welcome, [
      {
        type: "update-object",
        id: "circle",
        patch: { style: welcome.objects.star?.style },
      },
    ] as never).document;
    assert.deepEqual(selectSame(alike, ["circle"], "color"), [
      "star",
      "circle",
    ]);
    // Only what a click could select, and nothing without a selection.
    assert.deepEqual(
      selectSame(lock(welcome, "engrave"), ["star"], "process"),
      [],
    );
    assert.deepEqual(selectSame(welcome, ["gone"], "color"), ["gone"]);
  });
});
