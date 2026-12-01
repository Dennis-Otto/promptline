/**
 * Smart guides: while the selection moves, its edges and its middle snap to those of
 * the other objects and of the artboard where they come within reach, and a line shows
 * what they line up with. And the guides of the rulers, which a drag out of a ruler
 * places, which moves snap to as well. Plain functions, so that the tests run them
 * without a page.
 */
import type { Document, RulerGuide } from "../../shared/document/model.ts";
import type { Box, Edit } from "./shapes.ts";

/** A line that shows what lines up: across x at `at` from `from` to `to` in y, or the other way. */
export interface Guide {
  /** "x" for a vertical line at x = at, "y" for a horizontal one at y = at. */
  readonly axis: "x" | "y";
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

/** The left, middle and right of a box across an axis. */
function marks(box: Box, axis: "x" | "y"): number[] {
  const start = axis === "x" ? box.x : box.y;
  const size = axis === "x" ? box.width : box.height;
  return [start, start + size / 2, start + size];
}

/**
 * How far the moved box goes on to line up, on each axis, and the guides that show
 * with what; 0 and none on an axis with nothing within the tolerance, in mm.
 */
export function smartSnap(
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

/** A guide of the rulers being dragged: a new one (index null) or one of the document, and where it is, or null over a ruler, where it goes away. */
export interface GuideDrag {
  readonly axis: "x" | "y";
  readonly index: number | null;
  readonly at: number | null;
}

/** The guides of the rulers with one dragged: added, moved or taken away. */
export function draggedGuides(
  guides: readonly RulerGuide[],
  drag: GuideDrag,
): RulerGuide[] {
  const { axis, index, at } = drag;
  if (index === null) {
    return at === null ? [...guides] : [...guides, { axis, at }];
  }
  return at === null
    ? guides.filter((_, each) => each !== index)
    : guides.map((guide, each) => (each === index ? { axis, at } : guide));
}

/** The step that a drag of a guide takes, or null where nothing changes. */
export function guideEdit(document: Document, drag: GuideDrag): Edit | null {
  const before = document.guides ?? [];
  const guides = draggedGuides(before, drag);
  if (JSON.stringify(guides) === JSON.stringify(before)) {
    return null;
  }
  const label =
    drag.index === null
      ? "Add a guide"
      : drag.at === null
        ? "Remove a guide"
        : "Move a guide";
  return { label, operations: [{ type: "set-guides", guides }] };
}

/** The guide of the rulers nearest to a point within a tolerance in mm, by its index, or null. */
export function rulerGuideAt(
  guides: readonly RulerGuide[],
  [x, y]: readonly [number, number],
  tolerance: number,
): number | null {
  let nearest: number | null = null;
  let distance = tolerance;
  guides.forEach((guide, index) => {
    const away = Math.abs((guide.axis === "x" ? x : y) - guide.at);
    if (away <= distance) {
      nearest = index;
      distance = away;
    }
  });
  return nearest;
}

/** The guides of the rulers as lines across a canvas of width × height pixels in the view. */
export function rulerLines(
  guides: readonly RulerGuide[],
  view: { scale: number; offsetX: number; offsetY: number },
  width: number,
  height: number,
): Guide[] {
  return guides.map((guide) =>
    guide.axis === "x"
      ? {
          axis: "x",
          at: guide.at,
          from: -view.offsetY / view.scale,
          to: (height - view.offsetY) / view.scale,
        }
      : {
          axis: "y",
          at: guide.at,
          from: -view.offsetX / view.scale,
          to: (width - view.offsetX) / view.scale,
        },
  );
}

/** The guides of the rulers as boxes without width or height across the artboard, which moves and new shapes snap to. */
export function rulerBoxes(
  guides: readonly RulerGuide[],
  artboard: { readonly width: number; readonly height: number },
): Box[] {
  return guides.map((guide) =>
    guide.axis === "x"
      ? { x: guide.at, y: 0, width: 0, height: artboard.height }
      : { x: 0, y: guide.at, width: artboard.width, height: 0 },
  );
}
