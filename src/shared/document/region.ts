/**
 * Areas as the laser cuts them out: the closed outlines of a shape in mm on the
 * artboard, holes inside the outlines that hold them by the rule of even and odd, as
 * a plate with a hole is. With what fitting a design into such an area needs: whether
 * it lies wholly inside at a margin from every edge, the rectangle of the least area
 * around it, and the middle of its area. Plain functions on points, so that the
 * window and the chat fit the same.
 */
import { inZone } from "./bed.ts";
import { polylines } from "./dxf.ts";
import { type DrawObject, IDENTITY, type Matrix } from "./model.ts";
import type { Point } from "./path-data.ts";
import { isSingleLine } from "./single-line.ts";

export type { Point };

/** The outlines of a shape: closed loops, which enclose its area, and open lines. */
export interface Outlines {
  readonly loops: readonly (readonly Point[])[];
  readonly lines: readonly (readonly Point[])[];
}

/** A piece of a shape: its outline, and the holes in it. */
export interface Piece {
  readonly outline: readonly Point[];
  readonly holes: readonly (readonly Point[])[];
}

/**
 * The pieces of loops, by the rule of even and odd: each loop inside an even number
 * of others is the outline of a piece, each loop right inside it a hole of it.
 */
export function piecesOf(loops: readonly (readonly Point[])[]): Piece[] {
  return pieceLoops(loops).map((piece) => ({
    outline: loops[piece.outline] as readonly Point[],
    holes: piece.holes.map((at) => loops[at] as readonly Point[]),
  }));
}

/** The most cells of the grid of aroundOf that the box of one loop takes; a larger loop is tested for every point. */
const WIDE_CELLS = 64;

/**
 * For each loop, the loops that its first point lies inside, by the rule of even and
 * odd, in the order of the list. A point outside the box of a loop is inside none of
 * it, so a grid of the boxes gives the few loops to test; a point within a hair of a
 * box is tested all the same, so that the answer is that of testing every loop. Plates
 * of a thousand parts take a thousandth of the time of testing each loop against each.
 */
