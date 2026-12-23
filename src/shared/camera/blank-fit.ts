/**
 * The shape of a rim as it is: the points that blank-edge.ts found along it, fitted by
 * straight lines and circular arcs where they fit, and by a smooth curve through them
 * where nothing simpler does, as a free form is. A run of points is split where it
 * strays farthest from its best line or circle until each part fits within the noise
 * of the points; parts beside each other that fit one line or one circle together
 * become one again. Where two lines or arcs meet, the corner lies where they cross, or,
 * where one goes on smoothly into the other, where their tangents meet. What is left
 * says how far the points lie from the shape, in mm, as the root of their mean square
 * and the largest. Plain functions, as blank-find.ts.
 */

/** A point in mm. */
export type Point = readonly [number, number];

/** A part of an outline: a straight line, an arc of a circle, or a smooth curve. */
export type Primitive =
  | {
      readonly kind: "line";
      readonly from: Point;
      readonly to: Point;
    }
  | {
      readonly kind: "arc";
      readonly from: Point;
      readonly to: Point;
      readonly centre: Point;
      readonly radius: number;
      /** Whether it turns clockwise on the screen, y down, as SVG's sweep flag 1 does. */
      readonly clockwise: boolean;
      /** The angle that it sweeps, in degrees. */
      readonly sweep: number;
    }
  | {
      readonly kind: "curve";
      readonly from: Point;
      readonly to: Point;
      /** Cubic Béziers after `from`: two handles and an end each. */
      readonly cubics: readonly (readonly [Point, Point, Point])[];
    };

/** A loop of an outline fitted: its parts, its path data, its points, and how far the rim's points lie from it. */
export interface FittedLoop {
  readonly parts: readonly Primitive[];
  readonly d: string;
  /** The loop as points no more than 0.01 mm from it, for the bed and the tests. */
  readonly polygon: Point[];
  readonly rms: number;
  readonly max: number;
}

/** How far the corner where two parts meet may lie from where the rim's points leave off, in mm. */
const JOINT_REACH = 2;

/** The least spread of the fit, in mm, however clean the points are. */
const LEAST_TOLERANCE = 0.05;
/** A line or an arc shorter than this, in mm, is no part of its own. */
const SHORTEST = 1.2;
/** A circle larger than this, in mm, is a line. */
const LARGEST_RADIUS = 5000;
/** Two parts whose tangents meet within this many degrees go on smoothly. */
const SMOOTH = 8;

/** A straight line fitted: a point on it, its unit way, and how far the points lie off it. */
export interface LineFit {
  readonly at: Point;
  readonly way: Point;
  readonly rms: number;
  readonly max: number;
  readonly worst: number;
}

/** A circle fitted: its centre, its radius, and how far the points lie off it. */
export interface CircleFit {
  readonly centre: Point;
  readonly radius: number;
  readonly rms: number;
  readonly max: number;
  readonly worst: number;
}

// The sums of the fits run over the points of a rim again and again as it is split: over
// plain numbers, as an array for each point takes longer than its sums.

/** The mean of some points. */
function meanOf(points: readonly Point[]): Point {
  let mx = 0;
  let my = 0;
  for (let at = 0; at < points.length; at += 1) {
    const point = points[at] as Point;
    mx += point[0];
    my += point[1];
  }
  return [mx / points.length, my / points.length];
}

/** The line that lies nearest to some points, by their spread's main axis. */
export function fitLine(points: readonly Point[]): LineFit {
  const count = points.length;
  const [mx, my] = meanOf(points);
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let at = 0; at < count; at += 1) {
    const point = points[at] as Point;
    const dx = point[0] - mx;
    const dy = point[1] - my;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const way: Point = [Math.cos(angle), Math.sin(angle)];
  const [wx, wy] = way;
  let sum = 0;
  let max = 0;
  let worst = 0;
  for (let at = 0; at < count; at += 1) {
    const point = points[at] as Point;
    const off = Math.abs(-(point[0] - mx) * wy + (point[1] - my) * wx);
    sum += off * off;
    if (off > max) {
      max = off;
      worst = at;
    }
  }
  return { at: [mx, my], way, rms: Math.sqrt(sum / count), max, worst };
}

/**
 * The circle that lies nearest to some points: Kåsa's fit by least squares of its
 * equation, then a few steps of Gauss and Newton on the distances themselves. Null
 * where the points lie on a line.
 */
