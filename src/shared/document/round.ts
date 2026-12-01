/**
 * Round corners: each sharp corner of a path where two straight segments meet becomes
 * an arc of a radius, as a cubic curve, so that a laser cuts a smooth outline and a
 * part has no sharp tip. A radius larger than the segments allow shrinks to fit half
 * of the shorter one. Corners that a curve touches stay as they are, and so do the
 * ends of an open part. Plain functions on the points of a path, for the window and
 * the chat alike.
 */
import type { Anchor, Draft, Point } from "./path-data.ts";

/** Whether a corner between the segment before a point and the one after it is straight on both sides. */
function sharp(previous: Anchor, anchor: Anchor, next: Anchor): boolean {
  return !(previous.out || anchor.in || anchor.out || next.in);
}

/** The corner at a point as two points with the handles of a round arc between them, or null where it stays. */
function rounded(
  previous: Point,
  at: Point,
  next: Point,
  radius: number,
): [Anchor, Anchor] | null {
  const toPrevious = [previous[0] - at[0], previous[1] - at[1]] as const;
  const toNext = [next[0] - at[0], next[1] - at[1]] as const;
  const before = Math.hypot(...toPrevious);
  const after = Math.hypot(...toNext);
  if (before === 0 || after === 0) {
    return null;
  }
  const u = [toPrevious[0] / before, toPrevious[1] / before] as const;
  const v = [toNext[0] / after, toNext[1] / after] as const;
  // The angle between the two segments at the corner: π where they go straight on.
  const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
  if (angle < 1e-6 || Math.PI - angle < 1e-6) {
    return null;
  }
  // How far the arc starts from the corner, at most half of the shorter segment.
  const along = Math.min(radius / Math.tan(angle / 2), before / 2, after / 2);
  const fitted = along * Math.tan(angle / 2);
  // A cubic curve of an arc that turns by π − angle.
  const handle = (4 / 3) * Math.tan((Math.PI - angle) / 4) * fitted;
  const start: Point = [at[0] + u[0] * along, at[1] + u[1] * along];
  const end: Point = [at[0] + v[0] * along, at[1] + v[1] * along];
  return [
    { at: start, out: [start[0] - u[0] * handle, start[1] - u[1] * handle] },
    { at: end, in: [end[0] - v[0] * handle, end[1] - v[1] * handle] },
  ];
}

/** The parts with their sharp corners rounded by a radius in mm; how many corners that rounded. */
export function roundCorners(
  parts: readonly Draft[],
  radius: number,
): { parts: Draft[]; rounded: number } {
  let count = 0;
  const result = parts.map((part) => {
    const anchors = part.anchors;
    const anchorsOut: Anchor[] = [];
    anchors.forEach((anchor, index) => {
      const previous = part.closed
        ? anchors[(index - 1 + anchors.length) % anchors.length]
        : anchors[index - 1];
      const next = part.closed
        ? anchors[(index + 1) % anchors.length]
        : anchors[index + 1];
      const arc =
        previous &&
        next &&
        anchors.length > 2 &&
        sharp(previous, anchor, next) &&
        rounded(previous.at, anchor.at, next.at, radius);
      if (arc) {
        anchorsOut.push(...arc);
        count += 1;
      } else {
        anchorsOut.push(anchor);
      }
    });
    return { anchors: anchorsOut, closed: part.closed };
  });
  return { parts: result, rounded: count };
}
