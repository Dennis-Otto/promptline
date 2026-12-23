/**
 * One part that the laser cuts, by its id or its name, found exactly as solidParts
 * finds it among all the parts of the design, but from its own plate and the outlines
 * round it alone: a picture put on a part needs the part's outline and its holes, not
 * the point inside, the middle and the area that solidParts works out for every part
 * of the design, which took seconds on a plate of many traced outlines.
 *
 * It keeps the outlines that each object cuts by the object, as solidParts does with
 * its own, so that a step elsewhere reads none of them again.
 */
import { layerOfObjects, madeBy } from "../solid/marks.ts";
import { inZone } from "./bed.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  type Layer,
  type Process,
  platesOf,
} from "./model.ts";
import {
  type Draft,
  type Point,
  parsePath,
  toPathData,
  transformedPath,
} from "./path-data.ts";
import { plateObjects, plateOf } from "./plate-objects.ts";
import { moved, outlinesOf, outlinesOfData } from "./region.ts";

/** A part that the laser cuts: its id and name as list_parts gives them, its outline and its holes. */
export interface CutPart {
  readonly id: string;
  readonly name: string;
  /** Its outline on the artboard, as short lines. */
  readonly outline: readonly Point[];
  /** Its holes on the artboard, as short lines. */
  readonly holes: readonly (readonly Point[])[];
  /** The objects of its outline and its holes, the outline first. */
  readonly objects: readonly Id[];
  /** The place of each of them among the closed outlines of its object; null for a rectangle or an ellipse. */
  readonly places: readonly (number | null)[];
}

/** The processes whose closed outlines cut a part out of the plate, as solidParts takes them. */
const CUTTING: readonly Process[] = ["cut"];

/** A closed outline that an object cuts, with its box and a hair round it. */
interface CutLoop {
  readonly object: DrawObject;
  /** Its place among the closed outlines of its path; null for a rectangle or an ellipse. */
  readonly index: number | null;
  readonly points: readonly Point[];
  /** Left, top, right and bottom, a hair wider, as the pieces of region.ts test them. */
  readonly box: readonly [number, number, number, number];
}

/** A closed outline of a path or a text, as solidParts and clipPart read it. */
export interface ClosedOutline {
  /** Its place among the parts of the path that close. */
  readonly index: number;
  /** Its path data on the artboard, closed, written where it is asked for. */
  readonly data: () => string;
  /** Its points on the artboard, as short lines. */
  readonly points: readonly Point[];
}

/** A number of mm as path data keeps it: at most three decimals, of one of at most four. */
function writtenNumber(value: number): number {
  return (
    Math.round((Math.round(value * 10_000) / 10_000 + 0) * 1000) / 1000 + 0
  );
}

/**
 * The points of a closed line as they read again from its path data: rounded, and its
 * last point left out where it lies on its first.
 */
function writtenLine(points: readonly Point[]): Point[] {
  const line = points.map(
    ([x, y]): Point => [writtenNumber(x), writtenNumber(y)],
  );
  const [first, last] = [line[0] as Point, line[line.length - 1] as Point];
  if (
    line.length > 1 &&
    Math.abs(first[0] - last[0]) < 1e-6 &&
    Math.abs(first[1] - last[1]) < 1e-6
  ) {
    line.pop();
  }
  return line;
}

/**
 * The closed outlines of a path or a text, in mm on the artboard: each part of its data
 * that closes, by its Z or by ending where it starts, as path data of its own moved by
 * the object's transform, and its points; none of fewer than three points. solidParts
 * reads the outlines of the parts so, and clipPart those of one part.
 *
 * The points are those of that path data. Of straight lines alone, as an outline that
 * came from another app has them by the thousand, they come from the anchors, rounded as
 * the data has them, without writing the data and reading it again for each place.
 */
export function closedOutlines(object: DrawObject): ClosedOutline[] {
  // The data of all its outlines, written from the path where one of them is asked for,
  // so that an outline that is kept keeps no more than its points.
  let written: readonly string[] | null = null;
  const dataOf = (index: number): string => {
    written ??= closedDrafts(object).map((draft) => outlineData(object, draft));
    return written[index] as string;
  };
  return closedDrafts(object).flatMap((draft, index) => {
    const straight = draft.anchors.every((each) => !(each.in || each.out));
    const points = straight
      ? writtenLine(
          writtenLine(draft.anchors.map(({ at }) => at)).map((point) =>
            moved(object.transform, point),
          ),
        )
      : outlinesOfData(outlineData(object, draft), IDENTITY, true).loops[0];
    return points && points.length > 2
      ? [{ index, data: () => dataOf(index), points }]
      : [];
  });
}

/** The parts of a path or a text that close, by its Z or by ending where they start. */
function closedDrafts(object: DrawObject): Draft[] {
  return (object.kind === "path" || object.kind === "text") && object.d
    ? (parsePath(object.d) ?? []).filter(closes)
    : [];
}

