/**
 * Outlines of lines and cubic curves, as a PDF draws them, cut by the paths that clip
 * them: exactly by a clip that is a convex polygon, such as the rectangle of an
 * artboard or of a group, one half-plane after the other, each curve split where it
 * crosses; by its points for any other. And the pixels of a picture that a clip hides,
 * row by row. Plain functions, so that the tests run them without a file.
 */
import type { Matrix } from "./model.ts";

export type Point = readonly [number, number];

export type Segment =
  | { readonly kind: "L"; readonly to: Point }
  | {
      readonly kind: "C";
      readonly c1: Point;
      readonly c2: Point;
      readonly to: Point;
    };

/** A part of an outline: its start and its segments, closed back to its start or open. */
export interface Subpath {
  readonly start: Point;
  readonly segments: readonly Segment[];
  readonly closed: boolean;
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How many straight pieces a curve becomes where its points count, as for a box or a test. */
export const CURVE_STEPS = 16;

const EPSILON = 1e-9;

export function apply(m: Matrix, [x, y]: Point): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** The matrix that applies b first, then a. */
export function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

/** The matrix that undoes another; null for one that flattens the plane. */
export function invert(m: Matrix): Matrix | null {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) {
    return null;
  }
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ];
}

function lerp(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The point of a cubic curve at t. */
function cubicAt(p0: Point, c1: Point, c2: Point, p3: Point, t: number): Point {
  const ab = lerp(p0, c1, t);
  const bc = lerp(c1, c2, t);
  const cd = lerp(c2, p3, t);
  return lerp(lerp(ab, bc, t), lerp(bc, cd, t), t);
}

/** The points of a part of an outline, its curves in CURVE_STEPS pieces, without the closing point. */
export function flatten(subpath: Subpath): Point[] {
  const points: Point[] = [subpath.start];
  let from = subpath.start;
  for (const segment of subpath.segments) {
    if (segment.kind === "C") {
      for (let step = 1; step <= CURVE_STEPS; step += 1) {
        points.push(
          cubicAt(from, segment.c1, segment.c2, segment.to, step / CURVE_STEPS),
        );
      }
    } else {
      points.push(segment.to);
    }
    from = segment.to;
  }
  return points;
}

/** The box round the points of outlines, their curves by their points; null for none. */
export function boxOfSubpaths(subpaths: readonly Subpath[]): Box | null {
  // Point by point: Math.min takes no more numbers at once than a path of some 8,000
  // curves has, as a traced picture or a map in a PDF does.
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const subpath of subpaths) {
    for (const [x, y] of flatten(subpath)) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  return left === Number.POSITIVE_INFINITY
    ? null
    : { x: left, y: top, width: right - left, height: bottom - top };
}

/** Whether two boxes share any point. */
export function boxesMeet(a: Box, b: Box): boolean {
  return (
    a.x <= b.x + b.width + EPSILON &&
    b.x <= a.x + a.width + EPSILON &&
    a.y <= b.y + b.height + EPSILON &&
    b.y <= a.y + a.height + EPSILON
  );
}

const cross = (o: Point, a: Point, b: Point) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/**
 * The corners of a clip that is one convex polygon of straight lines, turning so that
 * its inside lies left of each edge as cross products count; null for any other, also
 * for a star drawn in one line, which turns one way all along but twice round.
 */
export function convexPolygon(subpaths: readonly Subpath[]): Point[] | null {
  const only = subpaths.length === 1 ? (subpaths[0] as Subpath) : null;
  if (!only || only.segments.some((segment) => segment.kind === "C")) {
    return null;
  }
  const points = flatten(only).filter(
    (point, at, all) =>
      at === 0 ||
      Math.hypot(
        point[0] - (all[at - 1] as Point)[0],
        point[1] - (all[at - 1] as Point)[1],
      ) > EPSILON,
  );
  const [first, last] = [points[0] as Point, points.at(-1) as Point];
  if (
    points.length > 1 &&
    Math.hypot(last[0] - first[0], last[1] - first[1]) <= EPSILON
  ) {
    points.pop();
  }
  if (points.length < 3) {
    return null;
  }
  let sign = 0;
  let turned = 0;
  for (let at = 0; at < points.length; at += 1) {
    const [a, b, c] = [0, 1, 2].map(
      (next) => points[(at + next) % points.length],
    ) as [Point, Point, Point];
    const turn = cross(a, b, c);
    if (Math.abs(turn) <= EPSILON) {
      continue;
    }
    if (sign !== 0 && Math.sign(turn) !== sign) {
      return null;
    }
    sign = Math.sign(turn);
    turned += Math.atan2(
      Math.abs(turn),
      (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]),
    );
  }
  // Once round is a full turn, and twice round two.
  if (sign === 0 || turned > 3 * Math.PI) {
    return null;
  }
  return sign > 0 ? points : points.reverse();
}

