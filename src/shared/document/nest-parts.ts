/**
 * What a nesting moves as one: the parts of the objects that it is given. A group is one
 * part, as a sign with its holes and text is, unless it is all there is or holds the
 * panels of a box: then each of its objects is a part of its own. And what lies on a part
 * goes with it, in a group or not: the text engraved on a tag, the holes drilled into a
 * panel, the print inside the outline of a sticker. A kit from the web is one group of
 * loose outlines, and few users group the name with the board that they drew it on;
 * nested each on its own, the holes would lie beside the panel that they belong to.
 * Plain functions, so that the window, the chat and the tests part the objects alike.
 */
import { zoneTestOf } from "./bed.ts";
import { boxOf } from "./check.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateArtboard,
  platesOf,
  processOf,
} from "./model.ts";
import { NEST_MARGIN } from "./nest.ts";
import type { Point } from "./path-data.ts";
import {
  type Bounds,
  gridOf,
  liesInside,
  type Outlines,
  outlinesOf,
  type SegmentGrid,
} from "./region.ts";

/**
 * The parts that a nesting lays, each the ids that move together: a group as one, the
 * panels of a box each alone, and where all is one group, its members each alone, unless
 * the group is named in `whole`, as the chat names a group to move as one.
 */
export function nestParts(
  document: Document,
  ids: readonly Id[],
  whole: ReadonlySet<Id> = new Set(),
): Id[][] {
  const groups = new Map<Id, Id[]>();
  for (const id of ids) {
    const object = document.objects[id];
    if (object) {
      const key =
        object.group && !document.groups?.[object.group]?.box
          ? object.group
          : id;
      const members = groups.get(key);
      if (members) {
        members.push(id);
      } else {
        groups.set(key, [id]);
      }
    }
  }
  const all = [...groups.values()];
  const [only] = [...groups.keys()];
  return all.length === 1 &&
    (all[0] as Id[]).length > 1 &&
    !whole.has(only as Id)
    ? (all[0] as Id[]).map((id) => [id])
    : all;
}

/**
 * How far inside the outline of a part another outline lies at least to be a hole of it
 * or a drawing on it, in mm. Parts that an agent put onto each other at one corner, for
 * the nesting to spread, touch there, and stay parts of their own.
 */
export const HOLE_CLEARANCE = 0.2;

/** How many places across and down the box of a mark are looked at for how much of it lies on a part. */
const PLACES = 7;

/** The share of a mark that lies on a part it goes with, as a print reaches over the edge that is cut. */
const ON_PART = 0.5;

/** A part as what lies on others or carries them. */
interface Piece {
  readonly ids: readonly Id[];
  readonly box: Bounds;
  /** Whether all of it only helps to draw, as a guide or an area kept free, which nothing makes. */
  readonly helps: boolean;
  /** Whether any of it cuts, or has no process yet, as an imported drawing. */
  readonly cuts: boolean;
  /** Its closed outlines that bound its material: those it cuts, or where it cuts none, all of them. */
  readonly loops: readonly (readonly Point[])[];
  readonly outlines: Outlines;
}

/** The corners of a box, as the outline of a picture. */
const corners = ({ x, y, width, height }: Bounds): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

/** A box of no place, for no boxes at all. */
const corner: Bounds = { x: 0, y: 0, width: 1, height: 1 };

