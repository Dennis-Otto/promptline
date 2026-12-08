/**
 * The drawings that the nesting is measured on, and the measures: how many parts no
 * plate took, how many plates they take, how much of the room they use is filled,
 * the largest free rectangle that is left for the next job, and whether any two parts
 * come nearer than the gap. The measures look at the outlines themselves, not at the
 * cells of the nesting, so that they judge the nesting by the real geometry. The tests
 * of the nesting and the benchmark (nest-bench.ts) share them.
 */
import { polylines } from "../src/shared/document/dxf.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
  type Id,
  type Matrix,
  plateLeft,
  platesOf,
} from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import type { Point } from "../src/shared/document/path-data.ts";

const STYLE = { fill: null, stroke: "#000000", strokeWidth: 0.1 };

/** A closed path through points. */
export function pathOf(points: readonly Point[]): string {
  return `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join(" L")} Z`;
}

/** Points turned by degrees about the origin. */
export function turnedPoints(
  points: readonly Point[],
  degrees: number,
): Point[] {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return points.map(([x, y]): Point => [cos * x - sin * y, sin * x + cos * y]);
}

/** A rectangle of a width and a height from 0, 0, drawn turned by degrees. */
export function rectangle(width: number, height: number, degrees = 0): string {
  return pathOf(
    turnedPoints(
      [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
      ],
      degrees,
    ),
  );
}

/** An L of a size: a bar down the left and a foot to the right, both `bar` thick. */
export function ell(width: number, height: number, bar: number): string {
  return pathOf([
    [0, 0],
    [bar, 0],
    [bar, height - bar],
    [width, height - bar],
    [width, height],
    [0, height],
  ]);
}

/** A T of a size: a bar across the top and a stem down its middle, both `bar` thick. */
export function tee(width: number, height: number, bar: number): string {
  const left = (width - bar) / 2;
  return pathOf([
    [0, 0],
    [width, 0],
    [width, bar],
    [left + bar, bar],
    [left + bar, height],
    [left, height],
    [left, bar],
    [0, bar],
  ]);
}

/** A circle as a path, its middle at cx, cy. */
export function circle(cx: number, cy: number, r: number): string {
  return `M${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} Z`;
}

/** A star of points, its box from 0, 0. */
export function star(size: number, points = 5): string {
  const r = size / 2;
  return pathOf(
    Array.from({ length: 2 * points }, (_, at) => {
      const radius = at % 2 ? r * 0.4 : r;
      const angle = -Math.PI / 2 + (at * Math.PI) / points;
      return [r + radius * Math.cos(angle), r + radius * Math.sin(angle)];
    }),
  );
}

/** A frame: a square with a square hole in its middle, as one path. */
export function frame(outer: number, inner: number): string {
  const at = (outer - inner) / 2;
  return `${rectangle(outer, outer)} M${at} ${at} L${at} ${at + inner} L${at + inner} ${at + inner} L${at + inner} ${at} Z`;
}

/**
 * A panel of a box with finger joints: a rectangle whose edges go in and out by the
 * thickness of the material, `fingers` times along each.
 */
export function panel(
  width: number,
  height: number,
  thickness: number,
  fingers = 5,
): string {
  const points: Point[] = [];
  const edge = (from: Point, to: Point, out: Point) => {
    const count = 2 * fingers + 1;
    for (let at = 0; at < count; at += 1) {
      const t0 = at / count;
      const t1 = (at + 1) / count;
      const depth = at % 2 === 1 ? thickness : 0;
      const [x0, y0] = [
        from[0] + (to[0] - from[0]) * t0 + out[0] * depth,
        from[1] + (to[1] - from[1]) * t0 + out[1] * depth,
      ];
      const [x1, y1] = [
        from[0] + (to[0] - from[0]) * t1 + out[0] * depth,
        from[1] + (to[1] - from[1]) * t1 + out[1] * depth,
      ];
      points.push([x0, y0], [x1, y1]);
    }
  };
  const t = thickness;
  edge([t, t], [width - t, t], [0, -1]);
  edge([width - t, t], [width - t, height - t], [1, 0]);
  edge([width - t, height - t], [t, height - t], [0, 1]);
  edge([t, height - t], [t, t], [-1, 0]);
  return pathOf(points);
}

/** A Christmas ball of 74 mm with its cap and ring on top, 90 mm tall. */
export const BALL = `${circle(37, 53.28, 37)} M29.6 18.5 L44.4 18.5 L44.4 11.1 L29.6 11.1 Z ${circle(37, 5.55, 5.55)}`;

/** A drawing to nest: its document, the parts, and whether they may turn. */
export interface Scenario {
  readonly name: string;
  readonly document: Document;
  readonly ids: Id[];
  readonly turn: boolean;
  readonly gap: number;
  readonly margin: number;
}

