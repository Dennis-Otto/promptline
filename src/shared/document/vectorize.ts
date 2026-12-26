/**
 * Pictures made into drawings for the laser: the dark shapes of a picture as smooth
 * curves, or the middle lines of its strokes as single lines to score. The outlines
 * along the edges of the pixels lose their steps at the middles of the edges, break
 * where they turn sharply, and each run between two corners becomes the fewest
 * cubic curves within a tolerance, by Philip J. Schneider's fitting of digitized
 * curves (Graphics Gems, 1990), a true arc where the run is one, or a straight line;
 * an outline that is a circle becomes one. The middle lines come from thinning the
 * dark shapes to lines of one pixel (Zhang and Suen, 1984), and a dot, which leaves no
 * line, becomes a small circle. A small picture made larger before is traced with its
 * tolerances and spans as many times larger, so that the steps of its own pixels are no
 * corners. Plain functions on pixels in RGBA, so that the tests run them without a page.
 */

import {
  arcSegments,
  circleOf,
  circleSegments,
  roundOf,
  sweepOf,
} from "./arcs.ts";
import { CUT_STYLE } from "./folding.ts";
import type { Ink } from "./ink.ts";
import { dotsOf, type MiddleLine, middleLines } from "./middle-lines.ts";
import { type Document, type Id, type Matrix, newId } from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  leastTurning,
  loopsOf,
  type Place,
  pathOfLoop,
  placeOf,
  turning,
} from "./trace.ts";

type Point = readonly [number, number];

/** A piece of a drawn line: straight to a point, or a cubic curve with its two handles. */
export type Segment =
  | { readonly to: Point }
  | { readonly c1: Point; readonly c2: Point; readonly to: Point };

/** How a picture becomes a drawing: the outlines of its dark shapes, or the middles of its strokes. */
export const VECTORIZE_MODES = ["outline", "centerline"] as const;
export type VectorizeMode = (typeof VECTORIZE_MODES)[number];

/** What the drawing of a picture's outlines is for: an area to engrave, or lines to cut. */
export const VECTOR_WORKS = ["engrave", "cut"] as const;
export type VectorWork = (typeof VECTOR_WORKS)[number];

/** How closely the curves follow the pixels, in pixels: finer keeps more detail. */
export const SMOOTHNESS = { fine: 0.6, medium: 1.1, strong: 2 } as const;
export type Smoothness = keyof typeof SMOOTHNESS;

/**
 * How closely the curves follow the pixels of a picture made a whole number of times
 * larger, in those pixels: its edges run between the pixels that it had, to about half
 * of one, so that it takes no more than half of the tolerance of these.
 */
export function toleranceOf(smoothness: Smoothness, pixel: number): number {
  return (SMOOTHNESS[smoothness] * (1 + pixel)) / 2;
}

/** How often the noise of a picture's soft edges is smoothed away, which a grain or JPEG leaves; a coarse picture has none to spare. */
const SOFT_PASSES = { fine: 2, medium: 4, strong: 12 } as const;

/** The share of the tolerance that soft edges take, whose points lie on the edge itself. */
const SOFT = 0.35;

/** The ink from which a pixel is all ink, and the share of the edges of a loop between more and less than that which makes it soft. */
const NEARLY_ALL = 247;
const SOFT_SHARE = 0.2;

/** The turn in degrees over a few pixels from which an outline has a corner. */
const CORNER_TURN = 60;

/** The same along the edges of pixels, where a soft edge cuts a right angle off by a pixel. */
const EDGE_TURN = 50;

/** The pixels over which the turn at a point is measured. */
const CORNER_SPAN = 2;

/** The points over which the direction of a line at a point is measured. */
const TANGENT_SPAN = 3;

/** The least sweep of a run, in radians, that becomes an arc rather than curves: 20 degrees. */
const ARC_SWEEP = Math.PI / 9;

/** The fewest points of a run that an arc is looked for in. */
const ARC_POINTS = 6;

/**
 * A line with the noise of its pixels smoothed away, each point moved towards the middle
 * of its neighbours in each pass; the ends of an open one stay where they are.
 */