/** The roots of a polynomial of degree three or less in (0, 1), in order: by its turning points and halving. */
function rootsIn(a: number, b: number, c: number, d: number): number[] {
  const f = (t: number) => ((a * t + b) * t + c) * t + d;
  // The turning points split (0, 1) into pieces in which f rises or falls.
  const cuts = [0, 1];
  const [qa, qb, qc] = [3 * a, 2 * b, c];
  if (Math.abs(qa) > EPSILON) {
    const disc = qb * qb - 4 * qa * qc;
    if (disc > 0) {
      cuts.push(
        (-qb - Math.sqrt(disc)) / (2 * qa),
        (-qb + Math.sqrt(disc)) / (2 * qa),
      );
    }
  } else if (Math.abs(qb) > EPSILON) {
    cuts.push(-qc / qb);
  }
  const ends = [...new Set(cuts.filter((t) => t >= 0 && t <= 1))].sort(
    (p, q) => p - q,
  );
  const roots: number[] = [];
  for (let at = 0; at + 1 < ends.length; at += 1) {
    let [low, high] = [ends[at] as number, ends[at + 1] as number];
    let [fl, fh] = [f(low), f(high)];
    if (fl === 0 || fh === 0 || Math.sign(fl) === Math.sign(fh)) {
      continue;
    }
    for (let step = 0; step < 60; step += 1) {
      const middle = (low + high) / 2;
      const fm = f(middle);
      if (Math.sign(fm) === Math.sign(fl)) {
        [low, fl] = [middle, fm];
      } else {
        [high, fh] = [middle, fm];
      }
    }
    roots.push((low + high) / 2);
  }
  return roots.filter((t) => t > 1e-7 && t < 1 - 1e-7);
}

/** A segment from a point, as pieces between t values in (0, 1), in order. */
function split(
  from: Point,
  segment: Segment,
  ts: readonly number[],
): Segment[] {
  if (segment.kind === "L") {
    return [
      ...ts.map((t): Segment => ({ kind: "L", to: lerp(from, segment.to, t) })),
      segment,
    ];
  }
  const pieces: Segment[] = [];
  let [p0, c1, c2, p3] = [from, segment.c1, segment.c2, segment.to];
  let done = 0;
  for (const t of ts) {
    // The t of the rest of the curve, as the pieces before it are cut off.
    const u = (t - done) / (1 - done);
    const ab = lerp(p0, c1, u);
    const bc = lerp(c1, c2, u);
    const cd = lerp(c2, p3, u);
    const abc = lerp(ab, bc, u);
    const bcd = lerp(bc, cd, u);
    const at = lerp(abc, bcd, u);
    pieces.push({ kind: "C", c1: ab, c2: abc, to: at });
    [p0, c1, c2] = [at, bcd, cd];
    done = t;
  }
  pieces.push({ kind: "C", c1, c2, to: p3 });
  return pieces;
}

interface Piece {
  readonly from: Point;
  readonly segment: Segment;
  readonly inside: boolean;
}

/** The pieces of a part of an outline, split where it crosses the line from a to b, each inside when it lies left of it. */
function piecesOf(
  subpath: Subpath,
  a: Point,
  b: Point,
  closing: boolean,
): Piece[] {
  const side = (point: Point) => cross(a, b, point);
  const segments: Segment[] = [...subpath.segments];
  const end = segments.at(-1)?.to ?? subpath.start;
  if (
    closing &&
    Math.hypot(end[0] - subpath.start[0], end[1] - subpath.start[1]) > EPSILON
  ) {
    segments.push({ kind: "L", to: subpath.start });
  }
  const pieces: Piece[] = [];
  let from = subpath.start;
  for (const segment of segments) {
    let ts: number[];
    if (segment.kind === "L") {
      const [d0, d1] = [side(from), side(segment.to)];
      ts =
        d0 !== d1 && Math.sign(d0) * Math.sign(d1) < 0 ? [d0 / (d0 - d1)] : [];
    } else {
      const [d0, d1, d2, d3] = [
        side(from),
        side(segment.c1),
        side(segment.c2),
        side(segment.to),
      ];
      ts = rootsIn(
        -d0 + 3 * d1 - 3 * d2 + d3,
        3 * d0 - 6 * d1 + 3 * d2,
        -3 * d0 + 3 * d1,
        d0,
      );
    }
    let start = from;
    for (const piece of split(from, segment, ts)) {
      // A piece lies on one side of the line. A curve may touch it, as in its middle, so
      // that the farthest of a few of its points tells the side.
      const points =
        piece.kind === "L"
          ? [lerp(start, piece.to, 0.5)]
          : [0.5, 0.25, 0.75].map((t) =>
              cubicAt(start, piece.c1, piece.c2, piece.to, t),
            );
      const farthest = points
        .map(side)
        .reduce((most, each) =>
          Math.abs(each) > Math.abs(most) ? each : most,
        );
      pieces.push({ from: start, segment: piece, inside: farthest >= 0 });
      start = piece.to;
    }
    from = segment.to;
  }
  return pieces;
}