export function fitCircle(
  points: readonly Point[],
  rounds = 6,
): CircleFit | null {
  const count = points.length;
  const [mx, my] = meanOf(points);
  let suu = 0;
  let suv = 0;
  let svv = 0;
  let suuu = 0;
  let svvv = 0;
  let suvv = 0;
  let svuu = 0;
  for (let at = 0; at < count; at += 1) {
    const point = points[at] as Point;
    const u = point[0] - mx;
    const v = point[1] - my;
    suu += u * u;
    suv += u * v;
    svv += v * v;
    suuu += u * u * u;
    svvv += v * v * v;
    suvv += u * v * v;
    svuu += v * u * u;
  }
  const determinant = suu * svv - suv * suv;
  if (Math.abs(determinant) < 1e-12) {
    return null;
  }
  const [bu, bv] = [(suuu + suvv) / 2, (svvv + svuu) / 2];
  let cx = (bu * svv - bv * suv) / determinant;
  let cy = (bv * suu - bu * suv) / determinant;
  let radius = Math.sqrt(cx * cx + cy * cy + (suu + svv) / count);
  [cx, cy] = [cx + mx, cy + my];
  for (let round = 0; round < rounds; round += 1) {
    // Gauss and Newton on the distances: J = [-(x-cx)/d, -(y-cy)/d, -1].
    let [a11, a12, a13, a22, a23, a33, b1, b2, b3] = [
      0, 0, 0, 0, 0, 0, 0, 0, 0,
    ];
    for (let at = 0; at < count; at += 1) {
      const point = points[at] as Point;
      const dx = point[0] - cx;
      const dy = point[1] - cy;
      const d = Math.hypot(dx, dy) || 1e-9;
      const j1 = -dx / d;
      const j2 = -dy / d;
      const j3 = -1;
      const r = d - radius;
      a11 += j1 * j1;
      a12 += j1 * j2;
      a13 += j1 * j3;
      a22 += j2 * j2;
      a23 += j2 * j3;
      a33 += j3 * j3;
      b1 -= j1 * r;
      b2 -= j2 * r;
      b3 -= j3 * r;
    }
    const det =
      a11 * (a22 * a33 - a23 * a23) -
      a12 * (a12 * a33 - a23 * a13) +
      a13 * (a12 * a23 - a22 * a13);
    if (Math.abs(det) < 1e-12) {
      break;
    }
    const d1 =
      (b1 * (a22 * a33 - a23 * a23) -
        a12 * (b2 * a33 - a23 * b3) +
        a13 * (b2 * a23 - a22 * b3)) /
      det;
    const d2 =
      (a11 * (b2 * a33 - a23 * b3) -
        b1 * (a12 * a33 - a23 * a13) +
        a13 * (a12 * b3 - b2 * a13)) /
      det;
    const d3 =
      (a11 * (a22 * b3 - b2 * a23) -
        a12 * (a12 * b3 - b2 * a13) +
        b1 * (a12 * a23 - a22 * a13)) /
      det;
    cx += d1;
    cy += d2;
    radius += d3;
    if (Math.abs(d1) + Math.abs(d2) + Math.abs(d3) < 1e-9) {
      break;
    }
  }
  if (!(radius > 0 && Number.isFinite(radius))) {
    return null;
  }
  let sum = 0;
  let max = 0;
  let worst = 0;
  for (let at = 0; at < count; at += 1) {
    const point = points[at] as Point;
    const off = Math.abs(Math.hypot(point[0] - cx, point[1] - cy) - radius);
    sum += off * off;
    if (off > max) {
      max = off;
      worst = at;
    }
  }
  return { centre: [cx, cy], radius, rms: Math.sqrt(sum / count), max, worst };
}

/** The spread of the points about their own course: each one's distance from the line through its neighbours. */
export function noiseOf(points: readonly Point[]): number {
  const count = points.length;
  const offs: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const near: Point[] = [];
    for (let at = -3; at <= 3; at += 1) {
      near.push(points[(index + at + count) % count] as Point);
    }
    const line = fitLine(near);
    const [x, y] = points[index] as Point;
    offs.push(
      Math.abs(
        -(x - line.at[0]) * line.way[1] + (y - line.at[1]) * line.way[0],
      ),
    );
  }
  offs.sort((one, two) => one - two);
  // A point's own distance from a line fitted through seven of them, itself included.
  return (1.4826 * (offs[offs.length >> 1] as number)) / Math.sqrt(6 / 7);
}

/** A run of the points, from a first to a last index of the loop, and the shape that it takes. */
export interface Run {
  readonly first: number;
  readonly last: number;
  readonly kind: "line" | "arc" | "free";
  readonly line?: LineFit;
  readonly circle?: CircleFit;
}

/** The points of a run, the loop going round. */
function runPoints(
  points: readonly Point[],
  first: number,
  last: number,
): Point[] {
  const count = points.length;
  const taken: Point[] = [];
  for (let at = first; at <= (last < first ? last + count : last); at += 1) {
    taken.push(points[at % count] as Point);
  }
  return taken;
}

/** How much of a run is left out at each end to fit it, in points: where a corner rounds it. */
const TRIM = 3;

/** The points of a run without a few at each end, where a corner rounds them. */
function trimmed(points: readonly Point[]): readonly Point[] {
  const cut = Math.min(TRIM, Math.floor((points.length - 6) / 4));
  return cut <= 0 ? points : points.slice(cut, points.length - cut);
}

/** The length of a run of points, along them. */
function lengthOf(points: readonly Point[]): number {
  let length = 0;
  for (let at = 1; at < points.length; at += 1) {
    const [x0, y0] = points[at - 1] as Point;
    const [x1, y1] = points[at] as Point;
    length += Math.hypot(x1 - x0, y1 - y0);
  }
  return length;
}

/** The share of a run's points that may lie off its shape by more than OUTLIER tolerances, as a speck of dust on the rim does. */
const STRAYS = 0.03;
/** How many tolerances off its shape a point lies to stray. */
const OUTLIER = 4;

/**
 * A line or a circle fitted again to the points that lie near a first fit of it, twice,
 * so that the points of a corner or a speck of dust that the run took do not tilt it.
 */
export function withoutStrays<T extends LineFit | CircleFit>(
  points: readonly Point[],
  fit: T,
  refit: (points: readonly Point[]) => T | null,
  off: (point: Point, fit: T) => number,
  tolerance: number,
): T {
  let best = fit;
  for (let round = 0; round < 2; round += 1) {
    const kept = points.filter(
      (point) => off(point, best) <= OUTLIER * tolerance,
    );
    if (kept.length === points.length || kept.length < 0.5 * points.length) {
      return best;
    }
    best = refit(kept) ?? best;
  }
  return best;
}

/** How far a point lies from a line. */
function lineOff(point: Point, line: LineFit): number {
  return Math.abs(
    -(point[0] - line.at[0]) * line.way[1] +
      (point[1] - line.at[1]) * line.way[0],
  );
}

/** How far a point lies from a circle. */
function circleOff(point: Point, circle: CircleFit): number {
  return Math.abs(
    Math.hypot(point[0] - circle.centre[0], point[1] - circle.centre[1]) -
      circle.radius,
  );
}

/** Whether a fit takes the points within the tolerance: its spread, and few strays. */
function fits(
  points: readonly Point[],
  off: (point: Point) => number,
  tolerance: number,
): boolean {
  let [sum, kept, strays] = [0, 0, 0];
  for (const point of points) {
    const distance = off(point);
    if (distance > OUTLIER * tolerance) {
      strays += 1;
    } else {
      sum += distance * distance;
      kept += 1;
    }
  }
  return (
    strays <= STRAYS * points.length &&
    kept > 0 &&
    Math.sqrt(sum / kept) <= tolerance
  );
}

