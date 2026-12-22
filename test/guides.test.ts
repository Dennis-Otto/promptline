import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { type Guide, smartSnap } from "../src/renderer/tools/guides.ts";
import { moveEdit } from "../src/renderer/tools/select.ts";
import type { Box } from "../src/renderer/tools/shapes.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { cpuClock } from "./cpu-time.ts";

const artboard = { width: 300, height: 200 };

/** The left, middle and right of a box across an axis, as the guides take them. */
function marks(box: Box, axis: "x" | "y"): number[] {
  const start = axis === "x" ? box.x : box.y;
  const size = axis === "x" ? box.width : box.height;
  return [start, start + size / 2, start + size];
}

/** Smart guides as they looked through every mark of every other box for each frame. */
function lookedThrough(
  moved: Box,
  others: readonly Box[],
  artboard: { readonly width: number; readonly height: number },
  tolerance: number,
): { dx: number; dy: number; guides: Guide[] } {
  const targets: Box[] = [
    ...others,
    { x: 0, y: 0, width: artboard.width, height: artboard.height },
  ];
  const guides: Guide[] = [];
  const shift = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    // The nearest of every mark of the box to every mark of the others.
    let best: number | null = null;
    for (const mine of marks(moved, axis)) {
      for (const target of targets) {
        for (const theirs of marks(target, axis)) {
          const offset = theirs - mine;
          if (
            Math.abs(offset) <= tolerance &&
            (best === null || Math.abs(offset) < Math.abs(best))
          ) {
            best = offset;
          }
        }
      }
    }
    if (best === null) {
      continue;
    }
    shift[axis] = best;
    // A guide for each line that the box, moved on, now shares with others.
    const placed: Box =
      axis === "x"
        ? { ...moved, x: moved.x + best }
        : { ...moved, y: moved.y + best };
    const across = axis === "x" ? "y" : "x";
    for (const mine of marks(placed, axis)) {
      // A point has one line, not three.
      if (
        guides.some(
          (guide) => guide.axis === axis && Math.abs(guide.at - mine) < 1e-6,
        )
      ) {
        continue;
      }
      const sharing = targets.filter((target) =>
        marks(target, axis).some((theirs) => Math.abs(theirs - mine) < 1e-6),
      );
      if (sharing.length === 0) {
        continue;
      }
      const spans = [placed, ...sharing].map((box) => marks(box, across));
      guides.push({
        axis,
        at: mine,
        from: Math.min(...spans.map((span) => span[0] as number)),
        to: Math.max(...spans.map((span) => span[2] as number)),
      });
    }
  }
  return { dx: shift.x, dy: shift.y, guides };
}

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

  it("line up as looking through every mark of every box did, ties and all", () => {
    // Places on a coarse grid, so that marks meet and lie as far on both sides.
    const place = fc.integer({ min: -10, max: 60 }).map((at) => at / 2);
    const size = fc.integer({ min: 0, max: 12 }).map((at) => at / 2);
    const box = fc.record({ x: place, y: place, width: size, height: size });
    fc.assert(
      fc.property(
        box,
        fc.array(box, { maxLength: 30 }),
        fc.integer({ min: 0, max: 6 }).map((at) => at / 2),
        (moved, others, tolerance) => {
          const board = { width: 25, height: 20 };
          const guides = (found: { guides: Guide[] }) =>
            found.guides.map((guide) => ({ ...guide }));
          const now = smartSnap(moved, others, board, tolerance);
          const before = lookedThrough(moved, others, board, tolerance);
          assert.equal(now.dx, before.dx);
          assert.equal(now.dy, before.dy);
          assert.deepEqual(guides(now), guides(before));
          // The marks of the same others serve the next frame, and another artboard's anew.
          assert.deepEqual(
            smartSnap(moved, others, { ...board }, tolerance),
            before,
          );
        },
      ),
      { numRuns: 400 },
    );
  });

  it("finds the nearest among thousands in a frame of a drag", () => {
    const others = Array.from({ length: 20_000 }, (_, at) => ({
      x: (at * 37) % 2000,
      y: (at * 53) % 1500,
      width: 3 + (at % 7),
      height: 4 + (at % 5),
    }));
    const board = { width: 2000, height: 1500 };
    smartSnap({ x: 0, y: 0, width: 1, height: 1 }, others, board, 0.5);
    const spent = cpuClock();
    for (let frame = 0; frame < 100; frame += 1) {
      smartSnap(
        { x: 100 + frame, y: 200, width: 30, height: 20 },
        others,
        board,
        0.5,
      );
    }
    const took = spent();
    // Looking through each mark of each took tens of ms a frame.
    assert.ok(took < 500, `100 frames took ${took} ms`);
  });
});