/** The path data of a part of a path on the artboard, closed. */
function outlineData(object: DrawObject, draft: Draft): string {
  return transformedPath(
    toPathData([{ ...draft, closed: true }]),
    object.transform,
  ) as string;
}

/** Whether a part of a path closes: by its Z, or by ending where it starts. */
export function closes(draft: Draft): boolean {
  const first = draft.anchors[0]?.at;
  const last = draft.anchors[draft.anchors.length - 1]?.at;
  return (
    draft.closed ||
    (draft.anchors.length > 2 &&
      first !== undefined &&
      last !== undefined &&
      Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-6)
  );
}

/** The box of a loop, a hair wider than its points, as pieceLoops takes it. */
function hairBox(
  points: readonly Point[],
): readonly [number, number, number, number] {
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
  const hair = 1e-9 * (1 + Math.abs(left) + Math.abs(right));
  const fair = 1e-9 * (1 + Math.abs(top) + Math.abs(bottom));
  return [left - hair, top - fair, right + hair, bottom + fair];
}

/** The closed outlines that an object cuts, in mm on the artboard, as solidParts reads them. */
function readLoops(object: DrawObject): CutLoop[] {
  const loop = (index: number | null, points: readonly Point[]): CutLoop => ({
    object,
    index,
    points,
    box: hairBox(points),
  });
  if (object.kind === "rect" || object.kind === "ellipse") {
    return [loop(null, outlinesOf(object).loops[0] as readonly Point[])];
  }
  return closedOutlines(object).map(({ index, points }) => loop(index, points));
}

/** The closed outlines of each object, kept by the object, which a step elsewhere leaves as it is. */
const cutLoops = new WeakMap<DrawObject, readonly CutLoop[]>();

/** How many objects had their outlines read, for the tests that keep it from growing. */
export const clipPartReads = { objects: 0, tests: 0 };

function loopsOf(object: DrawObject): readonly CutLoop[] {
  let loops = cutLoops.get(object);
  if (!loops) {
    clipPartReads.objects += 1;
    loops = readLoops(object);
    cutLoops.set(object, loops);
  }
  return loops;
}

/** The most cells of the grid that the box of one loop takes; a larger loop is tested for every point. */
const WIDE_CELLS = 64;

/**
 * The closed outlines that a plate cuts, in the order of its layers, in a grid of
 * their boxes, and how deep each lies among the others, worked out only for the
 * loops asked about.
 */
class PlateLoops {
  readonly loops: readonly CutLoop[];
  private readonly arounds = new Map<number, readonly number[]>();
  private grid:
    | {
        readonly cell: (x: number, y: number) => readonly [number, number];
        readonly side: number;
        readonly cells: ReadonlyMap<number, readonly number[]>;
        readonly wide: readonly number[];
      }
    | undefined;

  constructor(document: Document, plate: number) {
    const layers = layerOfObjects(document);
    this.loops = plateObjects(document, plate).flatMap((id) => {
      const layer = layers.get(id) as Layer;
      const object = document.objects[id] as DrawObject;
      return layer.visible && madeBy(object, layer.process, CUTTING)
        ? loopsOf(object)
        : [];
    });
  }

  /**
   * The loops whose boxes may reach into a region, in their order: those of the cells
   * of the grid that it covers, and the wide ones. A region at no place reaches all.
   */
  private near(
    left: number,
    top: number,
    right: number,
    bottom: number,
  ): number[] {
    if (![left, top, right, bottom].every(Number.isFinite)) {
      return this.loops.map((_, at) => at);
    }
    this.grid ??= gridOf(this.loops);
    const { cell, side, cells, wide } = this.grid;
    const [c0, r0] = cell(left, top);
    const [c1, r1] = cell(right, bottom);
    const found = new Set(wide);
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        for (const at of cells.get(r * side + c) ?? []) {
          found.add(at);
        }
      }
    }
    return [...found].sort((a, b) => a - b);
  }

  /**
   * Whether the first point of a loop lies inside another, by the other's box first,
   * as pieceLoops tests it: a point that lies at no place lies inside none.
   */
  private inside(index: number, at: number): boolean {
    const [x, y] = (this.loops[index] as CutLoop).points[0] as Point;
    const [left, top, right, bottom] = (this.loops[at] as CutLoop).box;
    if (
      at === index ||
      !(Number.isFinite(x) && Number.isFinite(y)) ||
      x < left ||
      x > right ||
      y < top ||
      y > bottom
    ) {
      return false;
    }
    clipPartReads.tests += 1;
    return inZone([(this.loops[at] as CutLoop).points], [x, y]);
  }

  /** The loops that the first point of a loop lies inside, in their order. */
  around(index: number): readonly number[] {
    let found = this.arounds.get(index);
    if (!found) {
      const [x, y] = (this.loops[index] as CutLoop).points[0] as Point;
      found = this.near(x, y, x, y).filter((at) => this.inside(index, at));
      this.arounds.set(index, found);
    }
    return found;
  }

  /** The loop right around a loop: of those around it, the one inside the most; -1 for none. */
  parent(index: number): number {
    return this.around(index).reduce(
      (best, at) =>
        best < 0 || this.around(at).length > this.around(best).length
          ? at
          : best,
      -1,
    );
  }

  /** The holes of an outline: the loops right inside it, in their order. */
  holes(outline: number): number[] {
    // Only a loop whose first point lies inside the outline can be right inside it.
    return this.near(...(this.loops[outline] as CutLoop).box).filter(
      (at) => this.inside(at, outline) && this.parent(at) === outline,
    );
  }
}