/** The box round boxes, of which there is one at least. */
function around(boxes: readonly Bounds[]): Bounds {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

/** Whether one box lies within another. */
const within = (one: Bounds, two: Bounds) =>
  one.x >= two.x &&
  one.y >= two.y &&
  one.x + one.width <= two.x + two.width &&
  one.y + one.height <= two.y + two.height;

/** The most cells of the table of boxesAt that one box takes; a larger one is looked at for every point. */
const WIDE_CELLS = 64;

/**
 * Which of the boxes a point lies in, by their places in the list, in its order: from a
 * table of the boxes by where they lie, as a drawing of thousands of parts asks for each
 * of them which others lie there.
 */
function boxesAt(boxes: readonly Bounds[]): (point: Point) => number[] {
  const all = boxes.length > 0 ? around(boxes) : corner;
  const side = Math.max(1, Math.ceil(Math.sqrt(boxes.length)));
  const column = (x: number) =>
    Math.min(side - 1, Math.floor(((x - all.x) / all.width) * side));
  const row = (y: number) =>
    Math.min(side - 1, Math.floor(((y - all.y) / all.height) * side));
  const cells = new Map<number, number[]>();
  const wide: number[] = [];
  boxes.forEach((box, at) => {
    const [c0, c1] = [column(box.x), column(box.x + box.width)];
    const [r0, r1] = [row(box.y), row(box.y + box.height)];
    if ((c1 - c0 + 1) * (r1 - r0 + 1) > WIDE_CELLS) {
      wide.push(at);
      return;
    }
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const key = r * side + c;
        const list = cells.get(key) ?? [];
        cells.set(key, list);
        list.push(at);
      }
    }
  });
  return ([x, y]) =>
    [...(cells.get(row(y) * side + column(x)) ?? []), ...wide]
      .filter((at) => {
        const box = boxes[at] as Bounds;
        return (
          x >= box.x &&
          x <= box.x + box.width &&
          y >= box.y &&
          y <= box.y + box.height
        );
      })
      .sort((one, two) => one - two);
}

/** Whether an object cuts, or does nothing yet, as each of an imported drawing until the user gives its layer a process. */
function cutting(document: Document, id: Id): boolean {
  const process = processOf(document, id);
  return (
    !document.objects[id]?.helper && (process === "cut" || process === "none")
  );
}

/** The outlines of a part, worked out once they are asked for: most parts of a drawing lie apart. */
function pieceOf(document: Document, ids: readonly Id[], box: Bounds): Piece {
  let known: Pick<Piece, "loops" | "outlines"> | undefined;
  const cuts = ids.some((id) => cutting(document, id));
  const made = () => {
    if (!known) {
      const each = ids.map((id) => {
        const object = document.objects[id] as DrawObject;
        const own = outlinesOf(object);
        const bare = own.loops.length + own.lines.length === 0;
        const place = bare ? boxOf(object) : null;
        return {
          bounds: cutting(document, id) || !cuts,
          loops: place ? [corners(place)] : own.loops,
          lines: own.lines,
        };
      });
      known = {
        loops: each.filter((own) => own.bounds).flatMap((own) => own.loops),
        outlines: {
          loops: each.flatMap((own) => own.loops),
          lines: each.flatMap((own) => own.lines),
        },
      };
    }
    return known;
  };
  return {
    ids,
    box,
    helps: ids.every((id) => document.objects[id]?.helper === true),
    cuts,
    get loops() {
      return made().loops;
    },
    get outlines() {
      return made().outlines;
    },
  };
}

/** The share of the box of a mark that lies on the material of a part. */
function shareOn(mark: Piece, part: Piece): number {
  const { x, y, width, height } = mark.box;
  const on = zoneTestOf(part.loops);
  const shares = Array.from({ length: PLACES }, (_, at) => (at + 0.5) / PLACES);
  const places = shares.flatMap((down) =>
    shares.map((over): Point => [x + over * width, y + down * height]),
  );
  return places.filter(on).length / places.length;
}

/**
 * The parts with what lies on each: a part whose outline lies wholly inside that of
 * another, HOLE_CLEARANCE from its edge or more, goes with it, as a hole or a drawing on
 * it; and what the laser only marks goes with the part that it lies on by half or more,
 * as a print reaches over the edge that is cut. What lies in a hole of a part is a part
 * of its own, as a small one that a nesting laid there, and so is what fills a hole and
 * has a drawing on it. A helper carries nothing, nor does a part too large for every
 * plate: it is the outline of the material, which the user drew the parts on. The part that carries comes
 * first in each list, and the parts keep their order.
 */
