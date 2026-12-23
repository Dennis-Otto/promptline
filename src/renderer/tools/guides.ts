/**
 * Smart guides: while the selection moves, its edges and its middle snap to those of
 * the other objects and of the plate that it lies on where they come within reach, and a
 * line shows what they line up with. And the guides of the rulers, which a drag out of a ruler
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
 * The marks of the boxes that a moved box lines up with, on one axis, sorted: their
 * places, and for each the box and the order in which the boxes and their marks come,
 * which decides between two marks as near.
 */
interface AxisMarks {
  readonly at: Float64Array;
  readonly box: Int32Array;
  readonly order: Int32Array;
}

/** The marks of the boxes on both axes, and the boxes, the plate last. */
interface Marks {
  readonly targets: readonly Box[];
  readonly x: AxisMarks;
  readonly y: AxisMarks;
}

function axisMarks(targets: readonly Box[], axis: "x" | "y"): AxisMarks {
  const at = targets.flatMap((target) => marks(target, axis));
  const sorted = [...at.keys()].sort(
    (one, other) => (at[one] as number) - (at[other] as number) || one - other,
  );
  return {
    at: Float64Array.from(sorted, (index) => at[index] as number),
    box: Int32Array.from(sorted, (index) => Math.floor(index / 3)),
    order: Int32Array.from(sorted),
  };
}

/**
 * The marks of the others with the plate, by the list of the others, which a drag keeps
 * while it lasts: each frame of it finds the nearest among thousands at once, until it
 * comes onto another plate.
 */
const marksKept = new WeakMap<readonly Box[], { plate: Box; marks: Marks }>();

function marksOf(others: readonly Box[], plate: Box): Marks {
  const kept = marksKept.get(others);
  if (
    kept &&
    kept.plate.x === plate.x &&
    kept.plate.y === plate.y &&
    kept.plate.width === plate.width &&
    kept.plate.height === plate.height
  ) {
    return kept.marks;
  }
  const targets: Box[] = [...others, plate];
  const marks = {
    targets,
    x: axisMarks(targets, "x"),
    y: axisMarks(targets, "y"),
  };
  marksKept.set(others, { plate, marks });
  return marks;
}

/** The first index of the sorted marks at or after a place. */
function firstFrom(at: Float64Array, place: number): number {
  let low = 0;
  let high = at.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((at[middle] as number) < place) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/**
 * The nearest mark to a place, as the offset to it, and the order of the first of the
 * marks at that offset; null for none.
 */
function nearestMark(
  axis: AxisMarks,
  place: number,
): { offset: number; order: number } | null {
  const after = firstFrom(axis.at, place);
  let found: { offset: number; order: number } | null = null;
  // The last mark before the place, the first of its kind: those at one place come
  // by their order.
  if (after > 0) {
    const value = axis.at[after - 1] as number;
    const first = firstFrom(axis.at, value);
    found = { offset: value - place, order: axis.order[first] as number };
  }
  if (after < axis.at.length) {
    const offset = (axis.at[after] as number) - place;
    const order = axis.order[after] as number;
    if (
      found === null ||
      Math.abs(offset) < Math.abs(found.offset) ||
      (Math.abs(offset) === Math.abs(found.offset) && order < found.order)
    ) {
      found = { offset, order };
    }
  }
  return found;
}

/**
 * How far the moved box goes on to line up with the others and the plate that it lies on,
 * on each axis, and the guides that show with what; 0 and none on an axis with nothing
 * within the tolerance, in mm.
 */
export function smartSnap(
  moved: Box,
  others: readonly Box[],
  plate: Box,
  tolerance: number,
): { dx: number; dy: number; guides: Guide[] } {
  const found = marksOf(others, plate);
  const guides: Guide[] = [];
  const shift = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    // The nearest of every mark of the box to every mark of the others: the first
    // mark of the box that comes nearest, and of the others the first in their order.
    let best: number | null = null;
    for (const mine of marks(moved, axis)) {
      const nearest = nearestMark(found[axis], mine);
      if (
        nearest &&
        Math.abs(nearest.offset) <= tolerance &&
        (best === null || Math.abs(nearest.offset) < Math.abs(best))
      ) {
        best = nearest.offset;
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
    const sorted = found[axis];
    for (const mine of marks(placed, axis)) {
      // A point has one line, not three.
      if (
        guides.some(
          (guide) => guide.axis === axis && Math.abs(guide.at - mine) < 1e-6,
        )
      ) {
        continue;
      }
      const sharing = new Set<number>();
      for (
        let at = firstFrom(sorted.at, mine - 1e-6);
        at < sorted.at.length && (sorted.at[at] as number) <= mine + 1e-6;
        at += 1
      ) {
        if (Math.abs((sorted.at[at] as number) - mine) < 1e-6) {
          sharing.add(sorted.box[at] as number);
        }
      }
      if (sharing.size === 0) {
        continue;
      }
      const spans = [
        placed,
        ...[...sharing].map((index) => found.targets[index] as Box),
      ].map((box) => marks(box, across));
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

/**
 * The nearest ends of the others before the box and after it along an axis, of those
 * beside it across; none beyond the edges of the plate that the box lies on, where the
 * next plate begins.
 */
function neighbours(
  moved: Box,
  others: readonly Box[],
  plate: Box,
  axis: "x" | "y",
): { before: number | null; after: number | null } {
  const across = axis === "x" ? "y" : "x";
  const [start, end] = span(moved, axis);
  const [low, high] = span(moved, across);
  const [first, last] = span(plate, axis);
  let before: number | null = null;
  let after: number | null = null;
  // Read without a list for each of thousands, in each frame of a drag.
  for (const other of others) {
    const otherLow = axis === "x" ? other.y : other.x;
    const otherHigh = otherLow + (axis === "x" ? other.height : other.width);
    if (Math.min(high, otherHigh) - Math.max(low, otherLow) <= 0) {
      continue;
    }
    const otherStart = axis === "x" ? other.x : other.y;
    const otherEnd = otherStart + (axis === "x" ? other.width : other.height);
    if (otherEnd <= start + 1e-9 && (before === null || otherEnd > before)) {
      before = otherEnd;
    }
    if (otherStart >= end - 1e-9 && (after === null || otherStart < after)) {
      after = otherStart;
    }
  }
  return {
    before:
      before !== null && before <= first && first <= start ? null : before,
    after: after !== null && after >= last && last >= end ? null : after,
  };
}

/**
 * The distances of the moved box to the nearest object beside it on each side, or to
 * the edge of the plate that it lies on where none is, as lines through its middle with
 * their lengths in mm; none where it touches.
 */
export function spacings(
  moved: Box,
  others: readonly Box[],
  plate: Box,
): Spacing[] {
  const found: Spacing[] = [];
  for (const axis of ["x", "y"] as const) {
    const across = axis === "x" ? "y" : "x";
    const [start, end] = span(moved, axis);
    const [low, high] = span(moved, across);
    const { before, after } = neighbours(moved, others, plate, axis);
    const [first, last] = span(plate, axis);
    const ends: [number, number][] = [
      [before ?? Math.min(first, start), start],
      [end, after ?? Math.max(last, end)],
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
 * it as from the one after it on its plate, where it is within the tolerance of that; 0
 * elsewhere.
 */
export function evenSnap(
  moved: Box,
  others: readonly Box[],
  plate: Box,
  tolerance: number,
): { dx: number; dy: number } {
  const shift = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    const { before, after } = neighbours(moved, others, plate, axis);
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
