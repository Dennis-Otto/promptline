/**
 * Nesting: the parts of the selection packed onto the artboard, as the material of the
 * laser, close to each other with a gap between them, from the top left corner, so that
 * as little material as possible is left between them. A group moves as one, so that
 * the panels of a box stay together, unless it is all there is, whose parts are nested
 * then, as the panels of a box onto the material; the parts keep their turn. It packs the boxes of
 * the parts by the skyline, the tallest first: each lands as high and then as far left
 * as it fits. A plain function, so that the window and the chat pack the same.
 */
import type { Box, BoxOf } from "./align.ts";
import type { Document, DrawObject, Id } from "./model.ts";
import type { Operation } from "./operations.ts";

/** The space between the parts, in mm, unless asked otherwise. */
export const NEST_GAP = 2;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

interface Unit {
  readonly ids: Id[];
  readonly box: Box;
}

/** The skyline: the top of what lies packed, as segments from left to right. */
interface Segment {
  x: number;
  y: number;
  width: number;
}

/** Where on the skyline a part of a width lands: as high, then as far left as it can. */
function landing(
  skyline: readonly Segment[],
  width: number,
  limit: number,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  for (let start = 0; start < skyline.length; start += 1) {
    const x = (skyline[start] as Segment).x;
    if (x + width > limit + 1e-9) {
      break;
    }
    // The part rests on the highest segment under it.
    let y = 0;
    let reach = 0;
    for (let at = start; at < skyline.length && reach < width - 1e-9; at += 1) {
      const segment = skyline[at] as Segment;
      y = Math.max(y, segment.y);
      reach = segment.x + segment.width - x;
    }
    if (best === null || y < best.y - 1e-9) {
      best = { x, y };
    }
  }
  return best;
}

/** The skyline after a part of a width and a height lands at x, y. */
function raised(
  skyline: readonly Segment[],
  x: number,
  width: number,
  top: number,
): Segment[] {
  const right = x + width;
  const next: Segment[] = [];
  for (const segment of skyline) {
    const end = segment.x + segment.width;
    // What lies left and right of the part stays.
    if (segment.x < x) {
      next.push({ ...segment, width: Math.min(end, x) - segment.x });
    }
    if (end > right) {
      const from = Math.max(segment.x, right);
      next.push({ x: from, y: segment.y, width: end - from });
    }
  }
  next.push({ x, y: top, width });
  next.sort((one, two) => one.x - two.x);
  // Neighbours of the same height make one.
  return next.reduce<Segment[]>((merged, segment) => {
    const last = merged.at(-1);
    if (last && Math.abs(last.y - segment.y) < 1e-9) {
      last.width += segment.width;
    } else {
      merged.push({ ...segment });
    }
    return merged;
  }, []);
}

/**
 * The step that nests the objects on the artboard with a gap between them, and how
 * many parts didn't fit, which stay where they are; null without parts.
 */
export function nestEdit(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  gap: number = NEST_GAP,
): { label: string; operations: Operation[]; left: number } | null {
  const groups = new Map<Id, Id[]>();
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      const key = object.group ?? id;
      groups.set(key, [...(groups.get(key) ?? []), id]);
    }
  }
  // A single group nests its parts, as the panels of a box onto the material.
  const only = [...groups.values()];
  const split =
    only.length === 1 && (only[0] as Id[]).length > 1
      ? (only[0] as Id[]).map((id) => [id])
      : only;
  const units: Unit[] = split.flatMap((members) => {
    const boxes = members.flatMap((id) => {
      const box = boxOf(document.objects[id] as DrawObject);
      return box ? [box] : [];
    });
    if (boxes.length === 0) {
      return [];
    }
    const x = Math.min(...boxes.map((box) => box.x));
    const y = Math.min(...boxes.map((box) => box.y));
    return [
      {
        ids: members,
        box: {
          x,
          y,
          width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
          height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
        },
      },
    ];
  });
  if (units.length === 0) {
    return null;
  }
  // The tallest first, then the widest, as the skyline packs them best.
  const sorted = [...units].sort(
    (one, two) =>
      two.box.height - one.box.height || two.box.width - one.box.width,
  );
  // Each part takes its gap to the right and below, as the artboard does at its edge.
  const { width, height } = document.artboard;
  let skyline: Segment[] = [{ x: 0, y: 0, width: width + gap }];
  const operations: Operation[] = [];
  let left = 0;
  for (const unit of sorted) {
    const w = unit.box.width + gap;
    const h = unit.box.height + gap;
    const spot = landing(skyline, w, width + gap);
    if (!spot || spot.y + h > height + gap + 1e-9) {
      left += 1;
      continue;
    }
    skyline = raised(skyline, spot.x, w, spot.y + h);
    const dx = spot.x - unit.box.x;
    const dy = spot.y - unit.box.y;
    for (const id of unit.ids) {
      const [a, b, c, d, e, f] = (document.objects[id] as DrawObject).transform;
      operations.push({
        type: "update-object",
        id,
        patch: { transform: [a, b, c, d, tidy(e + dx), tidy(f + dy)] },
      });
    }
  }
  return {
    label: `Nest ${units.length} part(s)`,
    operations,
    left,
  };
}
