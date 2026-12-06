/**
 * Path data as points with handles: its parts, each a list of points with the handles
 * of its curves, absolute in the coordinates of the path; quadratic curves and arcs
 * become cubic ones of the same shape. The editing of points reads paths so, and the
 * export of DXF turns them into lines. Plain functions, for the window and the main
 * process alike.
 */

export type Point = readonly [number, number];

/** A point of the path, with the handles of a smooth one; in mm on the artboard. */
export interface Anchor {
  readonly at: Point;
  /** The handle towards the segment before the point. */
  readonly in?: Point;
  /** The handle towards the segment after it. */
  readonly out?: Point;
}

/** A path being drawn. */
export interface Draft {
  readonly anchors: readonly Anchor[];
  readonly closed: boolean;
}

/** The numbers of the commands of path data, and how many numbers each takes. */
const ARGUMENTS: Record<string, number> = {
  m: 2,
  l: 2,
  h: 1,
  v: 1,
  c: 6,
  s: 4,
  q: 4,
  t: 2,
  a: 7,
  z: 0,
};

const near = (a: Point, b: Point) =>
  Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/**
 * The cubic curves of an arc of SVG from one point to another, each as its two
 * handles and its end, as the specification of SVG converts its parameters.
 */
export function arcCurves(
  from: Point,
  radii: Point,
  rotation: number,
  large: boolean,
  sweep: boolean,
  to: Point,
): [Point, Point, Point][] {
  let [rx, ry] = [Math.abs(radii[0]), Math.abs(radii[1])];
  if (rx === 0 || ry === 0 || near(from, to)) {
    return [[from, to, to]];
  }
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (from[0] - to[0]) / 2;
  const dy = (from[1] - to[1]) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  // Radii too small for the ends grow until they reach.
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = large === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const factor = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cx1 = (factor * rx * y1) / ry;
  const cy1 = (-factor * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = angle(
    (x1 - cx1) / rx,
    (y1 - cy1) / ry,
    (-x1 - cx1) / rx,
    (-y1 - cy1) / ry,
  );
  if (!sweep && delta > 0) {
    delta -= 2 * Math.PI;
  } else if (sweep && delta < 0) {
    delta += 2 * Math.PI;
  }
  // Each quarter of a turn or less is one cubic curve.
  const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
  const step = delta / count;
  const kappa = (4 / 3) * Math.tan(step / 4);
  const at = (theta: number): Point => [
    cx + rx * Math.cos(theta) * cos - ry * Math.sin(theta) * sin,
    cy + rx * Math.cos(theta) * sin + ry * Math.sin(theta) * cos,
  ];
  const derivative = (theta: number): Point => [
    -rx * Math.sin(theta) * cos - ry * Math.cos(theta) * sin,
    -rx * Math.sin(theta) * sin + ry * Math.cos(theta) * cos,
  ];
  const curves: [Point, Point, Point][] = [];
  for (let at0 = 0; at0 < count; at0 += 1) {
    const a = start + at0 * step;
    const b = a + step;
    const [p0, p1] = [at(a), at(b)];
    const [d0, d1] = [derivative(a), derivative(b)];
    curves.push([
      [p0[0] + kappa * d0[0], p0[1] + kappa * d0[1]],
      [p1[0] - kappa * d1[0], p1[1] - kappa * d1[1]],
      at0 === count - 1 ? to : p1,
    ]);
  }
  return curves;
}

/**
 * The letters and numbers of path data. The two flags of an arc are one digit each,
 * and the next number may follow a flag without a space, as in a2 2 0 00-2-2, which
 * Lucide writes; they stand apart here.
 */
function tokensOf(d: string): string[] {
  const tokens: string[] = [];
  let arc = false;
  let count = 0;
  for (const each of d.match(
    /[a-zA-Z]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi,
  ) ?? []) {
    if (/^[a-zA-Z]$/.test(each)) {
      arc = each === "a" || each === "A";
      count = 0;
      tokens.push(each);
      continue;
    }
    let token = each;
    while (
      arc &&
      (count % 7 === 3 || count % 7 === 4) &&
      /^[01]./.test(token)
    ) {
      tokens.push(token.charAt(0));
      token = token.slice(1);
      count += 1;
    }
    tokens.push(token);
    count += 1;
  }
  return tokens;
}

/**
 * The parts of path data as points with handles, absolute in the path's coordinates;
 * quadratic curves and arcs become cubic ones. Null for data that isn't a path.
 */
export function parsePath(d: string): Draft[] | null {
  const tokens = tokensOf(d);
  const parts: { anchors: Anchor[]; closed: boolean }[] = [];
  let part: { anchors: Anchor[]; closed: boolean } | null = null;
  let command = "";
  let index = 0;
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  // The last handle, which S and T mirror.
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;
  const take = (count: number): number[] | null => {
    const values = tokens.slice(index, index + count).map(Number);
    if (values.length < count || values.some(Number.isNaN)) {
      return null;
    }
    index += count;
    return values;
  };
  const curveTo = (c1: Point, c2: Point, end: Point) => {
    const anchors = (part as { anchors: Anchor[] }).anchors;
    const previous = anchors.at(-1) as Anchor;
    anchors[anchors.length - 1] = { ...previous, out: c1 };
    anchors.push({ at: end, in: c2 });
    current = end;
  };
  const lineTo = (end: Point) => {
    (part as { anchors: Anchor[] }).anchors.push({ at: end });
    current = end;
  };
  while (index < tokens.length) {
    const token = tokens[index] as string;
    if (/^[a-zA-Z]$/.test(token)) {
      command = token;
      index += 1;
      if (!(command.toLowerCase() in ARGUMENTS)) {
        return null;
      }
    } else if (command === "" || command.toLowerCase() === "z") {
      return null;
    }
    const lower = command.toLowerCase();
    const relative = command !== command.toUpperCase();
    const abs = (x: number, y: number): Point =>
      relative ? [current[0] + x, current[1] + y] : [x, y];
    if (lower === "z") {
      if (part) {
        part.closed = true;
        current = start;
      }
      lastCubic = null;
      lastQuad = null;
      continue;
    }
    const values = take(ARGUMENTS[lower] as number);
    if (!values) {
      return null;
    }
    const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0, h = 0] = values;
    if (lower === "m") {
      const at = abs(a, b);
      part = { anchors: [{ at }], closed: false };
      parts.push(part);
      current = at;
      start = at;
      // More pairs after a move are lines.
      command = relative ? "l" : "L";
      lastCubic = null;
      lastQuad = null;
      continue;
    }
    if (!part) {
      return null;
    }
    switch (lower) {
      case "l":
        lineTo(abs(a, b));
        break;
      case "h":
        lineTo([relative ? current[0] + a : a, current[1]]);
        break;
      case "v":
        lineTo([current[0], relative ? current[1] + a : a]);
        break;
      case "c": {
        const c2 = abs(c, e);
        curveTo(abs(a, b), c2, abs(f, g));
        lastCubic = c2;
        lastQuad = null;
        continue;
      }
      case "s": {
        const c1: Point = lastCubic
          ? [2 * current[0] - lastCubic[0], 2 * current[1] - lastCubic[1]]
          : current;
        const c2 = abs(a, b);
        curveTo(c1, c2, abs(c, e));
        lastCubic = c2;
        lastQuad = null;
        continue;
      }
      case "q":
      case "t": {
        const control: Point =
          lower === "q"
            ? abs(a, b)
            : lastQuad
              ? [2 * current[0] - lastQuad[0], 2 * current[1] - lastQuad[1]]
              : current;
        const end = lower === "q" ? abs(c, e) : abs(a, b);
        const from = current;
        curveTo(
          [
            from[0] + (2 / 3) * (control[0] - from[0]),
            from[1] + (2 / 3) * (control[1] - from[1]),
          ],
          [
            end[0] + (2 / 3) * (control[0] - end[0]),
            end[1] + (2 / 3) * (control[1] - end[1]),
          ],
          end,
        );
        lastQuad = control;
        lastCubic = null;
        continue;
      }
      default: {
        // An arc: radii, turn, the two flags, and its end.
        const end = abs(g, h);
        for (const [c1, c2, to] of arcCurves(
          current,
          [a, b],
          c,
          e !== 0,
          f !== 0,
          end,
        )) {
          curveTo(c1, c2, to);
        }
      }
    }
    lastCubic = null;
    lastQuad = null;
  }
  // A closed part whose last point lies on its first: one point, with both handles.
  for (const each of parts) {
    const first = each.anchors[0] as Anchor;
    const last = each.anchors.at(-1) as Anchor;
    if (each.closed && each.anchors.length > 1 && near(first.at, last.at)) {
      each.anchors.pop();
      each.anchors[0] = { ...first, ...(last.in ? { in: last.in } : {}) };
    }
  }
  return parts;
}