function smoothed(
  points: readonly Point[],
  closed: boolean,
  passes: number,
): Point[] {
  const count = points.length;
  let line = [...points];
  for (let pass = 0; pass < passes; pass += 1) {
    line = line.map((point, index) =>
      closed || (index > 0 && index < count - 1)
        ? scale(
            add(
              add(line[(index - 1 + count) % count] as Point, scale(point, 2)),
              line[(index + 1) % count] as Point,
            ),
            1 / 4,
          )
        : point,
    );
  }
  return line;
}

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const scale = (a: Point, s: number): Point => [a[0] * s, a[1] * s];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const length = (a: Point) => Math.hypot(a[0], a[1]);
const unit = (a: Point): Point => {
  const size = length(a);
  return size === 0 ? [0, 0] : [a[0] / size, a[1] / size];
};

/** The point at t of a cubic curve. */
function bezier(curve: readonly Point[], t: number): Point {
  const [p0, p1, p2, p3] = curve as [Point, Point, Point, Point];
  const s = 1 - t;
  return [
    s * s * s * p0[0] +
      3 * s * s * t * p1[0] +
      3 * s * t * t * p2[0] +
      t * t * t * p3[0],
    s * s * s * p0[1] +
      3 * s * s * t * p1[1] +
      3 * s * t * t * p2[1] +
      t * t * t * p3[1],
  ];
}

/** The parameters of points by the length along them, from 0 to 1. */
function chordParameters(points: readonly Point[]): number[] {
  const u = [0];
  for (let at = 1; at < points.length; at += 1) {
    u.push(
      (u[at - 1] as number) +
        length(sub(points[at] as Point, points[at - 1] as Point)),
    );
  }
  const total = u.at(-1) as number;
  return u.map((value) => (total === 0 ? 0 : value / total));
}

/** The cubic curve through the ends with handles along the tangents, nearest the points by least squares. */
function fittedCurve(
  points: readonly Point[],
  u: readonly number[],
  start: Point,
  end: Point,
): Point[] {
  const first = points[0] as Point;
  const last = points.at(-1) as Point;
  const c = [
    [0, 0],
    [0, 0],
  ];
  const x = [0, 0];
  points.forEach((point, at) => {
    const t = u[at] as number;
    const s = 1 - t;
    const b0 = s * s * s;
    const b1 = 3 * s * s * t;
    const b2 = 3 * s * t * t;
    const b3 = t * t * t;
    const a1 = scale(start, b1);
    const a2 = scale(end, b2);
    (c[0] as number[])[0] = ((c[0] as number[])[0] as number) + dot(a1, a1);
    (c[0] as number[])[1] = ((c[0] as number[])[1] as number) + dot(a1, a2);
    (c[1] as number[])[1] = ((c[1] as number[])[1] as number) + dot(a2, a2);
    const rest = sub(
      point,
      add(add(scale(first, b0 + b1), scale(last, b2)), scale(last, b3)),
    );
    x[0] = (x[0] as number) + dot(a1, rest);
    x[1] = (x[1] as number) + dot(a2, rest);
  });
  (c[1] as number[])[0] = (c[0] as number[])[1] as number;
  const c00 = (c[0] as number[])[0] as number;
  const c01 = (c[0] as number[])[1] as number;
  const c11 = (c[1] as number[])[1] as number;
  const determinant = c00 * c11 - c01 * c01;
  const chord = length(sub(last, first));
  let alpha1 =
    determinant === 0
      ? 0
      : ((x[0] as number) * c11 - (x[1] as number) * c01) / determinant;
  let alpha2 =
    determinant === 0
      ? 0
      : (c00 * (x[1] as number) - c01 * (x[0] as number)) / determinant;
  // Handles that would point backwards or vanish, or reach further than the points go, as
  // of a few points that hardly say how long they are, which draws a spike far out of the
  // shape: a third of the chord, as a guess.
  const least = chord * 1e-6;
  const most = points.reduce(
    (sum, point, at) =>
      at === 0 ? 0 : sum + length(sub(point, points[at - 1] as Point)),
    0,
  );
  if (alpha1 < least || alpha2 < least || alpha1 > most || alpha2 > most) {
    alpha1 = chord / 3;
    alpha2 = chord / 3;
  }
  return [
    first,
    add(first, scale(start, alpha1)),
    add(last, scale(end, alpha2)),
    last,
  ];
}

