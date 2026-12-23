/**
 * The parts of a path, which SVG calls its subpaths: each outline that a move starts,
 * such as the outer edge of a ring and its hole, the stars of a drawing of stars, or a
 * speck that a traced picture left. A part that lies inside an odd number of others is
 * a hole of the one right around it; one inside an even number is an island again,
 * such as the dot in the middle of a target.
 *
 * Fill holes takes the holes away, so that the shape is filled there: all of them, the
 * one at a point, or those smaller than an area. Remove subpaths takes away any part
 * at a point or smaller than an area. A part that goes takes what lies inside it
 * along, as nothing is left for it to lie in. As plain functions, so that the window
 * and the chat do it alike, and the tests run them without a page.
 */
import { nearBoxes } from "../solid/near.ts";
import { polylines } from "./dxf.ts";
import { followedAnew } from "./follow.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  type Path,
  stacked,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Draft, type Point, parsePath, toPathData } from "./path-data.ts";
import { running } from "./running.ts";
import { inside } from "./weeding.ts";

/** A part of a path, read for picking it. */
export interface Subpath {
  /** Its place among the parts of the path data, from 0. */
  readonly index: number;
  /** Its line, its curves as short lines, in the path's own coordinates. */
  readonly points: readonly Point[];
  readonly closed: boolean;
  /** The area that it encloses on the artboard, in mm²; 0 for an open line. */
  readonly area: number;
  /** How many closed parts hold it: odd for a hole, even for a shape. */
  readonly depth: number;
  /** The part right around it, the smallest that holds it; -1 for none. */
  readonly holder: number;
}

/** Which parts to pick: those at points of the artboard, or those smaller than an area. */
export interface SubpathPick {
  /** Points on the artboard in mm: each picks the smallest part around it. */
  readonly at?: readonly Point[] | undefined;
  /** An area in mm² on the artboard: parts that enclose less are picked. */
  readonly below?: number | undefined;
}

/** A line of the outline of a path, as dxf.ts flattens it. */
type Line = NonNullable<ReturnType<typeof polylines>>[number];

/** How near a point on the artboard lies to an open line that it picks, in mm. */
export const PICK_DISTANCE = 1;

/** The area that a closed line encloses, either way round. */
function areaOf(points: readonly Point[]): number {
  let twice = 0;
  for (let at = 0; at < points.length; at += 1) {
    const [x0, y0] = points[at] as Point;
    const [x1, y1] = points[(at + 1) % points.length] as Point;
    twice += x0 * y1 - x1 * y0;
  }
  return Math.abs(twice) / 2;
}

interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

function boundsOf(points: readonly Point[]): Bounds {
  let [left, top, right, bottom] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { left, top, right, bottom };
}

/**
 * Whether one part lies inside a closed other: its box within the other's, and most of
 * a few of its points inside the other's line, so that a point where the two touch
 * doesn't decide it.
 */
function within(
  part: readonly Point[],
  box: Bounds,
  other: readonly Point[],
  around: Bounds,
): boolean {
  if (
    box.left < around.left ||
    box.top < around.top ||
    box.right > around.right ||
    box.bottom > around.bottom
  ) {
    return false;
  }
  const count = Math.min(part.length, 7);
  let hits = 0;
  for (let at = 0; at < count; at += 1) {
    const point = part[Math.floor((at * part.length) / count)] as Point;
    hits += inside(other, point) ? 1 : 0;
  }
  return hits * 2 > count;
}

/** The parts of the objects read already: an object never changes, a new one comes in its place. */
const read = new WeakMap<DrawObject, readonly Subpath[] | null>();

/**
 * The parts of a path or a text with an outline, with how they lie in each other; null
 * for an object without path data.
 */
export function subpathsOf(object: DrawObject): readonly Subpath[] | null {
  if (read.has(object)) {
    return read.get(object) as readonly Subpath[] | null;
  }
  const parts = partsOf(object);
  read.set(object, parts);
  return parts;
}

