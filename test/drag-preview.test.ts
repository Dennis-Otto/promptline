import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changedObjects, draggedTo } from "../src/renderer/tools/preview.ts";
import { moveEdit } from "../src/renderer/tools/select.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";

/** A drawing of a few squares on one layer. */
function squares(count: number): Document {
  const empty = createDocument({ width: 300, height: 200 });
  const layer = empty.layers[0]?.id as string;
  return applyAll(
    empty,
    Array.from(
      { length: count },
      (_, index): Operation => ({
        type: "add-object",
        layer,
        index,
        object: {
          id: `s${index}`,
          kind: "path",
          name: `Square ${index}`,
          transform: [1, 0, 0, 1, 0, 0],
          style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
          process: null,
          d: `M${index * 10} 0 H${index * 10 + 5} V5 H${index * 10} Z`,
        },
      }),
    ),
  ).document;
}

describe("the preview of a drag", () => {
  it("shows a move as the history applies it, the other objects kept as they are", () => {
    const document = squares(4);
    const edit = moveEdit(document, ["s1", "s2"], 3, -2);
    assert.ok(edit);
    const shown = draggedTo(document, edit.operations);
    assert.deepEqual(shown, applyAll(document, edit.operations).document);
    assert.equal(shown.objects.s0, document.objects.s0);
    assert.equal(shown.objects.s3, document.objects.s3);
    assert.notEqual(shown.objects.s1, document.objects.s1);
    assert.equal(shown.layers, document.layers);
    assert.deepEqual([...(changedObjects(document, shown) ?? [])].sort(), [
      "s1",
      "s2",
    ]);
  });

  it("applies any other step as the history does", () => {
    const document = squares(2);
    const layer = document.layers[0]?.id as string;
    const adds: Operation[] = [
      {
        type: "add-object",
        layer,
        index: 2,
        object: { ...(document.objects.s0 as DrawObject), id: "s2" },
      },
    ];
    const added = draggedTo(document, adds);
    assert.deepEqual(added, applyAll(document, adds).document);
    // A step that changes more than objects has no objects to draw alone.
    assert.equal(changedObjects(document, added), null);
    // Nor does one of an object that is gone, which the history refuses.
    const gone: Operation[] = [
      { type: "update-object", id: "s9", patch: { name: "Gone" } },
    ];
    assert.throws(
      () => draggedTo(document, gone),
      () => true,
    );
  });

  it("changes nothing where it is the document itself, or its artboard changes", () => {
    const document = squares(2);
    assert.equal(changedObjects(document, document), null);
    assert.equal(
      changedObjects(document, {
        ...document,
        artboard: { ...document.artboard, width: 1 },
      }),
      null,
    );
    assert.equal(
      changedObjects(document, {
        ...document,
        objects: { ...document.objects },
      })?.size,
      0,
    );
  });
});
