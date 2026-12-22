/**
 * Shapes found again by their outlines: a blank or a part that the X1 cut, laid loose
 * on the O1's board, whose scan finds its outline, is told by its shape, wherever it
 * lies and however it lies turned or turned over, so that a print goes exactly onto
 * it without marks. Each outline is sampled evenly along its length about the middle
 * of its area; the distance from that middle in each direction gives the turns worth
 * trying, and each is then fitted closely: the turn in smaller steps, then the place,
 * until the outlines lie as near each other as they go. Of the fits that come out as
 * good, the one that its holes confirm, not turned over, and turned the least wins, as
 * a square or a disc fits many ways and the user lays a part the way it was cut. Parts
 * that touch each other come as one outline from the scan; they are parted where they
 * are narrowest, as a dam parts two basins, and each part then fits the outline it
 * shares. Plain functions on points in mm, so that the window, the chat and the tests
 * fit the same.
 */
import { zoneCells } from "../document/bed.ts";
import type { Matrix } from "../document/model.ts";
import { loopsOf, simplified } from "../document/trace.ts";
import { insideDistance, piecesOf } from "./material.ts";

export type Point = readonly [number, number];

/** The loops of a shape in mm: its outline first, then its holes. */
export type Loops = readonly (readonly Point[])[];

/** How a reference lies on a shape found. */
export interface ShapeMatch {
  /** The matrix that lays the reference onto the shape found: turned, turned over where flipped, and moved. */
  readonly matrix: Matrix;
  /** The turn in degrees, clockwise on the screen, from -180 to 180. */
  readonly turn: number;
  /** Whether the shape found lies turned over, as the mirror of the reference. */
  readonly flipped: boolean;
  /** How far the outlines lie apart, in mm: the mean of the distances both ways. */
  readonly error: number;
}

/** What a match may do. */
export interface MatchOptions {
  /** Whether the shape found may lie turned over; false unless given. */
  readonly flip?: boolean | undefined;
  /** How far apart in mm the outlines lie at most; tolerance() of the reference unless given. */
  readonly tolerance?: number | undefined;
}

/** The directions that the distance from the middle is taken in, 3° apart. */
const BINS = 120;
/** The points that each outline is sampled at to fit, and to say the last error. */
const SAMPLES = 64;
const FINAL_SAMPLES = 128;
/** The points of each hole that confirm a fit. */
const HOLE_SAMPLES = 24;
/** How far in mm a point counts at most, so that one far off doesn't outweigh the rest. */
const CAP = 5;
/**
 * The share of a part's outline, its nearest points, that must lie on an outline that
 * holds other parts too: the rest lies where it touches them.
 */
const SHARED = 0.6;
/** How much worse than the best a turn may be in its first guess and still be tried. */
const GUESS_SLACK = 4;
/** The most turns tried of each side. */
const GUESSES = 6;
/** How much worse in mm than the best a fit may be and still count as good as it. */
const SAME = 0.15;
/**
 * How much worse in mm than the best the fit without a turn may be and still win, as
 * that of a disc, which fits a little better turned by a hair only by its pixels.
 */
const STILL = 0.03;

/** The area of a loop in mm², whichever way it runs. */
export function areaOf(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return Math.abs(twice) / 2;
}

/** The length of a closed loop in mm. */
export function lengthOf(loop: readonly Point[]): number {
  let length = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    length += Math.hypot(nx - x, ny - y);
  });
  return length;
}

/** The middle of the area of a loop; its first point where it has no area. */
export function middleOf(loop: readonly Point[]): Point {
  let twice = 0;
  let [cx, cy] = [0, 0];
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    const cross = x * ny - nx * y;
    twice += cross;
    cx += (x + nx) * cross;
    cy += (y + ny) * cross;
  });
  return Math.abs(twice) < 1e-12
    ? (loop[0] as Point)
    : [cx / (3 * twice), cy / (3 * twice)];
}