/** A document of an artboard with paths, each far off it at first, a column of its own. */
export function drawing(
  width: number,
  height: number,
  paths: readonly string[],
): Document {
  const blank = createDocument({ width, height });
  // The parts lie on a layer that cuts, as parts to nest do.
  const document = {
    ...blank,
    layers: blank.layers.map((each) => ({ ...each, process: "cut" as const })),
  };
  const layer = document.layers[0]?.id as string;
  return applyAll(
    document,
    paths.map(
      (d, at): Operation => ({
        type: "add-object",
        layer,
        index: at,
        object: {
          id: `p${at}`,
          name: `Sample ${at}`,
          kind: "path",
          d,
          transform: [1, 0, 0, 1, 2000 + at * 300, 2000] as Matrix,
          style: STYLE,
          process: null,
        } as DrawObject,
      }),
    ),
  ).document;
}

/** The mixed parts of a job: rectangles, turned ones, L, T, circles, stars and panels. */
export function mixedParts(): string[] {
  return [
    rectangle(120, 60),
    rectangle(80, 40),
    rectangle(60, 60),
    rectangle(150, 30),
    rectangle(45, 25),
    rectangle(100, 50, 37),
    rectangle(70, 20, 12),
    rectangle(90, 45, 71),
    rectangle(60, 35, 158),
    ell(80, 80, 20),
    ell(80, 80, 20),
    ell(60, 90, 15),
    ell(60, 90, 15),
    tee(90, 70, 20),
    tee(90, 70, 20),
    tee(60, 60, 15),
    circle(30, 30, 30),
    circle(25, 25, 25),
    circle(20, 20, 20),
    circle(15, 15, 15),
    star(70),
    star(70),
    star(50, 6),
    star(40),
    panel(110, 70, 3),
    panel(110, 70, 3),
    panel(110, 50, 3),
    panel(110, 50, 3),
    panel(70, 50, 3),
    panel(70, 50, 3),
  ];
}

/** The drawings of the benchmark. */
export function scenarios(): Scenario[] {
  const x1 = (paths: readonly string[]) => drawing(615, 320, paths);
  const ids = (document: Document) => Object.keys(document.objects);
  const mixed = x1(mixedParts());
  const balls = drawing(
    340,
    253,
    Array.from({ length: 9 }, () => BALL),
  );
  const ells = x1(Array.from({ length: 12 }, () => ell(90, 90, 22)));
  const panels = x1(
    [
      [160, 90],
      [160, 90],
      [160, 70],
      [160, 70],
      [90, 70],
      [90, 70],
    ].flatMap(([w, h]) => [panel(w as number, h as number, 3, 6)]),
  );
  const many = drawing(300, 200, [
    ...mixedParts().slice(0, 24),
    ...mixedParts().slice(0, 12),
  ]);
  const frames = x1([
    frame(140, 100),
    frame(120, 84),
    rectangle(60, 40),
    rectangle(50, 30),
    circle(20, 20, 20),
    star(45),
    rectangle(100, 20),
  ]);
  return [
    {
      name: "mixed 30, turn",
      document: mixed,
      ids: ids(mixed),
      turn: true,
      gap: 2,
      margin: 3,
    },
    {
      name: "mixed 30, grain",
      document: mixed,
      ids: ids(mixed),
      turn: false,
      gap: 2,
      margin: 3,
    },
    {
      name: "balls 9, turn",
      document: balls,
      ids: ids(balls),
      turn: true,
      gap: 2,
      margin: 3,
    },
    {
      name: "L 12, turn",
      document: ells,
      ids: ids(ells),
      turn: true,
      gap: 2,
      margin: 3,
    },
    {
      name: "panels 6, grain",
      document: panels,
      ids: ids(panels),
      turn: false,
      gap: 2,
      margin: 3,
    },
    {
      name: "frames 7, turn",
      document: frames,
      ids: ids(frames),
      turn: true,
      gap: 2,
      margin: 3,
    },
    {
      name: "plates 36, turn",
      document: many,
      ids: ids(many),
      turn: true,
      gap: 2,
      margin: 3,
    },
  ];
}

/** The outlines of an object on the artboard, each closed one ending on its start. */
export function outlinesOf(object: DrawObject): Point[][] {
  const [a, b, c, d, e, f] = object.transform;
  return (polylines(object) ?? [])
    .filter((line) => line.points.length > 1)
    .map((line) => {
      const points = line.points.map(
        ([x, y]): Point => [a * x + c * y + e, b * x + d * y + f],
      );
      return line.closed ? [...points, points[0] as Point] : points;
    });
}

