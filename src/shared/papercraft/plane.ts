/**
 * The geometry of the flat net: polygons in mm, y up, and whether two of them overlap,
 * a point lies inside one, and what a piece takes on a sheet. Plain functions.
 */

/** A point of the net, y up. */
export type Point = readonly [number, number];

/** The signed area of a polygon, positive where it runs anticlockwise. */
export function signedArea(points: readonly Point[]): number {
  let twice = 0;
  points.forEach(([x0, y0], at) => {
    const [x1, y1] = points[(at + 1) % points.length] as Point;
    twice += x0 * y1 - x1 * y0;
  });
  return twice / 2;
}

/** How far right of the line from a to b a point lies, in mm; negative on its left. */
export function rightOf(a: Point, b: Point, p: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.hypot(dx, dy);
}

/** How far a point lies from a segment, in mm. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const share = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy),
    ),
  );
  return Math.hypot(p[0] - a[0] - share * dx, p[1] - a[1] - share * dy);
}

/** Whether a point lies inside a polygon by more than `margin` from its border. */
export function inside(
  p: Point,
  polygon: readonly Point[],
  margin: number,
): boolean {
  let within = false;
  for (let at = 0; at < polygon.length; at += 1) {
    const a = polygon[at] as Point;
    const b = polygon[(at + 1) % polygon.length] as Point;
    if (distanceToSegment(p, a, b) <= margin) {
      return false;
    }
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      within = !within;
    }
  }
  return within;
}

/** Whether two segments cross each other, each end farther than `margin` from the other line. */
export function crossing(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  margin: number,
): boolean {
  const ab = [rightOf(c, d, a), rightOf(c, d, b)] as const;
  const cd = [rightOf(a, b, c), rightOf(a, b, d)] as const;
  const apart = ([first, second]: readonly [number, number]) =>
    (first > margin && second < -margin) ||
    (first < -margin && second > margin);
  return apart(ab) && apart(cd);
}

/** The triangles of a polygon without holes, cut off ear by ear, as triples of its corners. */
export function earTriangles(
  polygon: readonly Point[],
): [number, number, number][] {
  const order = polygon.map((_, at) => at);
  if (signedArea(polygon) < 0) {
    order.reverse();
  }
  const triangles: [number, number, number][] = [];
  const turn = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (order.length > 3) {
    let cut = -1;
    for (let at = 0; at < order.length && cut < 0; at += 1) {
      const [i, j, k] = [
        order[(at + order.length - 1) % order.length] as number,
        order[at] as number,
        order[(at + 1) % order.length] as number,
      ];
      const [a, b, c] = [polygon[i], polygon[j], polygon[k]] as [
        Point,
        Point,
        Point,
      ];
      if (
        turn(a, b, c) > 0 &&
        !order.some(
          (other) =>
            other !== i &&
            other !== j &&
            other !== k &&
            turn(a, b, polygon[other] as Point) >= 0 &&
            turn(b, c, polygon[other] as Point) >= 0 &&
            turn(c, a, polygon[other] as Point) >= 0,
        )
      ) {
        cut = at;
        triangles.push([i, j, k]);
      }
    }
    // A polygon that has no ear left is all but flat: the rest as a fan.
    if (cut < 0) {
      break;
    }
    order.splice(cut, 1);
  }
  for (let at = 1; at + 1 < order.length; at += 1) {
    triangles.push([
      order[0] as number,
      order[at] as number,
      order[at + 1] as number,
    ]);
  }
  return triangles;
}

/** A polygon of the net with its box and the points that test whether another overlaps it. */
export interface Shape {
  readonly points: readonly Point[];
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  /** Its corners, the middles of its sides and the middles of its triangles. */
  readonly samples: readonly Point[];
}

/** A polygon ready for the tests of overlap. */
export function shapeOf(points: readonly Point[]): Shape {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const middles = points.map(([x, y], at): Point => {
    const [u, v] = points[(at + 1) % points.length] as Point;
    return [(x + u) / 2, (y + v) / 2];
  });
  const centres = earTriangles(points).map(([i, j, k]): Point => {
    const [a, b, c] = [points[i], points[j], points[k]] as [
      Point,
      Point,
      Point,
    ];
    return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
  });
  return {
    points,
    left: Math.min(...xs),
    right: Math.max(...xs),
    bottom: Math.min(...ys),
    top: Math.max(...ys),
    samples: [...points, ...middles, ...centres],
  };
}

/**
 * Whether two polygons overlap by more than `margin`: a side of one crosses a side of
 * the other, or a corner, the middle of a side or of a triangle of one lies inside the
 * other. Polygons that only touch, along a side or at a corner, don't.
 */