/** The shape that a run of points takes within the tolerance, or null for none. */
function shapeOf(
  points: readonly Point[],
  tolerance: number,
): { kind: "line"; line: LineFit } | { kind: "arc"; circle: CircleFit } | null {
  const inner = trimmed(points);
  const line = withoutStrays(
    inner,
    fitLine(inner),
    fitLine,
    lineOff,
    tolerance,
  );
  if (fits(inner, (point) => lineOff(point, line), tolerance)) {
    return {
      kind: "line",
      line: withoutStrays(points, line, fitLine, lineOff, tolerance),
    };
  }
  const first = fitCircle(inner);
  const circle =
    first && withoutStrays(inner, first, fitCircle, circleOff, tolerance);
  if (
    circle &&
    circle.radius <= LARGEST_RADIUS &&
    fits(inner, (point) => circleOff(point, circle), tolerance)
  ) {
    return {
      kind: "arc",
      circle: withoutStrays(points, circle, fitCircle, circleOff, tolerance),
    };
  }
  return null;
}

/** How well the better of a line and a circle takes some points: the spread of their distances. */
function misfit(points: readonly Point[]): number {
  const line = fitLine(points);
  // Kåsa's fit alone, which is near enough to tell where to split; none for fewer than three.
  const circle = fitCircle(points, 0);
  return Math.min(
    line.rms,
    circle && circle.radius <= LARGEST_RADIUS ? circle.rms : line.rms,
  );
}

/** At how many places a run is looked at first, to split it. */
const SPLIT_PLACES = 40;

/**
 * The runs of a part of the loop: whole where a line or a circle takes it, else split
 * where its two parts fit best, each again, until each fits or is too short for a part
 * of its own.
 */
function split(
  points: readonly Point[],
  first: number,
  last: number,
  tolerance: number,
  depth = 0,
): Run[] {
  const count = points.length;
  const taken = runPoints(points, first, last);
  const shape = shapeOf(taken, tolerance);
  if (shape) {
    return [
      shape.kind === "line"
        ? { first, last, kind: "line", line: shape.line }
        : { first, last, kind: "arc", circle: shape.circle },
    ];
  }
  if (taken.length < 12 || lengthOf(taken) < 2 * SHORTEST || depth > 40) {
    return [{ first, last, kind: "free" }];
  }
  // Where the worse of the two parts fits best: looked for among a few places, then
  // point by point round the best of them.
  const worseAt = (middle: number) =>
    Math.max(
      misfit(taken.slice(0, middle + 1)),
      misfit(taken.slice(middle + 1)),
    );
  const every = Math.max(1, Math.ceil((taken.length - 11) / SPLIT_PLACES));
  let [best, at] = [Number.POSITIVE_INFINITY, taken.length >> 1];
  for (let middle = 5; middle <= taken.length - 6; middle += every) {
    const worse = worseAt(middle);
    if (worse < best) {
      [best, at] = [worse, middle];
    }
  }
  // Then finer round the best, a sixth of the step each time, down to each point.
  for (let step = every; step > 1; ) {
    const fine = Math.max(1, Math.floor(step / 6));
    const around = at;
    for (
      let middle = Math.max(5, around - step);
      middle <= Math.min(taken.length - 6, around + step);
      middle += fine
    ) {
      const worse = worseAt(middle);
      if (worse < best) {
        [best, at] = [worse, middle];
      }
    }
    step = fine;
  }
  const middle = (first + at) % count;
  return [
    ...split(points, first, middle, tolerance, depth + 1),
    ...split(points, (middle + 1) % count, last, tolerance, depth + 1),
  ];
}

/** Runs beside each other made one where one line or one circle fits both; free runs beside each other too, and then fitted again. */
export function merged(
  points: readonly Point[],
  runs: Run[],
  tolerance: number,
): Run[] {
  let changed = true;
  let list = [...runs];
  while (changed && list.length > 1) {
    changed = false;
    for (let index = 0; index < list.length; index += 1) {
      const one = list[index] as Run;
      const two = list[(index + 1) % list.length] as Run;
      let joined: Run | null = null;
      if (one.kind === "free" && two.kind === "free") {
        const shape = shapeOf(
          runPoints(points, one.first, two.last),
          tolerance,
        );
        joined =
          shape && lengthOf(runPoints(points, one.first, two.last)) >= SHORTEST
            ? shape.kind === "line"
              ? {
                  first: one.first,
                  last: two.last,
                  kind: "line",
                  line: shape.line,
                }
              : {
                  first: one.first,
                  last: two.last,
                  kind: "arc",
                  circle: shape.circle,
                }
            : { first: one.first, last: two.last, kind: "free" };
      } else if (one.kind !== "free" && two.kind !== "free") {
        const shape = shapeOf(
          runPoints(points, one.first, two.last),
          tolerance,
        );
        if (shape) {
          joined =
            shape.kind === "line"
              ? {
                  first: one.first,
                  last: two.last,
                  kind: "line",
                  line: shape.line,
                }
              : {
                  first: one.first,
                  last: two.last,
                  kind: "arc",
                  circle: shape.circle,
                };
        }
      }
      if (joined) {
        const next = (index + 1) % list.length;
        list = list.flatMap((run, at) =>
          at === index ? [joined as Run] : at === next ? [] : [run],
        );
        if (next === 0) {
          // The last run took the first: keep the order from the first point.
          list = [list.at(-1) as Run, ...list.slice(0, -1)];
        }
        changed = true;
        break;
      }
    }
  }
  return list;
}

