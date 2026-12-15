/**
 * The marks that lay the X1's cut onto a print of the O1, as xTool Studio's three
 * marks of its multi-device mode do: each a bullseye of 10 mm, a black dot of 2 mm
 * radius, a white ring to 3.5 mm and a black ring to 5 mm, which looks the same however
 * the print lies turned and whose centre its edges give precisely. The overview photo
 * finds the three coarsely anywhere on the bed: a place is a mark where nearly all
 * around it the ring is lighter than both the dot and the black ring, which an edge, a
 * plain disc, a ring alone or a grid of dots never is; of those, the three whose
 * distances and turning order are those of the design, as no mirror lies between the
 * print and the laser. A close photo then gives each centre precisely: the edges of
 * the white ring along rays from the middle, a circle fitted to each edge, the rays
 * that a clamp covers left out. Last, the rigid fit of the design's marks onto those
 * found: the turn and the shift that lay the cut onto the print, how large the
 * triangle came out, and how far each mark is left from its place. Plain functions on
 * pixels in RGBA, so that the tests run them without a window.
 */
import type { Matrix } from "../document/model.ts";
import type { Point, Rgba } from "./lens.ts";

/** The mark's size and radii in mm: its dot, the inner edge of its black ring, and its edge. */
export const MARK = { size: 10, dot: 2, ring: 3.5, outer: 5 } as const;

/**
 * How far in mm a mark found on an overview photo may lie from where the other two
 * put it, beyond 1.5 % of the size of the triangle: the overview camera's calibration
 * and a thickness given a little off move a point by a mm or two, while a mark found
 * twice over lies a pixel or two apart.
 */
export const FAR_TOLERANCE = 3;

/**
 * How much lighter, in grey from 0 to 255, the white ring of a mark is at least than
 * its dot and its black ring, all around it: black print on white shows some 200, on
 * plain wood some 130. A close photo finds a mark down to this; the search of an
 * overview photo, which blurs the narrow white ring, needs some 35.
 */
export const MIN_CONTRAST = 25;

/** The share of the size of the triangle by which a photo made straight a little off may scale it. */
const SCALE_SLACK = 0.015;

/** The pixels per mm that an overview photo is searched at, and a close photo for its peak. */
const SEARCH_SCALE = 2;
const CLOSE_SEARCH_SCALE = 4;

/** The most places that look like a mark which the search keeps, the clearest first. */
export const MAX_CANDIDATES = 60;

/** How close in mm two places that look like a mark lie at most and count as one. */
const APART = 6;

/** The directions around a place that its rings are looked at in. */
const DIRECTIONS = 24;

/**
 * In how many directions the ring must be lighter than the dot and the black ring:
 * nearly all for a mark that shows whole, which a grid of printed dots, light only
 * between them, never is; a little less than half for one partly covered.
 */
const WHOLE = 21;
const HALF = 11;

/** The radii in mm that the rings are looked at: in the dot, in the white ring and in the black one. */
const LOOK = { dot: 1, gap: 2.75, ring: 4.25 } as const;

/** The radii in mm along each ray, from inside the dot to beyond the black ring's inner edge. */
const RAY = { from: 0.6, to: 4.9 } as const;
/** The rays from the middle of a mark along which its edges are found. */
const RAYS = 72;
/** The fewest edges that a circle is fitted to. */
const MIN_EDGES = 10;
/** The least spread of a circle's edges about it, in px, under which the fit drops none. */
const MIN_RESIDUAL = 0.35;
/**
 * How far the radius of a circle through the edges may be from the mark's, as a
 * share: a photo made straight a little off scales it by a few per cent, while a
 * bullseye of another size, which may look like one to the search, differs more.
 */
const RADIUS_SLACK = 0.1;

/** A grey picture in mm: NaN where the photo shows nothing, its corner and its pixels per mm. */
interface Grid {
  readonly values: Float32Array;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly corner: Point;
}

/** A place that looks like a mark, by its pixel of a grid, and how clearly. */
interface Peak {
  readonly x: number;
  readonly y: number;
  readonly score: number;
}

