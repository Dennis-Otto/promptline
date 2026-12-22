/**
 * Shapes out of a DXF file, as the programs of lasers and of CAD write them: lines,
 * polylines with their arcs, circles, arcs, whole ellipses and splines, in mm from the
 * units of the file, y turned downward, the drawing moved to the top left corner. Each
 * keeps the colour of its layer or its own as the colour of its outline. What it can't
 * draw, such as text, hatches and blocks, it counts, so that the user learns of it. As
 * plain functions, so that the tests run them without a file.
 */
import { boxOfObjects } from "./measure.ts";
import type { DrawObject, Matrix } from "./model.ts";
import {
  type ImportedShape,
  MAX_ELEMENTS,
  type SvgImport,
} from "./svg-import.ts";

type Point = readonly [number, number];

/** The mm of the units of $INSUNITS; mm where the file says none, as lasers take it. */
const UNITS: Record<number, number> = {
  1: 25.4,
  2: 304.8,
  4: 1,
  5: 10,
  6: 1000,
};

/** The colours of AutoCAD that a laser tells apart, by their number; black otherwise. */
const COLORS: Record<number, string> = {
  1: "#ff0000",
  2: "#ffff00",
  3: "#00ff00",
  4: "#00ffff",
  5: "#0000ff",
  6: "#ff00ff",
  8: "#808080",
  9: "#c0c0c0",
};

/** The numbers of a colour that say to take that of the layer, or of the block that holds the entity. */
const BY_LAYER = 256;
const BY_BLOCK = 0;

/** The longest line of a spline, as a share of the length of its control points. */
const STEPS_PER_SPAN = 16;

