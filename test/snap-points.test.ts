import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  documentPoints,
  nearestPoint,
  snapPoints,
} from "../src/renderer/tools/snap-points.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const base = {
  id: "x",
  name: "X",
  transform: [1, 0, 0, 1, 10, 20],
  style: { fill: null, stroke: "#000000", strokeWidth: 0 },
  process: null,
} as const;

describe("snapping to the points of the objects", () => {
  it("takes the corners and the middle of a box, on the artboard", () => {
    assert.deepEqual(
      snapPoints({
        ...base,
        kind: "rect",
        width: 4,
        height: 2,
        cornerRadius: 0,
      }),
      [
        [10, 20],
        [14, 20],
        [14, 22],
        [10, 22],
        [12, 21],
      ],
    );
    assert.equal(
      snapPoints({
        ...base,
        kind: "image",
        width: 1,
        height: 1,
        src: "data:image/png;base64,AA==",
      } as DrawObject).length,
      5,
    );
  });

  it("takes the middle and the four ends of an ellipse, the points of a path, and nothing of a text", () => {
    assert.deepEqual(
      snapPoints({ ...base, kind: "ellipse", radiusX: 3, radiusY: 2 }),
      [
        [10, 20],
        [13, 20],
        [7, 20],
        [10, 22],
        [10, 18],
      ],
    );
    assert.deepEqual(
      snapPoints({ ...base, kind: "path", d: "M0 0 L5 0 M1 1" } as DrawObject),
      [
        [10, 20],
        [15, 20],
        [11, 21],
      ],
    );
    assert.deepEqual(
      snapPoints({ ...base, kind: "path", d: "M0 0 K1" } as DrawObject),
      [],
    );
    assert.deepEqual(
      snapPoints({
        ...base,
        kind: "text",
        text: "A",
        fontFamily: "Inter",
        fontSize: 5,
      } as DrawObject),
      [],
    );
  });

  it("gathers those of the visible layers but the selection, and finds the nearest in reach", () => {
    const welcome = welcomeDocument();
    const all = documentPoints(welcome);
    assert.ok(all.length > documentPoints(welcome, ["frame"]).length);
    const hidden = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    assert.equal(documentPoints(hidden).length, 5);
    assert.deepEqual(
      nearestPoint(
        [0.5, 0.4],
        [
          [0, 0],
          [1, 1],
          [0.6, 0.4],
        ],
        1,
      ),
      [0.6, 0.4],
    );
    assert.equal(nearestPoint([5, 5], [[0, 0]], 1), null);
  });
});