/** A mark found on a photo: its centre in mm, from the photo's corner on, and how clearly it shows. */
export interface FoundMark {
  readonly at: Point;
  /** How much lighter its white ring is than the black around it, in grey from 0 to 255. */
  readonly contrast: number;
}

/** The marks of a design on a photo. */
export interface MarksOnPhoto {
  /**
   * Each mark of the design, in the design's order, where it lies on the photo in mm;
   * null where it wasn't found. Where two alone are found, which of the design they
   * are is the way round that turns the print least; one alone tells nothing, as it
   * may be any of the three.
   */
  readonly marks: readonly (FoundMark | null)[];
  /** How many places on the photo look like a mark at all. */
  readonly candidates: number;
}

/** The fit of the marks of a design onto those found. */
export interface MarksFit {
  /**
   * The rigid move, a turn and a shift, without a scale or a mirror, from the design
   * onto the marks found: x' = a x + c y + e, y' = b x + d y + f.
   */
  readonly matrix: Matrix;
  /** The turn in degrees, clockwise on the screen, whose y runs down. */
  readonly angle: number;
  /** How large the triangle of the marks found is to the design's, by the fit that may scale: 1 the same. */
  readonly scale: number;
  /** How far each mark lies from where the rigid move puts it, in mm, and the farthest. */
  readonly residuals: readonly number[];
  readonly max: number;
}

/** The photo in grey, the mean of red, green and blue, NaN where it is clear. */
function greyOf(photo: Rgba, scale: number, corner: Point): Grid {
  const { data, width, height } = photo;
  const values = new Float32Array(width * height);
  for (let at = 0; at < width * height; at += 1) {
    values[at] =
      data[at * 4 + 3] === 0
        ? Number.NaN
        : ((data[at * 4] as number) +
            (data[at * 4 + 1] as number) +
            (data[at * 4 + 2] as number)) /
          3;
  }
  return { values, width, height, scale, corner };
}

/**
 * A grid made smaller to about a scale in px/mm, each pixel the mean of a square of
 * them, NaN where any of them is; the grid itself where it isn't twice as fine.
 */
function shrunk(grid: Grid, target: number): Grid {
  const factor = Math.floor(grid.scale / target);
  if (factor < 2) {
    return grid;
  }
  const width = Math.floor(grid.width / factor);
  const height = Math.floor(grid.height / factor);
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy += 1) {
        const row = (y * factor + dy) * grid.width + x * factor;
        for (let dx = 0; dx < factor; dx += 1) {
          sum += grid.values[row + dx] as number;
        }
      }
      values[y * width + x] = sum / (factor * factor);
    }
  }
  return {
    values,
    width,
    height,
    scale: grid.scale / factor,
    corner: grid.corner,
  };
}

/** Where a pixel of a grid lies in mm, and back. */
const toMm = (grid: Grid, [x, y]: Point): Point => [
  grid.corner[0] + (x + 0.5) / grid.scale,
  grid.corner[1] + (y + 0.5) / grid.scale,
];
const toPixel = (grid: Grid, [x, y]: Point): Point => [
  (x - grid.corner[0]) * grid.scale - 0.5,
  (y - grid.corner[1]) * grid.scale - 0.5,
];

/** The offsets of the pixels that a place's rings are looked at, in each direction, and how far they reach. */
interface Rings {
  readonly dot: Int32Array;
  readonly gap: Int32Array;
  readonly ring: Int32Array;
  readonly reach: number;
}

function ringsOf(grid: Grid): Rings {
  const offsets = (radius: number) =>
    Int32Array.from({ length: DIRECTIONS }, (_, k) => {
      const angle = (2 * Math.PI * k) / DIRECTIONS;
      return (
        Math.round(radius * grid.scale * Math.sin(angle)) * grid.width +
        Math.round(radius * grid.scale * Math.cos(angle))
      );
    });
  return {
    dot: offsets(LOOK.dot),
    gap: offsets(LOOK.gap),
    ring: offsets(LOOK.ring),
    reach: Math.ceil(LOOK.ring * grid.scale) + 1,
  };
}