/** The area that closed outlines enclose, by the even-odd rule: holes take theirs away. */
export function areaOf(lines: readonly Point[][]): number {
  const signed = lines.map((line) => {
    let sum = 0;
    for (let at = 1; at < line.length; at += 1) {
      const [x0, y0] = line[at - 1] as Point;
      const [x1, y1] = line[at] as Point;
      sum += x0 * y1 - x1 * y0;
    }
    return Math.abs(sum) / 2;
  });
  // A line inside an odd number of others is a hole.
  return lines.reduce((total, line, at) => {
    const inside = lines.filter(
      (other, k) => k !== at && insideLine(line[0] as Point, other),
    ).length;
    return total + (inside % 2 === 0 ? 1 : -1) * (signed[at] as number);
  }, 0);
}

/** Whether a point lies inside a closed line. */
export function insideLine([px, py]: Point, line: readonly Point[]): boolean {
  let inside = false;
  for (let at = 1; at < line.length; at += 1) {
    const [x0, y0] = line[at - 1] as Point;
    const [x1, y1] = line[at] as Point;
    if (y0 > py !== y1 > py && px < x0 + ((py - y0) * (x1 - x0)) / (y1 - y0)) {
      inside = !inside;
    }
  }
  return inside;
}

/** Whether a point lies in the material of a part: inside an odd number of its lines. */
export function inMaterial(point: Point, lines: readonly Point[][]): boolean {
  return lines.filter((line) => insideLine(point, line)).length % 2 === 1;
}

/** The least distance between two segments. */
function segmentGap(
  [[ax, ay], [bx, by]]: readonly [Point, Point],
  [[cx, cy], [dx, dy]]: readonly [Point, Point],
): number {
  const cross = (
    ox: number,
    oy: number,
    px: number,
    py: number,
    qx: number,
    qy: number,
  ) => (px - ox) * (qy - oy) - (py - oy) * (qx - ox);
  const d1 = cross(ax, ay, bx, by, cx, cy);
  const d2 = cross(ax, ay, bx, by, dx, dy);
  const d3 = cross(cx, cy, dx, dy, ax, ay);
  const d4 = cross(cx, cy, dx, dy, bx, by);
  if (d1 * d2 < 0 && d3 * d4 < 0) {
    return 0;
  }
  const toSegment = (
    px: number,
    py: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ) => {
    const [ux, uy] = [x1 - x0, y1 - y0];
    const length = ux * ux + uy * uy;
    const t =
      length > 0
        ? Math.max(0, Math.min(1, ((px - x0) * ux + (py - y0) * uy) / length))
        : 0;
    return Math.hypot(x0 + t * ux - px, y0 + t * uy - py);
  };
  return Math.min(
    toSegment(ax, ay, cx, cy, dx, dy),
    toSegment(bx, by, cx, cy, dx, dy),
    toSegment(cx, cy, ax, ay, bx, by),
    toSegment(dx, dy, ax, ay, bx, by),
  );
}

/** The segments of lines. */
function segmentsOf(lines: readonly Point[][]): [Point, Point][] {
  return lines.flatMap((line) =>
    line
      .slice(1)
      .map((point, at): [Point, Point] => [line[at] as Point, point]),
  );
}

/** The box of lines. */
function boxOfLines(lines: readonly Point[][]) {
  const all = lines.flat();
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}

/**
 * The pairs of parts that come nearer than the gap, or whose material overlaps: by the
 * least distance between their outlines, segment by segment, and by whether a point of
 * one lies in the material of the other. A part may lie in a hole of another.
 */
export function tooClose(
  document: Document,
  parts: readonly (readonly Id[])[],
  gap: number,
): string[] {
  const outlines = parts.map((ids) =>
    ids.flatMap((id) => outlinesOf(document.objects[id] as DrawObject)),
  );
  const boxes = outlines.map(boxOfLines);
  const close: string[] = [];
  for (let one = 0; one < parts.length; one += 1) {
    for (let two = one + 1; two < parts.length; two += 1) {
      const [a, b] = [boxes[one], boxes[two]] as [
        ReturnType<typeof boxOfLines>,
        ReturnType<typeof boxOfLines>,
      ];
      if (
        a.x0 > b.x1 + gap ||
        b.x0 > a.x1 + gap ||
        a.y0 > b.y1 + gap ||
        b.y0 > a.y1 + gap
      ) {
        continue;
      }
      const first = outlines[one] as Point[][];
      const second = outlines[two] as Point[][];
      let least = Number.POSITIVE_INFINITY;
      for (const s of segmentsOf(first)) {
        for (const t of segmentsOf(second)) {
          least = Math.min(least, segmentGap(s, t));
        }
      }
      const within =
        inMaterial(first[0]?.[0] as Point, second) ||
        inMaterial(second[0]?.[0] as Point, first);
      if (least < gap - 0.02 || within) {
        close.push(
          `${parts[one]?.join("+")} and ${parts[two]?.join("+")}: ${least.toFixed(3)} mm${within ? ", inside" : ""}`,
        );
      }
    }
  }
  return close;
}