/** The farthest any point lies from the curve at its parameter, and where. */
function farthest(
  points: readonly Point[],
  curve: readonly Point[],
  u: readonly number[],
): { distance: number; index: number } {
  let distance = 0;
  let index = Math.floor(points.length / 2);
  for (let at = 1; at < points.length - 1; at += 1) {
    const away = length(
      sub(bezier(curve, u[at] as number), points[at] as Point),
    );
    if (away > distance) {
      distance = away;
      index = at;
    }
  }
  return { distance, index };
}

/** Better parameters of the points on the curve, by a step of Newton and Raphson each. */
function reparameterized(
  points: readonly Point[],
  curve: readonly Point[],
  u: readonly number[],
): number[] {
  const [p0, p1, p2, p3] = curve as [Point, Point, Point, Point];
  const first = [sub(p1, p0), sub(p2, p1), sub(p3, p2)].map((each) =>
    scale(each, 3),
  ) as [Point, Point, Point];
  const second = [sub(first[1], first[0]), sub(first[2], first[1])].map(
    (each) => scale(each, 2),
  ) as [Point, Point];
  return points.map((point, at) => {
    const t = u[at] as number;
    const s = 1 - t;
    const q = sub(bezier(curve, t), point);
    const q1 = add(
      add(scale(first[0], s * s), scale(first[1], 2 * s * t)),
      scale(first[2], t * t),
    );
    const q2 = add(scale(second[0], s), scale(second[1], t));
    // Where the curve has no direction, q1 is nothing: the step is nothing too, and
    // the least number above it keeps it from dividing by nothing.
    const denominator = dot(q1, q1) + dot(q, q2) + Number.MIN_VALUE;
    return Math.max(0, Math.min(1, t - dot(q, q1) / denominator));
  });
}

/** The straightest a run of points is: the farthest any lies from the line between its ends. */
function offLine(points: readonly Point[]): number {
  const first = points[0] as Point;
  const last = points.at(-1) as Point;
  const along = sub(last, first);
  const size = length(along);
  return points.reduce((most, point) => {
    const away =
      size === 0
        ? length(sub(point, first))
        : Math.abs(
            (point[0] - first[0]) * along[1] - (point[1] - first[1]) * along[0],
          ) / size;
    return Math.max(most, away);
  }, 0);
}

/**
 * The fewest segments within a tolerance through a run of points, from its first to
 * its last, leaving and arriving along tangents: a line where a run between corners
 * is straight, else cubic curves, split where they stray most, which stay smooth
 * through the splits.
 */
export function fitRun(
  points: readonly Point[],
  tolerance: number,
  start: Point = unit(
    sub(
      points[Math.min(TANGENT_SPAN, points.length - 1)] as Point,
      points[0] as Point,
    ),
  ),
  end: Point = unit(
    sub(
      points.at(-1 - Math.min(TANGENT_SPAN, points.length - 1)) as Point,
      points.at(-1) as Point,
    ),
  ),
  straight = true,
): Segment[] {
  const last = points.at(-1) as Point;
  if (points.length < 3 || (straight && offLine(points) <= tolerance / 2)) {
    return [{ to: last }];
  }
  let u = chordParameters(points);
  let curve = fittedCurve(points, u, start, end);
  let worst = farthest(points, curve, u);
  // Close enough to mend by better parameters.
  for (
    let tries = 0;
    tries < 4 && worst.distance > tolerance && worst.distance < tolerance * 4;
    tries += 1
  ) {
    u = reparameterized(points, curve, u);
    curve = fittedCurve(points, u, start, end);
    worst = farthest(points, curve, u);
  }
  if (worst.distance <= tolerance) {
    return [
      { c1: curve[1] as Point, c2: curve[2] as Point, to: curve[3] as Point },
    ];
  }
  // Split where the curve strays most, smooth through the point of the split.
  const split = Math.max(1, Math.min(points.length - 2, worst.index));
  const reach = Math.min(TANGENT_SPAN, split, points.length - 1 - split);
  const middle = unit(
    sub(points[split - reach] as Point, points[split + reach] as Point),
  );
  return [
    ...fitRun(points.slice(0, split + 1), tolerance, start, middle, false),
    ...fitRun(points.slice(split), tolerance, scale(middle, -1), end, false),
  ];
}