/** Lines and arcs shorter than SHORTEST become part of the free runs beside them, or free themselves. */
function shortFreed(points: readonly Point[], runs: readonly Run[]): Run[] {
  return runs.map((run) =>
    run.kind !== "free" &&
    lengthOf(runPoints(points, run.first, run.last)) < SHORTEST
      ? { first: run.first, last: run.last, kind: "free" }
      : run,
  );
}

/** The foot of a point on a line. */
function footOn(point: Point, line: LineFit): Point {
  const along =
    (point[0] - line.at[0]) * line.way[0] +
    (point[1] - line.at[1]) * line.way[1];
  return [line.at[0] + along * line.way[0], line.at[1] + along * line.way[1]];
}

/** The point of a circle nearest a point. */
function nearestOn(point: Point, circle: CircleFit): Point {
  const [dx, dy] = [point[0] - circle.centre[0], point[1] - circle.centre[1]];
  const length = Math.max(Math.hypot(dx, dy), 1e-12);
  return [
    circle.centre[0] + (dx / length) * circle.radius,
    circle.centre[1] + (dy / length) * circle.radius,
  ];
}

/** Where two lines cross; null where they run nearly side by side. */
function crossing(one: LineFit, two: LineFit): Point | null {
  const cross = one.way[0] * two.way[1] - one.way[1] * two.way[0];
  if (Math.abs(cross) < Math.sin((3 * Math.PI) / 180)) {
    return null;
  }
  const [dx, dy] = [two.at[0] - one.at[0], two.at[1] - one.at[1]];
  const along = (dx * two.way[1] - dy * two.way[0]) / cross;
  return [one.at[0] + along * one.way[0], one.at[1] + along * one.way[1]];
}

/** Where a line crosses a circle, the crossings. */
function lineCircle(line: LineFit, circle: CircleFit): Point[] {
  const foot = footOn(circle.centre, line);
  const off = Math.hypot(
    foot[0] - circle.centre[0],
    foot[1] - circle.centre[1],
  );
  if (off > circle.radius) {
    return [];
  }
  const half = Math.sqrt(circle.radius ** 2 - off ** 2);
  return [
    [foot[0] - half * line.way[0], foot[1] - half * line.way[1]],
    [foot[0] + half * line.way[0], foot[1] + half * line.way[1]],
  ];
}

/** Where two circles cross, the crossings. */
function circleCircle(one: CircleFit, two: CircleFit): Point[] {
  const [dx, dy] = [
    two.centre[0] - one.centre[0],
    two.centre[1] - one.centre[1],
  ];
  const apart = Math.hypot(dx, dy);
  if (
    apart === 0 ||
    apart > one.radius + two.radius ||
    apart < Math.abs(one.radius - two.radius)
  ) {
    return [];
  }
  const along = (one.radius ** 2 - two.radius ** 2 + apart ** 2) / (2 * apart);
  const half = Math.sqrt(Math.max(0, one.radius ** 2 - along ** 2));
  const [mx, my] = [
    one.centre[0] + (along * dx) / apart,
    one.centre[1] + (along * dy) / apart,
  ];
  return [
    [mx - (half * dy) / apart, my + (half * dx) / apart],
    [mx + (half * dy) / apart, my - (half * dx) / apart],
  ];
}

/** The nearest of some points to a point, or null for none. */
function nearestOf(points: readonly Point[], to: Point): Point | null {
  let best: Point | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const far = Math.hypot(point[0] - to[0], point[1] - to[1]);
    if (far < distance) {
      [best, distance] = [point, far];
    }
  }
  return best;
}

/** The unit tangent of a circle at a point on it. */
function tangentAt(circle: CircleFit, point: Point): Point {
  const [dx, dy] = [point[0] - circle.centre[0], point[1] - circle.centre[1]];
  const length = Math.max(Math.hypot(dx, dy), 1e-12);
  return [-dy / length, dx / length];
}

/** Whether two unit ways run within SMOOTH degrees of each other, either way. */
function parallel(one: Point, two: Point): boolean {
  return (
    Math.abs(one[0] * two[1] - one[1] * two[0]) <
    Math.sin((SMOOTH * Math.PI) / 180)
  );
}

/**
 * Where a run ends and the next begins: their crossing, or where one goes on smoothly
 * into the other, as long as it lies within JOINT_REACH of where the rim's points leave
 * off, or of the gap between them.
 */