export function overlaps(p: Shape, q: Shape, margin: number): boolean {
  if (
    p.right <= q.left + margin ||
    q.right <= p.left + margin ||
    p.top <= q.bottom + margin ||
    q.top <= p.bottom + margin
  ) {
    return false;
  }
  for (let i = 0; i < p.points.length; i += 1) {
    const a = p.points[i] as Point;
    const b = p.points[(i + 1) % p.points.length] as Point;
    for (let j = 0; j < q.points.length; j += 1) {
      if (
        crossing(
          a,
          b,
          q.points[j] as Point,
          q.points[(j + 1) % q.points.length] as Point,
          margin,
        )
      ) {
        return true;
      }
    }
  }
  return (
    p.samples.some((sample) => inside(sample, q.points, margin)) ||
    q.samples.some((sample) => inside(sample, p.points, margin))
  );
}

/** The convex hull of points, anticlockwise. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: readonly Point[]) => {
    const kept: Point[] = [];
    for (const point of list) {
      while (
        kept.length >= 2 &&
        turn(
          kept[kept.length - 2] as Point,
          kept[kept.length - 1] as Point,
          point,
        ) <= 0
      ) {
        kept.pop();
      }
      kept.push(point);
    }
    kept.pop();
    return kept;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** The angles in degrees to try a piece at: each whole degree, and each that lays a side of its hull flat. */
function anglesOf(hull: readonly Point[]): number[] {
  const angles = Array.from({ length: 180 }, (_, at) => at);
  hull.forEach(([x, y], at) => {
    const [u, v] = hull[(at + 1) % hull.length] as Point;
    angles.push(((-Math.atan2(v - y, u - x) * 180) / Math.PI + 360) % 180);
  });
  return angles;
}

/** The width and height of points turned by an angle in degrees. */
function extent(points: readonly Point[], degrees: number): [number, number] {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.POSITIVE_INFINITY;
  let top = Number.NEGATIVE_INFINITY;
  for (const [x, y] of points) {
    const u = x * cos - y * sin;
    const v = x * sin + y * cos;
    left = Math.min(left, u);
    right = Math.max(right, u);
    bottom = Math.min(bottom, v);
    top = Math.max(top, v);
  }
  return [right - left, top - bottom];
}

/**
 * The largest factor by which points, turned as best, fit into a width and a height,
 * and the angle in degrees that fits them so.
 */
export function fitScale(
  points: readonly Point[],
  width: number,
  height: number,
): { readonly scale: number; readonly degrees: number } {
  const hull = convexHull(points);
  let best = { scale: 0, degrees: 0 };
  for (const degrees of anglesOf(hull)) {
    const [w, h] = extent(hull, degrees);
    const scale = Math.min(width / w, height / h);
    if (scale > best.scale) {
      best = { scale, degrees };
    }
  }
  return best;
}

/**
 * Whether points, turned as best, fit into a width and a height: as fitScale finds it,
 * at one of its angles, but done at the first angle that fits. Points whose hull is
 * larger than the room, or longer than its diagonal, fit at none, which the unfolding
 * asks of nearly every face that it tries once a piece is as large as the sheet.
 */
export function fits(
  points: readonly Point[],
  width: number,
  height: number,
): boolean {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (w <= width && h <= height) {
    return true;
  }
  const hull = convexHull(points);
  // Every box round the hull is at least as large as the hull, and its diagonal at
  // least as long as the hull is across; a hair more, as the boxes are rounded.
  const hair = 1 + 1e-9;
  if (Math.abs(signedArea(hull)) > width * height * hair) {
    return false;
  }
  let across = 0;
  for (const [x, y] of hull) {
    for (const [u, v] of hull) {
      across = Math.max(across, (u - x) ** 2 + (v - y) ** 2);
    }
  }
  if (across > (width * width + height * height) * hair) {
    return false;
  }
  return anglesOf(hull).some((degrees) => {
    const [turnedWidth, turnedHeight] = extent(hull, degrees);
    return Math.min(width / turnedWidth, height / turnedHeight) >= 1;
  });
}

/** The angle inside a polygon, anticlockwise, at a corner, in radians from 0 to 2π. */
export function cornerAngle(points: readonly Point[], at: number): number {
  const n = points.length;
  const p = points[at] as Point;
  const prev = points[(at + n - 1) % n] as Point;
  const next = points[(at + 1) % n] as Point;
  const angle =
    Math.atan2(prev[1] - p[1], prev[0] - p[0]) -
    Math.atan2(next[1] - p[1], next[0] - p[0]);
  return (angle + 4 * Math.PI) % (2 * Math.PI);
}
