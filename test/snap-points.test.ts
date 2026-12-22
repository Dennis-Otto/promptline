import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boundsOf } from "../src/renderer/tools/select.ts";
import { snapPointAt, snapPoints } from "../src/renderer/tools/snap-points.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { outlinesOfData } from "../src/shared/document/region.ts";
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

  it("finds the nearest in reach on the visible layers but the selection", () => {
    const welcome = welcomeDocument();
    const boxOf = (object: DrawObject) =>
      boundsOf(object, (d) => {
        const points = outlinesOfData(d).loops.flat();
        const [xs, ys] = [0, 1].map((axis) =>
          points.map((point) => point[axis] as number),
        ) as [number[], number[]];
        return points.length > 0
          ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
          : null;
      });
    // The corner of the frame, its middle, and the right end of the circle.
    assert.deepEqual(snapPointAt(welcome, [20.4, 19.8], 1, boxOf), [20, 20]);
    assert.deepEqual(snapPointAt(welcome, [150, 100.5], 1, boxOf), [150, 100]);
    assert.deepEqual(snapPointAt(welcome, [251, 100], 1, boxOf), [250, 100]);
    assert.equal(snapPointAt(welcome, [251.1, 100], 1, boxOf), null);
    assert.equal(
      snapPointAt(welcome, [20.4, 19.8], 1, boxOf, new Set(["frame"])),
      null,
    );
    const hidden = applyAll(welcome, [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ]).document;
    assert.equal(snapPointAt(hidden, [251, 100], 1, boxOf), null);
    // The very point that a search through all of them finds.
    const all = Object.values(welcome.objects).flatMap(snapPoints);
    for (let step = 0; step < 400; step += 1) {
      const place = [(step * 37) % 300, (step * 53) % 200] as const;
      const nearest = Math.min(
        ...all.map(([x, y]) => Math.hypot(x - place[0], y - place[1])),
      );
      const found = snapPointAt(welcome, place, 8, boxOf);
      assert.equal(
        found ? Math.hypot(found[0] - place[0], found[1] - place[1]) : null,
        nearest <= 8 ? nearest : null,
      );
    }
  });
});