/**
 * How much lighter the white ring is than the dot and the black ring at a pixel, in
 * each direction, into `out`, and their mean, those where the photo shows nothing
 * counted as none.
 */
function contrasts(
  values: Float32Array,
  at: number,
  rings: Rings,
  out: Float64Array,
): number {
  let sum = 0;
  for (let k = 0; k < DIRECTIONS; k += 1) {
    const value =
      (values[at + (rings.gap[k] as number)] as number) -
      Math.max(
        values[at + (rings.dot[k] as number)] as number,
        values[at + (rings.ring[k] as number)] as number,
      );
    // A direction where the photo shows nothing counts as one without a mark.
    if (Number.isNaN(value)) {
      out[k] = -Infinity;
    } else {
      out[k] = value;
      sum += value;
    }
  }
  return sum / DIRECTIONS;
}

/** The contrast that at least so many directions reach, of those that `contrasts` gave. */
function reached(out: Float64Array, directions: number): number {
  out.sort();
  return out[DIRECTIONS - directions] as number;
}

/** The offset of the top of a parabola through three values a step apart, within half a step. */
function vertex(before: number, at: number, after: number): number {
  const offset = (before - after) / (2 * (before - 2 * at + after));
  // Three values alike, or one unknown, have no top between them.
  return Number.isFinite(offset) ? Math.max(-0.5, Math.min(0.5, offset)) : 0;
}

/** A peak of the mean contrast at a pixel, to a fraction of a pixel. */
function subPixel(grid: Grid, rings: Rings, x: number, y: number): Point {
  const out = new Float64Array(DIRECTIONS);
  const mean = (dx: number, dy: number) =>
    contrasts(grid.values, (y + dy) * grid.width + x + dx, rings, out);
  const middle = mean(0, 0);
  return [
    x + vertex(mean(-1, 0), middle, mean(1, 0)),
    y + vertex(mean(0, -1), middle, mean(0, 1)),
  ];
}

/**
 * The places of a grid that look like a whole mark, the clearest first, each the
 * clearest of those within APART mm, at most MAX_CANDIDATES.
 */
