import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addAnchor,
  closesAt,
  constrained,
  type Draft,
  MIN_HANDLE,
  pathData,
  pathEdit,
  pullHandles,
  removeLast,
} from "../src/renderer/tools/pen.ts";
import {
  createDocument,
  type Document,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const corners = (...points: [number, number][]): Draft =>
  points.reduce<Draft | null>(
    (draft, at) => addAnchor(draft, at),
    null,
  ) as Draft;

describe("the pen", () => {
  it("sets corners, and draws lines between them", () => {
    const draft = corners([10, 20], [40, 20], [40, 50]);
    assert.equal(pathData(draft), "M 10 20 L 40 20 L 40 50");
    assert.equal(draft.closed, false);
  });

  it("pulls the handles of a smooth point, mirrored, and draws curves to and from it", () => {
    let draft = corners([0, 0], [30, 0]);
    draft = pullHandles(draft, [40, 10]);
    assert.deepEqual(draft.anchors[1], {
      at: [30, 0],
      out: [40, 10],
      in: [20, -10],
    });
    draft = addAnchor(draft, [60, 0]);
    assert.equal(pathData(draft), "M 0 0 C 0 0 20 -10 30 0 C 40 10 60 0 60 0");
    // A drag too short to count leaves a corner.
    const still = pullHandles(corners([0, 0], [30, 0]), [
      30 + MIN_HANDLE / 2,
      0,
    ]);
    assert.deepEqual(still.anchors[1], { at: [30, 0] });
  });

  it("closes on its first point, with a curve back where a handle asks for one", () => {
    const draft = corners([0, 0], [20, 0], [20, 20]);
    assert.ok(closesAt(draft, [0.3, -0.2], 0.5));
    assert.ok(!closesAt(draft, [2, 0], 0.5));
    assert.ok(!closesAt(corners([0, 0]), [0, 0], 0.5));
    assert.equal(
      pathData({ ...draft, closed: true }),
      "M 0 0 L 20 0 L 20 20 Z",
    );
    const round = {
      ...pullHandles(corners([0, 0], [20, 20]), [30, 20]),
      closed: true,
    };
    assert.equal(pathData(round), "M 0 0 C 0 0 10 20 20 20 C 30 20 0 0 0 0 Z");
  });

  it("takes back its last point, and is gone without one", () => {
    const draft = corners([0, 0], [10, 0]);
    assert.deepEqual(removeLast(draft), corners([0, 0]));
    assert.equal(removeLast(corners([0, 0])), null);
  });

  it("keeps a point on a line of 0, 45 or 90 degrees with Shift", () => {
    assert.deepEqual(constrained([0, 0], [10, 1]), [10.05, 0]);
    assert.deepEqual(constrained([0, 0], [10, 9]), [9.513, 9.513]);
    assert.deepEqual(constrained([5, 5], [6, -20]), [5, -20.02]);
    assert.deepEqual(constrained([0, 0], [-10, 0]), [-10, 0]);
  });

  it("adds the path to the top open layer, its origin at the corner of its points", () => {
    const welcome = welcomeDocument();
    const draft = pullHandles(corners([10, 20], [40, 30]), [50, 30]);
    const edit = pathEdit(welcome, draft);
    assert.equal(edit?.label, "Draw a path");
    const after: Document = applyAll(welcome, edit?.operations ?? []).document;
    const path = after.objects["path-1"] as Path;
    // The handle in, at (30, 30), and the start, at (10, 20), make the corner (10, 20).
    assert.deepEqual(path.transform, [1, 0, 0, 1, 10, 20]);
    assert.equal(path.d, "M 0 0 C 0 0 20 10 30 10");
    assert.equal(after.layers.at(-1)?.objects.at(-1), "path-1");
  });

  it("adds nothing of a single point, or when every layer is locked", () => {
    assert.equal(pathEdit(createDocument(), corners([0, 0])), null);
    const locked = applyAll(createDocument(), [
      { type: "update-layer", id: "layer-1", patch: { locked: true } },
    ]).document;
    assert.equal(pathEdit(locked, corners([0, 0], [1, 1])), null);
  });
});