interface Entity {
  readonly type: string;
  readonly codes: readonly (readonly [number, string])[];
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The pairs of codes and values of a file of DXF, up to its end: empty lines may follow it. */
function pairsOf(text: string): [number, string][] {
  const lines = text.split(/\r?\n/);
  const pairs: [number, string][] = [];
  for (let at = 0; at + 1 < lines.length; at += 2) {
    const code = Number.parseInt((lines[at] as string).trim(), 10);
    if (Number.isNaN(code)) {
      throw new Error("The file is no DXF: a code of a group isn't a number.");
    }
    const value = (lines[at + 1] as string).trim();
    if (code === 0 && value === "EOF") {
      break;
    }
    pairs.push([code, value]);
  }
  return pairs;
}

function first(entity: Entity, code: number, fallback = 0): number {
  const found = entity.codes.find(([each]) => each === code);
  const value = found ? Number.parseFloat(found[1]) : fallback;
  return Number.isFinite(value) ? value : fallback;
}

function all(entity: Entity, code: number): number[] {
  return entity.codes
    .filter(([each]) => each === code)
    .map(([, value]) => Number.parseFloat(value))
    .map((value) => (Number.isFinite(value) ? value : 0));
}

/** The command of the arc of a bulge between two points in mm, before its end point. */
function bulgeArc(from: Point, to: Point, bulge: number): string {
  const chord = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const radius = (chord * (1 + bulge * bulge)) / (4 * Math.abs(bulge));
  // A bulge turns counter-clockwise where positive, which stays so once y turns down.
  return `A${tidy(radius)} ${tidy(radius)} 0 ${Math.abs(bulge) > 1 ? 1 : 0} ${bulge > 0 ? 0 : 1} `;
}

/** A vertex of a polyline, and the bulge of the segment that it starts. */
interface Vertex {
  readonly at: Point;
  bulge: number;
}

/** The outline through vertices with their bulges, as path data with y turned down. */
function polylineData(
  vertices: readonly Vertex[],
  closed: boolean,
  place: (point: Point) => Point,
): string | null {
  if (vertices.length < 2) {
    return null;
  }
  const start = place((vertices[0] as Vertex).at);
  let d = `M${tidy(start[0])} ${tidy(start[1])}`;
  const count = closed ? vertices.length : vertices.length - 1;
  for (let at = 0; at < count; at += 1) {
    const from = vertices[at] as Vertex;
    const to = vertices[(at + 1) % vertices.length] as Vertex;
    const end = place(to.at);
    const arc =
      Math.abs(from.bulge) > 1e-9
        ? bulgeArc(place(from.at), end, from.bulge)
        : "L";
    d += ` ${arc}${tidy(end[0])} ${tidy(end[1])}`;
  }
  return closed ? `${d} Z` : d;
}

/** The vertices of a polyline with their bulges as they turn once x counts the other way. */
function mirrored(vertices: readonly Vertex[]): Vertex[] {
  return vertices.map(({ at, bulge }) => ({ at, bulge: -bulge }));
}

/** The points of a B-spline of a degree, its knots and weights, sampled evenly. */
export function splinePoints(
  degree: number,
  knots: readonly number[],
  controls: readonly Point[],
  weights: readonly number[] = [],
): Point[] {
  const n = controls.length;
  if (degree < 1 || n <= degree || knots.length !== n + degree + 1) {
    return [];
  }
  const low = knots[degree] as number;
  const high = knots[n] as number;
  const steps = Math.min(4096, (n - degree) * STEPS_PER_SPAN);
  const points: Point[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const t = low + ((high - low) * step) / steps;
    // The span of t, the last one for its end.
    let span = degree;
    while (span < n - 1 && t >= (knots[span + 1] as number)) {
      span += 1;
    }
    // De Boor's algorithm, in homogeneous coordinates for the weights.
    const d = Array.from({ length: degree + 1 }, (_, j) => {
      const index = span - degree + j;
      const weight = weights[index] ?? 1;
      const [x, y] = controls[index] as Point;
      return [x * weight, y * weight, weight];
    });
    for (let r = 1; r <= degree; r += 1) {
      for (let j = degree; j >= r; j -= 1) {
        const index = span - degree + j;
        const left = knots[index] as number;
        const right = knots[index + degree - r + 1] as number;
        const alpha = right === left ? 0 : (t - left) / (right - left);
        const a = d[j - 1] as number[];
        const b = d[j] as number[];
        d[j] = b.map(
          (value, k) => (1 - alpha) * (a[k] as number) + alpha * value,
        );
      }
    }
    const [x, y, w] = d[degree] as [number, number, number];
    points.push([x / w, y / w]);
  }
  return points;
}

/** The shapes of a file of DXF in mm, and the kinds of entities that it left out. */
export function importDxf(text: string): SvgImport {
  const pairs = pairsOf(text);
  let units = 1;
  const layerColors = new Map<string, number>();
  const entities: Entity[] = [];
  let section = "";
  let current: { type: string; codes: [number, string][] } | null = null;
  let inLayerTable = false;
  let layer: { name: string; color: number } | null = null;
  // The value of the pair after one, or nothing at the end of the file.
  const after = (at: number) => pairs[at + 1]?.[1] ?? "";
  for (let at = 0; at < pairs.length; at += 1) {
    const [code, value] = pairs[at] as [number, string];
    if (code === 0 && value === "SECTION") {
      section = after(at);
      continue;
    }
    if (code === 0 && value === "ENDSEC") {
      section = "";
      continue;
    }
    if (section === "HEADER" && code === 9 && value === "$INSUNITS") {
      units = UNITS[Number(after(at))] ?? 1;
      continue;
    }
    if (section === "TABLES") {
      if (code === 0) {
        if (layer) {
          layerColors.set(layer.name, layer.color);
        }
        layer = null;
        if (value === "TABLE") {
          inLayerTable = after(at) === "LAYER";
        } else if (value === "LAYER" && inLayerTable) {
          layer = { name: "", color: 7 };
        }
      } else if (layer && code === 2) {
        layer.name = value;
      } else if (layer && code === 62) {
        layer.color = Math.abs(Number(value));
      }
      continue;
    }
    if (section === "ENTITIES") {
      if (code === 0) {
        current = { type: value, codes: [] };
        entities.push(current);
        if (entities.length > MAX_ELEMENTS) {
          throw new Error(
            `The file has more than ${MAX_ELEMENTS} entities, more than an import takes.`,
          );
        }
      } else {
        current?.codes.push([code, value]);
      }
    }
  }

  // The entities in mm, y turned down, before the drawing moves to the corner.
  const shapes: ImportedShape[] = [];
  const skipped = new Set<string>();
  const counts: Record<string, number> = {};
  const nameOf = (kind: string) => {
    counts[kind] = (counts[kind] ?? 0) + 1;
    return `${kind} ${counts[kind]}`;
  };
  const place = ([x, y]: Point): Point => [x * units, -y * units];
  // A circle, an arc or a polyline that was mirrored in the program of CAD says so by a
  // direction down out of the drawing, and counts x the other way.
  const facesDown = (entity: Entity) => first(entity, 230, 1) < 0;
  const placeOf = (entity: Entity): ((point: Point) => Point) => {
    // Asked once: a look through the values of a long polyline for each of its points
    // took minutes.
    const down = facesDown(entity);
    return ([x, y]) => place([down ? -x : x, y]);
  };
  const styleOf = (entity: Entity) => {
    const own = Math.abs(first(entity, 62, BY_LAYER));
    const layerName = entity.codes.find(([code]) => code === 8)?.[1] ?? "0";
    const number =
      own === BY_LAYER || own === BY_BLOCK
        ? (layerColors.get(layerName) ?? 7)
        : own;
    return {
      fill: null,
      stroke: COLORS[number] ?? "#000000",
      strokeWidth: 0.1,
    };
  };
  const path = (entity: Entity, kind: string, d: string | null) => {
    if (d) {
      shapes.push({
        kind: "path",
        name: nameOf(kind),
        transform: [1, 0, 0, 1, 0, 0],
        style: styleOf(entity),
        d,
      });
    }
  };
  for (let at = 0; at < entities.length; at += 1) {
    const entity = entities[at] as Entity;
    switch (entity.type) {
      case "LINE": {
        const from = place([first(entity, 10), first(entity, 20)]);
        const to = place([first(entity, 11), first(entity, 21)]);
        path(
          entity,
          "Line",
          `M${tidy(from[0])} ${tidy(from[1])} L${tidy(to[0])} ${tidy(to[1])}`,
        );
        break;
      }
      case "LWPOLYLINE": {
        // Each vertex: its x, its y, and the bulge of the segment that it starts.
        const vertices: Vertex[] = [];
        let x = 0;
        for (const [code, value] of entity.codes) {
          if (code === 10) {
            x = Number.parseFloat(value);
          } else if (code === 20) {
            vertices.push({ at: [x, Number.parseFloat(value)], bulge: 0 });
          } else if (code === 42 && vertices.length > 0) {
            const last = vertices.at(-1) as Vertex;
            last.bulge = Number.parseFloat(value);
          }
        }
        const closed = (first(entity, 70) & 1) === 1;
        path(
          entity,
          "Polyline",
          polylineData(
            facesDown(entity) ? mirrored(vertices) : vertices,
            closed,
            placeOf(entity),
          ),
        );
        break;
      }
      case "POLYLINE": {
        const vertices: Vertex[] = [];
        while (entities[at + 1]?.type === "VERTEX") {
          at += 1;
          const vertex = entities[at] as Entity;
          vertices.push({
            at: [first(vertex, 10), first(vertex, 20)],
            bulge: first(vertex, 42),
          });
        }
        if (entities[at + 1]?.type === "SEQEND") {
          at += 1;
        }
        const closed = (first(entity, 70) & 1) === 1;
        path(
          entity,
          "Polyline",
          polylineData(
            facesDown(entity) ? mirrored(vertices) : vertices,
            closed,
            placeOf(entity),
          ),
        );
        break;
      }
      case "CIRCLE": {
        const [cx, cy] = placeOf(entity)([
          first(entity, 10),
          first(entity, 20),
        ]);
        const r = first(entity, 40) * units;
        if (r > 0) {
          shapes.push({
            kind: "ellipse",
            name: nameOf("Circle"),
            transform: [1, 0, 0, 1, tidy(cx), tidy(cy)],
            style: styleOf(entity),
            radiusX: tidy(r),
            radiusY: tidy(r),
          });
        }
        break;
      }
      case "ARC": {
        const centre: Point = [first(entity, 10), first(entity, 20)];
        const r = first(entity, 40);
        const from = (first(entity, 50) * Math.PI) / 180;
        let sweep = (first(entity, 51) * Math.PI) / 180 - from;
        while (sweep <= 0) {
          sweep += 2 * Math.PI;
        }
        // The arc in two halves, as one arc of SVG can't close where it reaches round.
        const placed = placeOf(entity);
        const pointAt = (angle: number): Point =>
          placed([
            centre[0] + r * Math.cos(angle),
            centre[1] + r * Math.sin(angle),
          ]);
        const radius = tidy(r * units);
        const start = pointAt(from);
        const middle = pointAt(from + sweep / 2);
        const end = pointAt(from + sweep);
        const way = facesDown(entity) ? 1 : 0;
        const arc = (to: Point) =>
          ` A${radius} ${radius} 0 0 ${way} ${tidy(to[0])} ${tidy(to[1])}`;
        path(
          entity,
          "Arc",
          r > 0
            ? `M${tidy(start[0])} ${tidy(start[1])}${arc(middle)}${arc(end)}`
            : null,
        );
        break;
      }
      case "ELLIPSE": {
        // Only a whole one, turned as its major axis.
        const [cx, cy] = place([first(entity, 10), first(entity, 20)]);
        const [mx, my] = [
          first(entity, 11) * units,
          -first(entity, 21) * units,
        ];
        const major = Math.hypot(mx, my);
        const minor = major * first(entity, 40, 1);
        const whole =
          Math.abs(first(entity, 41)) < 1e-6 &&
          Math.abs(first(entity, 42, 2 * Math.PI) - 2 * Math.PI) < 1e-6;
        if (!whole || major <= 0) {
          skipped.add("elliptical arc");
          break;
        }
        const cos = mx / major;
        const sin = my / major;
        const transform: Matrix = [
          tidy(cos),
          tidy(sin),
          tidy(-sin),
          tidy(cos),
          tidy(cx),
          tidy(cy),
        ];
        shapes.push({
          kind: "ellipse",
          name: nameOf("Ellipse"),
          transform,
          style: styleOf(entity),
          radiusX: tidy(major),
          radiusY: tidy(minor),
        });
        break;
      }
      case "SPLINE": {
        const xs = all(entity, 10);
        const ys = all(entity, 20);
        const controls = xs.map((x, index): Point => [x, ys[index] ?? 0]);
        const sampled = splinePoints(
          first(entity, 71, 3),
          all(entity, 40),
          controls,
          all(entity, 41),
        ).map(place);
        const closed = (first(entity, 70) & 1) === 1;
        const d =
          sampled.length > 1
            ? `M${sampled.map(([x, y]) => `${tidy(x)} ${tidy(y)}`).join(" L")}${closed ? " Z" : ""}`
            : null;
        if (!d) {
          skipped.add("spline");
        }
        path(entity, "Spline", d);
        break;
      }
      case "VERTEX":
      case "SEQEND":
        break;
      default:
        skipped.add(entity.type.toLowerCase());
    }
  }

  // The drawing moves to the top left corner of the artboard, by what its shapes draw:
  // the vertices of a polyline say nothing of how far its arcs bulge.
  const box = boxOfObjects(
    shapes.map((shape) => ({ ...shape, id: "", process: null }) as DrawObject),
  );
  const [left, top] = box ? [box.x, box.y] : [0, 0];
  return {
    shapes: shapes.map((shape): ImportedShape => {
      const [a, b, c, d, e, f] = shape.transform;
      return {
        ...shape,
        transform: [a, b, c, d, tidy(e - left), tidy(f - top)],
      };
    }),
    skipped: [...skipped],
    size: box ? { width: tidy(box.width), height: tidy(box.height) } : null,
  };
}