function candidatesOf(grid: Grid): Peak[] {
  const { values, width, height, scale } = grid;
  const rings = ringsOf(grid);
  const quarters = [0, 1, 2, 3].map(
    (quarter) => rings.gap[(quarter * DIRECTIONS) / 4] as number,
  ) as [number, number, number, number];
  const out = new Float64Array(DIRECTIONS);
  const scored: { at: number; score: number }[] = [];
  for (let y = rings.reach; y < height - rings.reach; y += 1) {
    for (let x = rings.reach; x < width - rings.reach; x += 1) {
      const at = y * width + x;
      // A first look at four points of the ring, which most of the photo fails.
      const quick =
        ((values[at + quarters[0]] as number) +
          (values[at + quarters[1]] as number) +
          (values[at + quarters[2]] as number) +
          (values[at + quarters[3]] as number)) /
          4 -
        (values[at] as number);
      if (
        quick >= MIN_CONTRAST / 2 &&
        contrasts(values, at, rings, out) >= MIN_CONTRAST / 2
      ) {
        const score = reached(out, WHOLE);
        if (score >= MIN_CONTRAST) {
          scored.push({ at, score });
        }
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const apart = (APART * scale) ** 2;
  const kept: Peak[] = [];
  for (const { at, score } of scored) {
    if (kept.length === MAX_CANDIDATES) {
      break;
    }
    const x = at % width;
    const y = (at - x) / width;
    if (kept.every((peak) => (peak.x - x) ** 2 + (peak.y - y) ** 2 > apart)) {
      kept.push({ x, y, score });
    }
  }
  return kept;
}

/**
 * The place near a point of a grid, in its pixels, within a radius, where the mean
 * contrast of a mark peaks, to a fraction of a pixel; null where at least HALF of the
 * directions there don't reach a contrast, as nothing like a mark shows there.
 */
function peakNear(
  grid: Grid,
  [px, py]: Point,
  radius: number,
  least: number,
): Peak | null {
  const rings = ringsOf(grid);
  const out = new Float64Array(DIRECTIONS);
  const from = rings.reach + 1;
  let best: { x: number; y: number; mean: number } | null = null;
  for (
    let y = Math.max(from, Math.ceil(py - radius));
    y <= Math.min(grid.height - from - 1, Math.floor(py + radius));
    y += 1
  ) {
    for (
      let x = Math.max(from, Math.ceil(px - radius));
      x <= Math.min(grid.width - from - 1, Math.floor(px + radius));
      x += 1
    ) {
      if ((x - px) ** 2 + (y - py) ** 2 <= radius * radius) {
        const mean = contrasts(grid.values, y * grid.width + x, rings, out);
        if (best === null ? mean > -Infinity : mean > best.mean) {
          best = { x, y, mean };
        }
      }
    }
  }
  if (!best) {
    return null;
  }
  contrasts(grid.values, best.y * grid.width + best.x, rings, out);
  const score = reached(out, HALF);
  if (!(score >= least)) {
    return null;
  }
  const [x, y] = subPixel(grid, rings, best.x, best.y);
  return { x, y, score };
}

/** The grey of a grid between its four pixels nearest a point, NaN beyond it or where it shows nothing. */
function bilinear(grid: Grid, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= grid.width || y0 + 1 >= grid.height) {
    return Number.NaN;
  }
  const fx = x - x0;
  const fy = y - y0;
  const at = y0 * grid.width + x0;
  const v = grid.values;
  return (
    ((v[at] as number) * (1 - fx) + (v[at + 1] as number) * fx) * (1 - fy) +
    ((v[at + grid.width] as number) * (1 - fx) +
      (v[at + grid.width + 1] as number) * fx) *
      fy
  );
}

/** The value of a profile between its samples, at a place counted in samples. */
function along(profile: Float64Array, place: number): number {
  const at = Math.max(0, Math.min(profile.length - 2, Math.floor(place)));
  const share = place - at;
  return (
    (profile[at] as number) * (1 - share) + (profile[at + 1] as number) * share
  );
}

/** The place, counted in samples, where a slope is steepest one way between two samples, to a fraction. */
function steepest(
  slope: Float64Array,
  from: number,
  to: number,
  sign: number,
): number {
  let best = from;
  for (let at = from + 1; at <= to; at += 1) {
    if (sign * (slope[at] as number) > sign * (slope[best] as number)) {
      best = at;
    }
  }
  return (
    best +
    vertex(
      sign * (slope[best - 1] as number),
      sign * (slope[best] as number),
      sign * (slope[best + 1] as number),
    )
  );
}

/** A circle fitted to points, where its centre is uncertain by a variance, and how many points it took. */
interface Circle {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly variance: number;
  readonly count: number;
}

/** The solution of three linear equations by rows, and the inverse's first two diagonal entries. */
function solved(
  m: readonly number[],
  b: readonly number[],
): { x: [number, number, number]; inverse: [number, number] } {
  const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = m as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const [b0, b1, b2] = b as [number, number, number];
  const det =
    a0 * (a4 * a8 - a5 * a7) -
    a1 * (a3 * a8 - a5 * a6) +
    a2 * (a3 * a7 - a4 * a6);
  return {
    x: [
      (b0 * (a4 * a8 - a5 * a7) -
        a1 * (b1 * a8 - a5 * b2) +
        a2 * (b1 * a7 - a4 * b2)) /
        det,
      (a0 * (b1 * a8 - a5 * b2) -
        b0 * (a3 * a8 - a5 * a6) +
        a2 * (a3 * b2 - b1 * a6)) /
        det,
      (a0 * (a4 * b2 - b1 * a7) -
        a1 * (a3 * b2 - b1 * a6) +
        b0 * (a3 * a7 - a4 * a6)) /
        det,
    ],
    inverse: [(a4 * a8 - a5 * a7) / det, (a0 * a8 - a2 * a6) / det],
  };
}

/**
 * The circle through points by least squares of their distance from it, started
 * from the algebraic fit, with the variance of its centre; NaN where the points
 * make none.
 */
function circleThrough(points: readonly Point[]): Circle {
  const count = points.length;
  const [mx, my] = points
    .reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0])
    .map((sum) => sum / count) as [number, number];
  // The algebraic fit, x² + y² + D x + E y + F = 0, about the mean of the points.
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const b = [0, 0, 0];
  for (const [px, py] of points) {
    const [x, y] = [px - mx, py - my];
    const q = x * x + y * y;
    const row = [x, y, 1];
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        m[i * 3 + j] =
          (m[i * 3 + j] as number) + (row[i] as number) * (row[j] as number);
      }
      b[i] = (b[i] as number) - (row[i] as number) * q;
    }
  }
  const [d, e, f] = solved(m, b).x;
  let [cx, cy] = [-d / 2, -e / 2];
  let r = Math.sqrt(cx * cx + cy * cy - f);
  cx += mx;
  cy += my;
  // Then the distances themselves, which a part of a circle needs.
  let inverse: [number, number] = [0, 0];
  let squares = 0;
  for (let step = 0; step < 6; step += 1) {
    const n = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const g = [0, 0, 0];
    squares = 0;
    for (const [x, y] of points) {
      const distance = Math.hypot(x - cx, y - cy);
      const residual = distance - r;
      const row = [-(x - cx) / distance, -(y - cy) / distance, -1];
      for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 3; j += 1) {
          n[i * 3 + j] =
            (n[i * 3 + j] as number) + (row[i] as number) * (row[j] as number);
        }
        g[i] = (g[i] as number) - (row[i] as number) * residual;
      }
      squares += residual * residual;
    }
    const solution = solved(n, g);
    inverse = solution.inverse;
    cx += solution.x[0];
    cy += solution.x[1];
    r += solution.x[2];
  }
  const sigma = squares / Math.max(1, count - 3);
  return {
    x: cx,
    y: cy,
    r,
    variance: (sigma * (inverse[0] + inverse[1])) / 2,
    count,
  };
}

