import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { anchorArea, fewerLines } from "../src/shared/document/fewer-lines.ts";
import type { Anchor, Draft, Point } from "../src/shared/document/path-data.ts";

/** A circle flattened into short lines, as a curve that a design keeps as many points. */
function flatCircle(radius: number, count: number, at: Point = [0, 0]): Draft {
  return {
    closed: true,
    anchors: Array.from({ length: count }, (_, index) => ({
      at: [
        at[0] + radius * Math.cos((2 * Math.PI * index) / count),
        at[1] + radius * Math.sin((2 * Math.PI * index) / count),
      ] as Point,
    })),
  };
}

/** How far a point lies from the nearest line of a closed draft. */
function offDraft(point: Point, draft: Draft): number {
  return Math.min(
    ...draft.anchors.map(({ at: from }, index) => {
      const to = (draft.anchors[(index + 1) % draft.anchors.length] as Anchor)
        .at;
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const t = Math.max(
        0,
        Math.min(
          1,
          ((point[0] - from[0]) * dx + (point[1] - from[1]) * dy) /
            (dx * dx + dy * dy),
        ),
      );
      return Math.hypot(
        point[0] - from[0] - t * dx,
        point[1] - from[1] - t * dy,
      );
    }),
  );
}

describe("a path with fewer straight lines", () => {
  it("draws a circle flattened into many short lines with few, each point within the tolerance", () => {
    const circle = flatCircle(20, 720);
    const fewer = fewerLines(circle, 0.01);
    assert.ok(fewer.anchors.length < 150, String(fewer.anchors.length));
    assert.ok(fewer.anchors.length > 50, String(fewer.anchors.length));
    assert.equal(fewer.closed, true);
    for (const { at } of circle.anchors) {
      assert.ok(offDraft(at, fewer) <= 0.01 + 1e-9);
    }
    // The points that it keeps are points of the circle.
    for (const { at } of fewer.anchors) {
      assert.ok(circle.anchors.some((each) => each.at === at));
    }
    // Its area a little less, as the lines cut across the curve.
    const lost = anchorArea(circle) - anchorArea(fewer);
    assert.ok(lost > 0 && lost < 0.01 * 2 * Math.PI * 20, String(lost));
  });

  it("keeps its curves, the points at their ends and the points of straight lines that bend", () => {
    // A square with a rounded corner, and a straight edge of many points between.
    const draft: Draft = {
      closed: true,
      anchors: [
        { at: [0, 0] },
        { at: [5, 0] },
        { at: [10, 0], out: [12, 0] },
        { at: [14, 4], in: [14, 2] },
        { at: [14, 10] },
        { at: [7, 10.004] },
        { at: [0, 10] },
      ],
    };
    assert.deepEqual(
      fewerLines(draft, 0.01).anchors.map((each) => each.at),
      [
        [0, 0],
        [10, 0],
        [14, 4],
        [14, 10],
        [0, 10],
      ],
    );
    // A tolerance finer than the bend keeps its point.
    assert.equal(fewerLines(draft, 0.001).anchors.length, 6);
    // A curve by the handle of its start alone, and one by the handle of its end alone,
    // keep the points at their ends too.
    const handles: Draft = {
      closed: true,
      anchors: [
        { at: [0, 0] },
        { at: [5, 0] },
        { at: [10, 0], out: [12, 0] },
        { at: [14, 4] },
        { at: [14, 7] },
        { at: [14, 10] },
        { at: [7, 10], in: [9, 12] },
        { at: [0, 10] },
      ],
    };
    assert.deepEqual(
      fewerLines(handles, 0.01).anchors.map((each) => each.at),
      [
        [0, 0],
        [10, 0],
        [14, 4],
        [14, 10],
        [7, 10],
        [0, 10],
      ],
    );
  });

  it("leaves an open path, and one of three points or fewer, as it is", () => {
    const open: Draft = { ...flatCircle(5, 100), closed: false };
    assert.equal(fewerLines(open, 0.01), open);
    const triangle = flatCircle(5, 3);
    assert.equal(fewerLines(triangle, 0.01), triangle);
  });

  it("goes round a path of straight lines alone from its first point and the one farthest from it", () => {
    const square: Draft = {
      closed: true,
      anchors: [
        { at: [0, 0] },
        { at: [5, 0] },
        { at: [10, 0] },
        { at: [10, 10] },
        { at: [0, 10] },
      ],
    };
    assert.deepEqual(
      fewerLines(square, 0.01).anchors.map((each) => each.at),
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    );
  });

  it("has an area, positive one way round and negative the other", () => {
    const square: Draft = {
      closed: true,
      anchors: [
        { at: [0, 0] },
        { at: [10, 0] },
        { at: [10, 10] },
        { at: [0, 10] },
      ],
    };
    assert.equal(anchorArea(square), 100);
    assert.equal(
      anchorArea({ ...square, anchors: [...square.anchors].reverse() }),
      -100,
    );
  });
});