/** A closed loop sampled at points evenly along its length, from its first point. */
export function sampled(loop: readonly Point[], count: number): Point[] {
  const step = lengthOf(loop) / count;
  const points: Point[] = [];
  let at = 0;
  let walked = 0;
  for (let index = 0; index < count; index += 1) {
    const wanted = index * step;
    let side = 0;
    for (;;) {
      const [x0, y0] = loop[at % loop.length] as Point;
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      side = Math.hypot(x1 - x0, y1 - y0);
      if (walked + side >= wanted || at >= 2 * loop.length) {
        const share = side > 0 ? Math.min(1, (wanted - walked) / side) : 0;
        points.push([x0 + (x1 - x0) * share, y0 + (y1 - y0) * share]);
        break;
      }
      walked += side;
      at += 1;
    }
  }
  return points;
}

/** How far apart two outlines may lie at most for a reference of an area: 1 mm, or 2.5 % of its size. */
export function tolerance(area: number): number {
  return Math.max(1, 0.025 * Math.sqrt(area));
}

/** Whether the area of a shape found may be that of the reference, its outline a little off all round. */
function sameArea(reference: readonly Point[], found: readonly Point[]) {
  const want = areaOf(reference);
  return (
    Math.abs(areaOf(found) - want) <= 0.12 * want + 0.6 * lengthOf(reference)
  );
}

/**
 * The distance from the middle in each direction, its largest where several points
 * lie that way, of points about the middle; a direction that none lies in takes it
 * between its neighbours.
 */
function profileOf(points: readonly Point[]): Float64Array {
  const profile = new Float64Array(BINS).fill(-1);
  for (const [x, y] of points) {
    const angle = Math.atan2(y, x) + Math.PI;
    const bin = Math.min(BINS - 1, Math.floor((angle / (2 * Math.PI)) * BINS));
    profile[bin] = Math.max(profile[bin] as number, Math.hypot(x, y));
  }
  for (let bin = 0; bin < BINS; bin += 1) {
    if ((profile[bin] as number) >= 0) {
      continue;
    }
    let before = 1;
    while ((profile[(bin - before + BINS) % BINS] as number) < 0) {
      before += 1;
    }
    let after = 1;
    while ((profile[(bin + after) % BINS] as number) < 0) {
      after += 1;
    }
    const low = profile[(bin - before + BINS) % BINS] as number;
    const high = profile[(bin + after) % BINS] as number;
    profile[bin] = low + ((high - low) * before) / (before + after);
  }
  return profile;
}

/**
 * The turns in degrees worth trying to lay one profile onto another, the best first:
 * no turn, which a disc fits at as well as at any other, then those where the
 * distances in each direction differ least, each better than its neighbours.
 */
function guesses(reference: Float64Array, found: Float64Array): number[] {
  const cost = new Float64Array(BINS);
  for (let shift = 0; shift < BINS; shift += 1) {
    let sum = 0;
    for (let bin = 0; bin < BINS; bin += 1) {
      const difference =
        (found[(bin + shift) % BINS] as number) - (reference[bin] as number);
      sum += difference * difference;
    }
    cost[shift] = sum / BINS;
  }
  const best = Math.min(...cost);
  const turns = Array.from({ length: BINS }, (_, shift) => shift)
    .filter((shift) => {
      const here = cost[shift] as number;
      return (
        shift > 0 &&
        here <= (cost[shift - 1] as number) &&
        here < (cost[(shift + 1) % BINS] as number) &&
        here <= best * GUESS_SLACK + 0.25
      );
    })
    .sort((one, two) => (cost[one] as number) - (cost[two] as number))
    .slice(0, GUESSES)
    .map((shift) => (shift * 360) / BINS);
  return [0, ...turns];
}

/** A turn in degrees from -180 to 180. */
function wrapped(turn: number): number {
  const turned = (((turn % 360) + 540) % 360) - 180;
  return turned === -180 ? 180 : turned;
}

/** Points as numbers side by side, x and y in turn, which a fit reads again and again. */
type Flat = Float64Array;

function flat(points: readonly Point[]): Flat {
  return Float64Array.from(points.flat());
}

/**
 * How far a point lies from the nearest of closed loops, and the way there, across and
 * down, into `way`.
 */