/**
 * The circle through edges, those that lie far off it left out three times over, as
 * where a clamp's edge crosses a ray; null where too few are left or its radius is
 * none of those that it may have, in px.
 */
function circleOf(
  points: readonly Point[],
  least: number,
  most: number,
): Circle | null {
  let kept = points;
  let circle = circleThrough(kept);
  for (let round = 0; round < 3; round += 1) {
    const off = kept.map(([x, y]) =>
      Math.abs(Math.hypot(x - circle.x, y - circle.y) - circle.r),
    );
    const sorted = [...off].sort((a, b) => a - b);
    const limit = Math.max(
      3 * 1.4826 * (sorted[Math.floor(sorted.length / 2)] as number),
      MIN_RESIDUAL,
    );
    kept = kept.filter((_, at) => (off[at] as number) <= limit);
    circle = circleThrough(kept);
  }
  return kept.length >= MIN_EDGES && circle.r >= least && circle.r <= most
    ? circle
    : null;
}

/** The value that a share of the values reaches, from 0 the least to 1 the most; NaN for none. */
function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(share * (sorted.length - 1))] as number;
}

/**
 * The centre of a mark from a point near it on a grid, in its pixels: the edges of
 * its white ring along rays from the point, a circle through each edge and the mean
 * of their centres as each is certain, and how certain, in px; null where neither
 * edge makes a circle.
 */