/**
 * The turn in degrees at each point of a line, measured over a few points either side;
 * of an open line, none where those points run past its ends.
 */
function turns(
  points: readonly Point[],
  span: number,
  closed = true,
): number[] {
  const count = points.length;
  const at = (index: number) =>
    points[((index % count) + count) % count] as Point;
  return points.map((point, index) => {
    if (!closed && (index < span || index + span >= count)) {
      return 0;
    }
    const into = unit(sub(point, at(index - span)));
    const out = unit(sub(at(index + span), point));
    return (
      (Math.acos(Math.max(-1, Math.min(1, dot(into, out)))) * 180) / Math.PI
    );
  });
}

/**
 * The corners of a line: where it turns by CORNER_TURN, or as given, or more over a span of points,
 * and still by most of that over twice as many, so that a nub of a pixel is none; the
 * sharpest of each bend. A wider span finds no corner in the steps of pixels as large.
 * An open line has none at its ends.
 */
export function cornersOf(
  points: readonly Point[],
  span = CORNER_SPAN,
  closed = true,
  least = CORNER_TURN,
): number[] {
  const count = points.length;
  if (count < 4 * span + 2) {
    return [];
  }
  const turned = turns(points, span, closed);
  const wide = turns(points, 2 * span, closed);
  const corners: number[] = [];
  turned.forEach((turn, index) => {
    if (turn < least || (wide[index] as number) < (least * 3) / 4) {
      return;
    }
    // The sharpest within the span, the first of equals.
    for (let step = 1; step <= span; step += 1) {
      const before = turned[(index - step + count) % count] as number;
      const after = turned[(index + step) % count] as number;
      if (before >= turn || after > turn) {
        return;
      }
    }
    corners.push(index);
  });
  return corners;
}

/**
 * How much of the shape each pixel holds, and the level from which it counts as of it:
 * a picture's soft edges say between which two pixels, and where between them, the
 * edge of a shape runs.
 */
export interface SoftEdges {
  readonly ink: Uint8Array;
  readonly level: number;
  readonly width: number;
  readonly height: number;
  /** How often their noise is smoothed away. */
  readonly passes: number;
}

/**
 * The points of a loop of pixel corners where its shape ends: the middle of each edge,
 * which loses the steps, or, where the picture has soft edges, where between the
 * middles of the two pixels beside it the ink falls to its level. So a line at a slant
 * comes out straight rather than along the pixels nearest it, which lay up to half a
 * pixel off.
 */