function nearest(
  px: number,
  py: number,
  loops: readonly Flat[],
  way: Flat,
): number {
  let least = Number.POSITIVE_INFINITY;
  for (const loop of loops) {
    let x0 = loop[loop.length - 2] as number;
    let y0 = loop[loop.length - 1] as number;
    for (let at = 0; at < loop.length; at += 2) {
      const x1 = loop[at] as number;
      const y1 = loop[at + 1] as number;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const length = dx * dx + dy * dy;
      const along = (px - x0) * dx + (py - y0) * dy;
      const t = along <= 0 ? 0 : along >= length ? 1 : along / length;
      const x = x0 + t * dx - px;
      const y = y0 + t * dy - py;
      const square = x * x + y * y;
      if (square < least) {
        least = square;
        way[0] = x;
        way[1] = y;
      }
      x0 = x1;
      y0 = y1;
    }
  }
  return Math.hypot(way[0] as number, way[1] as number);
}

/**
 * The mean distance of points to the nearest of loops, each at most CAP; Infinity as
 * soon as it is sure to be beyond `most`, without a look at the points left.
 */
function meanTo(
  points: Flat,
  loops: readonly Flat[],
  most = Number.POSITIVE_INFINITY,
): number {
  const count = points.length / 2;
  // A hair more, so that no rounding of the sum makes one beyond it that isn't.
  const limit = most * count * (1 + 1e-9);
  const way = new Float64Array(2);
  let sum = 0;
  for (let at = 0; at < points.length; at += 2) {
    sum += Math.min(
      CAP,
      nearest(points[at] as number, points[at + 1] as number, loops, way),
    );
    if (sum > limit) {
      return Number.POSITIVE_INFINITY;
    }
  }
  return sum / count;
}

/** The mean distance to a loop of the SHARED points of all that lie nearest to it, each at most CAP. */
function shareTo(points: Flat, loop: Flat): number {
  const way = new Float64Array(2);
  const distances = Float64Array.from({ length: points.length / 2 }, (_, at) =>
    Math.min(
      CAP,
      nearest(
        points[at * 2] as number,
        points[at * 2 + 1] as number,
        [loop],
        way,
      ),
    ),
  ).sort();
  const kept = distances.subarray(0, Math.ceil(SHARED * distances.length));
  return kept.reduce((sum, each) => sum + each, 0) / kept.length;
}

/** A way that a reference lies about the middle of a shape found: turned over, turned, moved. */
interface Pose {
  readonly turn: number;
  readonly flip: boolean;
  readonly dx: number;
  readonly dy: number;
}

/** Points turned over first where flipped, turned by degrees, then moved, as a pose says. */
function placed(points: Flat, { turn, flip, dx, dy }: Pose): Flat {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const side = flip ? -1 : 1;
  const out = new Float64Array(points.length);
  for (let at = 0; at < points.length; at += 2) {
    const x = points[at] as number;
    const y = points[at + 1] as number;
    out[at] = cos * side * x - sin * y + dx;
    out[at + 1] = sin * side * x + cos * y + dy;
  }
  return out;
}

/**
 * How far apart a reference lies from the outline found in a pose: the mean of the
 * distances both ways, or Infinity as soon as it is sure to be beyond `most`, as most
 * turns tried are; with `shared`, where the outline found holds other parts too, those
 * of the nearest share of the reference's points to it only.
 */
function costOf(
  reference: Flat,
  found: Flat,
  pose: Pose,
  shared: boolean,
  most = Number.POSITIVE_INFINITY,
): number {
  const laid = placed(reference, pose);
  if (shared) {
    return shareTo(laid, found);
  }
  const there = meanTo(laid, [found], 2 * most);
  return there === Number.POSITIVE_INFINITY
    ? there
    : (there + meanTo(found, [laid], 2 * most - there)) / 2;
}

/**
 * The pose fitted closely from a start: the turn in ever smaller steps, then the place
 * twice, by the mean of where the nearest points of the outline found lie, then the
 * turn once more.
 */