/** A grid of the boxes of loops over the finite ones, as pieceLoops makes it. */
function gridOf(loops: readonly CutLoop[]) {
  const finite = loops.filter((loop) => loop.box.every(Number.isFinite));
  const span = (axis: 0 | 1) => {
    let [least, most] = [0, 1];
    finite.forEach(({ box }, at) => {
      least = at === 0 ? box[axis] : Math.min(least, box[axis]);
      const far = box[axis + 2] as number;
      most = at === 0 ? far : Math.max(most, far);
    });
    return { least, size: Math.max(most - least, 1e-9) };
  };
  const side = Math.max(1, Math.ceil(Math.sqrt(loops.length)));
  const [across, down] = [span(0), span(1)];
  const cellOf = (value: number, { least, size }: typeof across) =>
    Math.min(
      side - 1,
      Math.max(0, Math.floor(((value - least) / size) * side)),
    );
  const cell = (x: number, y: number) =>
    [cellOf(x, across), cellOf(y, down)] as const;
  const cells = new Map<number, number[]>();
  const wide: number[] = [];
  loops.forEach(({ box }, at) => {
    const [left, top, right, bottom] = box;
    if (!box.every(Number.isFinite)) {
      wide.push(at);
      return;
    }
    const [c0, r0] = cell(left, top);
    const [c1, r1] = cell(right, bottom);
    if ((c1 - c0 + 1) * (r1 - r0 + 1) > WIDE_CELLS) {
      wide.push(at);
      return;
    }
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const key = r * side + c;
        const list = cells.get(key);
        if (list) {
          list.push(at);
        } else {
          cells.set(key, [at]);
        }
      }
    }
  });
  return { cell, side, cells, wide };
}

/** A part found: its id and name, and where solidParts lists it, its plate and the place of its outline there. */
interface Found {
  readonly id: string;
  readonly name: string;
  readonly plate: number;
  readonly at: number;
  readonly loops: PlateLoops;
}

/**
 * The part that list_parts names by `ref`, its id or else the name of the one part
 * that has it, as solidParts finds it; null for none.
 */
export function cutPart(document: Document, ref: string): CutPart | null {
  const plates = new Map<number, PlateLoops>();
  const plateLoops = (plate: number) => {
    let loops = plates.get(plate);
    if (!loops) {
      loops = new PlateLoops(document, plate);
      plates.set(plate, loops);
    }
    return loops;
  };
  /** The parts of an object, as solidParts names them. */
  const partsOf = (object: DrawObject): Found[] => {
    const plate = plateOf(document, object.id);
    if (!(plate >= 0 && plate < platesOf(document))) {
      return [];
    }
    const loops = plateLoops(plate);
    const outlines = loops.loops.flatMap((loop, at) =>
      loop.object.id === object.id && loops.around(at).length % 2 === 0
        ? [at]
        : [],
    );
    const several = outlines.length > 1;
    return outlines.map((at, number) => ({
      id: several
        ? `${object.id}:${(loops.loops[at] as CutLoop).index}`
        : object.id,
      name: several ? `${object.name} ${number + 1}` : object.name,
      plate,
      at,
      loops,
    }));
  };
  const own = (id: string) =>
    Object.hasOwn(document.objects, id)
      ? (document.objects[id] as DrawObject)
      : null;
  // By its id: that of its object, or the object's id and the place of its outline.
  const colon = ref.lastIndexOf(":");
  const byId = [own(ref), colon >= 0 ? own(ref.slice(0, colon)) : null]
    .flatMap((object) => (object ? partsOf(object) : []))
    .filter((found) => found.id === ref)
    .sort((one, other) => one.plate - other.plate || one.at - other.at)[0];
  // By the name of one part: that of its object, or the object's name and its number.
  const space = ref.lastIndexOf(" ");
  const stem = space >= 0 ? ref.slice(0, space) : null;
  const named = byId
    ? []
    : Object.values(document.objects)
        .filter((object) => object.name === ref || object.name === stem)
        .flatMap(partsOf)
        .filter((found) => found.name === ref);
  const found = byId ?? (named.length === 1 ? named[0] : undefined);
  if (!found) {
    return null;
  }
  const { loops, at } = found;
  const holes = loops.holes(at).map((hole) => loops.loops[hole] as CutLoop);
  const outline = loops.loops[at] as CutLoop;
  return {
    id: found.id,
    name: found.name,
    outline: outline.points,
    holes: holes.map((hole) => hole.points),
    objects: [outline, ...holes].map((loop) => loop.object.id),
    places: [outline, ...holes].map((loop) => loop.index),
  };
}