/** The parts of outlines on the left of the line from a to b: closed ones along the line where they fill, open ones as their runs. */
function clipToHalfPlane(
  subpaths: readonly Subpath[],
  a: Point,
  b: Point,
  fills: boolean,
): Subpath[] {
  const out: Subpath[] = [];
  for (const subpath of subpaths) {
    const closing = fills || subpath.closed;
    const pieces = piecesOf(subpath, a, b, closing);
    if (pieces.every((piece) => piece.inside)) {
      out.push(subpath);
      continue;
    }
    if (fills) {
      // Along the line from where the outline leaves to where it comes back in.
      const segments: Segment[] = [];
      let start: Point | null = null;
      let at: Point | null = null;
      for (const piece of pieces.filter((each) => each.inside)) {
        if (start === null) {
          start = piece.from;
        } else if (
          Math.hypot(
            piece.from[0] - (at as Point)[0],
            piece.from[1] - (at as Point)[1],
          ) > EPSILON
        ) {
          segments.push({ kind: "L", to: piece.from });
        }
        segments.push(piece.segment);
        at = piece.segment.to;
      }
      if (start !== null) {
        out.push({ start, segments, closed: true });
      }
      continue;
    }
    // Open runs, from the first piece outside, so that a closed one doesn't start in the middle of a run.
    const first = pieces.findIndex((piece) => !piece.inside);
    const turned = closing
      ? [...pieces.slice(first), ...pieces.slice(0, first)]
      : pieces;
    let run: Piece[] = [];
    const flush = () => {
      if (run.length > 0) {
        out.push({
          start: (run[0] as Piece).from,
          segments: run.map((piece) => piece.segment),
          closed: false,
        });
      }
      run = [];
    };
    for (const piece of turned) {
      if (piece.inside) {
        run.push(piece);
      } else {
        flush();
      }
    }
    flush();
  }
  return out;
}

/**
 * Outlines cut to a convex polygon whose inside lies left of its edges: a filled
 * outline stays closed, along the edges of the polygon where it was cut; a line only
 * stroked keeps the runs inside.
 */
export function clipToConvex(
  subpaths: readonly Subpath[],
  polygon: readonly Point[],
  fills: boolean,
): Subpath[] {
  let kept: Subpath[] = [...subpaths];
  for (let at = 0; at < polygon.length && kept.length > 0; at += 1) {
    kept = clipToHalfPlane(
      kept,
      polygon[at] as Point,
      polygon[(at + 1) % polygon.length] as Point,
      fills,
    );
  }
  return kept;
}

/** The crossings of the edges of polygons with a horizontal line, with which way each runs. */
function crossings(
  polygons: readonly (readonly Point[])[],
  y: number,
): { x: number; up: number }[] {
  const found: { x: number; up: number }[] = [];
  for (const polygon of polygons) {
    for (let at = 0; at < polygon.length; at += 1) {
      const p = polygon[at] as Point;
      const q = polygon[(at + 1) % polygon.length] as Point;
      if (
        p[1] === q[1] ||
        y < Math.min(p[1], q[1]) ||
        y >= Math.max(p[1], q[1])
      ) {
        continue;
      }
      found.push({
        x: p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]),
        up: q[1] > p[1] ? 1 : -1,
      });
    }
  }
  return found.sort((left, right) => left.x - right.x);
}