/** A number of mm as path data writes it: at most three decimals. */
function number(value: number): string {
  return String(Math.round(value * 1000) / 1000 + 0);
}

function pair(point: Point, origin: Point): string {
  return `${number(point[0] - origin[0])} ${number(point[1] - origin[1])}`;
}

/** The segment from one point to the next: a line, or a cubic curve where either has a handle. */
function segment(from: Anchor, to: Anchor, origin: Point): string {
  if (!(from.out || to.in)) {
    return `L ${pair(to.at, origin)}`;
  }
  return `C ${pair(from.out ?? from.at, origin)} ${pair(to.in ?? to.at, origin)} ${pair(to.at, origin)}`;
}

/** The path data of the draft as SVG writes it, in mm, from an origin. */
export function pathData(draft: Draft, origin: Point = [0, 0]): string {
  const [first, ...rest] = draft.anchors as [Anchor, ...Anchor[]];
  const parts = [`M ${pair(first.at, origin)}`];
  let previous = first;
  for (const anchor of rest) {
    parts.push(segment(previous, anchor, origin));
    previous = anchor;
  }
  if (draft.closed) {
    if (previous.out || first.in) {
      parts.push(segment(previous, first, origin));
    }
    parts.push("Z");
  }
  return parts.join(" ");
}

