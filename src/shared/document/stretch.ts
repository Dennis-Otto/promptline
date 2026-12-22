/**
 * A path stretched along a cut, as the stretch tool of CAD does it: every point of the
 * path beyond a line across it, its handles too, moves by a length along the way that
 * it stretches, so that the straight lines that cross the cut grow longer, or shorter,
 * and the rest keeps its shape. So the stakes of a cake topper get longer without the
 * whole outline drawn anew, which took an agent 49 s; an imported topper as well as one
 * of Promptline's own. The cut lies on the artboard, across or down; where none is
 * given, in the middle of the longest band that only straight lines cross, as the
 * stakes of a topper are. Plain functions, so that the window and the chat stretch
 * alike.
 */

import { nextPoint, type SideConstraint } from "./constraints.ts";
import { topperProblem } from "./letters.ts";
import { boxOfIds } from "./measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  layerHolding,
  type Matrix,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  parsePath,
  toPathData,
} from "./path-data.ts";
import type { Bounds } from "./region.ts";

/** The way a path stretches on the artboard: across (x) or down (y). */
export type StretchAxis = "x" | "y";

/** A band across the path, from one coordinate along the axis to another, in mm on the artboard. */
export interface Band {
  readonly from: number;
  readonly to: number;
}

/** How a path stretches: the way, how far, and where the cut lies; in the middle of its longest band unless given. */
export interface StretchRequest {
  readonly axis: StretchAxis;
  /** How far the points beyond the cut move, in mm: more than 0 lengthens, less shortens. */
  readonly by: number;
  /** Where the cut lies along the axis, in mm on the artboard. */
  readonly at?: number | undefined;
}

/** How close two coordinates lie to count as one, in mm. */
const SAME = 1e-6;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

function moved([a, b, c, d, e, f]: Matrix, [x, y]: Point): [number, number] {
  return [a * x + c * y + e, b * x + d * y + f];
}

/** The matrix that undoes another; a DocumentError for one that flattens the path. */
function inverse([a, b, c, d, e, f]: Matrix): Matrix {
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) {
    throw new DocumentError(
      "The path is flattened to a line by its transform, so it has no length to stretch.",
      { key: "refused.stretchFlat" },
    );
  }
  return [
    d / det,
    -b / det,
    -c / det,
    a / det,
    (c * f - d * e) / det,
    (b * e - a * f) / det,
  ];
}

/** Each point and handle of the parts moved by a function. */
function mapped(parts: readonly Draft[], move: (point: Point) => Point) {
  return parts.map((part) => ({
    closed: part.closed,
    anchors: part.anchors.map(
      (anchor): Anchor => ({
        at: move(anchor.at),
        ...(anchor.in ? { in: move(anchor.in) } : {}),
        ...(anchor.out ? { out: move(anchor.out) } : {}),
      }),
    ),
  }));
}

/** The parts of path data on the artboard; a DocumentError for data that isn't a path. */
function onArtboard(d: string, transform: Matrix): Draft[] {
  const parts = parsePath(d);
  if (!parts) {
    throw new DocumentError("The data of the path can't be read.");
  }
  return mapped(parts, (point) => moved(transform, point));
}

/** A segment of a path: its points along the axis, and whether it is a straight line. */
interface Segment {
  readonly values: readonly number[];
  readonly straight: boolean;
}

/** The segments of the parts, each from a point to the next, the closing ones too. */
function segmentsOf(parts: readonly Draft[], axis: StretchAxis): Segment[] {
  const along = (point: Point) => (axis === "x" ? point[0] : point[1]);
  return parts.flatMap((part) => {
    const { anchors } = part;
    // A closed part has a segment back to its first point.
    const count = part.closed ? anchors.length : anchors.length - 1;
    return Array.from({ length: Math.max(0, count) }, (_, at): Segment => {
      const from = anchors[at] as Anchor;
      const to = anchors[(at + 1) % anchors.length] as Anchor;
      const points = [from.at, from.out, to.in, to.at].filter(
        (point): point is Point => point !== undefined,
      );
      return {
        values: points.map(along),
        straight: !(from.out || to.in),
      };
    });
  });
}

/** Every coordinate along the axis of the points and handles of the parts, in order, each once. */
function coordinatesOf(parts: readonly Draft[], axis: StretchAxis): number[] {
  const values = parts
    .flatMap((part) =>
      part.anchors.flatMap((anchor) =>
        [anchor.at, anchor.in, anchor.out].filter(
          (point): point is Point => point !== undefined,
        ),
      ),
    )
    .map((point) => (axis === "x" ? point[0] : point[1]))
    .sort((a, b) => a - b);
  return values.filter(
    (value, at) => at === 0 || value - (values[at - 1] as number) > SAME,
  );
}

