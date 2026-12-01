/**
 * Editing the points of a path, as in the programs of drawing: each point of each
 * part of the path, which a drag moves with its handles; the two handles of a curve,
 * which set its direction and how tight it is, mirrored unless Alt; a double click
 * that makes a corner a curve or a curve a corner, or adds a point on a segment; and
 * Delete, which takes a point away. A rectangle or an ellipse becomes a path first.
 * The points are in the path's own coordinates, as its data has them. As plain
 * functions, so that the tests run them without a canvas.
 */
import type {
  Document,
  DrawObject,
  Id,
  Matrix,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  type Anchor,
  arcCurves,
  type Draft,
  type Point,
  parsePath,
} from "../../shared/document/path-data.ts";
import { pathData } from "./pen.ts";

export { arcCurves, parsePath };

import type { Edit } from "./shapes.ts";

/** A point of the path by its part and its place, and what of it: the point or a handle. */
export interface PointRef {
  readonly part: number;
  readonly index: number;
  readonly what: "at" | "in" | "out";
}

/** Numbers of the data to a ten-thousandth of a mm, as the pen writes them. */
function tidy(point: Point): Point {
  return [
    Math.round(point[0] * 10_000) / 10_000 + 0,
    Math.round(point[1] * 10_000) / 10_000 + 0,
  ];
}

/** The parts as path data again. */
export function toPathData(parts: readonly Draft[]): string {
  return parts
    .filter((part) => part.anchors.length > 0)
    .map((part) =>
      pathData({
        closed: part.closed,
        anchors: part.anchors.map((anchor) => ({
          at: tidy(anchor.at),
          ...(anchor.in ? { in: tidy(anchor.in) } : {}),
          ...(anchor.out ? { out: tidy(anchor.out) } : {}),
        })),
      }),
    )
    .join(" ");
}

/** How far a handle of a quarter of an ellipse reaches, as a share of its radius. */
const KAPPA = 0.5522847498;

/** The outline of a rectangle or an ellipse as path data in its own coordinates; null for others. */
export function shapePath(object: DrawObject): string | null {
  if (object.kind === "ellipse") {
    const { radiusX: rx, radiusY: ry } = object;
    const [kx, ky] = [rx * KAPPA, ry * KAPPA];
    return toPathData([
      {
        closed: true,
        anchors: [
          { at: [rx, 0], in: [rx, -ky], out: [rx, ky] },
          { at: [0, ry], in: [kx, ry], out: [-kx, ry] },
          { at: [-rx, 0], in: [-rx, ky], out: [-rx, -ky] },
          { at: [0, -ry], in: [-kx, -ry], out: [kx, -ry] },
        ],
      },
    ]);
  }
  if (object.kind !== "rect") {
    return null;
  }
  const { width: w, height: h } = object;
  const r = Math.min(object.cornerRadius, w / 2, h / 2);
  if (r <= 0) {
    return toPathData([
      {
        closed: true,
        anchors: [
          { at: [0, 0] },
          { at: [w, 0] },
          { at: [w, h] },
          { at: [0, h] },
        ],
      },
    ]);
  }
  const k = r * (1 - KAPPA);
  const anchors: Anchor[] = [
    { at: [r, 0], in: [k, 0] },
    { at: [w - r, 0], out: [w - k, 0] },
    { at: [w, r], in: [w, k] },
    { at: [w, h - r], out: [w, h - k] },
    { at: [w - r, h], in: [w - k, h] },
    { at: [r, h], out: [k, h] },
    { at: [0, h - r], in: [0, h - k] },
    { at: [0, r], out: [0, k] },
  ];
  return toPathData([{ closed: true, anchors }]);
}

/**
 * The step that makes a rectangle or an ellipse a path of the same outline, in its
 * place, with its id, its name, its style, its process and its group; null for
 * anything else.
 */
export function convertEdit(document: Document, id: Id): Edit | null {
  const object = document.objects[id];
  const d = object ? shapePath(object) : null;
  if (!(object && d)) {
    return null;
  }
  const layer = document.layers.find((each) =>
    each.objects.includes(id),
  ) as Document["layers"][number];
  const {
    width: _w,
    height: _h,
    cornerRadius: _c,
    radiusX: _x,
    radiusY: _y,
    kind: _k,
    ...rest
  } = object as DrawObject & Record<string, unknown>;
  const operations: Operation[] = [
    { type: "remove-object", id },
    {
      type: "add-object",
      layer: layer.id,
      index: layer.objects.indexOf(id),
      object: {
        ...(rest as Omit<DrawObject, "kind">),
        kind: "path",
        d,
      } as DrawObject,
    },
  ];
  return { label: `Convert ${object.name} to a path`, operations };
}