function ringsCentre(
  grid: Grid,
  start: Point,
): { at: Point; spread: number; contrast: number } | null {
  const { scale } = grid;
  const step = 0.5;
  const from = RAY.from * scale;
  const count = Math.floor((RAY.to * scale - from) / step) + 1;
  const index = (mm: number) => (mm * scale - from) / step;
  const half = (0.5 * scale) / step;
  const windows = {
    rise: [
      Math.max(3, Math.ceil(index(MARK.dot - 0.8))),
      Math.floor(index((MARK.dot + MARK.ring) / 2)),
    ],
    fall: [
      Math.ceil(index((MARK.dot + MARK.ring) / 2)),
      Math.min(count - 4, Math.floor(index(MARK.ring + 0.8))),
    ],
  } as const;
  let at = start;
  let found: { at: Point; spread: number; contrast: number } | null = null;
  for (let pass = 0; pass < 2; pass += 1) {
    const profile = new Float64Array(count);
    const slope = new Float64Array(count);
    const edges: {
      angle: number;
      rise: number;
      fall: number;
      up: number;
      down: number;
    }[] = [];
    for (let ray = 0; ray < RAYS; ray += 1) {
      const angle = (2 * Math.PI * ray) / RAYS;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (let k = 0; k < count; k += 1) {
        const r = from + k * step;
        profile[k] = bilinear(grid, at[0] + r * cos, at[1] + r * sin);
      }
      for (let k = 2; k < count - 2; k += 1) {
        slope[k] = (profile[k + 2] as number) - (profile[k - 2] as number);
      }
      const rise = steepest(slope, windows.rise[0], windows.rise[1], 1);
      const fall = steepest(slope, windows.fall[0], windows.fall[1], -1);
      const up = along(profile, rise + half) - along(profile, rise - half);
      const down = along(profile, fall - half) - along(profile, fall + half);
      // A ray that reaches beyond the photo or where it shows nothing tells nothing.
      if (!Number.isNaN(up + down)) {
        edges.push({
          angle,
          rise: from + rise * step,
          fall: from + fall * step,
          up,
          down,
        });
      }
    }
    // An edge counts where its step is clear, as the clearest ones are.
    const upLimit = Math.max(
      MIN_CONTRAST / 2,
      0.4 *
        quantile(
          edges.map((edge) => edge.up),
          0.75,
        ),
    );
    const downLimit = Math.max(
      MIN_CONTRAST / 2,
      0.4 *
        quantile(
          edges.map((edge) => edge.down),
          0.75,
        ),
    );
    const point = (radius: number, angle: number): Point => [
      at[0] + radius * Math.cos(angle),
      at[1] + radius * Math.sin(angle),
    ];
    const inner = circleOf(
      edges
        .filter((edge) => edge.up >= upLimit)
        .map((edge) => point(edge.rise, edge.angle)),
      (1 - RADIUS_SLACK) * MARK.dot * scale,
      (1 + RADIUS_SLACK) * MARK.dot * scale,
    );
    const outer = circleOf(
      edges
        .filter((edge) => edge.down >= downLimit)
        .map((edge) => point(edge.fall, edge.angle)),
      (1 - RADIUS_SLACK) * MARK.ring * scale,
      (1 + RADIUS_SLACK) * MARK.ring * scale,
    );
    const circles = [inner, outer].filter(
      (circle): circle is Circle => circle !== null,
    );
    if (circles.length === 0) {
      break;
    }
    // Each centre counts as it is certain, never more than to a fiftieth of a pixel.
    const weights = circles.map((circle) => 1 / (circle.variance + 0.0004));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const centre: Point = [
      circles.reduce(
        (sum, circle, k) => sum + circle.x * (weights[k] as number),
        0,
      ) / total,
      circles.reduce(
        (sum, circle, k) => sum + circle.y * (weights[k] as number),
        0,
      ) / total,
    ];
    // Two centres that disagree are as uncertain as half their distance.
    const apart =
      inner && outer ? Math.hypot(inner.x - outer.x, inner.y - outer.y) / 2 : 0;
    found = {
      at: centre,
      spread: Math.max(Math.sqrt(1 / total), apart),
      contrast: quantile(
        edges.map((edge) => Math.min(edge.up, edge.down)),
        0.75,
      ),
    };
    at = centre;
  }
  return found;
}

/**
 * A mark found at a peak of a grid, its centre given precisely by its edges on the
 * finest grid; null where they make no circle of a mark's size, as on a bullseye
 * of another one.
 */
