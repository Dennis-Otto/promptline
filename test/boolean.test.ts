import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type BooleanOp,
  booleanEdit,
  type Geometry,
  offsetEdit,
  stacked,
} from "../src/renderer/tools/boolean.ts";
import type { Edit } from "../src/renderer/tools/shapes.ts";
import type { Document, DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const welcome = welcomeDocument();
/** A fake of CanvasKit that writes down what it combines, and leaves nothing where told. */
function fakeGeometry(empty: { combine?: BooleanOp; offset?: number } = {}) {
  const calls: string[] = [];
  const geometry: Geometry = {
    outline: (object: DrawObject) =>
      object.kind === "text" ? null : `M0 0 ${object.id}`,
    combine: (a, b, op) => {
      calls.push(`${op}(${a.split(" ").pop()}, ${b.split(" ").pop()})`);
      return op === empty.combine ? null : `M0 0 ${op}`;
    },
    offset: (d, distance) =>
      distance === empty.offset
        ? null
        : `M1 1 ${d.split(" ").pop()}@${distance}`,
  };
  return { geometry, calls };
}
const after = (edit: Edit | null, document: Document = welcome) => {
  assert.ok(edit);
  return applyAll(document, edit.operations).document;
};

describe("shapes made of shapes", () => {
  it("stack the selection from the bottom up, across the layers", () => {
    assert.deepEqual(stacked(welcome, ["title", "frame", "circle", "star"]), [
      "frame",
      "star",
      "circle",
      "title",
    ]);
  });

  it("unite the selection into one path in the place, style and name of the bottom one", () => {
    const { geometry, calls } = fakeGeometry();
    // The frame on the bottom layer, the star and the circle on the one above; the
    // text has no outline and stays.
    const edit = booleanEdit(
      welcome,
      ["circle", "frame", "star", "title"],
      "union",
      geometry,
    );
    assert.equal(edit?.label, "Unite 3 objects");
    assert.deepEqual(calls, ["union(frame, star)", "union(union, circle)"]);
    const united = after(edit);
    assert.deepEqual(united.layers[0]?.objects, ["path-1"]);
    assert.deepEqual(united.layers[1]?.objects, ["title"]);
    assert.deepEqual(united.objects["path-1"], {
      id: "path-1",
      kind: "path",
      name: "Frame",
      transform: [1, 0, 0, 1, 0, 0],
      style: welcome.objects.frame?.style,
      process: null,
      d: "M0 0 union",
    });
  });

  it("subtract, intersect and exclude with the operation of CanvasKit", () => {
    for (const op of ["subtract", "intersect", "exclude"] as const) {
      const { geometry, calls } = fakeGeometry();
      const edit = booleanEdit(welcome, ["star", "circle"], op, geometry);
      assert.deepEqual(calls, [`${op}(star, circle)`]);
      assert.equal(after(edit).objects["path-1"]?.name, "Star");
    }
  });

  it("change nothing with fewer than two shapes, or where nothing is left", () => {
    const { geometry } = fakeGeometry({ combine: "intersect" });
    assert.equal(booleanEdit(welcome, ["star"], "union", geometry), null);
    assert.equal(
      booleanEdit(welcome, ["star", "title"], "union", geometry),
      null,
    );
    assert.equal(
      booleanEdit(welcome, ["frame", "star", "circle"], "intersect", geometry),
      null,
    );
  });
});

describe("contours at a distance", () => {
  it("add the contour above each shape, without a fill, in the colour of its stroke", () => {
    const { geometry } = fakeGeometry();
    const edit = offsetEdit(
      welcome,
      ["circle", "star", "title"],
      2,
      geometry,
      (name) => `${name} contour`,
    );
    assert.equal(edit?.label, "Offset 2 object(s) by 2 mm");
    const contoured = after(edit);
    assert.deepEqual(contoured.layers[1]?.objects, [
      "star",
      "path-1",
      "circle",
      "path-2",
      "title",
    ]);
    // The star has no stroke: its contour is a hairline in black.
    assert.deepEqual(contoured.objects["path-1"], {
      id: "path-1",
      kind: "path",
      name: "Star contour",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      d: "M1 1 star@2",
    });
    assert.deepEqual(contoured.objects["path-2"]?.style, {
      fill: null,
      stroke: "#000000",
      strokeWidth: 0.5,
    });
  });

  it("go inside with a negative distance, and change nothing where nothing is left", () => {
    const { geometry } = fakeGeometry({ offset: -50 });
    const inside = offsetEdit(welcome, ["frame"], -3, geometry, (name) => name);
    assert.equal(after(inside).objects["path-1"]?.kind, "path");
    assert.equal(
      offsetEdit(welcome, ["frame"], 0, geometry, (n) => n),
      null,
    );
    assert.equal(
      offsetEdit(welcome, ["frame"], -50, geometry, (n) => n),
      null,
    );
    assert.equal(
      offsetEdit(welcome, ["title"], 2, geometry, (n) => n),
      null,
    );
  });
});
