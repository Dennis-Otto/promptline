/**
 * Nesting: the parts of the selection packed onto the artboard, as the material of the
 * laser, close to each other with a gap between them, from the top left corner, so that
 * as little material as possible is left between them. A group moves as one, so that
 * the panels of a box stay together, unless it is all there is, whose parts are nested
 * then, as the panels of a box onto the material. The parts keep their turn, unless
 * turning is asked for, which tries each also a quarter turn clockwise and takes the
 * way whose top lands highest; the grain of wood is why it is asked for. It packs the
 * boxes of the parts by the skyline, the largest first: each lands as high and then as
 * far left as it fits. A plain function, so that the window and the chat pack the same.
 */
import type { Box, BoxOf } from "./align.ts";
import type { Document, DrawObject, Id } from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";

/** The space between the parts, in mm, unless asked otherwise. */
export const NEST_GAP = 2;

/** The space between the parts and the edges of the artboard, in mm, unless asked otherwise. */
export const NEST_MARGIN = 3;

/** The most space in mm that a field of the window takes between the parts, or to the edges. */
export const MAX_NEST_SPACE = 100;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/**
 * What of the formulas of an object goes as a step lays it at a place: those of x and y,
 * which would put it back there at the next change of a parameter, such as all copies of
 * a series onto the first; the others stay. Nothing for an object without them.
 */
export function laidFormulas(object: DrawObject): ObjectPatch {
  const { x, y, ...formulas } = object.formulas ?? {};
  return x === undefined && y === undefined ? {} : { formulas };
}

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
 * many parts didn't fit, which stay where they are; null without parts. A single
 * group nests its parts apart, unless `apart` is false.
 */
export function nestEdit(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  gap: number = NEST_GAP,
  turn = false,
  apart = true,
): {
  label: string;
  operations: Operation[];
  left: number;
  turned: number;
} | null {
  const groups = new Map<Id, Id[]>();
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      const key = object.group ?? id;
      const members = groups.get(key);
      if (members) {
        members.push(id);
      } else {
        groups.set(key, [id]);
      }
    }
  }
  // A single group nests its parts, as the panels of a box onto the material.
  const only = [...groups.values()];
  const split =
    apart && only.length === 1 && (only[0] as Id[]).length > 1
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
  // The tallest first, then the widest, as the skyline packs them best; the longest
  // side first where they may turn.
  const tallest = (box: Box) =>
    turn ? Math.max(box.width, box.height) : box.height;
  const sorted = [...units].sort(
    (one, two) =>
      tallest(two.box) - tallest(one.box) || two.box.width - one.box.width,
  );
  // Each part takes its gap to the right and below, as the artboard does at its edge.
  const { width, height } = document.artboard;
  let skyline: Segment[] = [{ x: 0, y: 0, width: width + gap }];
  const operations: Operation[] = [];
  let left = 0;
  let turned = 0;
  for (const unit of sorted) {
    // Each way the part may lie, and where it lands so.
    const ways = (turn ? [false, true] : [false]).flatMap((quarter) => {
      const w = (quarter ? unit.box.height : unit.box.width) + gap;
      const h = (quarter ? unit.box.width : unit.box.height) + gap;
      const spot = landing(skyline, w, width + gap);
      return spot && spot.y + h <= height + gap + 1e-9
        ? [{ quarter, w, h, spot }]
        : [];
    });
    // Turned only where its top lands higher than as it is.
    const best = ways.reduce<(typeof ways)[number] | null>(
      (chosen, way) =>
        !chosen || way.spot.y + way.h < chosen.spot.y + chosen.h - 1e-9
          ? way
          : chosen,
      null,
    );
    if (!best) {
      left += 1;
      continue;
    }
    const { quarter, w, h, spot } = best;
    skyline = raised(skyline, spot.x, w, spot.y + h);
    turned += quarter ? 1 : 0;
    const { x: x0, y: y0, height: tall } = unit.box;
    for (const id of unit.ids) {
      const object = document.objects[id] as DrawObject;
      const [a, b, c, d, e, f] = object.transform;
      // A quarter turn clockwise about the top left corner of the box, whose left edge
      // its height away then, so that the turned box starts where it landed.
      const transform: [number, number, number, number, number, number] =
        quarter
          ? [
              -b,
              a,
              -d,
              c,
              tidy(tall - (f - y0) + spot.x),
              tidy(e - x0 + spot.y),
            ]
          : [a, b, c, d, tidy(e + spot.x - x0), tidy(f + spot.y - y0)];
      operations.push({
        type: "update-object",
        id,
        patch: { transform, ...laidFormulas(object) },
      });
    }
  }
  return {
    label: `Nest ${units.length} part(s)`,
    operations,
    left,
    turned,
  };
}
