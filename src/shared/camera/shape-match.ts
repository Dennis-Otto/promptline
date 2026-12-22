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

/** Points turned over first where flipped, turned by degrees, then moved. */
function placed(
  points: readonly Point[],
  turn: number,
  flip: boolean,
  dx: number,
  dy: number,
): Point[] {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const side = flip ? -1 : 1;
  return points.map(
    ([x, y]): Point => [
      cos * side * x - sin * y + dx,
      sin * side * x + cos * y + dy,
    ],
  );
}

/** The nearest point of a closed loop to a point, and how far it is. */
function nearest(
  [px, py]: Point,
  loop: readonly Point[],
): { readonly point: Point; readonly distance: number } {
  let best: Point = loop[0] as Point;
  let least = Number.POSITIVE_INFINITY;
  const count = loop.length;
  for (let at = 0; at < count; at += 1) {
    const from = loop[at] as Point;
    const to = loop[(at + 1) % count] as Point;
    const x0 = from[0];
    const y0 = from[1];
    const dx = to[0] - x0;
    const dy = to[1] - y0;
    const length = dx * dx + dy * dy;
    const t =
      length > 0
        ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / length))
        : 0;
    const x = x0 + t * dx;
    const y = y0 + t * dy;
    const distance = Math.hypot(x - px, y - py);
    if (distance < least) {
      least = distance;
      best = [x, y];
    }
  }
  return { point: best, distance: least };
}

/**
 * The mean distance of points to the nearest of loops, each at most CAP; of the
 * nearest share of them only, where `keep` is less than 1.
 */
function meanTo(points: readonly Point[], loops: Loops, keep = 1): number {
  const distances = points.map((point) => {
    let least = CAP;
    for (const loop of loops) {
      least = Math.min(least, nearest(point, loop).distance);
    }
    return least;
  });
  const kept =
    keep < 1
      ? distances
          .sort((one, two) => one - two)
          .slice(0, Math.ceil(keep * distances.length))
      : distances;
  return kept.reduce((sum, each) => sum + each, 0) / kept.length;
}

/** A way that a reference lies about the middle of a shape found: turned over, turned, moved. */
interface Pose {
  readonly turn: number;
  readonly flip: boolean;
  readonly dx: number;
  readonly dy: number;
}

/**
 * How far apart a reference lies from the outline found in a pose: the mean of the
 * distances both ways; with `shared`, where the outline found holds other parts too,
 * those of the nearest share of the reference's points to it only.
 */
function costOf(
  reference: readonly Point[],
  found: readonly Point[],
  pose: Pose,
  shared: boolean,
): number {
  const laid = placed(reference, pose.turn, pose.flip, pose.dx, pose.dy);
  return shared
    ? meanTo(laid, [found], SHARED)
    : (meanTo(laid, [found]) + meanTo(found, [laid])) / 2;
}

/**
 * The pose fitted closely from a start: the turn in ever smaller steps, then the place
 * twice, by the mean of where the nearest points of the outline found lie, then the
 * turn once more.
 */
function fitted(
  reference: readonly Point[],
  found: readonly Point[],
  start: Pose,
  shared: boolean,
  turning = true,
): Pose {
  let pose = start;
  let cost = costOf(reference, found, pose, shared);
  const turnBy = (steps: readonly number[]) => {
    for (const step of turning ? steps : []) {
      for (const turn of [pose.turn - step, pose.turn + step]) {
        const tried = { ...pose, turn };
        const tryCost = costOf(reference, found, tried, shared);
        if (tryCost < cost) {
          pose = tried;
          cost = tryCost;
        }
      }
    }
  };
  turnBy([2, 1, 0.5, 0.25]);
  for (let round = 0; round < 2; round += 1) {
    const laid = placed(reference, pose.turn, pose.flip, pose.dx, pose.dy);
    let [sx, sy, count] = [0, 0, 0];
    for (const point of laid) {
      const { point: near, distance } = nearest(point, found);
      // Where the outline found holds other parts too, only the points on it pull.
      if (!shared || distance <= CAP / 2) {
        sx += near[0] - point[0];
        sy += near[1] - point[1];
        count += 1;
      }
    }
    const moved = {
      ...pose,
      dx: pose.dx + sx / Math.max(1, count),
      dy: pose.dy + sy / Math.max(1, count),
    };
    const movedCost = costOf(reference, found, moved, shared);
    if (movedCost < cost) {
      pose = moved;
      cost = movedCost;
    }
  }
  turnBy([0.25, 0.125]);
  return pose;
}