function partsOf(object: DrawObject): Subpath[] | null {
  const lines =
    (object.kind === "path" || object.kind === "text") && object.d
      ? polylines(object)
      : null;
  if (!lines) {
    return null;
  }
  const [a, b, c, d] = object.transform;
  const scale = Math.abs(a * d - b * c);
  const boxes = lines.map((line) => boundsOf(line.points));
  const areas = lines.map((line) =>
    line.closed && line.points.length > 2 ? areaOf(line.points) * scale : 0,
  );
  // The box of a part that holds another is round the corner of its box: each part is
  // tried only against those, as the drawing of a traced photo has tens of thousands of
  // parts, which took the window most of a minute with every pair.
  const near = nearBoxes(
    boxes.map(({ left, top, right, bottom }) => ({
      min: [left, top, 0],
      max: [right, bottom, 0],
    })),
  );
  return lines.map((line, index) => {
    const box = boxes[index] as Bounds;
    const corner = [box.left, box.top, 0];
    const holders = near
      .within(corner, corner)
      .filter(
        (at) =>
          (areas[at] as number) > (areas[index] as number) &&
          within(
            line.points,
            box,
            (lines[at] as Line).points,
            boxes[at] as Bounds,
          ),
      );
    const holder = holders.reduce(
      (smallest, at) =>
        smallest === -1 || (areas[at] as number) < (areas[smallest] as number)
          ? at
          : smallest,
      -1,
    );
    return {
      index,
      points: line.points,
      closed: line.closed,
      area: areas[index] as number,
      depth: holders.length,
      holder,
    };
  });
}

/** The point of the artboard in an object's own coordinates; null where its transform has no inverse. */
function localPoint(transform: Matrix, [x, y]: Point): Point | null {
  const [a, b, c, d, e, f] = transform;
  const determinant = a * d - b * c;
  if (determinant === 0) {
    return null;
  }
  return [
    (d * (x - e) - c * (y - f)) / determinant,
    (a * (y - f) - b * (x - e)) / determinant,
  ];
}

/** How far a point lies from a line, in the line's coordinates. */
function distanceTo(points: readonly Point[], closed: boolean, p: Point) {
  let nearest = Number.POSITIVE_INFINITY;
  const segments = closed ? points.length : points.length - 1;
  for (let at = 0; at < Math.max(segments, 1); at += 1) {
    const [x0, y0] = points[at] as Point;
    const [x1, y1] = points[(at + 1) % points.length] as Point;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const length = dx * dx + dy * dy;
    const t =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / length),
          );
    nearest = Math.min(
      nearest,
      Math.hypot(p[0] - (x0 + t * dx), p[1] - (y0 + t * dy)),
    );
  }
  return nearest;
}

/**
 * The part that a point of the artboard picks: the smallest closed part around it,
 * among those that `allowed` lets pick; else, for any part, the nearest line within
 * PICK_DISTANCE. Null where it picks none.
 */
function pickedAt(
  parts: readonly Subpath[],
  transform: Matrix,
  point: Point,
  allowed: (part: Subpath) => boolean,
): number | null {
  const local = localPoint(transform, point);
  if (!local) {
    return null;
  }
  const around = parts
    .filter(
      (part) =>
        part.closed &&
        part.points.length > 2 &&
        allowed(part) &&
        inside(part.points, local),
    )
    .sort((one, two) => one.area - two.area)[0];
  if (around) {
    return around.index;
  }
  // The distance on the artboard, as the transform scales it.
  const [a, b, c, d] = transform;
  const scale = Math.sqrt(Math.abs(a * d - b * c));
  const near = parts
    .filter((part) => allowed(part))
    .map((part) => ({
      part,
      distance: distanceTo(part.points, part.closed, local) * scale,
    }))
    .filter(({ distance }) => distance <= PICK_DISTANCE)
    .sort((one, two) => one.distance - two.distance)[0];
  return near ? near.part.index : null;
}

/** The parts that go with those picked: each picked one and every part inside it. */
function withInside(parts: readonly Subpath[], picked: Set<number>) {
  const gone = new Set<number>();
  for (const part of parts) {
    let at: number = part.index;
    while (at !== -1) {
      if (picked.has(at)) {
        gone.add(part.index);
        break;
      }
      at = (parts[at] as Subpath).holder;
    }
  }
  return gone;
}

/**
 * The parts that filling the holes takes away: every hole with what lies in it, or
 * only the holes at the points and those smaller than the area.
 */
export function holesToFill(
  parts: readonly Subpath[],
  transform: Matrix,
  pick: SubpathPick = {},
): Set<number> {
  // An open line inside a shape is no hole: it stays, unless it lies in a hole.
  const hole = (part: Subpath) => part.closed && part.depth % 2 === 1;
  const all = pick.at === undefined && pick.below === undefined;
  const picked = new Set(
    parts.flatMap((part) =>
      hole(part) &&
      (all || (pick.below !== undefined && part.area < pick.below))
        ? [part.index]
        : [],
    ),
  );
  for (const point of pick.at ?? []) {
    const at = pickedAt(parts, transform, point, hole);
    if (at !== null) {
      picked.add(at);
    }
  }
  return withInside(parts, picked);
}