function fitted(
  reference: Flat,
  found: Flat,
  start: Pose,
  shared: boolean,
  turning = true,
): Pose {
  let pose = start;
  let cost = costOf(reference, found, pose, shared);
  const take = (tried: Pose) => {
    const tryCost = costOf(reference, found, tried, shared, cost);
    if (tryCost < cost) {
      pose = tried;
      cost = tryCost;
    }
  };
  const turnBy = (steps: readonly number[]) => {
    for (const step of turning ? steps : []) {
      for (const turn of [pose.turn - step, pose.turn + step]) {
        take({ ...pose, turn });
      }
    }
  };
  turnBy([2, 1, 0.5, 0.25]);
  const way = new Float64Array(2);
  for (let round = 0; round < 2; round += 1) {
    const laid = placed(reference, pose);
    let [sx, sy, count] = [0, 0, 0];
    for (let at = 0; at < laid.length; at += 2) {
      const distance = nearest(
        laid[at] as number,
        laid[at + 1] as number,
        [found],
        way,
      );
      // Where the outline found holds other parts too, only the points on it pull.
      if (!shared || distance <= CAP / 2) {
        sx += way[0] as number;
        sy += way[1] as number;
        count += 1;
      }
    }
    take({
      ...pose,
      dx: pose.dx + sx / Math.max(1, count),
      dy: pose.dy + sy / Math.max(1, count),
    });
  }
  turnBy([0.25, 0.125]);
  return pose;
}

/**
 * A shape as a fit takes it, worked out once for all that it is tried on: the middle of
 * its outline, and about that its loops, its outline sampled to fit and to say the last
 * error, its holes sampled, and the distances from it in each direction as it lies and
 * turned over; what tells copies of it, wherever they lie; and how each part tried on it
 * fitted best, by what tells that, as the parts of a design are often copies of one.
 */
interface Traced {
  readonly middle: Point;
  readonly loops: readonly Flat[];
  readonly coarse: Flat;
  readonly fine: Flat;
  readonly holes: Flat;
  readonly profiles: readonly [Float64Array, Float64Array];
  readonly key: string;
  readonly fits: Map<string, Fit>;
}

/** The pose in which a part fits a shape best, and how far apart their outlines lie then. */
interface Fit {
  readonly pose: Pose;
  readonly error: number;
}

const traces = new WeakMap<Loops, Traced>();

function tracedOf(loops: Loops): Traced {
  const known = traces.get(loops);
  if (known) {
    return known;
  }
  const [mx, my] = middleOf(loops[0] as readonly Point[]);
  const [outline, ...holes] = loops.map((loop) =>
    loop.map(([x, y]): Point => [x - mx, y - my]),
  ) as [Point[], ...Point[][]];
  const over = outline.map(([x, y]): Point => [0 - x, y]);
  const traced: Traced = {
    middle: [mx, my],
    loops: [outline, ...holes].map(flat),
    coarse: flat(sampled(outline, SAMPLES)),
    fine: flat(sampled(outline, FINAL_SAMPLES)),
    holes: flat(holes.flatMap((hole) => sampled(hole, HOLE_SAMPLES))),
    profiles: [
      profileOf(sampled(outline, BINS * 3)),
      profileOf(sampled(over, BINS * 3)),
    ],
    // To a tenth of a thousandth of a mm, below which copies differ by their sums.
    key: JSON.stringify(
      [outline, ...holes].map((loop) =>
        loop.flat().map((value) => Math.round(value * 10_000)),
      ),
    ),
    fits: new Map(),
  };
  traces.set(loops, traced);
  return traced;
}