function located(fine: Grid, coarse: Grid, peak: Peak): FoundMark | null {
  const fitted = ringsCentre(
    fine,
    toPixel(fine, toMm(coarse, [peak.x, peak.y])),
  );
  return fitted && { at: toMm(fine, fitted.at), contrast: fitted.contrast };
}

/** The distance of two points. */
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Which way three points turn: positive clockwise on the screen. */
const turning = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/**
 * The fit of the marks of a design onto those found, each in the same order: the turn
 * of the least squares, the scale where it may scale, and the rigid move without it.
 */
export function fitMarks(
  design: readonly Point[],
  found: readonly Point[],
): MarksFit {
  const count = Math.min(design.length, found.length);
  const mean = (points: readonly Point[]): Point => [
    points.slice(0, count).reduce((sum, [x]) => sum + x, 0) / count,
    points.slice(0, count).reduce((sum, [, y]) => sum + y, 0) / count,
  ];
  const [dx, dy] = mean(design);
  const [fx, fy] = mean(found);
  let [along, across, spread] = [0, 0, 0];
  for (let at = 0; at < count; at += 1) {
    const [px, py] = design[at] as Point;
    const [qx, qy] = found[at] as Point;
    const [ax, ay, bx, by] = [px - dx, py - dy, qx - fx, qy - fy];
    along += ax * bx + ay * by;
    across += ax * by - ay * bx;
    spread += ax * ax + ay * ay;
  }
  const angle = Math.atan2(across, along);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const e = fx - (cos * dx - sin * dy);
  const f = fy - (sin * dx + cos * dy);
  const residuals = design
    .slice(0, count)
    .map(([x, y], at) =>
      distance(
        [cos * x - sin * y + e, sin * x + cos * y + f],
        found[at] as Point,
      ),
    );
  return {
    matrix: [cos, sin, -sin, cos, e, f],
    angle: (angle * 180) / Math.PI,
    scale: spread > 0 ? Math.hypot(along, across) / spread : 1,
    residuals,
    max: Math.max(0, ...residuals),
  };
}

/** The three marks of a design among the places found, in its order, that fit it best, and how well; null for none. */
function threeOf(
  found: readonly FoundMark[],
  design: readonly Point[],
  loose: number,
): { marks: FoundMark[]; max: number } | null {
  const [d0, d1, d2] = design as [Point, Point, Point];
  const sides = [distance(d0, d1), distance(d1, d2), distance(d2, d0)] as const;
  const turn = Math.sign(turning(d0, d1, d2));
  let best: { marks: FoundMark[]; max: number } | null = null;
  for (const a of found) {
    for (const b of found) {
      if (b === a || Math.abs(distance(a.at, b.at) - sides[0]) > loose) {
        continue;
      }
      for (const c of found) {
        if (
          c === a ||
          c === b ||
          Math.abs(distance(b.at, c.at) - sides[1]) > loose ||
          Math.abs(distance(c.at, a.at) - sides[2]) > loose ||
          Math.sign(turning(a.at, b.at, c.at)) !== turn
        ) {
          continue;
        }
        const { max } = fitMarks(design, [a.at, b.at, c.at]);
        if (max <= loose && (!best || max < best.max)) {
          best = { marks: [a, b, c], max };
        }
      }
    }
  }
  return best;
}

/**
 * The three marks where two of the places found lie as two marks of the design do and
 * the third shows, perhaps partly covered, where those two put it, the clearest pair
 * first; the two alone, the clearest pair, where it doesn't; null where no two lie so.
 */
