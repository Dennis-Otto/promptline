/**
 * The document as DXF, for the programs of lasers that read it rather than SVG: in mm,
 * as AutoCAD R12 writes it, which every one of them reads; each visible layer a layer
 * of DXF under its name, in a colour of its process; each shape a closed or open
 * polyline, its curves in short lines; y upward, as DXF measures it. Pictures and
 * texts without an outline stay out, and the export says which.
 */

import { kept, POINT_BYTES } from "../kept.ts";
import type { Document, DrawObject, Id, Matrix, Process } from "./model.ts";
import { parsePath } from "./path-data.ts";
import { tabbedPolylines } from "./tabs.ts";

type Point = readonly [number, number];

/** The colours of AutoCAD for the processes: red cuts, yellow scores, blue engraves. */
const COLORS: Record<Process, number> = {
  cut: 1,
  score: 2,
  "engrave-vector": 5,
  "engrave-raster": 4,
  "print-and-cut": 3,
  none: 8,
};

/** The longest line of a curve, in mm, so that a laser follows it without corners. */
export const STEP = 0.25;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

function apply(matrix: Matrix, [x, y]: Point): Point {
  return [
    matrix[0] * x + matrix[2] * y + matrix[4],
    matrix[1] * x + matrix[3] * y + matrix[5],
  ];
}

/** The points of a cubic curve, as many as its length needs in lines of a step at most. */
function curve(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  longest: number,
): Point[] {
  const reach =
    Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) +
    Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) +
    Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const steps = Math.min(256, Math.max(2, Math.ceil(reach / longest)));
  const points: Point[] = [];
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const u = 1 - t;
    points.push([
      u * u * u * p0[0] +
        3 * u * u * t * p1[0] +
        3 * u * t * t * p2[0] +
        t * t * t * p3[0],
      u * u * u * p0[1] +
        3 * u * u * t * p1[1] +
        3 * u * t * t * p2[1] +
        t * t * t * p3[1],
    ]);
  }
  return points;
}

/** The outline of a shape in its own coordinates, as polylines and whether each closes. */
export function polylines(
  object: DrawObject,
): { points: Point[]; closed: boolean }[] | null {
  if (object.kind === "rect" && object.cornerRadius <= 0) {
    return [
      {
        points: [
          [0, 0],
          [object.width, 0],
          [object.width, object.height],
          [0, object.height],
        ],
        closed: true,
      },
    ];
  }
  if (object.kind === "rect" || object.kind === "ellipse") {
    // Round corners and ellipses as arcs of short lines, as many as their size needs.
    const corners =
      object.kind === "ellipse"
        ? [
            {
              cx: 0,
              cy: 0,
              rx: object.radiusX,
              ry: object.radiusY,
              from: 0,
              to: 360,
            },
          ]
        : (() => {
            const r = Math.min(
              object.cornerRadius,
              object.width / 2,
              object.height / 2,
            );
            const { width: w, height: h } = object;
            return [
              { cx: w - r, cy: r, rx: r, ry: r, from: 270, to: 360 },
              { cx: w - r, cy: h - r, rx: r, ry: r, from: 0, to: 90 },
              { cx: r, cy: h - r, rx: r, ry: r, from: 90, to: 180 },
              { cx: r, cy: r, rx: r, ry: r, from: 180, to: 270 },
            ];
          })();
    const points: Point[] = [];
    for (const arc of corners) {
      const length =
        (Math.max(arc.rx, arc.ry) * Math.PI * (arc.to - arc.from)) / 180;
      const steps = Math.max(4, Math.ceil(length / STEP));
      for (let step = 0; step <= steps; step += 1) {
        if (object.kind === "ellipse" && step === steps) {
          continue;
        }
        const angle =
          ((arc.from + ((arc.to - arc.from) * step) / steps) * Math.PI) / 180;
        points.push([
          arc.cx + arc.rx * Math.cos(angle),
          arc.cy + arc.ry * Math.sin(angle),
        ]);
      }
    }
    return [{ points, closed: true }];
  }
  const d =
    object.kind === "path" || object.kind === "text" ? object.d : undefined;
  if (!d) {
    return null;
  }
  // An object is never changed, only replaced: its outline is kept with it, also
  // where a drawing has more paths than keptLines keeps, as the price and the check
  // ask for every path of the drawing after each change.
  if (!linesOf.has(object)) {
    linesOf.set(object, keptLines(d));
  }
  return linesOf.get(object) as { points: Point[]; closed: boolean }[] | null;
}

/** The outlines of each path and text, by the object, for as long as it is there. */
const linesOf = new WeakMap<
  DrawObject,
  { points: Point[]; closed: boolean }[] | null
>();

/** About how many bytes outlines take, by their points; none for what draws none. */
export function linesBytes(
  lines: readonly { readonly points: readonly unknown[] }[] | null,
): number {
  return (lines ?? []).reduce(
    (sum, { points }) => sum + points.length * POINT_BYTES,
    0,
  );
}

/**
 * How many outlines of path data polylines keeps, by their data: the inspector, the
 * check and the nesting ask for the same paths again and again, and a move or a turn
 * of an object leaves its data as it was; as many as a large drawing has paths. Kept
 * frozen, as each caller shares them.
 */
const KEPT_LINES = 20_000;
const keptLines = kept(
  (d) => {
    const lines = pathLines(d);
    return lines
      ? (Object.freeze(
          lines.map((line) =>
            Object.freeze({ ...line, points: Object.freeze(line.points) }),
          ),
        ) as unknown as { points: Point[]; closed: boolean }[])
      : null;
  },
  KEPT_LINES,
  linesBytes,
);

