/**
 * Shapes out of a DXF file, as the programs of lasers and of CAD write them: lines,
 * polylines with their arcs, circles, ellipses and their arcs, and splines, as curves,
 * those of its blocks wherever the drawing inserts them, in mm from the units of the
 * file, y turned downward, the drawing moved to the top left corner. Each keeps the
 * colour of its layer or its own as the colour of its outline. What it can't draw, such
 * as text and hatches, it counts, so that the user learns of it. As plain functions, so
 * that the tests run them without a file.
 */
import { STEP } from "./dxf.ts";
import { boxOfObjects } from "./measure.ts";
import { type DrawObject, IDENTITY, type Matrix } from "./model.ts";
import {
  type ImportedShape,
  MAX_ELEMENTS,
  type ShapeOrigin,
  type SvgImport,
} from "./svg-import.ts";
import { multiply } from "./transform.ts";

type Point = readonly [number, number];

/** The mm of the units of $INSUNITS; mm where the file says none, as lasers take it. */
const UNITS: Record<number, number> = {
  1: 25.4,
  2: 304.8,
  4: 1,
  5: 10,
  6: 1000,
  9: 0.0254,
  10: 914.4,
  13: 0.001,
  14: 100,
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

/** How bright the colours from 10 to 249 are, by the last digit of their number, of 255. */
const SHADES = [255, 255, 165, 165, 127, 127, 76, 76, 38, 38];

/**
 * A colour of AutoCAD by its number, as #rrggbb: the first by their names, those from 10
 * to 249 by their hue, 15 degrees for each ten, an odd one half as strong. Black for the
 * colour of the drawing itself, 7, which is white on a dark screen, and for the greys.
 */
export function aciColor(number: number): string {
  if (!(number >= 10 && number < 250)) {
    return COLORS[number] ?? "#000000";
  }
  const hue = Math.floor(number / 10) - 1;
  const most = SHADES[number % 10] as number;
  const least = number % 2 === 1 ? most / 2 : 0;
  const channel = (from: number) => {
    // Red, green and blue each stand full for a third of the circle, and rise and fall
    // over a sixth beside it.
    const away = Math.abs(((hue - from + 36) % 24) - 12);
    const share = Math.min(1, Math.max(0, 2 - away / 4));
    return Math.round(least + (most - least) * share)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(16)}`;
}

/** The numbers of a colour that say to take that of the layer, or of the block that holds the entity. */
const BY_LAYER = 256;
const BY_BLOCK = 0;

/** The most lines that a stretch of a spline takes where no curve of SVG draws it exactly. */
const MOST_LINES = 256;

/** The highest degree of a spline that is read, far above the 3 and the 5 of programs of CAD. */
const MOST_DEGREE = 25;

interface Entity {
  readonly type: string;
  readonly codes: [number, string][];
  /** The vertices of an old polyline, which follow it as entities of their own. */
  readonly vertices: Entity[];
}

/** Entities under a name, which the drawing inserts at places of its own by their base point. */
interface Block {
  readonly head: Entity;
  readonly entities: Entity[];
}

/** How the lines of a layer look where they don't say it themselves. */
interface LayerLook {
  /** The number of its colour, or the colour itself where the file has it in full. */
  readonly color: number | string;
  /** The name of the kind of its lines, such as CONTINUOUS or DASHED. */
  readonly line: string;
}

const PLAIN: LayerLook = { color: 7, line: "" };

/** What the sections of a file say, before anything of it is drawn. */
interface Sections {
  /** The mm of a unit of the file. */
  readonly units: number;
  readonly layers: ReadonlyMap<string, LayerLook>;
  readonly blocks: ReadonlyMap<string, Block>;
  readonly entities: readonly Entity[];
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

/** A value as a number, or another where it is none. */
function numberOf(value: string | undefined, fallback = 0): number {
  const read = Number.parseFloat(value ?? "");
  return Number.isFinite(read) ? read : fallback;
}

/** The first value of a code of an entity; undefined where it has none. */
const textOf = (entity: Entity, code: number): string | undefined =>
  entity.codes.find(([each]) => each === code)?.[1];

const first = (entity: Entity, code: number, fallback = 0): number =>
  numberOf(textOf(entity, code), fallback);

function all(entity: Entity, code: number): number[] {
  return entity.codes
    .filter(([each]) => each === code)
    .map(([, value]) => numberOf(value));
}

/** Whether the flags of an entity, its code 70, hold one. */
const flagged = (entity: Entity, flag: number): boolean =>
  (first(entity, 70) & flag) !== 0;

/**
 * How far it is round from one angle on to another, more than none and at most a whole
 * turn, which a file says as 0 to 360 or as the same angle twice. By the remainder, as an
 * angle of a broken file can be so large that a turn more doesn't change it.
 */
function turnBetween(from: number, to: number, whole: number): number {
  const turn = (((to - from) % whole) + whole) % whole;
  return turn > whole * 1e-6 ? turn : whole;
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

/** A point of a spline in homogeneous coordinates: x and y times its weight, and the weight. */
type Weighted = readonly [number, number, number];

/**
 * A B-spline of a degree by its knots and weights as the curves of Bézier that it is
 * made of, each by its control points: between two knots, a spline is one such curve,
 * whose control points de Boor's algorithm gives where it takes the one knot for some
 * of its steps and the other for the rest. None for numbers that make no spline.
 */
export function splineCurves(
  degree: number,
  knots: readonly number[],
  controls: readonly Point[],
  weights: readonly number[] = [],
): Weighted[][] {
  const n = controls.length;
  if (
    !Number.isInteger(degree) ||
    degree < 1 ||
    degree > MOST_DEGREE ||
    n <= degree ||
    knots.length !== n + degree + 1
  ) {
    return [];
  }
  const weighted = controls.map(([x, y], index): Weighted => {
    const own = weights[index] ?? 1;
    // A weight of nothing, as only a broken file has it, would divide by it.
    const weight = own > 0 ? own : 1;
    return [x * weight, y * weight, weight];
  });
  const curves: Weighted[][] = [];
  for (let span = degree; span < n; span += 1) {
    const from = knots[span] as number;
    const to = knots[span + 1] as number;
    // Knots at one place make a corner there, no curve between them.
    if (!(to > from)) {
      continue;
    }
    curves.push(
      Array.from({ length: degree + 1 }, (_, control): Weighted => {
        const points = weighted.slice(span - degree, span + 1);
        for (let round = 1; round <= degree; round += 1) {
          const t = round <= control ? to : from;
          for (let at = degree; at >= round; at -= 1) {
            const left = knots[span - degree + at] as number;
            const right = knots[span + at - round + 1] as number;
            const share = (t - left) / (right - left);
            const before = points[at - 1] as Weighted;
            const here = points[at] as Weighted;
            points[at] = [
              before[0] + (here[0] - before[0]) * share,
              before[1] + (here[1] - before[1]) * share,
              before[2] + (here[2] - before[2]) * share,
            ];
          }
        }
        return points[degree] as Weighted;
      }),
    );
  }
  return curves;
}

/** The point of a curve of Bézier at a share of its way, by halving towards it as de Casteljau does. */
function pointOn(curve: readonly Weighted[], share: number): Point {
  let points = curve;
  while (points.length > 1) {
    points = points.slice(1).map((next, at): Weighted => {
      const before = points[at] as Weighted;
      return [
        before[0] + (next[0] - before[0]) * share,
        before[1] + (next[1] - before[1]) * share,
        before[2] + (next[2] - before[2]) * share,
      ];
    });
  }
  const [x, y, weight] = points[0] as Weighted;
  return [x / weight, y / weight];
}

/** A point as path data writes it. */
const written = ([x, y]: Point) => `${tidy(x)} ${tidy(y)}`;

/**
 * The curves of a spline in mm as path data: up to the degree 3 as they are, a curve of
 * degree 2 by the curve of degree 3 that draws the same; those of a higher degree or
 * with weights, which path data has no command for, in lines as short as an export
 * writes those of a curve.
 */
function splineData(curves: readonly (readonly Weighted[])[]): string | null {
  let d = "";
  let last = "";
  for (const curve of curves) {
    const at = curve.map(([x, y, w]): Point => [x / w, y / w]);
    const start = at[0] as Point;
    const end = at.at(-1) as Point;
    if (written(start) !== last) {
      d += `${d ? " L" : "M"}${written(start)}`;
    }
    last = written(end);
    const plain = curve.every(([, , w]) => w === curve[0]?.[2]);
    if (at.length === 2) {
      d += ` L${last}`;
    } else if (plain && at.length <= 4) {
      const handles =
        at.length === 4
          ? at.slice(1, 3)
          : [start, end].map((one): Point => {
              const middle = at[1] as Point;
              return [
                one[0] + ((middle[0] - one[0]) * 2) / 3,
                one[1] + ((middle[1] - one[1]) * 2) / 3,
              ];
            });
      d += ` C${handles.map(written).join(" ")} ${last}`;
    } else {
      const length = at
        .slice(1)
        .reduce(
          (sum, [x, y], index) =>
            sum +
            Math.hypot(
              x - (at[index] as Point)[0],
              y - (at[index] as Point)[1],
            ),
          0,
        );
      const lines = Math.max(2, Math.min(MOST_LINES, Math.ceil(length / STEP)));
      for (let line = 1; line < lines; line += 1) {
        d += ` L${written(pointOn(curve, line / lines))}`;
      }
      d += ` L${last}`;
    }
  }
  return d || null;
}

/** The name of a block, or of the one that an entity inserts, whose capitals DXF doesn't tell from its small letters. */
const blockName = (entity: Entity): string =>
  (textOf(entity, 2) ?? "").toLowerCase();

/** A colour that the file has in full, its code 420, as #rrggbb. */
const fullColor = (value: string): string =>
  `#${(numberOf(value) & 0xffffff).toString(16).padStart(6, "0")}`;

/** How a line is drawn by the name of its kind, as AutoCAD and other programs of CAD have them. */
const lineOf = (kind: string): ShapeOrigin["line"] =>
  /cent(er|re)|mitte|phantom|dash_?dot|divide/i.test(kind)
    ? "centre"
    : /dash|hidden|dot|strich|verdeckt/i.test(kind)
      ? "dashed"
      : "solid";

/** The sections of a file: its units, the colours of its layers, its blocks and its entities. */
function sectionsOf(pairs: readonly (readonly [number, string])[]): Sections {
  let units = 1;
  const layers = new Map<string, LayerLook>();
  const blocks = new Map<string, Block>();
  const entities: Entity[] = [];
  let section = "";
  // The entity that the codes belong to, and the list that the entities go into: that
  // of the drawing or that of a block; none outside of both.
  let current: Entity | null = null;
  let list: Entity[] | null = null;
  let block: Block | null = null;
  let inLayerTable = false;
  let layer: { name: string; color: number | string; line: string } | null =
    null;
  // The value of the pair after one, or nothing at the end of the file.
  const after = (at: number) => pairs[at + 1]?.[1] ?? "";
  const finished = () => {
    if (block) {
      blocks.set(blockName(block.head), block);
    }
    block = null;
  };
  for (let at = 0; at < pairs.length; at += 1) {
    const [code, value] = pairs[at] as [number, string];
    if (code === 0 && (value === "SECTION" || value === "ENDSEC")) {
      finished();
      section = value === "SECTION" ? after(at) : "";
      list = section === "ENTITIES" ? entities : null;
      current = null;
      continue;
    }
    if (section === "HEADER" && code === 9 && value === "$INSUNITS") {
      units = UNITS[Number(after(at))] ?? 1;
      continue;
    }
    if (section === "TABLES") {
      if (code === 0) {
        if (layer) {
          layers.set(layer.name, layer);
        }
        layer = null;
        if (value === "TABLE") {
          inLayerTable = after(at) === "LAYER";
        } else if (value === "LAYER" && inLayerTable) {
          layer = { name: "", ...PLAIN };
        }
      } else if (layer && code === 2) {
        layer.name = value;
      } else if (layer && code === 62 && typeof layer.color === "number") {
        layer.color = Math.abs(Number(value));
      } else if (layer && code === 420) {
        layer.color = fullColor(value);
      } else if (layer && code === 6) {
        layer.line = value;
      }
      continue;
    }
    if (section !== "ENTITIES" && section !== "BLOCKS") {
      continue;
    }
    if (code !== 0) {
      current?.codes.push([code, value]);
      continue;
    }
    const entity: Entity = { type: value, codes: [], vertices: [] };
    current = entity;
    if (section === "BLOCKS" && (value === "BLOCK" || value === "ENDBLK")) {
      finished();
      list = null;
      if (value === "BLOCK") {
        block = { head: entity, entities: [] };
        list = block.entities;
      }
    } else if (value === "VERTEX") {
      // Of the old polyline before it, however many it has: it is no entity to draw.
      list?.at(-1)?.vertices.push(entity);
    } else if (value !== "SEQEND") {
      list?.push(entity);
    }
  }
  finished();
  return { units, layers, blocks, entities };
}

/** What an entity draws, in mm with y down: a path, or an ellipse by its middle and its way. */
type Drawn =
  | { readonly label: string; readonly d: string }
  | {
      readonly label: string;
      readonly transform: Matrix;
      readonly radiusX: number;
      readonly radiusY: number;
    };

/** The path of an arc in two halves, as one arc of SVG can't close where it reaches round. */
function arcData(
  pointAt: (angle: number) => Point,
  radii: string,
  from: number,
  turn: number,
  way: 0 | 1,
): string {
  const arc = (angle: number) =>
    ` A${radii} 0 ${way} ${written(pointAt(angle))}`;
  return `M${written(pointAt(from))}${arc(from + turn / 2)}${arc(from + turn)}`;
}

/**
 * What an entity draws; a kind to say where it can't be drawn; null where it draws
 * nothing, as a circle without a radius.
 */
function drawnOf(entity: Entity, units: number): Drawn | string | null {
  const place = ([x, y]: Point): Point => [x * units, -y * units];
  // A circle, an arc or a polyline that was mirrored in the program of CAD says so by a
  // direction down out of the drawing, and counts x the other way.
  const down = first(entity, 230, 1) < 0;
  const placed = ([x, y]: Point): Point => place([down ? -x : x, y]);
  const path = (label: string, d: string | null) => (d ? { label, d } : null);
  const polyline = (vertices: readonly Vertex[]) =>
    path(
      "Polyline",
      polylineData(
        down ? mirrored(vertices) : vertices,
        flagged(entity, 1),
        placed,
      ),
    );
  switch (entity.type) {
    case "LINE": {
      const from = place([first(entity, 10), first(entity, 20)]);
      const to = place([first(entity, 11), first(entity, 21)]);
      return path("Line", `M${written(from)} L${written(to)}`);
    }
    case "LWPOLYLINE": {
      // Each vertex: its x, its y, and the bulge of the segment that it starts.
      const vertices: Vertex[] = [];
      let x = 0;
      for (const [code, value] of entity.codes) {
        if (code === 10) {
          x = numberOf(value);
        } else if (code === 20) {
          vertices.push({ at: [x, numberOf(value)], bulge: 0 });
        } else if (code === 42 && vertices.length > 0) {
          (vertices.at(-1) as Vertex).bulge = numberOf(value);
        }
      }
      return polyline(vertices);
    }
    case "POLYLINE":
      if (flagged(entity, MESH)) {
        return "mesh";
      }
      // The control points of a polyline smoothed to a spline come with the points of
      // the curve, but only shape it.
      return polyline(
        entity.vertices
          .filter((vertex) => !flagged(vertex, FRAME))
          .map((vertex) => ({
            at: [first(vertex, 10), first(vertex, 20)],
            bulge: first(vertex, 42),
          })),
      );
    case "CIRCLE": {
      const [cx, cy] = placed([first(entity, 10), first(entity, 20)]);
      const r = tidy(first(entity, 40) * units);
      return r > 0
        ? {
            label: "Circle",
            transform: [1, 0, 0, 1, tidy(cx), tidy(cy)],
            radiusX: r,
            radiusY: r,
          }
        : null;
    }
    case "ARC": {
      const [cx, cy] = [first(entity, 10), first(entity, 20)];
      const r = first(entity, 40);
      const from = first(entity, 50);
      const turn = turnBetween(from, first(entity, 51), 360);
      const pointAt = (degrees: number) => {
        const angle = (degrees * Math.PI) / 180;
        return placed([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
      };
      const radius = tidy(r * units);
      return path(
        "Arc",
        radius > 0
          ? arcData(pointAt, `${radius} ${radius} 0`, from, turn, down ? 1 : 0)
          : null,
      );
    }
    case "ELLIPSE":
      return ellipseOf(entity, units, down);
    case "SPLINE": {
      const ys = all(entity, 20);
      const d = splineData(
        splineCurves(
          first(entity, 71, 3),
          all(entity, 40),
          all(entity, 10).map((x, index) => place([x, ys[index] ?? 0])),
          all(entity, 41),
        ),
      );
      return d === null
        ? "spline"
        : path("Spline", flagged(entity, 1) ? `${d} Z` : d);
    }
    default:
      return entity.type.toLowerCase();
  }
}

/** The flags of an old polyline that make it a mesh or a body of faces, no outline. */
const MESH = 16 | 64;

/** The flag of a vertex that only shapes the curve of its polyline. */
const FRAME = 16;

/** An ellipse, or an arc of one: turned as its major axis, its places by their angle from there. */
function ellipseOf(entity: Entity, units: number, down: boolean): Drawn | null {
  const [cx, cy] = [first(entity, 10) * units, -first(entity, 20) * units];
  const [mx, my] = [first(entity, 11) * units, -first(entity, 21) * units];
  const major = Math.hypot(mx, my);
  const minor = major * first(entity, 40, 1);
  if (!(tidy(major) > 0 && tidy(minor) > 0)) {
    return null;
  }
  const [cos, sin] = [mx / major, my / major];
  const whole = 2 * Math.PI;
  const from = first(entity, 41);
  const turn = turnBetween(from, first(entity, 42, whole), whole);
  if (whole - turn < 1e-6) {
    return {
      label: "Ellipse",
      transform: [cos, sin, -sin, cos, tidy(cx), tidy(cy)],
      radiusX: tidy(major),
      radiusY: tidy(minor),
    };
  }
  // The minor axis stands a quarter of a turn on from the major, counter-clockwise, and
  // clockwise where the ellipse was mirrored; y counts down here.
  const side = down ? 1 : -1;
  const pointAt = (angle: number): Point => {
    const [along, across] = [
      major * Math.cos(angle),
      side * minor * Math.sin(angle),
    ];
    return [cx + along * cos - across * sin, cy + along * sin + across * cos];
  };
  const degrees = (Math.atan2(sin, cos) * 180) / Math.PI;
  return {
    label: "Arc",
    d: arcData(
      pointAt,
      `${tidy(major)} ${tidy(minor)} ${tidy(degrees)}`,
      from,
      turn,
      down ? 1 : 0,
    ),
  };
}

/** Where a block lies, in mm with y down, and what its entities take from the entity that inserts it. */
interface Placing {
  readonly matrix: Matrix;
  /** The layer of what a block draws on the layer 0, and the colour and the kind of line of what takes those of its block. */
  readonly layer: string;
  readonly color: number | string;
  readonly line: ShapeOrigin["line"];
  /** The block that the drawing inserts, which this one is or lies in. */
  readonly block: ShapeOrigin["block"];
  /** The blocks that it lies in, itself among them, so that none holds itself. */
  readonly within: readonly string[];
}

/**
 * The matrices of an entity that inserts a block, one for each of its columns and rows,
 * in mm with y down: from the base point of the block, by its scale, its turn and its
 * place, mirrored where it faces down.
 */
function* insertsOf(
  entity: Entity,
  block: Block,
  units: number,
): Generator<Matrix> {
  const angle = (first(entity, 50) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // A scale of nothing, as only a broken file has it, would leave no size.
  const scaleX = first(entity, 41, 1) || 1;
  const scaleY = first(entity, 42, 1) || 1;
  const mirror = first(entity, 230, 1) < 0 ? -1 : 1;
  const [baseX, baseY] = [first(block.head, 10), first(block.head, 20)];
  for (let row = 0; row < Math.max(1, first(entity, 71, 1)); row += 1) {
    for (let column = 0; column < Math.max(1, first(entity, 70, 1)); column++) {
      const x = column * first(entity, 44) - baseX * scaleX;
      const y = row * first(entity, 45) - baseY * scaleY;
      const right = first(entity, 10) + cos * x - sin * y;
      const up = first(entity, 20) + sin * x + cos * y;
      yield [
        mirror * cos * scaleX,
        -sin * scaleX,
        mirror * sin * scaleY,
        cos * scaleY,
        mirror * right * units,
        -up * units,
      ];
    }
  }
}

/** A number of a matrix, to ten decimals: it stands for the hundreds of mm of a shape. */
const exact = (value: number) => Math.round(value * 1e10) / 1e10 + 0;

/** An imported shape as it lies, before it has its name and its style. */
type Placed = ImportedShape extends infer Shape
  ? Shape extends ImportedShape
    ? Omit<Shape, "name" | "style">
    : never
  : never;

/** How much larger a matrix makes what it moves, by its area; 1 for one that flattens it. */
const largerBy = ([a, b, c, d]: Matrix): number =>
  exact(Math.sqrt(Math.abs(a * d - b * c))) || 1;

/**
 * What an entity draws, read as much larger as a matrix makes it, where that matrix puts
 * it: its size lies in its lengths, so that its line stays as thin as any other, and its
 * transform keeps the turn, the flip, the skew and the place, as an import of SVG has
 * them.
 */
function placedShape(drawn: Drawn, matrix: Matrix, larger: number): Placed {
  const [a, b, c, d, e, f] = matrix;
  const turned: Matrix = [a / larger, b / larger, c / larger, d / larger, e, f];
  const [ta, tb, tc, td, te, tf] =
    "d" in drawn ? turned : multiply(turned, drawn.transform);
  const transform: Matrix = [
    exact(ta),
    exact(tb),
    exact(tc),
    exact(td),
    tidy(te),
    tidy(tf),
  ];
  return "d" in drawn
    ? { kind: "path", transform, d: drawn.d }
    : {
        kind: "ellipse",
        transform,
        radiusX: drawn.radiusX,
        radiusY: drawn.radiusY,
      };
}

/** The name of a block as a person reads it: one that the program made for itself, such as *U12, has none. */
const blockTitle = (entity: Entity, insert: number): string => {
  const name = textOf(entity, 2) ?? "";
  return name === "" || name.startsWith("*") ? `Block ${insert}` : name;
};

/**
 * The shapes of a file of DXF in mm, and the kinds of entities that it left out. A scale
 * draws the shapes that much larger; the size stays that of the file.
 */
export function importDxf(text: string, scale = 1): SvgImport {
  const { units: own, layers, blocks, entities } = sectionsOf(pairsOf(text));
  const units = own * scale;
  const shapes: ImportedShape[] = [];
  const origins: ShapeOrigin[] = [];
  let inserts = 0;
  const skipped = new Set<string>();
  const counts: Record<string, number> = {};
  const nameOf = (label: string) => {
    counts[label] = (counts[label] ?? 0) + 1;
    return `${label} ${counts[label]}`;
  };
  // What an entity draws at a size, read once however often its block is inserted.
  const reads = new Map<number, Map<Entity, Drawn | string | null>>();
  // The entities drawn and the blocks inserted, as a small file can say blocks of blocks
  // that make millions.
  let taken = 0;
  const take = () => {
    taken += 1;
    if (taken > MAX_ELEMENTS) {
      throw new Error(
        `The file has more than ${MAX_ELEMENTS} entities, more than an import takes.`,
      );
    }
  };
  const draw = (list: readonly Entity[], placing: Placing | null) => {
    const matrix = placing?.matrix ?? IDENTITY;
    const larger = largerBy(matrix);
    const read = reads.get(larger) ?? new Map<Entity, Drawn | string | null>();
    reads.set(larger, read);
    for (const entity of list) {
      take();
      const own = Math.abs(first(entity, 62, BY_LAYER));
      const full = textOf(entity, 420);
      const named = textOf(entity, 8) ?? "0";
      const layer = placing && named === "0" ? placing.layer : named;
      const look = layers.get(layer) ?? PLAIN;
      const color =
        full !== undefined
          ? fullColor(full)
          : own === BY_BLOCK && placing
            ? placing.color
            : own === BY_LAYER || own === BY_BLOCK
              ? look.color
              : own;
      const kind = textOf(entity, 6) ?? "BYLAYER";
      const line = /^byblock$/i.test(kind)
        ? (placing?.line ?? "solid")
        : lineOf(/^bylayer$/i.test(kind) ? look.line : kind);
      if (entity.type === "INSERT") {
        const name = blockName(entity);
        const block = blocks.get(name);
        const within = placing?.within ?? [];
        // A block of another file, or one that holds itself, has nothing to draw.
        if (!block || flagged(block.head, 4) || within.includes(name)) {
          skipped.add("insert");
          continue;
        }
        for (const insert of insertsOf(entity, block, units)) {
          take();
          // What a block inserts in turn is a part of the one that the drawing inserts.
          inserts += placing ? 0 : 1;
          draw(block.entities, {
            matrix: multiply(matrix, insert),
            layer,
            color,
            line,
            block: placing?.block ?? {
              insert: inserts,
              name: blockTitle(entity, inserts),
            },
            within: [...within, name],
          });
        }
        continue;
      }
      if (!read.has(entity)) {
        read.set(entity, drawnOf(entity, units * larger));
      }
      const drawn = read.get(entity) ?? null;
      if (typeof drawn === "string") {
        skipped.add(drawn);
      } else if (drawn) {
        shapes.push({
          ...placedShape(drawn, matrix, larger),
          name: nameOf(drawn.label),
          style: {
            fill: null,
            stroke: typeof color === "string" ? color : aciColor(color),
            strokeWidth: 0.1,
          },
        });
        origins.push({
          layer,
          process: null,
          line,
          block: placing?.block ?? null,
        });
      }
    }
  };
  draw(entities, null);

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
    origins,
    maker: null,
    skipped: [...skipped],
    size: box
      ? { width: tidy(box.width / scale), height: tidy(box.height / scale) }
      : null,
  };
}