/** The matrix of a pose about the middles of the reference and of the shape found. */
function matrixOf(pose: Pose, from: Point, to: Point): Matrix {
  const angle = (pose.turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const side = pose.flip ? -1 : 1;
  const [a, b, c, d] = [cos * side, sin * side, -sin, cos];
  return [
    a,
    b,
    c,
    d,
    to[0] + pose.dx - (a * from[0] + c * from[1]),
    to[1] + pose.dy - (b * from[0] + d * from[1]),
  ];
}

/** A fit to start from, within an outline that holds other parts too. */
export interface Within {
  /** The loops of the outline that holds the parts, its outline first. */
  readonly loops: Loops;
  /** A match of the reference onto its own piece of that outline, which the fit starts from. */
  readonly start: ShapeMatch;
}

/**
 * The best fit of a part on a shape from some starts, `still` the one that isn't turned
 * at all, as a part that fits every way should lie: of those that come out about as good
 * as the best, the one that the holes confirm, not turned over, and turned the least.
 */
function bestFit(
  part: Traced,
  target: Traced,
  starts: readonly (Pose & { readonly still?: boolean })[],
  shared: boolean,
): Fit {
  let least = Number.POSITIVE_INFINITY;
  const scored = starts.map((start) => {
    const { still } = start;
    const pose = fitted(part.coarse, target.coarse, start, shared, !still);
    // A fit beyond what the best so far lets count as good is none of them.
    const error = costOf(
      part.fine,
      target.fine,
      pose,
      shared,
      least + Math.max(SAME, least * 0.3),
    );
    least = Math.min(least, error);
    // The holes of the reference, where the shape found has holes too: on them.
    const holed =
      part.loops.length > 1 && target.loops.length > 1
        ? meanTo(placed(part.holes, pose), target.loops)
        : 0;
    return { pose, error, holed, slack: still ? STILL : undefined };
  });
  const good = scored.filter(
    (each) => each.error <= least + (each.slack ?? Math.max(SAME, least * 0.3)),
  );
  // The holes only confirm a fit: a square with a hole in its middle fits as well a
  // quarter round, its hole a few thousandths of a mm nearer or farther by chance.
  const holed = Math.min(...good.map((each) => each.holed));
  return good
    .filter((each) => each.holed <= holed + Math.max(SAME, holed * 0.3))
    .sort(
      (one, two) =>
        Number(one.pose.flip) - Number(two.pose.flip) ||
        Math.abs(wrapped(one.pose.turn)) - Math.abs(wrapped(two.pose.turn)),
    )[0] as Fit;
}

/** The best fit of a part alone on a shape, from each turn worth trying; once for all copies of the part. */
function fitOn(part: Traced, target: Traced, flip: boolean): Fit {
  const key = `${flip} ${part.key}`;
  let fit = target.fits.get(key);
  if (!fit) {
    const starts = (flip ? [false, true] : [false]).flatMap((over) =>
      guesses(part.profiles[over ? 1 : 0], target.profiles[0]).map((turn) => ({
        turn,
        flip: over,
        dx: 0,
        dy: 0,
      })),
    );
    const still = { turn: 0, flip: false, dx: 0, dy: 0, still: true };
    fit = bestFit(part, target, [...starts, still], false);
    target.fits.set(key, fit);
  }
  return fit;
}

/** The fit of a part on an outline that holds other parts too, from where a match lays it. */
function fitWithin(part: Traced, target: Traced, start: ShapeMatch): Fit {
  const [x, y] = part.middle;
  const [a, b, c, d, e, f] = start.matrix;
  // Where the start lays the middle of the part, from the middle of the outline.
  const pose: Pose = {
    turn: start.turn,
    flip: start.flipped,
    dx: a * x + c * y + e - target.middle[0],
    dy: b * x + d * y + f - target.middle[1],
  };
  return bestFit(part, target, [pose], true);
}

/**
 * How a reference lies on a shape found: turned, turned over where options.flip allows
 * it, and moved, so that their outlines lie as near as they go; null where its area or
 * its outline is another's, as a decoy's is. Of the fits that come out about as good
 * as the best, the one that the holes confirm, then one not turned over, then the one
 * turned the least. With `within`, the outline found holds other parts beside it, as
 * parts that touch come from the scan as one: the reference is fitted where its
 * outline lies on that one, from the pose of its start, and the error is that of the
 * nearest share of its outline.
 */
export function matchShape(
  reference: Loops,
  found: Loops,
  options: MatchOptions = {},
  within?: Within,
): ShapeMatch | null {
  const [outline] = reference;
  const shape = within ? within.loops : found;
  const [foundOutline] = shape;
  if (!(outline && foundOutline && outline.length >= 3)) {
    return null;
  }
  if (!(within || sameArea(outline, foundOutline))) {
    return null;
  }
  const part = tracedOf(reference);
  const target = tracedOf(shape);
  const { pose, error } = within
    ? fitWithin(part, target, within.start)
    : fitOn(part, target, options.flip === true);
  if (error > (options.tolerance ?? tolerance(areaOf(outline)))) {
    return null;
  }
  return {
    matrix: matrixOf(pose, part.middle, target.middle),
    turn: Math.round(wrapped(pose.turn) * 100) / 100,
    flipped: pose.flip,
    error: Math.round(error * 1000) / 1000,
  };
}

/** The pixels per mm that a shape is parted at. */
export const SPLIT_SCALE = 4;

/**
 * A shape of parts that touch each other, parted into `count` shapes where it is
 * narrowest: shrunk until it falls apart into that many pieces of a twentieth of it
 * at least, each then grown back over the pixels that it reaches first, its loops in
 * mm, its outline first; null where it never falls apart so.
 */
export function splitShape(
  loops: Loops,
  count: number,
  scale: number = SPLIT_SCALE,
): Point[][][] | null {
  const xs = loops.flat().map(([x]) => x);
  const ys = loops.flat().map(([, y]) => y);
  const cell = 1 / scale;
  const left = Math.min(...xs) - 2 * cell;
  const top = Math.min(...ys) - 2 * cell;
  const width = Math.ceil((Math.max(...xs) - left) / cell) + 3;
  const height = Math.ceil((Math.max(...ys) - top) / cell) + 3;
  const cells = zoneCells(loops, width, height, cell, left, top);
  const distance = insideDistance({ cells, width, height });
  // One after the other: a shape of a few cm has more cells than a call takes arguments.
  const deepest = distance.reduce((most, each) => Math.max(most, each), 0);
  const least = cells.reduce((sum, on) => sum + on, 0) / 20;
  let seeds: number[][] | null = null;
  // The shape shrinks a pixel at a time.
  for (let by = 1; by < deepest && !seeds; by += 1) {
    const core = new Uint8Array(cells.length);
    distance.forEach((away, at) => {
      core[at] = away > by ? 1 : 0;
    });
    const pieces = piecesOf({ cells: core, width, height })
      .filter((piece) => piece.length >= least)
      .sort((one, two) => two.length - one.length);
    if (pieces.length >= count) {
      seeds = pieces.slice(0, count);
    }
  }
  if (!seeds) {
    return null;
  }
  // Each pixel of the shape goes to the seed that reaches it first along the shape.
  const owner = new Int32Array(cells.length).fill(-1);
  const queue: number[] = [];
  seeds.forEach((seed, index) => {
    for (const at of seed) {
      owner[at] = index;
      queue.push(at);
    }
  });
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head] as number;
    // The shape keeps two empty pixels round it, so no neighbour lies beyond the grid.
    for (const next of [at - 1, at + 1, at - width, at + width]) {
      if (cells[next] && (owner[next] as number) < 0) {
        owner[next] = owner[at] as number;
        queue.push(next);
      }
    }
  }
  return seeds.map((_, index) => {
    const own = new Uint8Array(cells.length);
    owner.forEach((who, at) => {
      own[at] = who === index ? 1 : 0;
    });
    // The trace finds the outline first, as the first pixel in the order of reading
    // lies on it.
    return loopsOf(own, width, height).map((loop) =>
      simplified([...loop, loop[0] as Point], 0.5)
        .slice(0, -1)
        .map(([x, y]): Point => [left + x * cell, top + y * cell]),
    );
  });
}