/**
 * The parts that removing takes away: those at the points and the closed ones smaller
 * than the area, holes or not, each with what lies in it.
 */
export function partsToRemove(
  parts: readonly Subpath[],
  transform: Matrix,
  pick: SubpathPick,
): Set<number> {
  const picked = new Set(
    parts.flatMap((part) =>
      pick.below !== undefined && part.closed && part.area < pick.below
        ? [part.index]
        : [],
    ),
  );
  for (const point of pick.at ?? []) {
    const at = pickedAt(parts, transform, point, () => true);
    if (at !== null) {
      picked.add(at);
    }
  }
  return withInside(parts, picked);
}

/** What an object says of how it is made and shown, which holds for each part of it. */
const KEPT = [
  "group",
  "locked",
  "helper",
  "reserved",
  "traced",
  "tabs",
  "crystal",
  "variant",
] as const;

/**
 * A path of some parts of an object, in its place: with its name, its look and its
 * process, and whether it only helps, so that a part of a helper isn't cut. The formulas
 * and the relations of the whole hold for no part of it.
 */
export function partOf(object: DrawObject, d: string): Path {
  return {
    ...Object.fromEntries(
      KEPT.flatMap((key) => (object[key] ? [[key, object[key]]] : [])),
    ),
    id: object.id,
    kind: "path",
    name: object.name,
    transform: object.transform,
    style: object.style,
    process: object.process,
    d,
  };
}

/** A step of the history, as the window and the chat commit it. */
/** How far in mm a side may lie from where it lay and still be the same, as the numbers of a path round. */
const SAME_SIDE = 0.01;

interface Edit {
  readonly label: string;
  readonly operations: Operation[];
}

/**
 * The step that takes parts away from paths and texts, in their place: a path keeps
 * what is left as its data, a text becomes a path of it, and an object of which nothing
 * is left goes. Null where no part goes. It also gives the ids that changed or came in
 * their place, and how many parts went.
 */
function partsEdit(
  document: Document,
  ids: readonly Id[],
  gone: (object: DrawObject, parts: readonly Subpath[]) => Set<number>,
  label: (count: number) => string,
): { edit: Edit; ids: Id[]; parts: number } | null {
  const steps = running(document);
  const changed: Id[] = [];
  let count = 0;
  for (const id of stacked(document, ids)) {
    const object = document.objects[id] as DrawObject;
    const parts = subpathsOf(object);
    const going = parts ? gone(object, parts) : new Set<number>();
    if (going.size === 0) {
      continue;
    }
    count += going.size;
    // The data reads, as its parts were read from it.
    const kept = (parsePath((object as { d: string }).d) as Draft[]).filter(
      (_, index) => !going.has(index),
    );
    if (kept.length === 0) {
      steps.run({ type: "remove-object", id });
      continue;
    }
    const d = toPathData(kept);
    if (object.kind === "path") {
      // Its points are others now: a parametric shape and the constraints of its
      // points no longer hold.
      steps.run({
        type: "update-object",
        id,
        patch: { d, generator: undefined, constraints: undefined },
      });
      // What follows a side of a part that stays keeps to it by its new number.
      followedAnew(
        document,
        id,
        { d, transform: object.transform },
        SAME_SIDE,
      ).forEach(steps.run);
      changed.push(id);
      continue;
    }
    const layer = steps
      .layers()
      .find((each) => each.objects.includes(id)) as Document["layers"][number];
    const index = layer.objects.indexOf(id);
    steps.run({ type: "remove-object", id });
    const path = steps.newId("path");
    steps.run({
      type: "add-object",
      layer: layer.id,
      index,
      object: { ...partOf(object, d), id: path },
    });
    changed.push(path);
  }
  return steps.operations.length === 0
    ? null
    : {
        edit: { label: label(count), operations: steps.operations },
        ids: changed,
        parts: count,
      };
}

/**
 * The step that fills the holes of the paths and texts: all, or those at the points
 * and smaller than the area; null where none has such a hole.
 */
export function fillHolesEdit(
  document: Document,
  ids: readonly Id[],
  pick: SubpathPick = {},
): { edit: Edit; ids: Id[]; parts: number } | null {
  return partsEdit(
    document,
    ids,
    (object, parts) => holesToFill(parts, object.transform, pick),
    (count) => `Fill ${count} hole(s)`,
  );
}

/**
 * A path or a text with all its holes filled, as Fill holes leaves it, for its outer
 * outline alone: the object itself where it has none, or no path data.
 */