function edgePoints(
  loop: readonly Point[],
  soft?: SoftEdges,
): { line: Point[]; isSoft: boolean } {
  let between = 0;
  const line = loop.map((point, index): Point => {
    const next = loop[(index + 1) % loop.length] as Point;
    const [dx, dy] = [next[0] - point[0], next[1] - point[1]];
    const [x, y] = [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
    // The shape lies on the right of the way: the pixel inside, and the one outside.
    const [ix, iy] = [x - dy / 2 - 0.5, y + dx / 2 - 0.5];
    const [ox, oy] = [ix + dy, iy - dx];
    if (!soft || ox < 0 || oy < 0 || ox >= soft.width || oy >= soft.height) {
      return [x, y];
    }
    const inside = soft.ink[iy * soft.width + ix] as number;
    const outside = soft.ink[oy * soft.width + ox] as number;
    between += inside < NEARLY_ALL || outside > 255 - NEARLY_ALL ? 1 : 0;
    const off = (inside - soft.level) / (inside - outside) - 0.5;
    return [x + dy * off, y - dx * off];
  });
  return { line, isSoft: between >= SOFT_SHARE * loop.length };
}

/** The directions in which a run of points leaves its first and arrives at its last, over a span of them. */
function tangentsOf(points: readonly Point[], span: number): [Point, Point] {
  const reach = Math.min(span, points.length - 1);
  return [
    unit(sub(points[reach] as Point, points[0] as Point)),
    unit(sub(points.at(-1 - reach) as Point, points.at(-1) as Point)),
  ];
}

/**
 * A run of points between two corners as segments within a tolerance: a line where it
 * is straight, an arc of a circle where it is one and goes round far enough, else
 * cubic curves, leaving and arriving along its tangents over a span of points.
 */
function runSegments(
  run: readonly Point[],
  tolerance: number,
  span: number,
): Segment[] {
  const round = run.length >= ARC_POINTS ? circleOf(run) : null;
  if (round && offLine(run) > tolerance / 2 && round.off <= tolerance / 2) {
    const sweep = sweepOf(run, round.circle);
    if (Math.abs(sweep) >= ARC_SWEEP) {
      return arcSegments(
        round.circle,
        run[0] as Point,
        sweep,
        run.at(-1) as Point,
      );
    }
  }
  const [start, end] = tangentsOf(run, span);
  return fitRun(run, tolerance, start, end);
}

/**
 * A closed line as segments within a tolerance, from its first point: a circle where
 * it is one, else broken at its corners and smooth through every other point. Its
 * pixels may be a whole number times as small as those of the picture, which makes
 * the spans and the smoothing as many times wider. `off` says how many pixels of the
 * picture a circle may lie off it, where not as many as roundOf takes, and `edges` that
 * its points are the edges of pixels, whose corners lie beyond them; `passes` how often
 * their noise is smoothed away, where not twice for each pixel.
 */
export function fitLoop(
  line: readonly Point[],
  tolerance: number,
  pixel = 1,
  {
    off,
    edges = false,
    passes,
  }: { off?: number; edges?: boolean; passes?: number } = {},
): {
  start: Point;
  segments: Segment[];
} {
  const round = roundOf(line, pixel, off);
  if (round) {
    return circleSegments(round, line[0] as Point, turning(line) > 0);
  }
  const bends = {
    ...(edges ? pixelEdges(pixel) : drawnPoints(pixel)),
    ...(passes === undefined ? {} : { passes }),
  };
  const corners = cornersOf(line, bends.span, true, bends.turn);
  if (corners.length === 0) {
    const points = smoothed(line, true, bends.passes);
    const count = points.length;
    // Smooth all round: the seam leaves and arrives along the same tangent.
    const span = TANGENT_SPAN * pixel;
    const seam = unit(
      sub(
        points[span % count] as Point,
        points[(((count - span) % count) + count) % count] as Point,
      ),
    );
    return {
      start: points[0] as Point,
      segments: fitRun(
        [...points, points[0] as Point],
        tolerance,
        seam,
        scale(seam, -1),
        false,
      ),
    };
  }
  return fitPieces(line, corners, true, {
    tolerance,
    ...bends,
  });
}

/** How a line is fitted between its corners, by what its points are. */
interface Bends {
  /** Over how many points the turn at a corner is measured, and how much it is at least, in degrees. */
  readonly span: number;
  readonly turn: number;
  /** Over how many points the line bends at a corner, which the fit leaves out. */
  readonly bend: number;
  /** How far the crossing of the two lines may lie from a corner to be it; 0 keeps the corner. */
  readonly slack: number;
  /** Over how many points the direction of a line is measured. */
  readonly reach: number;
  /** How often the noise of the pixels is smoothed away. */
  readonly passes: number;
}

/**
 * The edges of pixels, which cut each corner off by half a pixel, and by up to two where
 * the edges of the picture are soft.
 */
const pixelEdges = (pixel: number): Bends => ({
  span: CORNER_SPAN * pixel + 1,
  turn: EDGE_TURN,
  bend: 2 * pixel + 1,
  slack: pixel + 1,
  reach: TANGENT_SPAN * pixel,
  passes: 2 * pixel,
});

/** The points of a drawn line, whose corners are where they are. */
const drawnPoints = (pixel: number): Bends => ({
  span: CORNER_SPAN * pixel,
  turn: CORNER_TURN,
  bend: 1,
  slack: 0,
  reach: TANGENT_SPAN * pixel,
  passes: 2 * pixel,
});

/**
 * An open line as segments within a tolerance, from its first point to its last:
 * broken at its corners, smooth through every other point, with a whole number of its
 * pixels to one of the picture, as fitLoop takes them.
 */
export function fitLine(
  line: readonly Point[],
  tolerance: number,
  pixel = 1,
): {
  start: Point;
  segments: Segment[];
} {
  const bends = drawnPoints(pixel);
  return fitPieces(
    line,
    cornersOf(line, bends.span, false, bends.turn),
    false,
    {
      tolerance,
      ...bends,
    },
  );
}

/** The point where two lines cross, each through two points; null for lines that hardly do. */
function crossingOf(a: Point, b: Point, c: Point, d: Point): Point | null {
  const [one, other] = [unit(sub(b, a)), unit(sub(d, c))];
  const turn = one[0] * other[1] - one[1] * other[0];
  const between = sub(c, a);
  return Math.abs(turn) < 0.3
    ? null
    : add(
        a,
        scale(one, (between[0] * other[1] - between[1] * other[0]) / turn),
      );
}

/**
 * A line as segments within a tolerance, piece by piece between its corners. The pixels
 * round a corner off, over as many points as `bend` says, so each is where the lines on
 * both sides of it cross, their directions taken over `reach` points. An open line keeps
 * its ends, but one that is loose goes straight on over the points that bend there.
 */
function fitPieces(
  line: readonly Point[],
  corners: readonly number[],
  closed: boolean,
  options: Omit<Bends, "span" | "turn"> & {
    readonly tolerance: number;
    /** Over how many points the line bends at its start and at its end; 0 for one that stays. */
    readonly loose?: readonly [number, number];
  },
): { start: Point; segments: Segment[] } {
  const { tolerance, passes, bend, slack, reach, loose = [0, 0] } = options;
  const count = line.length;
  const stops = closed
    ? [...corners, (corners[0] as number) + count]
    : [0, ...corners, count - 1];
  const pieces = stops.slice(1).map((to, at) => {
    const from = stops[at] as number;
    return Array.from(
      { length: to - from + 1 },
      (_, step) => line[(from + step) % count] as Point,
    );
  });
  // Whether an end of a piece is one of the open line, and each piece without its bends,
  // at least a third of it.
  const outer = (end: 0 | 1, at: number) =>
    !closed && at === (end === 0 ? 0 : pieces.length - 1);
  const straight = pieces.map((piece, at) => {
    const most = Math.floor((piece.length - 1) / 3);
    const less = (by: (end: 0 | 1) => number) =>
      ([0, 1] as const).map((end) => Math.min(most, Math.round(by(end)))) as [
        number,
        number,
      ];
    // Its corners go before the smoothing, which would pull it round them.
    const first = less((end) => (outer(end, at) ? 0 : 1));
    const all = less((end) =>
      outer(end, at) ? loose[end] : Math.max(1, bend),
    );
    const smooth = smoothed(
      piece.slice(first[0], piece.length - first[1]),
      false,
      passes,
    );
    return smooth.slice(all[0] - first[0], smooth.length - (all[1] - first[1]));
  });
  // A point of a piece from its start, or from its end, at its other end at most.
  const inward = (piece: readonly Point[], end: 0 | 1, by: number) => {
    const step = Math.min(by, piece.length - 1);
    return piece.at(end === 0 ? step : -1 - step) as Point;
  };
  const cornerOf = (before: number, after: number): Point => {
    const own = (pieces[after] as Point[])[0] as Point;
    const one = straight[before] as Point[];
    const other = straight[after] as Point[];
    const met = crossingOf(
      inward(one, 1, reach),
      inward(one, 1, 0),
      inward(other, 0, reach),
      inward(other, 0, 0),
    );
    return met && length(sub(met, own)) <= slack ? met : own;
  };
  const endOf = (end: 0 | 1): Point => {
    const own = line.at(end === 0 ? 0 : -1) as Point;
    const piece = straight.at(end === 0 ? 0 : -1) as Point[];
    const last = inward(piece, end, 0);
    const way = unit(sub(last, inward(piece, end, reach)));
    // As far along its line as it went, not into a corner of a stroke that ends square.
    return loose[end] === 0
      ? own
      : add(last, scale(way, Math.max(0, dot(sub(own, last), way))));
  };
  const meets = pieces.map((_, at) =>
    outer(0, at) ? endOf(0) : cornerOf((at || pieces.length) - 1, at),
  );
  meets.push(closed ? (meets[0] as Point) : endOf(1));
  return {
    start: meets[0] as Point,
    segments: straight.flatMap((piece, at) =>
      runSegments(
        // An end that stays is there already.
        [
          ...(outer(0, at) && loose[0] === 0 ? [] : [meets[at] as Point]),
          ...piece,
          ...(outer(1, at) && loose[1] === 0 ? [] : [meets[at + 1] as Point]),
        ],
        tolerance,
        reach,
      ),
    ),
  };
}

/**
 * How many edges of pixels go round a shape at most that is drawn by its corners: about
 * half a mm across at 10 pixels per mm, too few for the direction of a curve.
 */
const SMALL_LOOP = 24;

/**
 * The outlines along the edges of pixels, as loopsOf walks them, as path data within a
 * tolerance in pixels: true circles, straight sides, arcs and the fewest curves.
 */
export function outlinePath(
  loops: readonly (readonly Point[])[],
  tolerance: number,
  pixel: number,
  place: Place,
  soft?: SoftEdges,
): string {
  return loops
    .map((loop) => {
      if (loop.length <= SMALL_LOOP * pixel) {
        return pathOfLoop(loop, place, pixel);
      }
      const { line, isSoft } = edgePoints(loop, soft);
      const { start, segments } = fitLoop(
        line,
        isSoft ? tolerance * SOFT : tolerance,
        pixel,
        { edges: true, ...(soft && isSoft ? { passes: soft.passes } : {}) },
      );
      return pathOf(start, segments, place, true);
    })
    .join(" ");
}

/** Path data of segments, each point placed, closed or open. */
function pathOf(
  start: Point,
  segments: readonly Segment[],
  place: Place,
  closed: boolean,
): string {
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  const pair = (point: Point) => {
    const [x, y] = place(point);
    return `${tidy(x)} ${tidy(y)}`;
  };
  const parts = segments.map((segment) =>
    "c1" in segment
      ? `C${pair(segment.c1)} ${pair(segment.c2)} ${pair(segment.to)}`
      : `L${pair(segment.to)}`,
  );
  return `M${pair(start)} ${parts.join(" ")}${closed ? " Z" : ""}`;
}

/**
 * How far off its circle the middle line of a ring may lie, in pixels, as the thinning
 * moves it by up to one.
 */
const RING_OFF = 1;

/**
 * How closely a middle line follows its pixels, as a share of half the width of its
 * stroke, which nobody sees, and as many times the tolerance at most.
 */
const PEN_OFF = 0.3;
const PEN_MOST = 3;

/**
 * A middle line as segments, as the pen drew it: the thinning bends it over half the
 * width of its stroke at its corners, and at a loose end, into a corner of one that ends
 * square; where other lines meet it, it stays.
 */
function fitMiddle(
  { points, closed, joined, half }: MiddleLine,
  tolerance: number,
  pixel: number,
): { start: Point; segments: Segment[] } {
  const span = Math.max(
    CORNER_SPAN * pixel,
    Math.min(Math.round(half), Math.floor((points.length - 2) / 4)),
  );
  const corners = cornersOf(points, span, closed);
  if (closed && corners.length === 0) {
    return fitLoop(points, tolerance, pixel, { off: RING_OFF });
  }
  return fitPieces(points, corners, closed, {
    passes: 2 * pixel,
    tolerance: Math.max(
      tolerance,
      Math.min(PEN_MOST * tolerance, PEN_OFF * half),
    ),
    bend: half,
    slack: 2 * half + pixel,
    reach: Math.max(TANGENT_SPAN * pixel, Math.round(2 * half)),
    loose: [joined[0] ? 0 : half, joined[1] ? 0 : half],
  });
}

/**
 * The ink of a picture made into a drawing, as path data in mm on the artboard: the
 * outlines of its shapes with their holes, as smooth curves, or the middle lines
 * of its strokes, broken at their corners and without the hairs of a rough edge,
 * with its dots as small circles. Specks of fewer than four pixels go, so that a pixel
 * of a picture made larger stays, and of the outlines and the dots those of less than an
 * area in mm² where one is given. A picture made a whole number of times larger says so as
 * its pixel, which makes the tolerance and the spans as many times larger. Null where
 * no pixel holds more ink than its level.
 */
export function vectorized(
  { ink, level }: Pick<Ink, "ink" | "level">,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix,
  options: {
    readonly mode: VectorizeMode;
    readonly smoothness?: Smoothness;
    /** How many of the pixels make one of the picture, 1 unless given. */
    readonly pixel?: number;
    /** An area in mm² below which a shape or a hole is a speck and goes, 0 unless given. */
    readonly speck?: number;
  },
): string | null {
  const mask = Uint8Array.from(ink, (each) => (each > level ? 1 : 0));
  const pixel = options.pixel ?? 1;
  const smoothness = options.smoothness ?? "medium";
  const tolerance = toleranceOf(smoothness, pixel);
  const size = { width, height, widthMm, heightMm };
  const place = placeOf(size, transform);
  const least = leastTurning(size, transform, options.speck ?? 0);
  if (options.mode === "outline") {
    const outlines = loopsOf(mask, width, height).filter(
      (loop) => Math.abs(turning(loop)) >= least,
    );
    return outlines.length === 0
      ? null
      : outlinePath(outlines, tolerance, pixel, place, {
          ink,
          level,
          width,
          height,
          passes: pixel > 1 ? 2 * pixel : SOFT_PASSES[smoothness],
        });
  }
  const strokes = middleLines(mask, width, height, pixel);
  const lines = strokes.map((stroke) => {
    const { start, segments } = fitMiddle(stroke, tolerance, pixel);
    return pathOf(start, segments, place, stroke.closed);
  });
  const dots = dotsOf(mask, strokes, width, height, pixel, least / 2).map(
    (dot) => {
      const { start, segments } = circleSegments(dot, [dot.cx, dot.cy], true);
      return pathOf(start, segments, place, true);
    },
  );
  return lines.length + dots.length === 0
    ? null
    : [...lines, ...dots].join(" ");
}

/**
 * How many shapes of a drawing a machine still makes in good time, one after the other;
 * a photo or a grainy scan gives tens of thousands.
 */
export const MANY_SHAPES = 2000;

/** How large a drawing is by its path data: its shapes, and the points of all of them. */
export function drawnSize(d: string): { shapes: number; points: number } {
  let [shapes, points] = [0, 0];
  for (const [command] of d.matchAll(/[MLC]/g)) {
    shapes += command === "M" ? 1 : 0;
    points += 1;
  }
  return { shapes, points };
}

/**
 * The step that puts the drawing of a picture on a layer that lasers it as it is: an
 * outline filled on the first layer that engraves vectors, or as lines on the first that
 * cuts, a middle line stroked on
 * the first that scores, a new one of the names given where there is none; and that
 * takes the picture away unless it is kept. Null where the picture is gone.
 */
export function vectorizedEdit(
  document: Document,
  pictureId: Id,
  d: string,
  options: {
    readonly mode: VectorizeMode;
    /** What its outlines are for, to engrave unless given. */
    readonly work?: VectorWork | undefined;
    readonly name: string;
    readonly keepPicture: boolean;
    /** The name of a new layer of the process, in the language of the window. */
    readonly layerName: string;
  },
): { label: string; operations: Operation[]; id: Id } | null {
  const picture = document.objects[pictureId];
  if (picture?.kind !== "image") {
    return null;
  }
  const cut = options.mode === "outline" && options.work === "cut";
  const process = cut
    ? "cut"
    : options.mode === "outline"
      ? "engrave-vector"
      : "score";
  const operations: Operation[] = [];
  let layer = document.layers.find(
    (each) => each.process === process && each.visible && !each.locked,
  );
  if (!layer) {
    layer = {
      id: newId(document, "layer"),
      name: options.layerName,
      visible: true,
      locked: false,
      process,
      objects: [],
    };
    operations.push({
      type: "add-layer",
      layer,
      index: document.layers.length,
    });
  }
  const id = newId(document, "path");
  operations.push({
    type: "add-object",
    layer: layer.id,
    index: layer.objects.length,
    object: {
      id,
      kind: "path",
      name: options.name,
      transform: [1, 0, 0, 1, 0, 0],
      style: cut
        ? CUT_STYLE
        : options.mode === "outline"
          ? { fill: "#000000", stroke: null, strokeWidth: 0 }
          : { fill: null, stroke: "#000000", strokeWidth: 0.2 },
      process: null,
      ...(picture.group ? { group: picture.group } : {}),
      d,
    },
  });
  if (!options.keepPicture) {
    operations.push({ type: "remove-object", id: pictureId });
  }
  return {
    label: `Vectorize ${picture.name} (${options.mode})`,
    operations,
    id,
  };
}