export function withWhatLiesOn(
  document: Document,
  parts: readonly (readonly Id[])[],
  margin: number = NEST_MARGIN,
): Id[][] {
  const pieces = parts.map((ids): Piece | null => {
    const boxes = ids.flatMap((id) => {
      const box = boxOf(document.objects[id] as DrawObject);
      return box ? [box] : [];
    });
    return boxes.length > 0 ? pieceOf(document, ids, around(boxes)) : null;
  });
  const plates = Array.from({ length: platesOf(document) }, (_, at) =>
    plateArtboard(document, at),
  );
  const fits = ({ box }: Piece) =>
    plates.some(({ width, height }) => {
      const [w, h] = [width - 2 * margin, height - 2 * margin];
      return (
        (box.width <= w && box.height <= h) ||
        (box.width <= h && box.height <= w)
      );
    });
  const size = (at: number) => {
    const box = (pieces[at] as Piece).box;
    return box.width * box.height;
  };
  // Those that may carry another, the smallest first, so that the first found is the
  // innermost, with the edges of each in a grid of its own, made once it is asked for.
  const carriers = pieces
    .flatMap((piece, at) =>
      piece &&
      !piece.helps &&
      piece.box.width > 0 &&
      piece.box.height > 0 &&
      fits(piece)
        ? [at]
        : [],
    )
    .sort((one, two) => size(one) - size(two));
  const grids = new Map<number, SegmentGrid>();
  const gridFor = (at: number) => {
    const grid =
      grids.get(at) ??
      gridOf({ loops: (pieces[at] as Piece).loops, lines: [] });
    grids.set(at, grid);
    return grid;
  };
  const under = boxesAt(carriers.map((at) => (pieces[at] as Piece).box));
  /** The innermost part that one lies on, and whether it is a hole in it; none for one on its own. */
  const lies = pieces.map(
    (piece, own): { on: number; hole: boolean } | null => {
      if (!piece) {
        return null;
      }
      const { x, y, width, height } = piece.box;
      let most: { on: number; share: number } | null = null;
      // A part that carries half of another or more lies under its middle.
      for (const place of under([x + width / 2, y + height / 2])) {
        const at = carriers[place] as number;
        if (at === own) {
          continue;
        }
        const part = pieces[at] as Piece;
        if (
          within(piece.box, part.box) &&
          liesInside(part.loops, piece.outlines, HOLE_CLEARANCE, gridFor(at)) &&
          // A print that reaches over the edge all round lies on what is cut, not round it.
          !(piece.cuts && !part.cuts && shareOn(part, piece) >= ON_PART)
        ) {
          return { on: at, hole: piece.cuts && part.cuts };
        }
        if (part.cuts && !piece.cuts) {
          const share = shareOn(piece, part);
          if (share >= ON_PART && share > (most?.share ?? 0)) {
            most = { on: at, share };
          }
        }
      }
      return most && { on: most.on, hole: false };
    },
  );
  // What fills a hole and has a drawing on it is no hole: the drawing would fall out.
  const drawnOn = new Set(
    lies.flatMap((each, at) => {
      const { cuts, helps } = (pieces[at] ?? {}) as Partial<Piece>;
      return each && !cuts && !helps ? [each.on] : [];
    }),
  );
  /** The part that one goes with in the end: itself where nothing carries it. */
  const carrier = (at: number): number => {
    const each = lies[at];
    if (!each || (each.hole && drawnOn.has(at))) {
      return at;
    }
    // What lies in the hole of another is a part again, but for a helper, as its centre.
    const inHole =
      lies[each.on]?.hole &&
      !drawnOn.has(each.on) &&
      !(pieces[at] as Piece).helps;
    return inHole ? at : carrier(each.on);
  };
  const loads = new Map<number, Id[]>();
  const order = parts.map((_, at) => carrier(at));
  order.forEach((on, at) => {
    if (on === at) {
      loads.set(at, [...(parts[at] as readonly Id[])]);
    }
  });
  order.forEach((on, at) => {
    if (on !== at) {
      (loads.get(on) as Id[]).push(...(parts[at] as readonly Id[]));
    }
  });
  return [...loads.values()];
}