/** Numbers of the data to a ten-thousandth of a mm, as the pen writes them. */
function tidy(point: Point): Point {
  return [
    Math.round(point[0] * 10_000) / 10_000 + 0,
    Math.round(point[1] * 10_000) / 10_000 + 0,
  ];
}

/**
 * Path data with each point and handle moved by an affine transform, [a, b, c, d, e,
 * f] as SVG takes it, such as an icon scaled to its size in mm and put in its place;
 * null for data that isn't a path.
 */
export function transformedPath(
  d: string,
  [a, b, c, dd, e, f]: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
  ],
): string | null {
  const parts = parsePath(d);
  if (!parts) {
    return null;
  }
  const move = ([x, y]: Point): Point => [
    a * x + c * y + e,
    b * x + dd * y + f,
  ];
  return toPathData(
    parts.map((part) => ({
      closed: part.closed,
      anchors: part.anchors.map((anchor) => ({
        at: move(anchor.at),
        ...(anchor.in ? { in: move(anchor.in) } : {}),
        ...(anchor.out ? { out: move(anchor.out) } : {}),
      })),
    })),
  );
}

/** The parts as path data again. */
export function toPathData(parts: readonly Draft[]): string {
  return parts
    .filter((part) => part.anchors.length > 0)
    .map((part) =>
      pathData({
        closed: part.closed,
        anchors: part.anchors.map((anchor) => ({
          at: tidy(anchor.at),
          ...(anchor.in ? { in: tidy(anchor.in) } : {}),
          ...(anchor.out ? { out: tidy(anchor.out) } : {}),
        })),
      }),
    )
    .join(" ");
}
