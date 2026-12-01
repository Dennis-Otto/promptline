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

/** A distance from the moved box to the nearest object, or the edge of the artboard, on one side: a guide with its length. */
export interface Spacing extends Guide {
  readonly distance: number;
}

/** The start and end of a box along an axis. */
function span(box: Box, axis: "x" | "y"): readonly [number, number] {
  return axis === "x"
    ? [box.x, box.x + box.width]
    : [box.y, box.y + box.height];
}

/** The nearest ends of the others before the box and after it along an axis, of those beside it across. */
function neighbours(
  moved: Box,
  others: readonly Box[],
  axis: "x" | "y",
): { before: number | null; after: number | null } {
  const across = axis === "x" ? "y" : "x";
  const [start, end] = span(moved, axis);
  const [low, high] = span(moved, across);
  let before: number | null = null;
  let after: number | null = null;
  for (const other of others) {
    const [otherLow, otherHigh] = span(other, across);
    if (Math.min(high, otherHigh) - Math.max(low, otherLow) <= 0) {
      continue;
    }
    const [otherStart, otherEnd] = span(other, axis);
    if (otherEnd <= start + 1e-9 && (before === null || otherEnd > before)) {
      before = otherEnd;
    }
    if (otherStart >= end - 1e-9 && (after === null || otherStart < after)) {
      after = otherStart;
    }
  }
  return { before, after };
}

/**
 * The distances of the moved box to the nearest object beside it on each side, or to
 * the edge of the artboard where none is, as lines through its middle with their
 * lengths in mm; none where it touches.
 */
export function spacings(
  moved: Box,
  others: readonly Box[],
  artboard: { readonly width: number; readonly height: number },
): Spacing[] {
  const found: Spacing[] = [];
  for (const axis of ["x", "y"] as const) {
    const across = axis === "x" ? "y" : "x";
    const [start, end] = span(moved, axis);
    const [low, high] = span(moved, across);
    const { before, after } = neighbours(moved, others, axis);
    const size = axis === "x" ? artboard.width : artboard.height;
    const ends: [number, number][] = [
      [before ?? Math.min(0, start), start],
      [end, after ?? Math.max(size, end)],
    ];
    for (const [from, to] of ends) {
      if (to - from > 1e-6) {
        found.push({
          axis: across,
          at: (low + high) / 2,
          from,
          to,
          distance: to - from,
        });
      }
    }
  }
  return found;
}

/**
 * How far the moved box goes on, on each axis, to lie as far from the object before
 * it as from the one after it, where it is within the tolerance of that; 0 elsewhere.
 */
export function evenSnap(
  moved: Box,
  others: readonly Box[],
  tolerance: number,
): { dx: number; dy: number } {
  const shift = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    const { before, after } = neighbours(moved, others, axis);
    if (before === null || after === null) {
      continue;
    }
    const [start, end] = span(moved, axis);
    const offset = (after - end - (start - before)) / 2;
    if (Math.abs(offset) <= tolerance) {
      shift[axis] = offset;
    }
  }
  return { dx: shift.x, dy: shift.y };
}