/** A point of the artboard in the coordinates of a transform, or null where it has no inverse. */
export function toLocal(matrix: Matrix, point: Point): Point | null {
  const [a, b, c, d, e, f] = matrix;
  const determinant = a * d - b * c;
  if (determinant === 0) {
    return null;
  }
  const dx = point[0] - e;
  const dy = point[1] - f;
  return [(d * dx - c * dy) / determinant, (a * dy - b * dx) / determinant];
}

/** A point in the coordinates of a transform on the artboard. */
export function toWorld(matrix: Matrix, [x, y]: Point): Point {
  return [
    matrix[0] * x + matrix[2] * y + matrix[4],
    matrix[1] * x + matrix[3] * y + matrix[5],
  ];
}

/**
 * The point or handle within the tolerance of a point: the handles of the selected
 * point first, as they lie over others; null where there is none.
 */
export function pointAt(
  parts: readonly Draft[],
  point: Point,
  tolerance: number,
  selected: PointRef | null,
): PointRef | null {
  const hit = (at: Point | undefined) =>
    at !== undefined &&
    Math.hypot(at[0] - point[0], at[1] - point[1]) <= tolerance;
  if (selected) {
    const anchor = parts[selected.part]?.anchors[selected.index];
    for (const what of ["in", "out"] as const) {
      if (anchor && hit(anchor[what])) {
        return { ...selected, what };
      }
    }
  }
  for (const [part, each] of parts.entries()) {
    for (const [index, anchor] of each.anchors.entries()) {
      if (hit(anchor.at)) {
        return { part, index, what: "at" };
      }
    }
  }
  return null;
}

function replaced(
  parts: readonly Draft[],
  ref: PointRef,
  change: (anchor: Anchor) => Anchor,
): Draft[] {
  return parts.map((part, at) =>
    at === ref.part
      ? {
          ...part,
          anchors: part.anchors.map((anchor, index) =>
            index === ref.index ? change(anchor) : anchor,
          ),
        }
      : part,
  );
}

const shift = (point: Point, dx: number, dy: number): Point => [
  point[0] + dx,
  point[1] + dy,
];

/**
 * The parts with a point dragged to a place: the point with its handles; a handle
 * alone, and its other one mirrored in direction, keeping its length, unless free.
 */
export function dragPoint(
  parts: readonly Draft[],
  ref: PointRef,
  to: Point,
  free: boolean,
): Draft[] {
  return replaced(parts, ref, (anchor) => {
    if (ref.what === "at") {
      const dx = to[0] - anchor.at[0];
      const dy = to[1] - anchor.at[1];
      return {
        at: to,
        ...(anchor.in ? { in: shift(anchor.in, dx, dy) } : {}),
        ...(anchor.out ? { out: shift(anchor.out, dx, dy) } : {}),
      } as Anchor;
    }
    const other = ref.what === "in" ? "out" : "in";
    const opposite = anchor[other];
    if (free || !opposite) {
      return { ...anchor, [ref.what]: to };
    }
    const length = Math.hypot(
      opposite[0] - anchor.at[0],
      opposite[1] - anchor.at[1],
    );
    const dx = to[0] - anchor.at[0];
    const dy = to[1] - anchor.at[1];
    const reach = Math.hypot(dx, dy) || 1;
    return {
      ...anchor,
      [ref.what]: to,
      [other]: [
        anchor.at[0] - (dx / reach) * length,
        anchor.at[1] - (dy / reach) * length,
      ],
    };
  });
}

/**
 * The parts with a corner made a curve, its handles along the line between the
 * points beside it, a third of the way to each; or a curve made a corner.
 */
export function toggleSmooth(parts: readonly Draft[], ref: PointRef): Draft[] {
  const part = parts[ref.part] as Draft;
  const count = part.anchors.length;
  const anchor = part.anchors[ref.index] as Anchor;
  if (anchor.in || anchor.out) {
    return replaced(parts, ref, (each) => ({ at: each.at }));
  }
  const wrap = (index: number) =>
    part.closed ? part.anchors[(index + count) % count] : part.anchors[index];
  const before = wrap(ref.index - 1)?.at ?? anchor.at;
  const after = wrap(ref.index + 1)?.at ?? anchor.at;
  const dx = after[0] - before[0];
  const dy = after[1] - before[1];
  const length = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / length, dy / length];
  const back =
    Math.hypot(anchor.at[0] - before[0], anchor.at[1] - before[1]) / 3 || 1;
  const ahead =
    Math.hypot(after[0] - anchor.at[0], after[1] - anchor.at[1]) / 3 || 1;
  return replaced(parts, ref, (each) => ({
    at: each.at,
    in: [each.at[0] - ux * back, each.at[1] - uy * back],
    out: [each.at[0] + ux * ahead, each.at[1] + uy * ahead],
  }));
}