export function withoutHoles(object: DrawObject): DrawObject {
  const parts = subpathsOf(object);
  const going = parts ? holesToFill(parts, object.transform) : null;
  if (!going || going.size === 0) {
    return object;
  }
  const kept = (parsePath((object as { d: string }).d) as Draft[]).filter(
    (_, index) => !going.has(index),
  );
  return { ...object, d: toPathData(kept) } as DrawObject;
}

/**
 * A path or a text without the closed parts that enclose less than an area in mm² on
 * the artboard, and what lies in them: the specks that a contour leaves of a hole a
 * little wider than twice its distance. The object itself where none goes, or where
 * all would.
 */
export function withoutSpecks(object: DrawObject, below: number): DrawObject {
  const parts = subpathsOf(object);
  const going = parts
    ? partsToRemove(parts, object.transform, { below })
    : new Set<number>();
  if (going.size === 0 || going.size === parts?.length) {
    return object;
  }
  const kept = (parsePath((object as { d: string }).d) as Draft[]).filter(
    (_, index) => !going.has(index),
  );
  return { ...object, d: toPathData(kept) } as DrawObject;
}

/**
 * The step that removes the parts of the paths and texts at the points and smaller than
 * the area; null where none goes.
 */
export function removeSubpathsEdit(
  document: Document,
  ids: readonly Id[],
  pick: SubpathPick,
): { edit: Edit; ids: Id[]; parts: number } | null {
  return partsEdit(
    document,
    ids,
    (object, parts) => partsToRemove(parts, object.transform, pick),
    (count) => `Remove ${count} subpath(s)`,
  );
}

/**
 * The step that takes parts away from a path or a text by their places in its data, as a
 * part that is split takes its outline; what follows a side of one that stays keeps to it.
 * Null where none goes.
 */
export function withoutPartsEdit(
  document: Document,
  id: Id,
  places: ReadonlySet<number>,
): { edit: Edit; ids: Id[]; parts: number } | null {
  return partsEdit(
    document,
    [id],
    () => new Set(places),
    (count) => `Remove ${count} subpath(s)`,
  );
}

/**
 * The areas that the closed parts of paths and texts enclose, in mm² on the artboard:
 * only those of their holes where `holes` says so.
 */
export function partAreas(
  document: Document,
  ids: readonly Id[],
  holes = false,
): number[] {
  return ids.flatMap((id) => {
    const object = document.objects[id];
    return (object ? (subpathsOf(object) ?? []) : []).flatMap((part) =>
      part.closed && (!holes || part.depth % 2 === 1) ? [part.area] : [],
    );
  });
}

/** Whether a selection has a path or a text with a hole to fill. */
export function hasHoles(document: Document, ids: readonly Id[]): boolean {
  return partAreas(document, ids, true).length > 0;
}

/**
 * Whether a point of the artboard picks a part of a path or a text of several parts in
 * a selection, as a right click there: a hole to fill where `holes` says so, else a part
 * to remove.
 */
export function pickable(
  document: Document,
  ids: readonly Id[],
  point: Point,
  holes: boolean,
): boolean {
  return ids.some((id) => {
    const object = document.objects[id];
    const parts = object ? subpathsOf(object) : null;
    if (!object || !parts || parts.length < 2) {
      return false;
    }
    const pick = { at: [point] };
    return (
      (holes
        ? holesToFill(parts, object.transform, pick)
        : partsToRemove(parts, object.transform, pick)
      ).size > 0
    );
  });
}

/**
 * Why picking parts takes none away: the points miss, or the parts are all larger than
 * the area, with the smallest; or there are no holes at all.
 */
export function missedParts(
  areas: readonly number[],
  holes: boolean,
  pick: SubpathPick,
): string {
  if (holes && areas.length === 0) {
    return "Nothing would change: none of these has a hole, a part inside another part; break_apart splits the parts that lie side by side.";
  }
  const reasons: string[] = [];
  if (pick.at !== undefined) {
    reasons.push(
      holes
        ? "no hole lies around these points"
        : `no part lies at these points, around them or within ${PICK_DISTANCE} mm of an open line`,
    );
  }
  if (pick.below !== undefined) {
    // Without spreading them, as a traced picture has very many.
    const smallest = areas.reduce(
      (least, area) => Math.min(least, area),
      Number.POSITIVE_INFINITY,
    );
    reasons.push(
      areas.length === 0
        ? "none of these has a closed part, which encloses an area"
        : `no ${holes ? "hole" : "closed part"} is smaller than ${pick.below} mm²: the smallest encloses ${Math.round(smallest * 100) / 100} mm²`,
    );
  }
  return `Nothing would change: ${reasons.join(", and ")}.`;
}