export function joint(one: Run, two: Run, near: Point, gap = 0): Point {
  const onto = (run: Run) =>
    run.kind === "line"
      ? footOn(near, run.line as LineFit)
      : run.kind === "arc"
        ? nearestOn(near, run.circle as CircleFit)
        : near;
  let found: Point | null = null;
  if (one.kind === "line" && two.kind === "line") {
    found = crossing(one.line as LineFit, two.line as LineFit);
  } else if (one.kind !== "free" && two.kind !== "free") {
    const line = (one.kind === "line" ? one : two).line;
    const circles = [one, two]
      .filter((run) => run.kind === "arc")
      .map((run) => run.circle as CircleFit);
    if (line) {
      const circle = circles[0] as CircleFit;
      const foot = footOn(circle.centre, line);
      found =
        parallel(line.way, tangentAt(circle, foot)) &&
        Math.abs(
          Math.hypot(foot[0] - circle.centre[0], foot[1] - circle.centre[1]) -
            circle.radius,
        ) <
          0.1 * circle.radius
          ? foot
          : nearestOf(lineCircle(line, circle), near);
    } else {
      const [first, second] = circles as [CircleFit, CircleFit];
      found = nearestOf(circleCircle(first, second), near);
      if (!found) {
        // Circles that touch: where the line of their centres meets the first.
        found = nearestOn(near, first);
      }
    }
  } else {
    found = onto(one.kind === "free" ? two : one);
  }
  if (
    !found ||
    Math.hypot(found[0] - near[0], found[1] - near[1]) > JOINT_REACH + gap
  ) {
    const [a, b] = [onto(one), onto(two)];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  return found;
}

/** A Catmull-Rom curve through points as cubic Béziers. */
function catmullRom(points: readonly Point[]): [Point, Point, Point][] {
  const cubics: [Point, Point, Point][] = [];
  for (let at = 0; at < points.length - 1; at += 1) {
    const p0 = points[Math.max(0, at - 1)] as Point;
    const p1 = points[at] as Point;
    const p2 = points[at + 1] as Point;
    const p3 = points[Math.min(points.length - 1, at + 2)] as Point;
    cubics.push([
      [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
      [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
      p2,
    ]);
  }
  return cubics;
}

/** The angle of a point about a centre, in radians, y down. */
function angleOf(point: Point, centre: Point): number {
  return Math.atan2(point[1] - centre[1], point[0] - centre[0]);
}

/** The primitive of a run between two joints. */
function primitiveOf(
  points: readonly Point[],
  run: Run,
  from: Point,
  to: Point,
): Primitive {
  if (run.kind === "line") {
    return { kind: "line", from, to };
  }
  const taken = runPoints(points, run.first, run.last);
  if (run.kind === "arc") {
    const circle = run.circle as CircleFit;
    // Which way the points go round, from their summed turns about the centre.
    let turn = 0;
    for (let at = 1; at < taken.length; at += 1) {
      let step =
        angleOf(taken[at] as Point, circle.centre) -
        angleOf(taken[at - 1] as Point, circle.centre);
      step -= 2 * Math.PI * Math.round(step / (2 * Math.PI));
      turn += step;
    }
    const clockwise = turn > 0;
    let sweep = angleOf(to, circle.centre) - angleOf(from, circle.centre);
    if (clockwise) {
      sweep = ((sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    } else {
      sweep = -(((-sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    }
    // A whole circle from a joint back to itself.
    if (Math.abs(sweep) < 1e-6 && Math.abs(turn) > Math.PI) {
      sweep = clockwise ? 2 * Math.PI : -2 * Math.PI;
    }
    return {
      kind: "arc",
      from,
      to,
      centre: circle.centre,
      radius: circle.radius,
      clockwise,
      sweep: (Math.abs(sweep) * 180) / Math.PI,
    };
  }
  // A smooth curve through the points, smoothed, every mm or so, from joint to joint.
  const spread = Math.max(1, Math.min(3, taken.length / 8));
  const smooth = taken.map((_, index) => {
    let [x, y, total] = [0, 0, 0];
    for (
      let at = -Math.ceil(2 * spread);
      at <= Math.ceil(2 * spread);
      at += 1
    ) {
      const there = taken[index + at];
      if (there) {
        const weight = Math.exp(-(at * at) / (2 * spread * spread));
        x += weight * there[0];
        y += weight * there[1];
        total += weight;
      }
    }
    return [x / total, y / total] as Point;
  });
  const every = Math.max(
    1,
    Math.round(taken.length / Math.max(1, Math.round(lengthOf(taken) / 0.8))),
  );
  const knots: Point[] = [from];
  for (let at = every; at < smooth.length - every / 2; at += every) {
    knots.push(smooth[at] as Point);
  }
  knots.push(to);
  return { kind: "curve", from, to, cubics: catmullRom(knots) };
}

/** Points along a primitive, no more than 0.01 mm from it, its start left out. */
function along(part: Primitive): Point[] {
  if (part.kind === "line") {
    return [part.to];
  }
  if (part.kind === "arc") {
    const angle = (part.sweep * Math.PI) / 180;
    const steps = Math.max(
      2,
      Math.ceil(angle / (2 * Math.acos(Math.max(0, 1 - 0.01 / part.radius)))),
    );
    const start = angleOf(part.from, part.centre);
    const sign = part.clockwise ? 1 : -1;
    const points: Point[] = [];
    for (let step = 1; step < steps; step += 1) {
      const at = start + (sign * angle * step) / steps;
      points.push([
        part.centre[0] + part.radius * Math.cos(at),
        part.centre[1] + part.radius * Math.sin(at),
      ]);
    }
    points.push(part.to);
    return points;
  }
  const points: Point[] = [];
  let start = part.from;
  for (const [c1, c2, end] of part.cubics) {
    for (let step = 1; step <= 12; step += 1) {
      const t = step / 12;
      const s = 1 - t;
      points.push([
        s * s * s * start[0] +
          3 * s * s * t * c1[0] +
          3 * s * t * t * c2[0] +
          t * t * t * end[0],
        s * s * s * start[1] +
          3 * s * s * t * c1[1] +
          3 * s * t * t * c2[1] +
          t * t * t * end[1],
      ]);
    }
    start = end;
  }
  return points;
}

/** How far a point lies from a polyline. */
export function distanceToPolyline(
  point: Point,
  line: readonly Point[],
): number {
  let best = Number.POSITIVE_INFINITY;
  for (let at = 1; at < line.length; at += 1) {
    const [x0, y0] = line[at - 1] as Point;
    const [x1, y1] = line[at] as Point;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const length = dx * dx + dy * dy;
    const share =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((point[0] - x0) * dx + (point[1] - y0) * dy) / length),
          );
    best = Math.min(
      best,
      Math.hypot(point[0] - x0 - share * dx, point[1] - y0 - share * dy),
    );
  }
  return best;
}

/** A number of mm as path data keeps it: to a thousandth. */
const tidy = (value: number) => `${Math.round(value * 1000) / 1000 + 0}`;

/** The path data of a loop of parts. */
function dataOf(parts: readonly Primitive[]): string {
  const pair = ([x, y]: Point) => `${tidy(x)} ${tidy(y)}`;
  const commands = parts.flatMap((part): string[] => {
    if (part.kind === "line") {
      return [`L${pair(part.to)}`];
    }
    if (part.kind === "arc") {
      const radius = tidy(part.radius);
      const flag = part.clockwise ? 1 : 0;
      if (part.sweep > 359) {
        // A whole circle in two halves.
        const opposite: Point = [
          2 * part.centre[0] - part.from[0],
          2 * part.centre[1] - part.from[1],
        ];
        return [
          `A${radius} ${radius} 0 0 ${flag} ${pair(opposite)}`,
          `A${radius} ${radius} 0 0 ${flag} ${pair(part.to)}`,
        ];
      }
      return [
        `A${radius} ${radius} 0 ${part.sweep > 180 ? 1 : 0} ${flag} ${pair(part.to)}`,
      ];
    }
    return part.cubics.map(
      ([c1, c2, end]) => `C${pair(c1)} ${pair(c2)} ${pair(end)}`,
    );
  });
  return `M${pair((parts[0] as Primitive).from)} ${commands.join(" ")} Z`;
}

/** How far a point lies from a run's line or circle; nowhere for a free run. */
export function offRun(point: Point, run: Run): number {
  return run.kind === "line"
    ? lineOff(point, run.line as LineFit)
    : run.kind === "arc"
      ? circleOff(point, run.circle as CircleFit)
      : Number.POSITIVE_INFINITY;
}

/** A run fitted again to its points, the strays left out. */
function refitted(points: readonly Point[], run: Run, tolerance: number): Run {
  const taken = runPoints(points, run.first, run.last);
  if (run.kind === "line") {
    return {
      ...run,
      line: withoutStrays(
        taken,
        run.line as LineFit,
        fitLine,
        lineOff,
        tolerance,
      ),
    };
  }
  if (run.kind === "arc") {
    return {
      ...run,
      circle: withoutStrays(
        taken,
        run.circle as CircleFit,
        fitCircle,
        circleOff,
        tolerance,
      ),
    };
  }
  return run;
}

/**
 * The runs with each point between two lines or arcs given to the one that it lies
 * nearer, where the split left a corner's points to the other, then fitted again.
 */
function rebalanced(
  points: readonly Point[],
  runs: readonly Run[],
  tolerance: number,
): Run[] {
  const count = points.length;
  if (runs.length < 2) {
    return [...runs];
  }
  const list = [...runs];
  for (let index = 0; index < list.length; index += 1) {
    const next = (index + 1) % list.length;
    const [one, two] = [list[index] as Run, list[next] as Run];
    if (one.kind === "free" || two.kind === "free") {
      continue;
    }
    const taken = runPoints(points, one.first, two.last);
    const firstLength = runPoints(points, one.first, one.last).length;
    // The cost of each boundary, its distances capped so that strays count little.
    const cap = OUTLIER * tolerance;
    const offOne = taken.map((point) => Math.min(cap, offRun(point, one)) ** 2);
    const offTwo = taken.map((point) => Math.min(cap, offRun(point, two)) ** 2);
    const before = [0];
    for (const [at, value] of offOne.entries()) {
      before.push((before[at] as number) + value);
    }
    const after = new Array<number>(taken.length + 1).fill(0);
    for (let at = taken.length - 1; at >= 0; at -= 1) {
      after[at] = (after[at + 1] as number) + (offTwo[at] as number);
    }
    const [least, most] = [
      Math.max(2, Math.floor(firstLength / 2)),
      Math.min(
        taken.length - 3,
        firstLength + Math.floor((taken.length - firstLength) / 2),
      ),
    ];
    let [best, at] = [Number.POSITIVE_INFINITY, firstLength - 1];
    for (let boundary = least; boundary <= most; boundary += 1) {
      const cost =
        (before[boundary + 1] as number) + (after[boundary + 1] as number);
      if (cost < best) {
        [best, at] = [cost, boundary];
      }
    }
    const last = (one.first + at) % count;
    list[index] = { ...one, last };
    list[next] = { ...two, first: (last + 1) % count };
  }
  return list.map((run) => refitted(points, run, tolerance));
}

/** How far an arc bows at most, in mm, for it to be a straight side. */
const FLAT = 0.1;

/**
 * The runs with each arc so flat that it bows no more than FLAT made a line, and
 * lines beside each other that this makes one joined: a straight side that took a few
 * points of a rounded corner fits a circle of some metres a little better than a line,
 * and a corner is rounded only between two lines, so that it came out sharp.
 */
function flatAsLines(
  points: readonly Point[],
  runs: readonly Run[],
  tolerance: number,
): readonly Run[] {
  let flat = false;
  const lines = runs.map((run): Run => {
    const taken = runPoints(points, run.first, run.last);
    const [from, to] = [taken[0] as Point, taken.at(-1) as Point];
    const across = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (
      run.kind !== "arc" ||
      // More than half a turn, whose ends say nothing of how far it bows.
      lengthOf(taken) > 1.5 * across ||
      across * across > 8 * (run.circle as CircleFit).radius * FLAT
    ) {
      return run;
    }
    flat = true;
    const inner = trimmed(taken);
    return {
      first: run.first,
      last: run.last,
      kind: "line",
      line: withoutStrays(inner, fitLine(inner), fitLine, lineOff, tolerance),
    };
  });
  // The corner's points go to the side that they lie on first, which else keep the
  // halves of a side apart.
  return flat
    ? rebalanced(
        points,
        merged(points, rebalanced(points, lines, tolerance), tolerance),
        tolerance,
      )
    : runs;
}

/** A free run no longer than this, in mm, between two lines or arcs may be no more than the corner where they meet. */
const CORNER = 3;
/** How near its rim a shape of fewer parts lies, in mm, to be taken though one of more lies nearer. */
const CLOSE = 0.15;

/**
 * The runs without the short free ones between two lines or arcs, whose points go to
 * these: a split that falls just beside a corner leaves a bit of it over, which a curve
 * would take, cutting the corner.
 */
function cornered(
  points: readonly Point[],
  runs: readonly Run[],
  tolerance: number,
): readonly Run[] {
  const list = [...runs];
  for (let index = 0; index < list.length && list.length > 2; index += 1) {
    const run = list[index] as Run;
    const before = (index - 1 + list.length) % list.length;
    const after = (index + 1) % list.length;
    const [one, two] = [list[before] as Run, list[after] as Run];
    const taken = runPoints(points, run.first, run.last);
    if (
      run.kind === "free" &&
      one.kind !== "free" &&
      two.kind !== "free" &&
      lengthOf(taken) <= CORNER
    ) {
      const middle = (run.first + (taken.length >> 1)) % points.length;
      list[before] = { ...one, last: middle };
      list[after] = { ...two, first: (middle + 1) % points.length };
      list.splice(index, 1);
      index -= 1;
    }
  }
  return list.length < runs.length ? rebalanced(points, list, tolerance) : runs;
}

/** The unit way of a line run as its points go. */
function travel(points: readonly Point[], run: Run): Point {
  const way = (run.line as LineFit).way;
  const [a, b] = [points[run.first] as Point, points[run.last] as Point];
  return (b[0] - a[0]) * way[0] + (b[1] - a[1]) * way[1] >= 0
    ? way
    : [-way[0], -way[1]];
}

/** The least and the largest radius of a rounded corner, in mm. */
const FILLET_RADII = [0.05, 20] as const;
/** How far from a corner its rounding is looked for, in mm. */
const FILLET_REACH = 4;

/**
 * The arc that rounds the corner where two line runs meet, tangent to both, where the
 * rim's points there lie off the sharp corner by more than the tolerance; else null.
 * Its radius is the one whose arc lies nearest those points.
 */
export function filletOf(
  points: readonly Point[],
  one: Run,
  two: Run,
  corner: Point,
  tolerance: number,
): Extract<Primitive, { kind: "arc" }> | null {
  const [a, b] = [travel(points, one), travel(points, two)];
  const cross = a[0] * b[1] - a[1] * b[0];
  const turn = Math.atan2(cross, a[0] * b[0] + a[1] * b[1]);
  if (
    Math.abs(turn) < (10 * Math.PI) / 180 ||
    Math.abs(turn) > (170 * Math.PI) / 180
  ) {
    return null;
  }
  // The rim's points near the corner, from the end of the one to the start of the other.
  const count = points.length;
  const near: Point[] = [];
  for (
    let step = -Math.ceil(FILLET_REACH / 0.1);
    step <= Math.ceil(FILLET_REACH / 0.1);
    step += 1
  ) {
    const point = points[
      (((two.first + step) % count) + count) % count
    ] as Point;
    if (
      Math.hypot(point[0] - corner[0], point[1] - corner[1]) <= FILLET_REACH
    ) {
      near.push(point);
    }
  }
  const sharp: Point[] = [
    [corner[0] - a[0] * FILLET_REACH, corner[1] - a[1] * FILLET_REACH],
    corner,
    [corner[0] + b[0] * FILLET_REACH, corner[1] + b[1] * FILLET_REACH],
  ];
  const sharpOff = near.reduce(
    (most, point) => Math.max(most, distanceToPolyline(point, sharp)),
    0,
  );
  if (near.length < 4 || sharpOff <= 2 * tolerance) {
    return null;
  }
  const half = (Math.PI - Math.abs(turn)) / 2;
  const roundOf = (radius: number) => {
    const back = radius / Math.tan(half);
    const from: Point = [corner[0] - a[0] * back, corner[1] - a[1] * back];
    const to: Point = [corner[0] + b[0] * back, corner[1] + b[1] * back];
    const side = Math.sign(cross);
    // The centre lies inward of both lines, a radius from each.
    const centre: Point = [
      from[0] - side * a[1] * radius,
      from[1] + side * a[0] * radius,
    ];
    const arc: Extract<Primitive, { kind: "arc" }> = {
      kind: "arc",
      from,
      to,
      centre,
      radius,
      clockwise: cross > 0,
      sweep: (Math.abs(turn) * 180) / Math.PI,
    };
    return arc;
  };
  const misfitOf = (radius: number) => {
    const arc = roundOf(radius);
    const line: Point[] = [
      [
        corner[0] - a[0] * 2 * FILLET_REACH,
        corner[1] - a[1] * 2 * FILLET_REACH,
      ],
      arc.from,
      ...along(arc),
      [
        corner[0] + b[0] * 2 * FILLET_REACH,
        corner[1] + b[1] * 2 * FILLET_REACH,
      ],
    ];
    return near.reduce(
      (sum, point) => sum + distanceToPolyline(point, line) ** 2,
      0,
    );
  };
  // The radius by golden sections of its logarithm.
  let [low, high] = FILLET_RADII.map(Math.log) as [number, number];
  const golden = (Math.sqrt(5) - 1) / 2;
  for (let round = 0; round < 30; round += 1) {
    const [one3, two3] = [
      high - golden * (high - low),
      low + golden * (high - low),
    ];
    if (misfitOf(Math.exp(one3)) <= misfitOf(Math.exp(two3))) {
      high = two3;
    } else {
      low = one3;
    }
  }
  const radius = Math.exp((low + high) / 2);
  // A rounding that the points don't follow, as a few strays at a corner don't, is none.
  if (Math.sqrt(misfitOf(radius) / near.length) > 2 * tolerance) {
    return null;
  }
  const back = radius / Math.tan(half);
  // A rounding longer than the lines beside it reach is none.
  const reach = (run: Run, end: Point) =>
    Math.hypot(end[0] - corner[0], end[1] - corner[1]) +
    lengthOf(runPoints(points, run.first, run.last));
  return back <
    Math.min(
      reach(one, points[one.first] as Point),
      reach(two, points[two.last] as Point),
    )
    ? roundOf(radius)
    : null;
}

/** How far each of some points lies from a closed polyline, its segments sorted into cells of a mm. */
export function distancesTo(
  points: readonly Point[],
  polygon: readonly Point[],
): number[] {
  const cells = new Map<string, number[]>();
  polygon.forEach((point, index) => {
    const after = polygon[(index + 1) % polygon.length] as Point;
    const [left, right] = [
      Math.floor(Math.min(point[0], after[0])),
      Math.floor(Math.max(point[0], after[0])),
    ];
    const [top, bottom] = [
      Math.floor(Math.min(point[1], after[1])),
      Math.floor(Math.max(point[1], after[1])),
    ];
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const key = `${x} ${y}`;
        const list = cells.get(key);
        if (list) {
          list.push(index);
        } else {
          cells.set(key, [index]);
        }
      }
    }
  });
  return points.map((point) => {
    for (let ring = 1; ring <= 64; ring *= 2) {
      let best = Number.POSITIVE_INFINITY;
      const [cx, cy] = [Math.floor(point[0]), Math.floor(point[1])];
      for (let y = cy - ring; y <= cy + ring; y += 1) {
        for (let x = cx - ring; x <= cx + ring; x += 1) {
          for (const index of cells.get(`${x} ${y}`) ?? []) {
            const segment = [
              polygon[index] as Point,
              polygon[(index + 1) % polygon.length] as Point,
            ];
            best = Math.min(best, distanceToPolyline(point, segment));
          }
        }
      }
      // Only what lies within the ring of cells looked at is sure to be the nearest.
      if (best <= ring) {
        return best;
      }
    }
    return distanceToPolyline(point, [...polygon, polygon[0] as Point]);
  });
}

/** The point where a loop turns most sharply, over four points on either side: where a corner is, if any. */
function sharpest(points: readonly Point[]): number {
  const count = points.length;
  let [best, at] = [-1, 0];
  points.forEach((point, index) => {
    const before = points[(index - 4 + count) % count] as Point;
    const after = points[(index + 4) % count] as Point;
    const turn = Math.abs(
      Math.atan2(
        (point[0] - before[0]) * (after[1] - point[1]) -
          (point[1] - before[1]) * (after[0] - point[0]),
        (point[0] - before[0]) * (after[0] - point[0]) +
          (point[1] - before[1]) * (after[1] - point[1]),
      ),
    );
    if (turn > best) {
      [best, at] = [turn, index];
    }
  });
  return at;
}

/**
 * How far a rim's point may lie from the shape of lines and arcs, in mm, before a smooth
 * curve through all of them is tried in its place: far more than a stray point of a rim
 * that doesn't show, which the lines and arcs rightly leave.
 */
const ASTRAY = 1;

/**
 * The shape of a closed rim of points in order: its parts, lines and arcs where they
 * fit and smooth curves where nothing simpler does, its path data, its points, and how
 * far the rim's points lie from it in mm.
 */
export function fitLoop(points: readonly Point[]): FittedLoop {
  const count = points.length;
  const tolerance = Math.max(LEAST_TOLERANCE, 2.5 * noiseOf(points));
  // A whole circle or line first, else split from the point that strays farthest from the circle.
  const whole = shapeOf([...points, points[0] as Point], tolerance);
  let runs: Run[];
  if (whole?.kind === "arc") {
    runs = [{ first: 0, last: count - 1, kind: "arc", circle: whole.circle }];
  } else {
    const start = sharpest(points);
    runs = merged(
      points,
      shortFreed(
        points,
        split(points, start, (start - 1 + count) % count, tolerance),
      ),
      tolerance,
    );
  }
  runs = rebalanced(points, runs, tolerance);
  const straight = flatAsLines(points, runs, tolerance);
  const plain = cornered(points, straight, tolerance);
  const full = fittedRuns(points, straight, tolerance);
  // The fewer parts, unless they leave the rim farther.
  const simple =
    plain === straight ? full : fittedRuns(points, plain, tolerance);
  const shaped = simple.max <= Math.max(CLOSE, full.max) ? simple : full;
  // Where the lines and arcs leave some of the rim, a smooth curve may follow it better.
  if (shaped.max <= ASTRAY) {
    return shaped;
  }
  const free = fittedRuns(
    points,
    [{ first: 0, last: count - 1, kind: "free" }],
    tolerance,
  );
  // Only a curve that comes at least twice as near: a speck of dust that the curve
  // would follow a little leaves the lines and arcs as they are.
  return free.max * 2 < shaped.max ? free : shaped;
}

/** The shape of a loop of a rim's points from its runs: their parts, joined and rounded where they meet. */
function fittedRuns(
  points: readonly Point[],
  runs: readonly Run[],
  tolerance: number,
): FittedLoop {
  const count = points.length;
  const joints = runs.map((run, index) => {
    const before = runs[(index - 1 + runs.length) % runs.length] as Run;
    const [a, b] = [points[before.last] as Point, points[run.first] as Point];
    const near: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return runs.length === 1
      ? run.kind === "arc"
        ? nearestOn(points[run.first] as Point, run.circle as CircleFit)
        : near
      : joint(before, run, near, Math.hypot(b[0] - a[0], b[1] - a[1]));
  });
  // A rounded corner where two lines meet: an arc between them, tangent to both.
  const fillets = runs.map((run, index) => {
    const before = runs[(index - 1 + runs.length) % runs.length] as Run;
    return runs.length > 1 && before.kind === "line" && run.kind === "line"
      ? filletOf(points, before, run, joints[index] as Point, tolerance)
      : null;
  });
  const parts: Primitive[] = [];
  runs.forEach((run, index) => {
    const next = (index + 1) % runs.length;
    const start = fillets[index]?.to ?? (joints[index] as Point);
    const end = fillets[next]?.from ?? (joints[next] as Point);
    parts.push(primitiveOf(points, run, start, end));
    const fillet = fillets[next];
    if (fillet) {
      parts.push(fillet);
    }
  });
  const polygon: Point[] = [parts[0]?.from as Point];
  for (const part of parts) {
    polygon.push(...along(part));
  }
  polygon.pop();
  // How far each point of the rim lies from the shape.
  const offs = distancesTo(points, polygon);
  let [sum, max] = [0, 0];
  for (const off of offs) {
    sum += off * off;
    max = Math.max(max, off);
  }
  return {
    parts,
    d: dataOf(parts),
    polygon,
    rms: Math.sqrt(sum / count),
    max,
  };
}