function twoAndOne(
  found: readonly FoundMark[],
  design: readonly Point[],
  loose: number,
  fine: Grid,
  coarse: Grid,
): (FoundMark | null)[] | null {
  let pair: {
    marks: (FoundMark | null)[];
    contrast: number;
    turn: number;
  } | null = null;
  for (const a of found) {
    for (const b of found) {
      for (const [i, j] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ] as const) {
        const [di, dj] = [design[i] as Point, design[j] as Point];
        if (
          b === a ||
          Math.abs(distance(a.at, b.at) - distance(di, dj)) > loose
        ) {
          continue;
        }
        const k = 3 - i - j;
        const marks: (FoundMark | null)[] = [null, null, null];
        marks[i] = a;
        marks[j] = b;
        // The turn that lays the two marks of the design onto the two.
        const angle =
          Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]) -
          Math.atan2(dj[1] - di[1], dj[0] - di[0]);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        // Of two marks alone, the clearest pair, and of its two ways round the one
        // that turns the print least, as it mostly lies about as it was drawn.
        const contrast = a.contrast + b.contrast;
        const turn = Math.abs(Math.atan2(sin, cos));
        if (
          !pair ||
          contrast > pair.contrast ||
          (contrast === pair.contrast && turn < pair.turn)
        ) {
          pair = { marks, contrast, turn };
        }
        const [x, y] = [
          (design[k] as Point)[0] - di[0],
          (design[k] as Point)[1] - di[1],
        ];
        const expected: Point = [
          a.at[0] + cos * x - sin * y,
          a.at[1] + sin * x + cos * y,
        ];
        const peak = peakNear(
          coarse,
          toPixel(coarse, expected),
          loose * coarse.scale,
          0.6 * MIN_CONTRAST,
        );
        const third = peak && located(fine, coarse, peak);
        if (third) {
          const all = [...marks];
          all[k] = third;
          if (
            fitMarks(
              design,
              all.map((mark) => (mark as FoundMark).at),
            ).max <= loose
          ) {
            return all;
          }
        }
      }
    }
  }
  return pair?.marks ?? null;
}

/**
 * The three marks of a design on a straight photo, such as the X1's overview photo of
 * its whole bed at 4 px/mm, at a scale in px/mm, its corner at a point in mm: each
 * place that looks like a whole mark, the clearest ones, its centre given by its
 * edges; then the three whose distances and turning order are those of the three
 * marks of the design, in mm of any frame, each within a tolerance in mm and 1.5 % of
 * the triangle's size of where the others put it. Where no three do, two that do with
 * the third partly covered where they put it, else the two alone.
 */
export function findMarks(
  photo: Rgba,
  scale: number,
  corner: Point,
  design: readonly Point[],
  tolerance: number = FAR_TOLERANCE,
): MarksOnPhoto {
  const fine = greyOf(photo, scale, corner);
  const coarse = shrunk(fine, SEARCH_SCALE);
  const found = candidatesOf(coarse)
    .map((peak) => located(fine, coarse, peak))
    .filter((mark): mark is FoundMark => mark !== null);
  const [d0, d1, d2] = design as [Point, Point, Point];
  const size = Math.max(distance(d0, d1), distance(d1, d2), distance(d2, d0));
  const loose = tolerance + SCALE_SLACK * size;
  const marks = threeOf(found, design, loose)?.marks ??
    twoAndOne(found, design, loose, fine, coarse) ?? [null, null, null];
  return { marks, candidates: found.length };
}

/**
 * The centre of the mark near a point in mm on a straight close photo, at a scale in
 * px/mm, its corner at a point in mm, looked for within a reach in mm of it: where its
 * contrast peaks, then precisely by the edges of its white ring, of which a clamp may
 * cover half; how clearly it shows, and how uncertain its centre is, in mm. Null where
 * no mark shows there clearly.
 */
export function markCentre(
  photo: Rgba,
  scale: number,
  corner: Point,
  guess: Point,
  reach = 6,
): {
  readonly at: Point;
  readonly contrast: number;
  readonly spread: number;
} | null {
  const fine = greyOf(photo, scale, corner);
  const coarse = shrunk(fine, CLOSE_SEARCH_SCALE);
  const peak = peakNear(
    coarse,
    toPixel(coarse, guess),
    reach * coarse.scale,
    MIN_CONTRAST,
  );
  if (!peak) {
    return null;
  }
  const fitted = ringsCentre(
    fine,
    toPixel(fine, toMm(coarse, [peak.x, peak.y])),
  );
  return (
    fitted && {
      at: toMm(fine, fitted.at),
      contrast: fitted.contrast,
      spread: fitted.spread / scale,
    }
  );
}