/** The polylines of path data, their lines a step at most; null for data that isn't a path of SVG. */
function pathLines(
  d: string,
  longest = STEP,
): { points: Point[]; closed: boolean }[] | null {
  const parts = parsePath(d);
  if (!parts) {
    return null;
  }
  return parts.map((part) => {
    const anchors = part.anchors;
    // Each part starts with the point of its move.
    const points: Point[] = [(anchors[0] as (typeof anchors)[number]).at];
    const segments = part.closed ? anchors.length : anchors.length - 1;
    for (let at = 0; at < segments; at += 1) {
      const from = anchors[at] as (typeof anchors)[number];
      const to = anchors[(at + 1) % anchors.length] as (typeof anchors)[number];
      if (from.out || to.in) {
        // The reader gives each curve both of its handles.
        points.push(
          ...curve(from.at, from.out as Point, to.in as Point, to.at, longest),
        );
      } else {
        points.push(to.at);
      }
    }
    // A closed part ends on its start, which the closed polyline joins by itself.
    if (part.closed && points.length > 1) {
      points.pop();
    }
    return { points, closed: part.closed };
  });
}

/**
 * The outlines of an object for a file of a machine, in its own coordinates: with its
 * holding tabs, and its curves in lines as short on the artboard as STEP says, also
 * where its transform makes it larger, as that of a text scaled on the canvas does.
 */
export function outlinesToMake(
  object: DrawObject,
): { points: Point[]; closed: boolean }[] | null {
  if (object.tabs) {
    return tabbedPolylines(object, object.tabs);
  }
  const [a, b, c, d] = object.transform;
  const scale = Math.max(Math.hypot(a, b), Math.hypot(c, d));
  return (object.kind === "text" || object.kind === "path") &&
    object.d &&
    scale > 1 + 1e-9
    ? pathLines(object.d, STEP / scale)
    : polylines(object);
}

/** A name of a layer as DXF takes it: letters, digits, - and _, without spaces. */
export function dxfName(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 31) || "Layer";
}

/**
 * The document as DXF reads it, which leaves its pictures out: its pictures without
 * their pixels, and without its fonts, its photo of the bed and its style reference,
 * so that it goes to the thread of the work small and at once.
 */
export function withoutPixels(document: Document): Document {
  // Made from the entries, which defines each id as a key of its own: an assignment of
  // the id "__proto__" would set the prototype of the record and lose the object.
  const objects: Record<Id, DrawObject> = Object.fromEntries(
    Object.entries(document.objects).map(([id, object]): [Id, DrawObject] => {
      if (object.kind !== "image") {
        return [id, object];
      }
      const { original: _original, unscaled: _unscaled, ...picture } = object;
      return [id, { ...picture, src: "" }];
    }),
  );
  const { fonts: _fonts, styleReference: _reference, ...rest } = document;
  return {
    ...rest,
    objects,
    ...(document.bed ? { bed: { ...document.bed, photo: undefined } } : {}),
  };
}

/** The document as a file of DXF, and the names of the objects that it left out. */
export function documentDxf(document: Document): {
  dxf: string;
  skipped: string[];
} {
  const height = document.artboard.height;
  const lines: string[] = [];
  const pair = (code: number, value: string | number) => {
    lines.push(String(code), String(value));
  };
  const visible = document.layers.filter((layer) => layer.visible);
  const names = new Map<string, string>();
  for (const layer of visible) {
    let name = dxfName(layer.name);
    let number = 2;
    while ([...names.values()].includes(name)) {
      name = `${dxfName(layer.name).slice(0, 28)}_${number}`;
      number += 1;
    }
    names.set(layer.id, name);
  }
  pair(0, "SECTION");
  pair(2, "HEADER");
  pair(9, "$ACADVER");
  pair(1, "AC1009");
  pair(9, "$INSUNITS");
  pair(70, 4);
  pair(0, "ENDSEC");
  pair(0, "SECTION");
  pair(2, "TABLES");
  pair(0, "TABLE");
  pair(2, "LAYER");
  pair(70, visible.length);
  for (const layer of visible) {
    pair(0, "LAYER");
    pair(2, names.get(layer.id) as string);
    pair(70, 0);
    pair(62, COLORS[layer.process]);
    pair(6, "CONTINUOUS");
  }
  pair(0, "ENDTAB");
  pair(0, "ENDSEC");
  pair(0, "SECTION");
  pair(2, "ENTITIES");
  const skipped: string[] = [];
  for (const layer of visible) {
    for (const id of layer.objects) {
      const object = document.objects[id] as DrawObject;
      const outlines = outlinesToMake(object);
      if (!outlines) {
        skipped.push(object.name);
        continue;
      }
      const color = COLORS[object.process ?? layer.process];
      for (const outline of outlines) {
        pair(0, "POLYLINE");
        pair(8, names.get(layer.id) as string);
        pair(62, color);
        pair(66, 1);
        pair(70, outline.closed ? 1 : 0);
        for (const point of outline.points) {
          const [x, y] = apply(object.transform, point);
          pair(0, "VERTEX");
          pair(8, names.get(layer.id) as string);
          pair(10, tidy(x));
          pair(20, tidy(height - y));
        }
        pair(0, "SEQEND");
        pair(8, names.get(layer.id) as string);
      }
    }
  }
  pair(0, "ENDSEC");
  pair(0, "EOF");
  return { dxf: `${lines.join("\n")}\n`, skipped };
}