/** Loops moved so that a point lies at 0, 0. */
function about(loops: Loops, [mx, my]: Point): Point[][] {
  return loops.map((loop) => loop.map(([x, y]): Point => [x - mx, y - my]));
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
  const [outline, ...holes] = reference;
  const shape = within ? within.loops : found;
  const [foundOutline] = shape;
  if (!(outline && foundOutline && outline.length >= 3)) {
    return null;
  }
  if (!(within || sameArea(outline, foundOutline))) {
    return null;
  }
  const from = middleOf(outline);
  const to = middleOf(foundOutline);
  const [centred, ...centredHoles] = about([outline, ...holes], from) as [
    Point[],
    ...Point[][],
  ];
  const target = about(shape, to);
  const targetOutline = target[0] as Point[];
  const shared = within !== undefined;
  const starts: Pose[] = within
    ? [
        {
          turn: within.start.turn,
          flip: within.start.flipped,
          // Where the start lays the reference's middle, from the middle of the outline.
          dx:
            within.start.matrix[0] * from[0] +
            within.start.matrix[2] * from[1] +
            within.start.matrix[4] -
            to[0],
          dy:
            within.start.matrix[1] * from[0] +
            within.start.matrix[3] * from[1] +
            within.start.matrix[5] -
            to[1],
        },
      ]
    : (options.flip ? [false, true] : [false]).flatMap((flip) =>
        guesses(
          profileOf(sampled(placed(centred, 0, flip, 0, 0), BINS * 3)),
          profileOf(sampled(targetOutline, BINS * 3)),
        ).map((turn) => ({ turn, flip, dx: 0, dy: 0 })),
      );
  const coarse = sampled(centred, SAMPLES);
  const targetCoarse = sampled(targetOutline, SAMPLES);
  const fine = sampled(centred, FINAL_SAMPLES);
  const targetFine = sampled(targetOutline, FINAL_SAMPLES);
  // Not turned at all, as a part that fits every way should lie.
  const still = shared
    ? []
    : [{ turn: 0, flip: false, dx: 0, dy: 0, still: true }];
  const scored = [...starts, ...still].map((start) => {
    const pose = fitted(
      coarse,
      targetCoarse,
      start,
      shared,
      !("still" in start),
    );
    // The holes of the reference, where the shape found has holes too: on them.
    const holed =
      centredHoles.length > 0 && target.length > 1
        ? meanTo(
            centredHoles.flatMap((hole) =>
              placed(
                sampled(hole, HOLE_SAMPLES),
                pose.turn,
                pose.flip,
                pose.dx,
                pose.dy,
              ),
            ),
            target,
          )
        : 0;
    return {
      pose,
      error: costOf(fine, targetFine, pose, shared),
      holed,
      slack: "still" in start ? STILL : undefined,
    };
  });
  const least = Math.min(...scored.map((each) => each.error));
  const good = scored.filter(
    (each) => each.error <= least + (each.slack ?? Math.max(SAME, least * 0.3)),
  );
  // The holes only confirm a fit: a square with a hole in its middle fits as well a
  // quarter round, its hole a few thousandths of a mm nearer or farther by chance.
  const holed = Math.min(...good.map((each) => each.holed));
  const best = good
    .filter((each) => each.holed <= holed + Math.max(SAME, holed * 0.3))
    .sort(
      (one, two) =>
        Number(one.pose.flip) - Number(two.pose.flip) ||
        Math.abs(wrapped(one.pose.turn)) - Math.abs(wrapped(two.pose.turn)),
    )[0] as (typeof scored)[number];
  if (best.error > (options.tolerance ?? tolerance(areaOf(outline)))) {
    return null;
  }
  return {
    matrix: matrixOf(best.pose, from, to),
    turn: Math.round(wrapped(best.pose.turn) * 100) / 100,
    flipped: best.pose.flip,
    error: Math.round(best.error * 1000) / 1000,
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

/** The ways to choose `many` of `count` places, each in order. */
export function combinations(count: number, many: number): number[][] {
  if (many === 0) {
    return [[]];
  }
  return Array.from({ length: Math.max(0, count - many + 1) }, (_, first) =>
    combinations(count - first - 1, many - 1).map((rest) => [
      first,
      ...rest.map((index) => index + first + 1),
    ]),
  ).flat();
}

/**
 * How many of the parts left, two to four, a shape found holds together by its area,
 * within an eighth; null where no such parts do.
 */
function heldBy(shape: Loops, areas: readonly number[]): number | null {
  const area = areaOf(shape[0] as Point[]);
  return (
    [2, 3, 4].find((many) =>
      combinations(areas.length, many).some(
        (chosen) =>
          Math.abs(
            chosen.reduce((sum, index) => sum + (areas[index] as number), 0) -
              area,
          ) <=
          0.12 * area,
      ),
    ) ?? null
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
