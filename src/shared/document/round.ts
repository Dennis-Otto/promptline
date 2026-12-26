/**
 * Round corners: each sharp corner of a path where two straight segments meet becomes
 * an arc of a radius, as a cubic curve, so that a laser cuts a smooth outline and a
 * part has no sharp tip. A radius larger than the segments allow shrinks to fit half
 * of the shorter one. Corners between curves become round as round-curves.ts lays a
 * circle into them, and the ends of an open part stay. Plain functions on the points of a path, for the window and
 * the chat alike.
 */
import { heldPins } from "./constraints.ts";
import { followedAnew } from "./follow.ts";
import { worldParts, worldStyle } from "./join.ts";
import { type Document, type DrawObject, IDENTITY, type Id } from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  toPathData,
} from "./path-data.ts";
import { type CornerPick, roundCurves } from "./round-curves.ts";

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

/**
 * The step that rounds the sharp corners of the paths named by a radius, on the
 * artboard, each path's transform applied to its points; a polygon or a star becomes a
 * plain path, whose points no constraint holds any more, and what follows a side of it
 * stays on that side. All of its corners, or only those of one side or nearest points.
 * Null where no path among them has a sharp corner to round.
 */
export function roundEdit(
  document: Document,
  ids: readonly Id[],
  radius: number,
  pick: CornerPick = {},
): { label: string; operations: Operation[]; rounded: number } | null {
  let rounded = 0;
  const all = (pick.side ?? "all") === "all" && !pick.near;
  const operations = ids.flatMap((id): Operation[] => {
    const object = document.objects[id] as DrawObject | undefined;
    if (object?.kind !== "path") {
      return [];
    }
    // The corners between lines first, exactly, unless only some are asked for.
    const placed = worldParts(object);
    const lines = all ? roundCorners(placed, radius) : null;
    const curves = roundCurves(lines?.parts ?? placed, radius, pick);
    const count = (lines?.rounded ?? 0) + curves.rounded;
    if (count === 0) {
      return [];
    }
    rounded += count;
    const changed = {
      d: toPathData(curves.parts),
      transform: IDENTITY,
    };
    return [
      {
        type: "update-object",
        id,
        patch: {
          ...changed,
          ...worldStyle(object),
          generator: undefined,
          constraints: undefined,
        },
      },
      ...followedAnew(document, id, changed, radius),
    ];
  });
  return operations.length === 0
    ? null
    : {
        label: `Round ${rounded} corner(s)`,
        operations: heldPins(document, operations),
        rounded,
      };
}
