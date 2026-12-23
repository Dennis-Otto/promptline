/**
 * The open lines of a part to cut that are left open by mistake, such as an outline that
 * doesn't close, told from those that are cut so on purpose: a slit from the edge of the
 * part, as between two tabs of paper to glue, and the dashes of a fold to perforate. Both
 * are straight and lie in the material of their part, and nothing falls out of them.
 * Plain functions over the outlines on the artboard.
 */
import { type Point, zoneTest } from "./bed.ts";
import { type Line, SAME } from "./fabrication.ts";

/** A point by its place, the same for points that lie as one. */
const placeOf = (point: Point) =>
  point.map((value) => Math.round(value / SAME)).join(" ");

/** The lines that go on from each other, end to end, each chain of them once. */
function chainsOf(lines: readonly Line[]): Line[][] {
  const byEnd = new Map<string, Line[]>();
  const endsOf = ({ points }: Line) =>
    [points[0] as Point, points.at(-1) as Point].map(placeOf);
  for (const line of lines) {
    for (const end of endsOf(line)) {
      byEnd.set(end, [...(byEnd.get(end) ?? []), line]);
    }
  }
  const seen = new Set<Line>();
  return lines.flatMap((first) => {
    if (seen.has(first)) {
      return [];
    }
    seen.add(first);
    const chain = [first];
    // The chain grows while it is gone through.
    for (const line of chain) {
      for (const next of endsOf(line).flatMap(
        (end) => byEnd.get(end) as Line[],
      )) {
        if (!seen.has(next)) {
          seen.add(next);
          chain.push(next);
        }
      }
    }
    return [chain];
  });
}

/**
 * Of the open lines of a part, those that are no slits in it: a line that bends, one that
 * lies outside the closed outlines of the part, and lines that go on from each other away
 * from every corner of those, as the sides of a hole that never got joined.
 */
export function leftOpen(
  open: readonly Line[],
  outlines: readonly Line[],
): Line[] {
  if (open.length === 0 || outlines.length === 0) {
    return [...open];
  }
  const inside = zoneTest(outlines.map(({ points }) => points));
  const corners = new Set(
    outlines.flatMap(({ points }) => points.map(placeOf)),
  );
  // A lone point, as a pen left it, is no slit either.
  const slit = ({ points }: Line) => {
    const [start, end, ...more] = points;
    return (
      start !== undefined &&
      end !== undefined &&
      more.length === 0 &&
      inside([(start[0] + end[0]) / 2, (start[1] + end[1]) / 2])
    );
  };
  return chainsOf(open).flatMap((chain) =>
    chain.every(slit) &&
    (chain.length === 1 ||
      chain.some(({ points }) =>
        points.some((point) => corners.has(placeOf(point))),
      ))
      ? []
      : chain,
  );
}