/** A part of the design laid on a shape found, by their places in their lists. */
export interface Assigned {
  readonly part: number;
  readonly found: number;
  readonly match: ShapeMatch;
  /** Whether the shape found holds other parts too, which touch it. */
  readonly touching: boolean;
}

/** Which part of a design lies on which shape found, and what is left over of each. */
export interface Assignment {
  /** The parts laid, in the order of the shapes found, then of the parts. */
  readonly matched: readonly Assigned[];
  /** The parts that no shape found is, by their places. */
  readonly missing: readonly number[];
  /** The shapes found that are no part, by their places, such as a decoy. */
  readonly strangers: readonly number[];
}

/** How much in mm two errors may differ and count as the same, so that the order decides. */
const TIE = 0.1;

type Pair = Omit<Assigned, "touching">;

/**
 * Pairs of a part and a shape found, one at a time from the best: of those about as
 * good as the best left, the shape found first and the part first, in the orders that
 * the lists have, so that parts of one shape go onto the shapes in the order that a
 * reader goes.
 */
function paired(candidates: readonly Pair[]): Pair[] {
  const taken: Pair[] = [];
  let left = [...candidates];
  while (left.length > 0) {
    const least = Math.min(...left.map((each) => each.match.error));
    const chosen = left
      .filter((each) => each.match.error <= least + TIE)
      .sort(
        (one, two) => one.found - two.found || one.part - two.part,
      )[0] as Pair;
    taken.push(chosen);
    left = left.filter(
      (each) => each.found !== chosen.found && each.part !== chosen.part,
    );
  }
  return taken;
}