/** How a nesting did on a drawing. */
export interface Measures {
  readonly left: number;
  readonly plates: number;
  /** The share of the box that the parts take on each plate that their material fills. */
  readonly filled: number;
  /** The largest free rectangle on the last plate, in mm², and as a share of the plate within its margin. */
  readonly remnant: number;
  readonly remnantShare: number;
  /** The share of the plate within its margin that is free, on the last plate. */
  readonly free: number;
}

/**
 * The largest rectangle of free cells in a grid, in cells: for each row the height of
 * the free cells above each column, and the largest rectangle under those heights.
 */
export function largestFree(
  free: Uint8Array,
  columns: number,
  rows: number,
): number {
  const heights = new Int32Array(columns + 1);
  let best = 0;
  const stack: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      heights[column] = free[row * columns + column]
        ? (heights[column] as number) + 1
        : 0;
    }
    stack.length = 0;
    for (let column = 0; column <= columns; column += 1) {
      const height = column === columns ? 0 : (heights[column] as number);
      while (
        stack.length > 0 &&
        (heights[stack[stack.length - 1] as number] as number) >= height
      ) {
        const top = heights[stack.pop() as number] as number;
        const from =
          stack.length > 0 ? (stack[stack.length - 1] as number) + 1 : 0;
        best = Math.max(best, top * (column - from));
      }
      stack.push(column);
    }
  }
  return best;
}

/** The measures of a nesting of parts on a drawing, with its gap and margin. */
export function measure(
  document: Document,
  parts: readonly (readonly Id[])[],
  left: number,
  margin: number,
): Measures {
  const plates = platesOf(document);
  const { width, height } = document.artboard;
  const lines = parts.map((ids) =>
    ids.flatMap((id) => outlinesOf(document.objects[id] as DrawObject)),
  );
  // A part that no plate took stays far off, on none.
  const plateOfPart = lines.map((each) => {
    const box = boxOfLines(each);
    const middle = (box.x0 + box.x1) / 2;
    if (middle > plateLeft(document, plates - 1) + width || box.y0 > height) {
      return -1;
    }
    for (let at = plates - 1; at >= 0; at -= 1) {
      if (middle >= plateLeft(document, at) - 1e-6) {
        return at;
      }
    }
    return 0;
  });
  let material = 0;
  let room = 0;
  for (let at = 0; at < plates; at += 1) {
    const on = lines.filter((_, k) => plateOfPart[k] === at);
    if (on.length === 0) {
      continue;
    }
    material += on.reduce((sum, each) => sum + Math.abs(areaOf(each)), 0);
    const box = boxOfLines(on.flat());
    room += (box.x1 - box.x0) * (box.y1 - box.y0);
  }
  // The last plate, on cells of half a millimetre: a cell is taken where its middle
  // lies inside any outline of a part on it.
  const cell = 0.5;
  const last = plates - 1;
  const shift = plateLeft(document, last);
  const columns = Math.floor((width - 2 * margin) / cell);
  const rows = Math.floor((height - 2 * margin) / cell);
  const free = new Uint8Array(columns * rows).fill(1);
  for (const [k, each] of lines.entries()) {
    if (plateOfPart[k] !== last) {
      continue;
    }
    const closed = each.filter(
      (line) =>
        line.length > 2 &&
        (line[0] as Point)[0] === (line.at(-1) as Point)[0] &&
        (line[0] as Point)[1] === (line.at(-1) as Point)[1],
    );
    const box = boxOfLines(each);
    const fromColumn = Math.max(
      0,
      Math.floor((box.x0 - shift - margin) / cell),
    );
    const toColumn = Math.min(
      columns - 1,
      Math.ceil((box.x1 - shift - margin) / cell),
    );
    const fromRow = Math.max(0, Math.floor((box.y0 - margin) / cell));
    const toRow = Math.min(rows - 1, Math.ceil((box.y1 - margin) / cell));
    for (let row = fromRow; row <= toRow; row += 1) {
      for (let column = fromColumn; column <= toColumn; column += 1) {
        const point: Point = [
          shift + margin + (column + 0.5) * cell,
          margin + (row + 0.5) * cell,
        ];
        if (closed.some((line) => insideLine(point, line))) {
          free[row * columns + column] = 0;
        }
      }
    }
  }
  const remnant = largestFree(free, columns, rows) * cell * cell;
  const plateArea = columns * rows * cell * cell;
  return {
    left,
    plates,
    filled: room > 0 ? material / room : 0,
    remnant,
    remnantShare: remnant / plateArea,
    free: free.reduce((sum, on) => sum + on, 0) / free.length,
  };
}