/** The parts without a point; null where its part would keep fewer than two. */
export function removePoint(
  parts: readonly Draft[],
  ref: PointRef,
): Draft[] | null {
  const part = parts[ref.part] as Draft;
  if (part.anchors.length <= 2) {
    return null;
  }
  return parts.map((each, at) =>
    at === ref.part
      ? {
          ...each,
          anchors: each.anchors.filter((_, index) => index !== ref.index),
        }
      : each,
  );
}

function lerp(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The point of a segment at t, its four points as a cubic curve does. */
function bezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const a = lerp(p0, p1, t);
  const b = lerp(p1, p2, t);
  const c = lerp(p2, p3, t);
  return lerp(lerp(a, b, t), lerp(b, c, t), t);
}

/**
 * The parts with a point added on the segment nearest to a point within the
 * tolerance, the curve split where it is, its shape unchanged; and the new point.
 * Null where no segment is near.
 */
export function insertPoint(
  parts: readonly Draft[],
  point: Point,
  tolerance: number,
): { parts: Draft[]; ref: PointRef } | null {
  let best: {
    part: number;
    index: number;
    t: number;
    distance: number;
  } | null = null;
  for (const [partIndex, part] of parts.entries()) {
    const count = part.anchors.length;
    const segments = part.closed ? count : count - 1;
    for (let index = 0; index < segments; index += 1) {
      const from = part.anchors[index] as Anchor;
      const to = part.anchors[(index + 1) % count] as Anchor;
      for (let step = 1; step < 64; step += 1) {
        const t = step / 64;
        const at = bezier(
          from.at,
          from.out ?? from.at,
          to.in ?? to.at,
          to.at,
          t,
        );
        const distance = Math.hypot(at[0] - point[0], at[1] - point[1]);
        if (distance <= tolerance && (!best || distance < best.distance)) {
          best = { part: partIndex, index, t, distance };
        }
      }
    }
  }
  if (!best) {
    return null;
  }
  const { part: partIndex, index, t } = best;
  const part = parts[partIndex] as Draft;
  const count = part.anchors.length;
  const from = part.anchors[index] as Anchor;
  const next = (index + 1) % count;
  const to = part.anchors[next] as Anchor;
  let anchors: Anchor[];
  if (!(from.out || to.in)) {
    anchors = [...part.anchors];
    anchors.splice(index + 1, 0, { at: lerp(from.at, to.at, t) });
  } else {
    // De Casteljau: the curve splits at t into two that make the same shape.
    const p0 = from.at;
    const p1 = from.out ?? from.at;
    const p2 = to.in ?? to.at;
    const p3 = to.at;
    const a = lerp(p0, p1, t);
    const b = lerp(p1, p2, t);
    const c = lerp(p2, p3, t);
    const ab = lerp(a, b, t);
    const bc = lerp(b, c, t);
    const middle = lerp(ab, bc, t);
    anchors = part.anchors.map((anchor, at) =>
      at === index
        ? { ...anchor, out: a }
        : at === next
          ? { ...anchor, in: c }
          : anchor,
    );
    anchors.splice(index + 1, 0, { at: middle, in: ab, out: bc });
  }
  return {
    parts: parts.map((each, at) =>
      at === partIndex ? { ...each, anchors } : each,
    ),
    ref: { part: partIndex, index: index + 1, what: "at" },
  };
}

/** The step that gives a path its edited points; null where they stay as they are. */
export function pointsEdit(
  document: Document,
  id: Id,
  parts: readonly Draft[],
  label: string,
): Edit | null {
  const object = document.objects[id];
  const d = toPathData(parts);
  if (object?.kind !== "path" || object.d === d || d === "") {
    return null;
  }
  // Its points moved by hand, a parametric shape is a plain path from then on.
  const patch = object.generator ? { d, generator: undefined } : { d };
  return { label, operations: [{ type: "update-object", id, patch }] };
}
