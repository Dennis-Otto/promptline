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
  type Circle,
  circleOf,
  circleSegments,
  roundOf,
  sweepOf,
} from "./arcs.ts";
import { type Document, type Id, type Matrix, newId } from "./model.ts";
import type { Operation } from "./operations.ts";
import { darkMask, loopsOf, MIN_TRACE_PIXELS, turning } from "./trace.ts";

type Point = readonly [number, number];

/** A piece of a drawn line: straight to a point, or a cubic curve with its two handles. */
export type Segment =
  | { readonly to: Point }
  | { readonly c1: Point; readonly c2: Point; readonly to: Point };

/** How a picture becomes a drawing: the outlines of its dark shapes, or the middles of its strokes. */
export const VECTORIZE_MODES = ["outline", "centerline"] as const;
export type VectorizeMode = (typeof VECTORIZE_MODES)[number];

/** How closely the curves follow the pixels, in pixels: finer keeps more detail. */
export const SMOOTHNESS = { fine: 0.6, medium: 1.1, strong: 2 } as const;
export type Smoothness = keyof typeof SMOOTHNESS;

/** The turn in degrees over a few pixels from which an outline has a corner. */
const CORNER_TURN = 60;

/** The pixels over which the turn at a point is measured. */
const CORNER_SPAN = 2;

/** The points over which the direction of a line at a point is measured. */
const TANGENT_SPAN = 3;

/** The least sweep of a run, in radians, that becomes an arc rather than curves: 20 degrees. */
const ARC_SWEEP = Math.PI / 9;

/** The fewest points of a run that an arc is looked for in. */
const ARC_POINTS = 6;

/**
 * A line with the noise of its pixels smoothed away, each point moved towards the
 * middle of its neighbours, twice unless more passes are asked for; its corners stay
 * where they are, and the ends of an open one.
 */
