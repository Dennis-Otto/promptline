/**
 * A closed path with fewer straight lines: each run of short lines whose points lie
 * within a tolerance of fewer lines, as a curve flattened into hundreds of them, as those
 * fewer lines, by the way of Douglas and Peucker; its curves and the points at their
 * ends as they are. SolidCraft makes a face of each line of an outline, and a part of
 * 2,400 lines took it 3.2 s to press into the wood, the same part within 0.01 mm of 700
 * lines 0.7 s.
 */
import type { Anchor, Draft, Point } from "./path-data.ts";

/** How far a point lies from the line through two others; from the one point where they are the same. */
function offLine(point: Point, from: Point, to: Point): number {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  return length === 0
    ? Math.hypot(point[0] - from[0], point[1] - from[1])
    : Math.abs((point[0] - from[0]) * dy - (point[1] - from[1]) * dx) / length;
}

/** Marks the points of a run that its fewer lines keep: those farther off than the tolerance, in turn. */
function keepOf(
  run: readonly number[],
  anchors: readonly Anchor[],
  tolerance: number,
  keep: boolean[],
): void {
  const at = (index: number) => (anchors[run[index] as number] as Anchor).at;
  const spans: [number, number][] = [[0, run.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [first, last] = span;
    let far = -1;
    let farthest = first;
    for (let index = first + 1; index < last; index += 1) {
      const off = offLine(at(index), at(first), at(last));
      if (off > far) {
        far = off;
        farthest = index;
      }
    }
    if (far > tolerance) {
      keep[run[farthest] as number] = true;
      spans.push([first, farthest], [farthest, last]);
    }
  }
}

/**
 * A closed draft with fewer straight lines, each point that it leaves out within the
 * tolerance of the line that takes its place, in mm; an open one, or one of three points
 * or fewer, as it is.
 */
export function fewerLines(draft: Draft, tolerance: number): Draft {
  const { anchors } = draft;
  const count = anchors.length;
  if (!draft.closed || count < 4) {
    return draft;
  }
  const anchor = (index: number) => anchors[index % count] as Anchor;
  const straight = (index: number) =>
    !(anchor(index).out || anchor(index + 1).in);
  // A point between two straight lines, without handles, may go; the others stay.
  const fixed = anchors.flatMap((each, index) =>
    each.in || each.out || !straight(index + count - 1) || !straight(index)
      ? [index]
      : [],
  );
  if (fixed.length === 0) {
    // All of it straight lines: from the first point and the one farthest from it.
    const start = anchor(0).at;
    let farthest = 1;
    for (let index = 2; index < count; index += 1) {
      if (
        offLine(anchor(index).at, start, start) >
        offLine(anchor(farthest).at, start, start)
      ) {
        farthest = index;
      }
    }
    fixed.push(0, farthest);
  }
  const staying = new Set(fixed);
  const keep = anchors.map((_, index) => staying.has(index));
  for (const [at, from] of fixed.entries()) {
    const to = fixed[(at + 1) % fixed.length] as number;
    const length = (to - from + count) % count;
    const run = Array.from(
      { length: length + 1 },
      (_, step) => (from + step) % count,
    );
    keepOf(run, anchors, tolerance, keep);
  }
  return { closed: true, anchors: anchors.filter((_, index) => keep[index]) };
}

/** The area inside the points of a draft, by the way of the shoelace, in mm²: positive one way round, negative the other. */
export function anchorArea(draft: Draft): number {
  let twice = 0;
  for (const [index, { at }] of draft.anchors.entries()) {
    const next = (draft.anchors[(index + 1) % draft.anchors.length] as Anchor)
      .at;
    twice += at[0] * next[1] - next[0] * at[1];
  }
  return twice / 2;
}
