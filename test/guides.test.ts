import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { smartSnap } from "../src/renderer/tools/guides.ts";
import { moveEdit } from "../src/renderer/tools/select.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const artboard = { width: 300, height: 200 };

describe("smart guides", () => {
  it("snap an edge to the nearest edge of another within reach, and show the line", () => {
    const other = { x: 100, y: 20, width: 40, height: 30 };
    // The left edge 1.5 mm right of the other's: it moves back onto it.
    const lined = smartSnap(
      { x: 101.5, y: 80, width: 20, height: 10 },
      [other],
      artboard,
      2,
    );
    assert.equal(lined.dx, -1.5);
    assert.equal(lined.dy, 0);
    // Its right edge, at 120, now meets the other's middle as well.
    assert.deepEqual(lined.guides, [
      { axis: "x", at: 100, from: 20, to: 90 },
      { axis: "x", at: 120, from: 20, to: 90 },
    ]);
  });

  it("take the nearest of several, and nothing out of reach", () => {
    const others = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 50, y: 50, width: 10, height: 10 },
    ];
    // The middle of the box, at 54.6, comes onto the middle of the second, 55.
    const near = smartSnap(
      { x: 49.6 + 0.5, y: 120, width: 9, height: 9 },
      others,
      artboard,
      1,
    );
    assert.equal(Math.round(near.dx * 1000) / 1000, -0.1);
    const far = smartSnap(
      { x: 200, y: 120, width: 9, height: 9 },
      others,
      artboard,
      1,
    );
    assert.deepEqual(far, { dx: 0, dy: 0, guides: [] });
  });

  it("line up with the artboard on both axes, one guide for each shared line", () => {
    // A box of 20 × 20 whose middle is near the middle of the artboard.
    const lined = smartSnap(
      { x: 139, y: 91, width: 20, height: 20 },
      [{ x: 0, y: 150, width: 10, height: 10 }],
      artboard,
      2,
    );
    assert.equal(lined.dx, 1);
    assert.equal(lined.dy, -1);
    assert.deepEqual(
      lined.guides.map((guide) => [guide.axis, guide.at]),
      [
        ["x", 150],
        ["y", 100],
      ],
    );
    // Two others on one line make one guide over all three.
    const shared = smartSnap(
      { x: 10.5, y: 100, width: 5, height: 5 },
      [
        { x: 10, y: 0, width: 5, height: 5 },
        { x: 10, y: 180, width: 5, height: 5 },
      ],
      artboard,
      1,
    );
    assert.deepEqual(shared.guides, [
      { axis: "x", at: 10, from: 0, to: 185 },
      { axis: "x", at: 12.5, from: 0, to: 185 },
      { axis: "x", at: 15, from: 0, to: 185 },
      // Its top edge lies on the middle of the artboard already.
      { axis: "y", at: 100, from: 0, to: 300 },
    ]);
  });

  it("line up a single point, as a corner of a new shape, with the edges of others", () => {
    const lined = smartSnap(
      { x: 141, y: 70, width: 0, height: 0 },
      [{ x: 100, y: 20, width: 40, height: 30 }],
      artboard,
      2,
    );
    assert.equal(lined.dx, -1);
    assert.equal(lined.dy, 0);
    assert.deepEqual(lined.guides, [{ axis: "x", at: 140, from: 20, to: 70 }]);
  });

  it("move exactly where the guides say, not to the tenth", () => {
    const document = welcomeDocument();
    const before = (document.objects.frame as DrawObject).transform;
    const exact = moveEdit(document, ["frame"], 0.1234, 0, true);
    const after = applyAll(document, exact?.operations ?? []).document.objects
      .frame as DrawObject;
    assert.equal(
      after.transform[4],
      Math.round((before[4] + 0.1234) * 1e4) / 1e4,
    );
    const rounded = moveEdit(document, ["frame"], 0.1234, 0);
    const tenth = applyAll(document, rounded?.operations ?? []).document.objects
      .frame as DrawObject;
    assert.equal(tenth.transform[4], Math.round((before[4] + 0.1) * 10) / 10);
  });
});