/** The sum of `many` areas from a place on. */
const sumOf = (areas: readonly number[], from: number, many: number) =>
  areas.slice(from, from + many).reduce((sum, each) => sum + each, 0);

/**
 * Whether some `many` of areas, the largest first, from a place on, make an area
 * together, up to a slack. It looks no further where even the largest left make too
 * little or the smallest too much, nor twice at areas alike: of a hundred parts, four
 * million ways to choose four would come to be tried else.
 */
export function makeUp(
  areas: readonly number[],
  many: number,
  area: number,
  slack: number,
  from = 0,
): boolean {
  if (many === 0) {
    return Math.abs(area) <= slack;
  }
  if (
    from + many > areas.length ||
    sumOf(areas, from, many) < area - slack ||
    sumOf(areas, areas.length - many, many) > area + slack
  ) {
    return false;
  }
  const largest = areas[from] as number;
  let next = from + 1;
  while (areas[next] === largest) {
    next += 1;
  }
  // With the largest, or without it and all alike.
  return (
    makeUp(areas, many - 1, area - largest, slack, from + 1) ||
    makeUp(areas, many, area, slack, next)
  );
}

/**
 * How many of the parts left, two to four, a shape found holds together by its area,
 * within an eighth; null where no such parts do.
 */
function heldBy(shape: Loops, areas: readonly number[]): number | null {
  const area = areaOf(shape[0] as Point[]);
  // Copies of a part, whose areas differ by their sums alone, count as alike.
  const sorted = areas
    .map((each) => Math.round(each * 1e6) / 1e6)
    .sort((one, two) => two - one);
  return (
    [2, 3, 4].find((many) => makeUp(sorted, many, area, 0.12 * area)) ?? null
  );
}

/**
 * Which part of a design lies on which shape found: each pair whose outlines match,
 * the best first, one shape for each part; then each shape left whose area is that of
 * two to four parts left together, parted where it is narrowest, each piece matched
 * and its part then fitted onto the outline that it shares; the rest left over.
 */
export function assignShapes(
  parts: readonly Loops[],
  found: readonly Loops[],
  options: MatchOptions = {},
): Assignment {
  const candidates = found.flatMap((shape, at) =>
    parts.flatMap((part, index) => {
      const match = matchShape(part, shape, options);
      return match ? [{ part: index, found: at, match }] : [];
    }),
  );
  const matched: Assigned[] = paired(candidates).map((each) => ({
    ...each,
    touching: false,
  }));
  const placed = (index: number) => matched.some((each) => each.part === index);
  for (const [at, shape] of found.entries()) {
    const left = parts.flatMap((_, index) => (placed(index) ? [] : [index]));
    const count = matched.some((each) => each.found === at)
      ? null
      : heldBy(
          shape,
          left.map((index) => areaOf(parts[index]?.[0] as Point[])),
        );
    const pieces = count === null ? null : splitShape(shape, count);
    if (!pieces) {
      continue;
    }
    const inner = paired(
      pieces.flatMap((piece, place) =>
        left.flatMap((index) => {
          const part = parts[index] as Loops;
          // A piece parted off is cut off where it touched: its outline is off there.
          const match = matchShape(part, piece, {
            ...options,
            tolerance:
              3 * (options.tolerance ?? tolerance(areaOf(part[0] as Point[]))),
          });
          return match ? [{ part: index, found: place, match }] : [];
        }),
      ),
    );
    for (const each of inner) {
      const exact = matchShape(parts[each.part] as Loops, shape, options, {
        loops: shape,
        start: each.match,
      });
      if (exact) {
        matched.push({
          part: each.part,
          found: at,
          match: exact,
          touching: true,
        });
      }
    }
  }
  return {
    matched: matched.sort(
      (one, two) => one.found - two.found || one.part - two.part,
    ),
    missing: parts.flatMap((_, index) => (placed(index) ? [] : [index])),
    strangers: found.flatMap((_, at) =>
      matched.some((each) => each.found === at) ? [] : [at],
    ),
  };
}
