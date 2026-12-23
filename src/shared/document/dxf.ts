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

/** The longest line of a curve on the artboard, in mm, so that a laser follows it without corners. */
export const STEP = 0.25;

/** How far a line of a curve lies from it on the artboard at most, in mm: less than a laser is wide. */
export const OFF = 0.02;

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

function apply(matrix: Matrix, [x, y]: Point): Point {
  return [
    matrix[0] * x + matrix[2] * y + matrix[4],
    matrix[1] * x + matrix[3] * y + matrix[5],
  ];
}

/**
 * How much a transform enlarges a shape at most, as a power of two, so that the lines
 * of its curves are as fine on the artboard as those of a shape drawn there at that
 * size, and a drag of its size reads them anew only now and then. A shape that keeps its
 * size has 1: a turn, whose matrix is rounded, among them.
 */
function enlarged([a, b, c, d]: Matrix): number {
  const squares = a * a + b * b + c * c + d * d;
  const area = a * d - b * c;
  const most = Math.sqrt(
    (squares + Math.sqrt(Math.max(0, squares * squares - 4 * area * area))) / 2,
  );
  const power = Math.ceil(Math.log2(most) - 0.01);
  return 2 ** Math.min(20, Math.max(-20, power));
}

/**
 * The points of a cubic curve of a shape that the artboard shows so much larger: as many
 * as its length needs, and as its bends need to lie no farther than OFF from it, which
 * the second differences of its points bound.
 */
function curve(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  scale: number,
): Point[] {
  const reach =
    Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) +
    Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) +
    Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const bend = Math.max(
    Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]),
    Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1]),
  );
  const steps = Math.max(
    2,
    Math.min(256, Math.ceil((reach * scale) / STEP)),
    Math.ceil(Math.sqrt((0.75 * bend * scale) / OFF)),
  );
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

/** How many lines an arc takes by its radius on the artboard, in mm, and how far it goes round, in degrees. */
function arcSteps(radius: number, degrees: number): number {
  const angle = (degrees * Math.PI) / 180;
  return Math.max(
    4,
    Math.ceil((radius * angle) / STEP),
    radius > OFF ? Math.ceil(angle / (2 * Math.acos(1 - OFF / radius))) : 0,
  );
}

/**
 * The outline of a shape in its own coordinates, as polylines and whether each closes,
 * its curves as fine as the artboard needs them: a text that is scaled by its transform,
 * or a drawing in units of its own, went to the laser as a polygon otherwise.
 */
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
    const scale = enlarged(object.transform);
    for (const arc of corners) {
      const steps = arcSteps(
        Math.max(arc.rx, arc.ry) * scale,
        arc.to - arc.from,
      );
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
    linesOf.set(object, keptLines(enlarged(object.transform))(d));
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
type KeptLines = (d: string) => { points: Point[]; closed: boolean }[] | null;
const keptByScale = new Map<number, KeptLines>();

/** The outlines of path data as polylines keeps them, for each size that the artboard shows them at. */
function keptLines(scale: number): KeptLines {
  let known = keptByScale.get(scale);
  if (!known) {
    known = kept(
      (d) => {
        const lines = pathLines(d, scale);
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
    keptByScale.set(scale, known);
  }
  return known;
}

/** The polylines of path data that the artboard shows so much larger; null for data that isn't a path of SVG. */
function pathLines(
  d: string,
  scale: number,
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
          ...curve(from.at, from.out as Point, to.in as Point, to.at, scale),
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

/** The outlines of an object as a machine makes them: with its holding tabs, where it has some; null without any. */
export function outlinesToMake(
  object: DrawObject,
): { points: Point[]; closed: boolean }[] | null {
  return object.tabs ? tabbedPolylines(object, object.tabs) : polylines(object);
}

/**
 * A name of a layer as DXF takes it: letters, digits, - and _, without spaces. Programs
 * that read DXF don't tell its capitals from its small letters.
 */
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
  const taken = new Set<string>();
  for (const layer of visible) {
    let name = dxfName(layer.name);
    let number = 2;
    while (taken.has(name.toLowerCase())) {
      name = `${dxfName(layer.name).slice(0, 28)}_${number}`;
      number += 1;
    }
    taken.add(name.toLowerCase());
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