/** Whether a point lies inside polygons, by the rule of even and odd or by the winding. */
export function insideRegion(
  [x, y]: Point,
  polygons: readonly (readonly Point[])[],
  evenOdd: boolean,
): boolean {
  let winding = 0;
  for (const crossing of crossings(polygons, y)) {
    if (crossing.x > x) {
      break;
    }
    winding += evenOdd ? 1 : crossing.up;
  }
  return evenOdd ? winding % 2 === 1 : winding !== 0;
}

/** A region that clips: its polygons and its rule. */
export interface Region {
  readonly polygons: readonly (readonly Point[])[];
  readonly evenOdd: boolean;
}

/**
 * Makes the pixels of a picture that lie outside a region see-through, row by row,
 * the region given in the pixels of the picture; how many stay.
 */
export function clipPixels(
  pixels: Uint8Array,
  columns: number,
  rows: number,
  region: Region,
): number {
  let kept = 0;
  for (let row = 0; row < rows; row += 1) {
    const line = crossings(region.polygons, row + 0.5);
    let winding = 0;
    let next = 0;
    for (let column = 0; column < columns; column += 1) {
      const x = column + 0.5;
      while (next < line.length && (line[next] as { x: number }).x <= x) {
        winding += region.evenOdd ? 1 : (line[next] as { up: number }).up;
        next += 1;
      }
      const inside = region.evenOdd ? winding % 2 === 1 : winding !== 0;
      const alpha = 4 * (row * columns + column) + 3;
      if (!inside) {
        pixels[alpha] = 0;
      } else if ((pixels[alpha] as number) > 0) {
        kept += 1;
      }
    }
  }
  return kept;
}

/** Whether two straight pieces cross, each from its first point to its second. */
function piecesCross(a: Point, b: Point, c: Point, d: Point): boolean {
  return (
    cross(c, d, a) > 0 !== cross(c, d, b) > 0 &&
    cross(a, b, c) > 0 !== cross(a, b, d) > 0
  );
}

/** How far either side of an edge of a region is looked at, in mm. */
const BESIDE = 1e-4;

/** Whether a region lies on one side alone of the first edge of one of its polygons, as beside a hole. */
function parts(region: Region, polygon: readonly Point[]): boolean {
  const at = polygon.findIndex(
    (point, index) =>
      index > 0 && Math.hypot(...along(polygon, index, point)) > EPSILON,
  );
  if (at < 0) {
    return false;
  }
  const [x, y] = polygon[at] as Point;
  const [dx, dy] = along(polygon, at, [x, y]);
  const by = BESIDE / Math.hypot(dx, dy);
  const side = (way: number) =>
    insideRegion(
      [x - dx / 2 - way * dy * by, y - dy / 2 + way * dx * by],
      region.polygons,
      region.evenOdd,
    );
  return side(1) !== side(-1);
}

/** The way from the point before one of a polygon to it. */
function along(polygon: readonly Point[], at: number, [x, y]: Point): Point {
  const [fromX, fromY] = polygon[at - 1] as Point;
  return [x - fromX, y - fromY];
}

/**
 * How outlines lie in a region: "all" where they lie in it wholly, "none" where they
 * miss it, and with them, for a fill, what they enclose; else "some", also for a fill
 * round a hole of the region. Their curves count by CURVE_STEPS points each.
 */
export function within(
  subpaths: readonly Subpath[],
  region: Region,
  filled: boolean,
  evenOdd: boolean,
): "all" | "some" | "none" {
  const lines = subpaths.map((subpath) => {
    const points = flatten(subpath);
    return subpath.closed || filled ? [...points, subpath.start] : points;
  });
  const edges = region.polygons.map((polygon) => [
    ...polygon,
    polygon[0] as Point,
  ]);
  const crosses = lines.some((line) =>
    line.some(
      (point, at) =>
        at > 0 &&
        edges.some((edge) =>
          edge.some(
            (corner, next) =>
              next > 0 &&
              piecesCross(
                line[at - 1] as Point,
                point,
                edge[next - 1] as Point,
                corner,
              ),
          ),
        ),
    ),
  );
  const points = lines.flat();
  const inside = points.filter((point) =>
    insideRegion(point, region.polygons, region.evenOdd),
  ).length;
  if ((inside > 0 && inside < points.length) || crosses) {
    return "some";
  }
  // Neither touches the other: the region, or a hole of it, lies inside the fill, or
  // apart from it.
  const round =
    filled &&
    region.polygons.some(
      (polygon) =>
        insideRegion(polygon[0] as Point, lines, evenOdd) &&
        (inside === 0 || parts(region, polygon)),
    );
  if (round) {
    return "some";
  }
  return inside > 0 ? "all" : "none";
}
