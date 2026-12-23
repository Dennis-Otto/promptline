/**
 * Circles and arcs in the points of a trace, as a laser cuts them best: the circle
 * nearest the points by least squares (Kåsa, 1976), and an arc of it as cubic curves
 * of a quarter of a circle at most, whose handles are as long as keeps them on it.
 */
type Point = readonly [number, number];

/** A cubic curve on from the point before it: its two handles and where it ends. */
export interface Curve {
  readonly c1: Point;
  readonly c2: Point;
  readonly to: Point;
}

export interface Circle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/**
 * The circle nearest the points by least squares, and how far the point farthest off
 * it lies; null for fewer than three points, or points on a line.
 */
export function circleOf(
  points: readonly Point[],
): { circle: Circle; off: number } | null {
  const count = points.length;
  if (count < 3) {
    return null;
  }
  // From the middle of the points, so that the sums stay small.
  let [mx, my] = [0, 0];
  for (const [x, y] of points) {
    mx += x / count;
    my += y / count;
  }
  let [suu, suv, svv, suuu, svvv, suvv, svuu] = [0, 0, 0, 0, 0, 0, 0];
  for (const [x, y] of points) {
    const [u, v] = [x - mx, y - my];
    suu += u * u;
    suv += u * v;
    svv += v * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const determinant = suu * svv - suv * suv;
  if (Math.abs(determinant) <= 1e-12 * (suu * svv + 1e-300)) {
    return null;
  }
  const bu = (suuu + suvv) / 2;
  const bv = (svvv + svuu) / 2;
  const uc = (bu * svv - bv * suv) / determinant;
  const vc = (bv * suu - bu * suv) / determinant;
  const circle = {
    cx: uc + mx,
    cy: vc + my,
    r: Math.sqrt(uc * uc + vc * vc + (suu + svv) / count),
  };
  let off = 0;
  for (const [x, y] of points) {
    off = Math.max(
      off,
      Math.abs(Math.hypot(x - circle.cx, y - circle.cy) - circle.r),
    );
  }
  return { circle, off };
}

/**
 * How far off its circle the points of a closed line, smoothed, may lie at most to be
 * one: half a pixel of the picture, as far as the pixels of a true circle lie off it,
 * a large one too, and 7 % of the radius, which a polygon of few sides, a rounded square
 * or an ellipse a tenth out of round don't meet.
 */
const ROUND_PIXEL = 0.51;
const ROUND_SHARE = 0.07;

/** The fewest points of a closed line that may be a circle, and the least radius in pixels, below which a square looks as round. */
const ROUND_POINTS = 12;
const ROUND_RADIUS = 3;

/**
 * The circle that a closed line of the edges of pixels is, or null: its points
 * smoothed twice as often as a pixel is large, so that the steps of the pixels go, and
 * then within ROUND_PIXEL of a pixel, or as many as `off` says, and ROUND_SHARE of the
 * radius of their circle, which is ROUND_RADIUS pixels at least.
 */
export function roundOf(
  points: readonly Point[],
  pixel: number,
  off = ROUND_PIXEL,
): Circle | null {
  const count = points.length;
  if (count < ROUND_POINTS) {
    return null;
  }
  let line = [...points];
  for (let pass = 0; pass < 2 * pixel; pass += 1) {
    line = line.map(([x, y], at): Point => {
      const [bx, by] = line[(at - 1 + count) % count] as Point;
      const [ax, ay] = line[(at + 1) % count] as Point;
      return [(bx + 2 * x + ax) / 4, (by + 2 * y + ay) / 4];
    });
  }
  const found = circleOf(line);
  return found &&
    found.circle.r >= ROUND_RADIUS * pixel &&
    found.off <= Math.min(off * pixel, ROUND_SHARE * found.circle.r)
    ? found.circle
    : null;
}

/** How far round points go about a centre, in radians: more than 0 where clockwise on the screen. */
export function sweepOf(points: readonly Point[], circle: Circle): number {
  let sweep = 0;
  for (let at = 1; at < points.length; at += 1) {
    const [px, py] = points[at - 1] as Point;
    const [qx, qy] = points[at] as Point;
    let turn =
      Math.atan2(qy - circle.cy, qx - circle.cx) -
      Math.atan2(py - circle.cy, px - circle.cx);
    if (turn > Math.PI) {
      turn -= 2 * Math.PI;
    } else if (turn < -Math.PI) {
      turn += 2 * Math.PI;
    }
    sweep += turn;
  }
  return sweep;
}

/**
 * An arc of a circle from a point, round by a sweep in radians, as cubic curves of a
 * quarter of a circle at most; the last ends at the point given, which lies on the
 * circle or near it.
 */
export function arcSegments(
  circle: Circle,
  from: Point,
  sweep: number,
  to: Point,
): Curve[] {
  const pieces = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
  const step = sweep / pieces;
  // The handles of an arc of a step: 4/3 of the tangent of a quarter of it, by the radius.
  const handle = (4 / 3) * Math.tan(step / 4) * circle.r;
  const start = Math.atan2(from[1] - circle.cy, from[0] - circle.cx);
  const pointAt = (angle: number): Point => [
    circle.cx + circle.r * Math.cos(angle),
    circle.cy + circle.r * Math.sin(angle),
  ];
  const segments: Curve[] = [];
  for (let piece = 0; piece < pieces; piece += 1) {
    const [a0, a1] = [start + piece * step, start + (piece + 1) * step];
    const [p0, p3] = [pointAt(a0), pointAt(a1)];
    segments.push({
      c1: [p0[0] - handle * Math.sin(a0), p0[1] + handle * Math.cos(a0)],
      c2: [p3[0] + handle * Math.sin(a1), p3[1] - handle * Math.cos(a1)],
      to: piece === pieces - 1 ? to : p3,
    });
  }
  return segments;
}

/** A whole circle from a point on it, round the way a sweep says, as four quarters. */
export function circleSegments(
  circle: Circle,
  near: Point,
  clockwise: boolean,
): { start: Point; segments: Curve[] } {
  const angle = Math.atan2(near[1] - circle.cy, near[0] - circle.cx);
  const start: Point = [
    circle.cx + circle.r * Math.cos(angle),
    circle.cy + circle.r * Math.sin(angle),
  ];
  return {
    start,
    segments: arcSegments(
      circle,
      start,
      clockwise ? 2 * Math.PI : -2 * Math.PI,
      start,
    ),
  };
}