export function aroundOf(loops: readonly (readonly Point[])[]): number[][] {
  const count = loops.length;
  const boxes = loops.map((loop) => {
    let [left, top, right, bottom] = [
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];
    for (const [x, y] of loop) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    // A hair round the box, far more than the rounding of inZone's crossings.
    const hair = 1e-9 * (1 + Math.abs(left) + Math.abs(right));
    const fair = 1e-9 * (1 + Math.abs(top) + Math.abs(bottom));
    return [left - hair, top - fair, right + hair, bottom + fair] as const;
  });
  const finite = boxes.filter((box) => box.every(Number.isFinite));
  // The grid spans the finite boxes; with none, a cell of any size, as every loop is wide.
  const span = (axis: 0 | 1) => {
    let [least, most] = [0, 1];
    finite.forEach((box, at) => {
      least = at === 0 ? box[axis] : Math.min(least, box[axis]);
      const far = box[axis + 2] as number;
      most = at === 0 ? far : Math.max(most, far);
    });
    return { least, size: Math.max(most - least, 1e-9) };
  };
  const side = Math.max(1, Math.ceil(Math.sqrt(count)));
  const [across, down] = [span(0), span(1)];
  const cellOf = (value: number, { least, size }: typeof across) =>
    Math.min(
      side - 1,
      Math.max(0, Math.floor(((value - least) / size) * side)),
    );
  const column = (x: number) => cellOf(x, across);
  const row = (y: number) => cellOf(y, down);
  const cells = new Map<number, number[]>();
  const wide: number[] = [];
  boxes.forEach((box, at) => {
    const [left, top, right, bottom] = box;
    if (!box.every(Number.isFinite)) {
      wide.push(at);
      return;
    }
    const [c0, c1, r0, r1] = [
      column(left),
      column(right),
      row(top),
      row(bottom),
    ];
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
  return loops.map((loop, index) => {
    const point = loop[0];
    if (
      point === undefined ||
      !(Number.isFinite(point[0]) && Number.isFinite(point[1]))
    ) {
      // A loop without points, or whose point lies at no place, lies inside none.
      return [];
    }
    const [x, y] = point;
    const near = [...(cells.get(row(y) * side + column(x)) ?? []), ...wide];
    return near
      .filter((at) => {
        const [left, top, right, bottom] = boxes[at] as readonly number[];
        return (
          at !== index &&
          !(x < (left as number) || x > (right as number)) &&
          !(y < (top as number) || y > (bottom as number)) &&
          inZone([loops[at] as readonly Point[]], point)
        );
      })
      .sort((a, b) => a - b);
  });
}

/** The pieces of loops as piecesOf finds them, by the places of their loops in the list. */
export function pieceLoops(
  loops: readonly (readonly Point[])[],
): { readonly outline: number; readonly holes: readonly number[] }[] {
  const around = aroundOf(loops);
  const depth = around.map((list) => list.length);
  // The loop right around a loop: of those around it, the one inside the most.
  const parent = around.map((list) =>
    list.reduce(
      (best, at) =>
        best < 0 || (depth[at] as number) > (depth[best] as number) ? at : best,
      -1,
    ),
  );
  const holes = loops.map((): number[] => []);
  parent.forEach((outline, at) => {
    if (outline >= 0) {
      (holes[outline] as number[]).push(at);
    }
  });
  return loops.flatMap((_, index) =>
    (depth[index] as number) % 2 === 0
      ? [{ outline: index, holes: holes[index] as number[] }]
      : [],
  );
}

/** A box in mm. */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A point moved by a matrix. */
export function moved([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point {
  return [a * x + c * y + e, b * x + d * y + f];
}

/** The outlines of an object in its own coordinates, as outlinesOf puts them on the artboard. */
export function ownOutlines(
  object: DrawObject,
  closing = object.kind === "text" && !isSingleLine(object.fontFamily),
): { readonly points: readonly Point[]; readonly closed: boolean }[] {
  return (polylines(object) ?? [])
    .filter((line) => line.points.length > 1)
    .map((line) => {
      const first = line.points[0] as Point;
      const last = line.points[line.points.length - 1] as Point;
      // A line that ends where it starts encloses an area, as the letters of a font do.
      const ends =
        !line.closed &&
        line.points.length > 3 &&
        Math.hypot(last[0] - first[0], last[1] - first[1]) < 1e-6;
      return {
        points: ends ? line.points.slice(0, -1) : line.points,
        closed: line.closed || ends || closing,
      };
    });
}

/**
 * The outlines of an object on the artboard; none for a picture or a text without its
 * outline. The outlines of letters close by themselves, as a font draws them, unless
 * they are the single strokes of a font to engrave.
 */
export function outlinesOf(object: DrawObject, closing?: boolean): Outlines {
  const placed = ownOutlines(object, closing).map(({ points, closed }) => ({
    points: points.map((point) => moved(object.transform, point)),
    closed,
  }));
  return {
    loops: placed.filter((line) => line.closed).map((line) => line.points),
    lines: placed.filter((line) => !line.closed).map((line) => line.points),
  };
}

/** The outlines of path data, moved by a matrix; each part closed where asked, as of letters. */
export function outlinesOfData(
  d: string,
  matrix: Matrix = IDENTITY,
  closing = false,
): Outlines {
  return outlinesOf(
    {
      id: "",
      name: "",
      kind: "path",
      d,
      transform: matrix,
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
    },
    closing,
  );
}

/** The box of points, or null without any. */
export function boundsOf(lines: readonly (readonly Point[])[]): Bounds | null {
  let [left, top] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let [right, bottom] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const line of lines) {
    for (const [x, y] of line) {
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

/** The distance of a point to a segment. */
export function toSegment(
  [px, py]: Point,
  [x0, y0]: Point,
  [x1, y1]: Point,
): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = dx * dx + dy * dy;
  const t =
    length > 0
      ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / length))
      : 0;
  return Math.hypot(x0 + t * dx - px, y0 + t * dy - py);
}

/** Which side of the line from a to b a point lies on: its sign, or 0 on it. */
function side(a: Point, b: Point, p: Point): number {
  return Math.sign(
    (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]),
  );
}

/** The least distance between two segments: 0 where they cross or touch. */
export function segmentDistance(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): number {
  const one = side(a, b, c);
  const two = side(a, b, d);
  const three = side(c, d, a);
  const four = side(c, d, b);
  if (one * two < 0 && three * four < 0) {
    return 0;
  }
  return Math.min(
    toSegment(a, c, d),
    toSegment(b, c, d),
    toSegment(c, a, b),
    toSegment(d, a, b),
  );
}

/** The segments of loops, each closing on its start, and of open lines. */
export function segmentsOf(outlines: Outlines): [Point, Point][] {
  const each = (points: readonly Point[], closed: boolean) =>
    points
      .slice(closed ? 0 : 1)
      .map((point, at): [Point, Point] =>
        closed
          ? [point, points[(at + 1) % points.length] as Point]
          : [points[at] as Point, point],
      );
  return [
    ...outlines.loops.flatMap((loop) => each(loop, true)),
    ...outlines.lines.flatMap((line) => each(line, false)),
  ];
}

/**
 * The segments of an outline sorted into the cells of a grid, so that those near a
 * point are found without going through all of them.
 */
export class SegmentGrid {
  readonly #cell: number;
  readonly #cells = new Map<string, [Point, Point][]>();
  readonly segments: readonly [Point, Point][];

  constructor(segments: readonly [Point, Point][], cell: number) {
    this.segments = segments;
    // Not finer than a twentieth of a mm, so that a long segment takes few cells.
    this.#cell = Math.max(cell, 0.05);
    for (const segment of segments) {
      for (const key of this.#keys(segment[0], segment[1], 0)) {
        const list = this.#cells.get(key);
        if (list) {
          list.push(segment);
        } else {
          this.#cells.set(key, [segment]);
        }
      }
    }
  }

  /** The keys of the cells that a box round two points, grown by a reach, overlaps. */
  *#keys(a: Point, b: Point, reach: number): Generator<string> {
    const cell = this.#cell;
    const fromX = Math.floor((Math.min(a[0], b[0]) - reach) / cell);
    const toX = Math.floor((Math.max(a[0], b[0]) + reach) / cell);
    const fromY = Math.floor((Math.min(a[1], b[1]) - reach) / cell);
    const toY = Math.floor((Math.max(a[1], b[1]) + reach) / cell);
    for (let x = fromX; x <= toX; x += 1) {
      for (let y = fromY; y <= toY; y += 1) {
        yield `${x},${y}`;
      }
    }
  }

  /** The segments that may lie within a reach of a segment from a to b. */
  near(a: Point, b: Point, reach: number): Set<[Point, Point]> {
    const found = new Set<[Point, Point]>();
    for (const key of this.#keys(a, b, reach)) {
      for (const segment of this.#cells.get(key) ?? []) {
        found.add(segment);
      }
    }
    return found;
  }

  /** The least distance from a segment to the outline, looked for within a reach; Infinity beyond it. */
  distance(a: Point, b: Point, reach: number): number {
    let least = Number.POSITIVE_INFINITY;
    for (const [c, d] of this.near(a, b, reach)) {
      least = Math.min(least, segmentDistance(a, b, c, d));
    }
    return least;
  }
}

/** A grid of the segments of an area, of cells about its size over 32. */
export function gridOf(outlines: Outlines): SegmentGrid {
  const box = boundsOf(outlines.loops) ?? { x: 0, y: 0, width: 1, height: 1 };
  return new SegmentGrid(
    segmentsOf(outlines),
    Math.max(box.width, box.height) / 32,
  );
}

/**
 * Whether outlines lie wholly in an area, at least a margin from each of its edges:
 * none of their segments comes nearer to an edge, each of them starts inside, and no
 * hole of the area lies inside one of their loops, so that the area of what lies
 * outside is none.
 */
export function liesInside(
  area: readonly (readonly Point[])[],
  outlines: Outlines,
  margin: number,
  grid: SegmentGrid = gridOf({ loops: area, lines: [] }),
): boolean {
  const all = [...outlines.loops, ...outlines.lines];
  const box = boundsOf(all);
  const around = boundsOf(area);
  if (
    !box ||
    !around ||
    box.x < around.x + margin ||
    box.y < around.y + margin ||
    box.x + box.width > around.x + around.width - margin ||
    box.y + box.height > around.y + around.height - margin
  ) {
    return false;
  }
  if (!all.every((line) => inZone(area, line[0] as Point))) {
    return false;
  }
  if (area.some((loop) => inZone(outlines.loops, loop[0] as Point))) {
    return false;
  }
  const least = Math.max(margin, 1e-9);
  return segmentsOf(outlines).every(
    ([a, b]) => grid.distance(a, b, least) >= least,
  );
}

/** The signed area of a loop: positive where it turns clockwise on the screen. */
function signedArea(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return twice / 2;
}

/** The middle of the area of loops, holes taken away; that of their box where they enclose none. */
export function centroidOf(area: readonly (readonly Point[])[]): Point {
  let sum = 0;
  let cx = 0;
  let cy = 0;
  area.forEach((loop, index) => {
    // A loop inside an odd number of others is a hole, whichever way it turns.
    const around = area.filter(
      (other, at) => at !== index && inZone([other], loop[0] as Point),
    ).length;
    const sign = (around % 2 === 0 ? 1 : -1) * Math.sign(signedArea(loop));
    loop.forEach(([x, y], at) => {
      const [nx, ny] = loop[(at + 1) % loop.length] as Point;
      const cross = (x * ny - nx * y) * sign;
      sum += cross;
      cx += (x + nx) * cross;
      cy += (y + ny) * cross;
    });
  });
  if (Math.abs(sum) < 1e-12) {
    const box = boundsOf(area) as Bounds;
    return [box.x + box.width / 2, box.y + box.height / 2];
  }
  return [cx / (3 * sum), cy / (3 * sum)];
}

/** The hull of points, the way round that the screen shows clockwise. */
export function hullOf(points: readonly Point[]): Point[] {
  const sorted = [...points].sort(
    (one, two) => one[0] - two[0] || one[1] - two[1],
  );
  const cross = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: readonly Point[]) => {
    const out: Point[] = [];
    for (const point of list) {
      while (
        out.length >= 2 &&
        cross(
          out[out.length - 2] as Point,
          out[out.length - 1] as Point,
          point,
        ) <= 0
      ) {
        out.pop();
      }
      out.push(point);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** A rectangle at an angle: its middle, its sides along the angle and across it, and the angle in degrees. */
export interface TurnedBox {
  readonly centre: Point;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

/** How far a point lies along a way. */
const reachOf = ([px, py]: Point, x: number, y: number) => px * x + py * y;

/**
 * The rectangle of the least area round points, by the sides of their hull, its angle
 * the one nearest to upright, between -45° and 45°.
 */
export function leastBox(points: readonly Point[]): TurnedBox {
  const hull = hullOf(points);
  if (hull.length < 3) {
    // Points on one line have no area to turn by: their box, upright.
    const box = boundsOf([points]) as Bounds;
    return {
      centre: [box.x + box.width / 2, box.y + box.height / 2],
      width: box.width,
      height: box.height,
      angle: 0,
    };
  }
  let best: TurnedBox | null = null;
  let least = Number.POSITIVE_INFINITY;
  // The points of the hull farthest along each side, against it, and to either side of it:
  // as the sides turn round, each goes on round the hull from where it was, so that a
  // round part of a thousand points takes a thousand steps, not a million.
  const count = hull.length;
  const farthest = (x: number, y: number) =>
    hull.reduce(
      (far, point, at) =>
        reachOf(point, x, y) > reachOf(hull[far] as Point, x, y) ? at : far,
      0,
    );
  const onward = (from: number, x: number, y: number) => {
    let far = from;
    for (let step = 0; step < count; step += 1) {
      const next = (far + 1) % count;
      if (
        reachOf(hull[next] as Point, x, y) < reachOf(hull[far] as Point, x, y)
      ) {
        break;
      }
      far = next;
    }
    return far;
  };
  let ends: [number, number, number, number] | null = null;
  for (let at = 0; at < count; at += 1) {
    const a = hull[at] as Point;
    const b = hull[(at + 1) % count] as Point;
    const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const [x, y] = [Math.cos(way), Math.sin(way)];
    ends = ends
      ? [
          onward(ends[0], x, y),
          onward(ends[1], -y, x),
          onward(ends[2], -x, -y),
          onward(ends[3], y, -x),
        ]
      : [farthest(x, y), farthest(-y, x), farthest(-x, -y), farthest(y, -x)];
    // With the points beside them, which lie as far but for the rounding.
    const outer = ends.flatMap((end) =>
      [count - 1, 0, 1].map((step) => hull[(end + step) % count] as Point),
    );
    // The angle of the sides nearest to upright, whose ends are those of the side.
    const angle = way - (Math.PI / 2) * Math.round(way / (Math.PI / 2));
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const along = outer.map((point) => reachOf(point, cos, sin));
    const across = outer.map((point) => reachOf(point, -sin, cos));
    const [u0, u1] = [Math.min(...along), Math.max(...along)];
    const [v0, v1] = [Math.min(...across), Math.max(...across)];
    const area = (u1 - u0) * (v1 - v0);
    if (area < least - 1e-9) {
      least = area;
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      best = {
        centre: [u * cos - v * sin, u * sin + v * cos],
        width: u1 - u0,
        height: v1 - v0,
        angle: (angle * 180) / Math.PI,
      };
    }
  }
  return best as TurnedBox;
}