/** How many straight and curved segments cross a band. */
interface Crossing {
  readonly straight: number;
  readonly curved: number;
}

/** The segments that cross a band, one more or one less. */
function counted(
  { straight, curved }: Crossing,
  isStraight: boolean,
  by: 1 | -1,
): Crossing {
  return isStraight
    ? { straight: straight + by, curved }
    : { straight, curved: curved + by };
}

/**
 * The bands along the axis, on the artboard, that hold no point or handle of the path
 * and that only straight lines cross, at least one; the longest first.
 */
export function stretchBands(
  d: string,
  transform: Matrix,
  axis: StretchAxis,
): Band[] {
  const parts = onArtboard(d, transform);
  const values = coordinatesOf(parts, axis);
  // How far each segment reaches. The bands lie in order along the axis, and so do the
  // segments that begin before one or end after it: each band takes the counts of the
  // last one and the few that change, where it asked every segment of the path before.
  const reaches = segmentsOf(parts, axis).map(({ values: own, straight }) => ({
    from: Math.min(...own),
    to: Math.max(...own),
    straight,
  }));
  const begins = reaches.toSorted((a, b) => a.from - b.from);
  const ends = reaches.toSorted((a, b) => a.to - b.to);
  let [begun, ended] = [0, 0];
  let crossing: Crossing = { straight: 0, curved: 0 };
  const bands: Band[] = [];
  for (let at = 1; at < values.length; at += 1) {
    const [from, to] = [values[at - 1] as number, values[at] as number];
    for (
      let next = begins[begun];
      next && next.from <= from;
      next = begins[begun]
    ) {
      crossing = counted(crossing, next.straight, 1);
      begun += 1;
    }
    // One that ends before the band does, but begins within it, is counted only from the
    // next band on, where it has ended as well.
    let here = crossing;
    for (let next = ends[ended]; next && next.to < to; next = ends[ended]) {
      crossing = counted(crossing, next.straight, -1);
      here = next.from <= from ? counted(here, next.straight, -1) : here;
      ended += 1;
    }
    if (here.straight > 0 && here.curved === 0) {
      bands.push({ from: tidy(from), to: tidy(to) });
    }
  }
  return bands.sort((a, b) => b.to - b.from - (a.to - a.from));
}

/**
 * Where a cut lies among the points of a path: the band round it, from the last point
 * before it to the first beyond it, how many segments cross it, and whether a curve
 * does.
 */
function cutOf(
  parts: readonly Draft[],
  axis: StretchAxis,
  at: number,
): { band: Band; crossing: number; curved: boolean } {
  const values = coordinatesOf(parts, axis);
  const before = values.filter((value) => value <= at);
  const after = values.filter((value) => value > at);
  let crossing = 0;
  let curved = false;
  for (const segment of segmentsOf(parts, axis)) {
    if (
      segment.values.some((value) => value <= at) &&
      segment.values.some((value) => value > at)
    ) {
      crossing += 1;
      curved ||= !segment.straight;
    }
  }
  return {
    band: {
      from: tidy(before.at(-1) ?? at),
      to: tidy(after[0] ?? at),
    },
    crossing,
    curved,
  };
}

/**
 * The path data of a path stretched at a cut on the artboard: each point and handle
 * beyond the cut along the axis moved by a length, in the coordinates of the path
 * again. A DocumentError where a curve crosses the cut, where it shortens by as much
 * as the straight lines that cross it are long or more, which would fold the path,
 * and where no line crosses the cut.
 */
export function stretchedPath(
  d: string,
  transform: Matrix,
  axis: StretchAxis,
  at: number,
  by: number,
): string {
  const parts = onArtboard(d, transform);
  const cut = cutOf(parts, axis, at);
  if (cut.crossing === 0) {
    throw new DocumentError(
      `No line of the path crosses ${axis} = ${tidy(at)} mm, so nothing there stretches.`,
      { key: "refused.stretchNothing", values: { at: tidy(at) } },
    );
  }
  if (cut.curved) {
    throw new DocumentError(
      `A curve crosses ${axis} = ${tidy(at)} mm: only straight lines may cross where a path stretches. Cut where straight lines run, such as along a stake.`,
      { key: "refused.stretchCurve", values: { at: tidy(at) } },
    );
  }
  const room = cut.band.to - cut.band.from;
  if (by < 0 && -by >= room) {
    throw new DocumentError(
      `The straight lines at ${tidy(at)} mm run ${tidy(room)} mm without a corner, so the path shortens there by less than that; shorter would fold it.`,
      {
        key: "refused.stretchFold",
        values: { at: tidy(at), room: tidy(room) },
      },
    );
  }
  const index = axis === "x" ? 0 : 1;
  const back = inverse(transform);
  return toPathData(
    mapped(parts, (point) => {
      const shifted: [number, number] = [point[0], point[1]];
      if ((point[index] as number) > at) {
        shifted[index] = (point[index] as number) + by;
      }
      return moved(back, shifted);
    }),
  );
}