function smoothed(
  points: readonly Point[],
  corners: readonly number[],
  closed = true,
  passes = 2,
): Point[] {
  const kept = new Set(closed ? corners : [0, points.length - 1, ...corners]);
  let line = [...points];
  for (let pass = 0; pass < passes; pass += 1) {
    const count = line.length;
    line = line.map((point, index) =>
      kept.has(index)
        ? point
        : scale(
            add(
              add(line[(index - 1 + count) % count] as Point, scale(point, 2)),
              line[(index + 1) % count] as Point,
            ),
            1 / 4,
          ),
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
  // Handles that would point backwards or vanish: a third of the chord, as a guess.
  const least = chord * 1e-6;
  if (alpha1 < least || alpha2 < least) {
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
 * The corners of a line: where it turns by CORNER_TURN or more over a span of points,
 * and still by most of that over twice as many, so that a nub of a pixel is none; the
 * sharpest of each bend. A wider span finds no corner in the steps of pixels as large.
 * An open line has none at its ends.
 */
export function cornersOf(
  points: readonly Point[],
  span = CORNER_SPAN,
  closed = true,
): number[] {
  const count = points.length;
  if (count < 4 * span + 2) {
    return [];
  }
  const turned = turns(points, span, closed);
  const wide = turns(points, 2 * span, closed);
  const corners: number[] = [];
  turned.forEach((turn, index) => {
    if (turn < CORNER_TURN || (wide[index] as number) < (CORNER_TURN * 3) / 4) {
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

/** The middles of the edges of a loop of pixel corners, which lose its steps. */
function middles(loop: readonly Point[]): Point[] {
  return loop.map((point, index) => {
    const next = loop[(index + 1) % loop.length] as Point;
    return [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2];
  });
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
 * the spans and the smoothing as many times wider.
 */
export function fitLoop(
  line: readonly Point[],
  tolerance: number,
  pixel = 1,
): {
  start: Point;
  segments: Segment[];
} {
  const corners = cornersOf(line, CORNER_SPAN * pixel);
  const points = smoothed(line, corners, true, 2 * pixel);
  const count = points.length;
  if (corners.length === 0) {
    const round = roundOf(line, pixel);
    if (round) {
      return circleSegments(
        round,
        points[0] as Point,
        sweepOf([...points, points[0] as Point], round) > 0,
      );
    }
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
  const segments: Segment[] = [];
  corners.forEach((corner, at) => {
    const next = corners[(at + 1) % corners.length] as number;
    // To the next corner, and all round where it is the only one.
    const steps = (next - corner + count) % count || count;
    const run = Array.from(
      { length: steps + 1 },
      (_, step) => points[(corner + step) % count] as Point,
    );
    segments.push(...runSegments(run, tolerance, TANGENT_SPAN * pixel));
  });
  return { start: points[corners[0] as number] as Point, segments };
}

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
  const corners = cornersOf(line, CORNER_SPAN * pixel, false);
  const points = smoothed(line, corners, false, 2 * pixel);
  const stops = [0, ...corners, points.length - 1];
  const segments: Segment[] = [];
  for (let at = 1; at < stops.length; at += 1) {
    const run = points.slice(stops[at - 1], (stops[at] as number) + 1);
    segments.push(...runSegments(run, tolerance, TANGENT_SPAN * pixel));
  }
  return { start: points[0] as Point, segments };
}

/** Where a point of the pixels lies on the artboard, in mm. */
type Place = (point: Point) => Point;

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
 * The thin lines of a mask, one pixel wide, by thinning it in two passes until
 * nothing changes, keeping each line connected and its ends (Zhang and Suen). Only a
 * pixel at the edge of its shape can go, and one asked before only once a pixel beside
 * it went, so that each pass asks those alone: asking every pixel of a photo again for
 * each of the hundreds of layers of a dark area took it a minute.
 */
export function thinned(
  mask: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  // The mask with a border of a pixel all round, so that each has eight neighbours.
  const across = width + 2;
  const on = new Uint8Array(across * (height + 2));
  for (let y = 0; y < height; y += 1) {
    on.set(mask.subarray(y * width, (y + 1) * width), (y + 1) * across + 1);
  }
  // The neighbours clockwise from above.
  const around = [
    -across,
    1 - across,
    1,
    across + 1,
    across,
    across - 1,
    -1,
    -across - 1,
  ];
  // The pixels that each of the two passes asks next, each once, by a bit for each pass.
  const waiting: [number[], number[]] = [[], []];
  const asked = new Uint8Array(on.length);
  const ask = (at: number) => {
    for (const pass of [0, 1] as const) {
      if (((asked[at] as number) & (1 << pass)) === 0) {
        asked[at] = (asked[at] as number) | (1 << pass);
        waiting[pass].push(at);
      }
    }
  };
  for (let at = 0; at < on.length; at += 1) {
    if (on[at] && around.some((step) => !on[at + step])) {
      ask(at);
    }
  }
  while (waiting[0].length + waiting[1].length > 0) {
    for (const pass of [0, 1] as const) {
      const gone: number[] = [];
      const asking = waiting[pass];
      waiting[pass] = [];
      for (const at of asking) {
        asked[at] = (asked[at] as number) & ~(1 << pass);
        if (on[at] && goesFrom(on, at, across, pass)) {
          gone.push(at);
        }
      }
      // All at once, as each was asked with the others still there.
      for (const at of gone) {
        on[at] = 0;
      }
      for (const at of gone) {
        for (const step of around) {
          if (on[at + step]) {
            ask(at + step);
          }
        }
      }
    }
  }
  const lines = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const from = (y + 1) * across + 1;
    lines.set(on.subarray(from, from + width), y * width);
  }
  return lines;
}

/**
 * Whether a pixel goes in a pass of the thinning: it has two to six neighbours, in one
 * run round it, and stands at the edge that the pass takes away, the lower right in the
 * first and the upper left in the second.
 */
function goesFrom(
  on: Uint8Array,
  at: number,
  across: number,
  pass: 0 | 1,
): boolean {
  const p2 = on[at - across] as number;
  const p3 = on[at - across + 1] as number;
  const p4 = on[at + 1] as number;
  const p5 = on[at + across + 1] as number;
  const p6 = on[at + across] as number;
  const p7 = on[at + across - 1] as number;
  const p8 = on[at - 1] as number;
  const p9 = on[at - across - 1] as number;
  const count = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
  // How often a neighbour that is there follows one that isn't, clockwise.
  const runs =
    (1 - p2) * p3 +
    (1 - p3) * p4 +
    (1 - p4) * p5 +
    (1 - p5) * p6 +
    (1 - p6) * p7 +
    (1 - p7) * p8 +
    (1 - p8) * p9 +
    (1 - p9) * p2;
  return (
    count >= 2 &&
    count <= 6 &&
    runs === 1 &&
    (pass === 0
      ? p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0
      : p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)
  );
}

/**
 * The lines of a thin mask as runs of pixel centres: from each end or crossing to the
 * next, and each ring once; spurs shorter than a few pixels from a crossing go.
 */
export function strokesOf(
  lines: Uint8Array,
  width: number,
  height: number,
  spur = 4,
): { points: Point[]; closed: boolean }[] {
  const index = (x: number, y: number) => y * width + x;
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && lines[index(x, y)] === 1;
  // The pixels beside one, and those at a corner of it that no pixel beside it joins
  // to it, so that a step of a line is no crossing.
  const neighbours = (at: number): number[] => {
    const x = at % width;
    const y = Math.floor(at / width);
    const found: number[] = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const diagonal = dx !== 0 && dy !== 0;
        if (
          (dx || dy) &&
          on(x + dx, y + dy) &&
          !(diagonal && (on(x + dx, y) || on(x, y + dy)))
        ) {
          found.push(index(x + dx, y + dy));
        }
      }
    }
    return found;
  };
  const centre = (at: number): Point => [
    (at % width) + 0.5,
    Math.floor(at / width) + 0.5,
  ];
  const degree = new Map<number, number>();
  for (let at = 0; at < lines.length; at += 1) {
    if (lines[at]) {
      degree.set(at, neighbours(at).length);
    }
  }
  const walked = new Set<string>();
  const edge = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  const runs: { points: Point[]; closed: boolean; ends: number[] }[] = [];
  const walk = (from: number, first: number) => {
    const path = [from, first];
    walked.add(edge(from, first));
    let at = first;
    // A pixel in the middle of a line has one way on that isn't walked yet: a walk
    // ends only at an end, a crossing, or back where it started.
    while ((degree.get(at) as number) === 2) {
      const onward = neighbours(at).find(
        (each) => !walked.has(edge(at, each)),
      ) as number;
      walked.add(edge(at, onward));
      path.push(onward);
      at = onward;
      if (at === from) {
        break;
      }
    }
    return path;
  };
  // From every end and crossing first, then the rings that have neither.
  for (const [at, count] of degree) {
    if (count === 2) {
      continue;
    }
    for (const next of neighbours(at)) {
      if (!walked.has(edge(at, next))) {
        const path = walk(at, next);
        runs.push({
          points: path.map(centre),
          closed: false,
          ends: [at, path.at(-1) as number],
        });
      }
    }
  }
  for (const [at, count] of degree) {
    if (count !== 2) {
      continue;
    }
    const next = neighbours(at).find((each) => !walked.has(edge(at, each)));
    if (next !== undefined) {
      const path = walk(at, next);
      runs.push({
        points: path.map(centre),
        closed: path.at(-1) === at,
        ends: [],
      });
    }
  }
  // A short piece with a loose end is a crumb of the thinning or a speck; a piece
  // between two crossings stays, however short, so that the lines meet.
  return runs
    .filter(
      ({ points, ends }) =>
        !(
          points.length < spur &&
          ends.some((end) => (degree.get(end) as number) === 1)
        ),
    )
    .map(({ points, closed }) => ({
      points: closed ? points.slice(0, -1) : points,
      closed,
    }));
}

/**
 * The dots of a mask that its middle lines leave out, such as those of an ä or an i and
 * the full stops, as a round dot thins to a pixel or two, which is no line: each dark
 * area that no line runs through, as a circle round its middle half as wide as one of
 * its area. A dot is at least half as wide as the pen that drew the lines, and of
 * MIN_TRACE_PIXELS of the picture; a smaller one is a speck.
 */
function dotsOf(
  mask: Uint8Array,
  strokes: readonly { readonly points: readonly Point[] }[],
  width: number,
  height: number,
  pixel: number,
): Circle[] {
  const onLine = new Uint8Array(mask.length);
  for (const { points } of strokes) {
    for (const [x, y] of points) {
      onLine[Math.floor(y) * width + Math.floor(x)] = 1;
    }
  }
  // Each dark area by its pixels, side by side or corner to corner, as the lines join them.
  const left = Uint8Array.from(mask);
  const queue = new Int32Array(mask.length);
  const areas: { size: number; x: number; y: number; line: number }[] = [];
  for (let first = 0; first < left.length; first += 1) {
    if (!left[first]) {
      continue;
    }
    left[first] = 0;
    queue[0] = first;
    let queued = 1;
    const area = { size: 0, x: 0, y: 0, line: 0 };
    for (let next = 0; next < queued; next += 1) {
      const at = queue[next] as number;
      const [x, y] = [at % width, Math.floor(at / width)];
      area.size += 1;
      area.x += x + 0.5;
      area.y += y + 0.5;
      area.line += onLine[at] as number;
      for (
        let dy = Math.max(0, y - 1);
        dy <= Math.min(height - 1, y + 1);
        dy += 1
      ) {
        for (
          let dx = Math.max(0, x - 1);
          dx <= Math.min(width - 1, x + 1);
          dx += 1
        ) {
          const beside = dy * width + dx;
          if (left[beside]) {
            left[beside] = 0;
            queue[queued] = beside;
            queued += 1;
          }
        }
      }
    }
    areas.push(area);
  }
  // The width of the pen: the area of what has lines, by the pixels of the lines.
  const drawn = areas.filter((area) => area.line > 0);
  const sum = (of: (area: (typeof areas)[number]) => number) =>
    drawn.reduce((total, area) => total + of(area), 0);
  const pen =
    drawn.length > 0 ? sum((area) => area.size) / sum((area) => area.line) : 0;
  const least = Math.max(MIN_TRACE_PIXELS * pixel * pixel, (pen * pen) / 4);
  return areas
    .filter((area) => area.line === 0 && area.size >= least)
    .map(({ size, x, y }) => ({
      cx: x / size,
      cy: y / size,
      r: Math.sqrt(size / Math.PI) / 2,
    }));
}

/**
 * A picture of pixels made into a drawing, as path data in mm on the artboard: the
 * outlines of its dark shapes with their holes, as smooth curves, or the middle lines
 * of its dark strokes, with its dots as small circles. Specks of fewer than four pixels go, so that a pixel of a
 * picture made larger stays. A picture made a whole number of times larger says so
 * as its pixel, which makes the tolerance and the spans as many times larger. Null
 * where nothing is dark.
 */
export function vectorized(
  rgba: Uint8Array,
  width: number,
  height: number,
  widthMm: number,
  heightMm: number,
  transform: Matrix,
  options: {
    readonly mode: VectorizeMode;
    readonly threshold?: number;
    readonly smoothness?: Smoothness;
    /** How many of the pixels make one of the picture, 1 unless given. */
    readonly pixel?: number;
  },
): string | null {
  const mask = darkMask(rgba, width, height, options.threshold ?? 128);
  const pixel = options.pixel ?? 1;
  const tolerance = SMOOTHNESS[options.smoothness ?? "medium"] * pixel;
  const [a, b, c, d, e, f] = transform;
  const sx = widthMm / width;
  const sy = heightMm / height;
  const place: Place = ([px, py]) => {
    const [x, y] = [px * sx, py * sy];
    return [a * x + c * y + e, b * x + d * y + f];
  };
  if (options.mode === "outline") {
    const outlines = loopsOf(mask, width, height)
      .filter((loop) => Math.abs(turning(loop)) >= 2 * MIN_TRACE_PIXELS)
      .map((loop) => {
        const { start, segments } = fitLoop(middles(loop), tolerance, pixel);
        return pathOf(start, segments, place, true);
      });
    return outlines.length === 0 ? null : outlines.join(" ");
  }
  const strokes = strokesOf(
    thinned(mask, width, height),
    width,
    height,
    4 * pixel,
  );
  const lines = strokes.map(({ points, closed }) => {
    if (closed) {
      const { start, segments } = fitLoop(points, tolerance, pixel);
      return pathOf(start, segments, place, true);
    }
    const line = smoothed(points, [], false, 2 * pixel);
    const [start, end] = tangentsOf(line, TANGENT_SPAN * pixel);
    return pathOf(
      points[0] as Point,
      fitRun(line, tolerance, start, end),
      place,
      false,
    );
  });
  const dots = dotsOf(mask, strokes, width, height, pixel).map((dot) => {
    const { start, segments } = circleSegments(dot, [dot.cx, dot.cy], true);
    return pathOf(start, segments, place, true);
  });
  return lines.length + dots.length === 0
    ? null
    : [...lines, ...dots].join(" ");
}

/**
 * The step that puts the drawing of a picture on a layer that lasers it as it is: an
 * outline filled on the first layer that engraves vectors, a middle line stroked on
 * the first that scores, a new one of the names given where there is none; and that
 * takes the picture away unless it is kept. Null where the picture is gone.
 */
export function vectorizedEdit(
  document: Document,
  pictureId: Id,
  d: string,
  options: {
    readonly mode: VectorizeMode;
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
  const process = options.mode === "outline" ? "engrave-vector" : "score";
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
      style:
        options.mode === "outline"
          ? { fill: "#000000", stroke: null, strokeWidth: 0 }
          : { fill: null, stroke: "#000000", strokeWidth: 0.2 },
      process: null,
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