/**
 * The constraints of a path as it is after a stretch: a side and a distance kept at the
 * length that they have now, and a pin where its point is, as the solver would put the
 * path back to its old size with the next point that moves.
 */
function restated(
  constraints: readonly SideConstraint[],
  d: string,
): SideConstraint[] {
  const parts = parsePath(d) as Draft[];
  const points = parts.flatMap((part) => part.anchors.map(({ at }) => at));
  return constraints.map((constraint) => {
    const from = points[constraint.from];
    const to =
      points[constraint.other ?? nextPoint(parts, constraint.from) ?? -1];
    return {
      ...constraint,
      ...(constraint.at && from ? { at: from } : {}),
      ...(constraint.length !== undefined && from && to
        ? { length: tidy(Math.hypot(to[0] - from[0], to[1] - from[1])) }
        : {}),
    };
  });
}

/** What a stretch did: the cut, the band that it lies in, and the length of the path along the axis before and after. */
export interface Stretched {
  readonly label: string;
  readonly operations: Operation[];
  readonly at: number;
  readonly band: Band;
  readonly size: { readonly before: number; readonly after: number };
}

/**
 * The step that stretches a path at a cut, in the middle of its longest band of
 * straight lines unless the cut is given. A parametric shape becomes a plain path; the
 * numbers of a cake topper follow where the cut lies in its stakes, and else go, as
 * they no longer draw it. A DocumentError for another kind of object, a locked one, a
 * length of 0, and where the path can't stretch there.
 */
export function stretchEdit(
  document: Document,
  id: Id,
  request: StretchRequest,
): Stretched {
  const object = document.objects[id] as DrawObject | undefined;
  if (!object) {
    throw new DocumentError(`The document has no object ${id}.`, {
      key: "refused.gone",
    });
  }
  if (object.kind !== "path") {
    throw new DocumentError(
      `${object.name} is a ${object.kind}, no path: transform_objects scales it and update_object changes its size.`,
    );
  }
  if (object.locked === true || layerHolding(document, id).locked) {
    throw new DocumentError(
      `${object.name} is locked or lies on a locked layer: unlock it first.`,
      { key: "refused.locked", values: { name: object.name } },
    );
  }
  const { axis, by } = request;
  if (!(Number.isFinite(by) && by !== 0)) {
    throw new DocumentError(
      "Give how far it stretches: more than 0 mm lengthens, less shortens.",
    );
  }
  let at = request.at;
  if (at === undefined) {
    const [longest] = stretchBands(object.d, object.transform, axis);
    if (!longest) {
      throw new DocumentError(
        `${object.name} has no band that only straight lines cross ${axis === "x" ? "across" : "down"}, so it can't stretch that way.`,
        { key: "refused.stretchNone", values: { name: object.name } },
      );
    }
    at = tidy((longest.from + longest.to) / 2);
  }
  const d = stretchedPath(object.d, object.transform, axis, at, by);
  const band = cutOf(onArtboard(object.d, object.transform), axis, at).band;
  const operations: Operation[] = [
    {
      type: "update-object",
      id,
      patch: {
        d,
        ...(object.generator ? { generator: undefined } : {}),
        ...(object.constraints
          ? { constraints: restated(object.constraints, d) }
          : {}),
      },
    },
  ];
  // A path that a line crosses has a box.
  const before = boxOfIds(document, [id]) as Bounds;
  const group = object.group ? document.groups?.[object.group] : undefined;
  if (group?.topper) {
    // The stakes are the lowest part of the topper, as long as its numbers say.
    const bottom = before.y + before.height;
    const inStakes =
      axis === "y" && at > bottom - group.topper.stakeLength && at < bottom;
    const topper = {
      ...group.topper,
      stakeLength: tidy(group.topper.stakeLength + by),
    };
    operations.push({
      type: "update-group",
      id: group.id,
      patch: {
        topper: inStakes && !topperProblem(topper) ? topper : undefined,
      },
    });
  }
  const after = boxOfIds(applyAll(document, operations).document, [
    id,
  ]) as Bounds;
  const length = (box: Bounds) => tidy(axis === "x" ? box.width : box.height);
  return {
    label: `Stretch ${object.name}`,
    operations,
    at,
    band,
    size: { before: length(before), after: length(after) },
  };
}
