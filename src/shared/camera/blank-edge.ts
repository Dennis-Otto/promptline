/**
 * The exact rim of a blank, from its rough outline: across the outline at each fifth
 * of a mm, the scan is read along the normal, at every half pixel, as the material's
 * colour against the board's, three lines a tenth of a mm apart taken together. Where
 * the read changes steeply, an edge lies. The top face of a blank ends where the read
 * makes its steepest change, or, where a step of the same way lies further in with at
 * least 0.4 of its steepness, there: thick material can show its side wall outside its
 * top face, and the top face is printed on. Of the edges along the outline, the one
 * chosen at each place is the steepest that stays near the ones beside it, a path
 * through them that dynamic programming finds whole, as an active contour that is
 * allowed only the edges found. The steepness then gives the place to a fraction of a
 * pixel, by a parabola through its peak. Plain functions, as blank-find.ts.
 */
import type { Rgba } from "./lens.ts";

/** A point in mm from the corner of the scan. */
export type Point = readonly [number, number];

/** How far apart the places along the outline are, in mm. */
export const EDGE_STEP = 0.2;
/**
 * How far across the rough outline the edge is looked for, on either side, in mm: the
 * rough outline lies within a cell of the rim, or beyond it by a shadow's width.
 */
export const EDGE_REACH = 2.5;
/** How far across a shape fitted to the rim it is followed anew, in mm, where the shape leaves some of it. */
export const ANEW_REACH = 1.5;
/** How far across the rim found first it is looked for again, in mm. */
export const FINE_REACH = 0.6;
/** How far across a fitted shape the rim is looked for, the last time, in mm. */
export const NEAR_REACH = 0.8;
/** How smooth the rough outline is made before the rim is looked for across it, in mm. */
const ROUGH_SMOOTH = 0.5;
/** How smooth the rim found first is made before it is looked for again, in mm. */
const FINE_SMOOTH = 0.3;
/** How far a point of the rim may lie across from the middle of those beside it, in mm. */
const STRAY = 0.3;
/** How many points on either side that middle takes. */
const STRAY_REACH = 7;
/** How steep an edge is at least to count, as a share of how steep the rim is along most of it. */
const RIM_SHARE = 0.25;
/** How far apart the three lines of each read are, in mm. */
const LINES = 0.1;
/** How much less steep than the rim's edge a step further in may be, to be the top face's edge. */
const INNER_SHARE = 0.4;
/** How wide a side wall shows at most, in mm: a step further in than this is the material's own. */
const WALL = 0.6;
/** How steep an edge is at least to be the rim, as a share of how steep the rim is for the most part. */
const OUTER_SHARE = 0.35;
/** How many spreads of the read's noise an edge is steep at least. */
const EDGE_NOISE = 5;
/** What a place's edge costs for each half pixel that it lies away from the one before, squared. */
const BEND = 0.02;
/** How many half pixels the edge may move from one place to the next. */
const JUMP = 3;

/** The stripes of a scan, which are taken from what it reads. */
export interface Stripes {
  readonly rows: Float32Array;
  readonly columns: Float32Array;
}

/** A closed loop resampled every `step` mm along it, as far apart as it allows. */
export function resampled(loop: readonly Point[], step: number): Point[] {
  const count = loop.length;
  const lengths = [0];
  for (let at = 0; at < count; at += 1) {
    const [x0, y0] = loop[at] as Point;
    const [x1, y1] = loop[(at + 1) % count] as Point;
    lengths.push((lengths[at] as number) + Math.hypot(x1 - x0, y1 - y0));
  }
  const total = lengths[count] as number;
  const many = Math.max(3, Math.round(total / step));
  const points: Point[] = [];
  let side = 0;
  for (let index = 0; index < many; index += 1) {
    const along = (index * total) / many;
    while ((lengths[side + 1] as number) < along) {
      side += 1;
    }
    const [x0, y0] = loop[side] as Point;
    const [x1, y1] = loop[(side + 1) % count] as Point;
    const span = (lengths[side + 1] as number) - (lengths[side] as number);
    const share = span === 0 ? 0 : (along - (lengths[side] as number)) / span;
    points.push([x0 + (x1 - x0) * share, y0 + (y1 - y0) * share]);
  }
  return points;
}

/** A closed loop smoothed by a Gaussian of a spread in points along it. */
export function smoothed(loop: readonly Point[], spread: number): Point[] {
  const count = loop.length;
  const reach = Math.ceil(3 * spread);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, at) =>
    Math.exp(-((at - reach) ** 2) / (2 * spread * spread)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return loop.map((_, index) => {
    let [x, y] = [0, 0];
    weights.forEach((weight, at) => {
      const [px, py] = loop[
        (((index + at - reach) % count) + count) % count
      ] as Point;
      x += weight * px;
      y += weight * py;
    });
    return [x / total, y / total];
  });
}

/**
 * How a blank's rim is read: its colour along a way from the board's, the board's
 * colour, and whether how colourful it is counts as well, as for print of another
 * colour out to the edge of a blank.
 */
export interface Way {
  readonly along: readonly [number, number, number];
  readonly board: readonly [number, number, number];
  readonly colourful: boolean;
}

/** How far a colour lies from grey, after the board's own colour is taken off it. */
export function colourOf(
  board: readonly [number, number, number],
): (red: number, green: number, blue: number) => number {
  const [b0, b1, b2] = board;
  return (red, green, blue) => {
    const [d0, d1, d2] = [red - b0, green - b1, blue - b2];
    const grey = (d0 + d1 + d2) / 3;
    return Math.hypot(d0 - grey, d1 - grey, d2 - grey);
  };
}

/**
 * What the scan reads at a point in mm: its colour along a way, without the stripes,
 * and for a colourful blank how far its colour lies from grey as well, so that print
 * of any colour out to its edge and a shadow, which is grey, tell themselves apart;
 * between the four pixels round it.
 */
export function reader(
  photo: Rgba,
  scale: number,
  way: Way,
  stripes: Stripes,
): (x: number, y: number) => number {
  const { width, height, data } = photo;
  const { rows, columns } = stripes;
  const [u0, u1, u2] = way.along;
  const [b0, b1, b2] = way.board;
  const across = u0 + u1 + u2;
  // Read a million times for a blank: plain numbers, no arrays, and colourOf written out.
  const value = (column: number, row: number): number => {
    const at = (row * width + column) * 4;
    const red = data[at] as number;
    const green = data[at + 1] as number;
    const blue = data[at + 2] as number;
    const plain =
      red * u0 +
      green * u1 +
      blue * u2 -
      ((rows[row] as number) + (columns[column] as number)) * across;
    if (!way.colourful) {
      return plain;
    }
    const d0 = red - b0;
    const d1 = green - b1;
    const d2 = blue - b2;
    const grey = (d0 + d1 + d2) / 3;
    return plain + Math.hypot(d0 - grey, d1 - grey, d2 - grey);
  };
  return (x, y) => {
    const px = Math.min(width - 1, Math.max(0, x * scale - 0.5));
    const py = Math.min(height - 1, Math.max(0, y * scale - 0.5));
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const x1 = Math.min(width - 1, x0 + 1);
    const y1 = Math.min(height - 1, y0 + 1);
    const fx = px - x0;
    const fy = py - y0;
    return (
      (value(x0, y0) * (1 - fx) + value(x1, y0) * fx) * (1 - fy) +
      (value(x0, y1) * (1 - fx) + value(x1, y1) * fx) * fy
    );
  };
}

/** An edge across the outline at one place: where along the normal, how steep, which way. */
interface Candidate {
  readonly at: number;
  readonly steep: number;
  readonly preferred: boolean;
}

/** The middle of some values. */
function middle(values: readonly number[]): number {
  const sorted = Float64Array.from(values).sort();
  return sorted[sorted.length >> 1] as number;
}

/** The places across an outline, the reads at each, and the edges in them. */
interface Reads {
  readonly places: readonly Point[];
  readonly normals: readonly Point[];
  /** The steepness of each read at each half pixel, along the normal outward. */
  readonly steep: readonly Float64Array[];
  readonly candidates: readonly Candidate[][];
  /** How steep the rim is along most of it: the middle of the steepest edge at each place. */
  readonly typical: number;
  /** The half pixel in mm, and the first offset along the normal. */
  readonly step: number;
  readonly from: number;
}

/**
 * The reads across an outline whose material lies on its right, as the screen goes, y
 * down: at each place, the colour along the normal outward, three lines together,
 * smoothed, and its steepness; the edges in it, and which one is the top face's.
 */
export function readsAcross(
  read: (x: number, y: number) => number,
  scale: number,
  outline: readonly Point[],
  reach: number,
): Reads {
  const count = outline.length;
  const step = 0.5 / scale;
  const samples = Math.round((2 * reach) / step) + 1;
  const from = -reach;
  const normals = outline.map((_, index): Point => {
    const [x0, y0] = outline[(index - 1 + count) % count] as Point;
    const [x1, y1] = outline[(index + 1) % count] as Point;
    const length = Math.max(Math.hypot(x1 - x0, y1 - y0), 1e-12);
    // The material on the right of the way: outward is to its left.
    return [(y1 - y0) / length, -(x1 - x0) / length];
  });
  const profiles: Float64Array[] = [];
  const noises: number[] = [];
  outline.forEach(([px, py], index) => {
    const [nx, ny] = normals[index] as Point;
    const profile = new Float64Array(samples);
    for (let at = 0; at < samples; at += 1) {
      const t = from + at * step;
      let sum = 0;
      for (const line of [-LINES, 0, LINES]) {
        sum += read(px + t * nx - line * ny, py + t * ny + line * nx);
      }
      profile[at] = sum / 3;
    }
    // Smoothed by 1 2 1, then its steepness per mm, outward.
    const smooth = new Float64Array(samples);
    for (let at = 0; at < samples; at += 1) {
      smooth[at] =
        ((profile[Math.max(0, at - 1)] as number) +
          2 * (profile[at] as number) +
          (profile[Math.min(samples - 1, at + 1)] as number)) /
        4;
    }
    const steep = new Float64Array(samples);
    for (let at = 1; at < samples - 1; at += 1) {
      steep[at] =
        ((smooth[at + 1] as number) - (smooth[at - 1] as number)) / (2 * step);
    }
    profiles.push(steep);
    // The noise of the steepness, from the outer third of the read, where the board is.
    const outer = Array.from(
      steep.subarray(Math.round((samples * 2) / 3), samples - 1),
    );
    const centre = middle(outer);
    noises.push(
      middle(outer.map((value) => Math.abs(value - centre))) * 1.4826,
    );
  });
  const noise = Math.max(1e-6, middle(noises));
  const strongest = profiles.map((steep) => {
    let most = 0;
    for (let at = 1; at < steep.length - 1; at += 1) {
      most = Math.max(most, Math.abs(steep[at] as number));
    }
    return most;
  });
  // How steep the rim is along most of it: a place where it is much less is a gap in it.
  const typical = Math.max(EDGE_NOISE * noise, middle(strongest));
  const candidates = profiles.map((steep, index) => {
    const least = Math.max(
      EDGE_NOISE * noise,
      0.15 * (strongest[index] as number),
    );
    const found: { at: number; steep: number }[] = [];
    for (let at = 1; at < steep.length - 1; at += 1) {
      const value = steep[at] as number;
      if (
        Math.abs(value) >= least &&
        Math.abs(value) >= Math.abs(steep[at - 1] as number) &&
        Math.abs(value) > Math.abs(steep[at + 1] as number)
      ) {
        found.push({ at, steep: value });
      }
    }
    if (found.length === 0) {
      return [];
    }
    // The outermost edge as steep as the rim is for the most part: what lies further in
    // is the material's own grain, print or streaks. Then, where a step of the same way
    // lies a side wall's width further in, with a share of its steepness, that one: the
    // top face ends there.
    const steepest = found.reduce((best, each) =>
      Math.abs(each.steep) > Math.abs(best.steep) ? each : best,
    );
    const outer =
      [...found]
        .reverse()
        .find((each) => Math.abs(each.steep) >= OUTER_SHARE * typical) ??
      steepest;
    const wall = Math.round(WALL / step);
    const preferred = found.find(
      (each) =>
        each.at >= outer.at - wall &&
        Math.sign(each.steep) === Math.sign(outer.steep) &&
        Math.abs(each.steep) >= INNER_SHARE * Math.abs(outer.steep),
    ) as typeof outer;
    return found.map(
      (each): Candidate => ({
        at: each.at,
        steep: Math.min(1.5, Math.abs(each.steep) / typical),
        preferred: each === preferred,
      }),
    );
  });
  return {
    places: outline,
    normals,
    steep: profiles,
    candidates,
    typical,
    step,
    from,
  };
}

/**
 * The edge chosen at each place along the outline, by its half pixel, or -1 where none:
 * the path through the edges that is steepest and bends least, found whole by dynamic
 * programming, starting at the place with the steepest preferred edge.
 */
export function chosenEdges(
  candidates: readonly (readonly Candidate[])[],
  samples: number,
): Int32Array {
  const count = candidates.length;
  const chosen = new Int32Array(count).fill(-1);
  let start = -1;
  let best = 0;
  candidates.forEach((each, index) => {
    for (const candidate of each) {
      if (candidate.preferred && candidate.steep >= best) {
        [best, start] = [candidate.steep, index];
      }
    }
  });
  if (start < 0) {
    return chosen;
  }
  const scores = candidates.map((each) => {
    const score = new Float64Array(samples);
    for (const candidate of each) {
      score[candidate.at] = candidate.steep + (candidate.preferred ? 0.6 : 0);
    }
    return score;
  });
  let costs = new Float64Array(samples).fill(Number.POSITIVE_INFINITY);
  // The first place keeps its preferred edge.
  const first = (candidates[start] as readonly Candidate[]).find(
    (each) => each.preferred,
  ) as Candidate;
  costs[first.at] = 0;
  const back: Int32Array[] = [];
  for (let step = 1; step < count; step += 1) {
    const score = scores[(start + step) % count] as Float64Array;
    const next = new Float64Array(samples);
    const from = new Int32Array(samples);
    for (let at = 0; at < samples; at += 1) {
      let least = Number.POSITIVE_INFINITY;
      let whence = -1;
      const last = Math.min(samples - 1, at + JUMP);
      for (let before = Math.max(0, at - JUMP); before <= last; before += 1) {
        const cost = (costs[before] as number) + BEND * (at - before) ** 2;
        if (cost < least) {
          least = cost;
          whence = before;
        }
      }
      next[at] = least - (score[at] as number);
      from[at] = whence;
    }
    back.push(from);
    costs = next;
  }
  let at = 0;
  for (let index = 1; index < samples; index += 1) {
    if ((costs[index] as number) < (costs[at] as number)) {
      at = index;
    }
  }
  for (let step = count - 1; step >= 1; step -= 1) {
    chosen[(start + step) % count] = at;
    at = (back[step - 1] as Int32Array)[at] as number;
  }
  chosen[start] = at;
  return chosen;
}

/** A rim found along an outline: its points in order, and the share of the places that showed an edge. */
export interface Rim {
  readonly points: Point[];
  readonly support: number;
}

/** The rim across some places along an outline, within a reach of them. */
function rimAcross(
  read: (x: number, y: number) => number,
  scale: number,
  places: readonly Point[],
  reach: number,
): Rim {
  const reads = readsAcross(read, scale, places, reach);
  const samples = (reads.steep[0] as Float64Array).length;
  const chosen = chosenEdges(reads.candidates, samples);
  const found: { index: number; t: number }[] = [];
  chosen.forEach((at, index) => {
    const steep = reads.steep[index] as Float64Array;
    const isEdge = (reads.candidates[index] as readonly Candidate[]).some(
      (each) => each.at === at && each.steep >= RIM_SHARE,
    );
    if (at < 0 || !isEdge) {
      return;
    }
    // The peak to a fraction of a half pixel, by a parabola through it and its neighbours.
    const [a, b, c] = [
      Math.abs(steep[at - 1] as number),
      Math.abs(steep[at] as number),
      Math.abs(steep[at + 1] as number),
    ];
    const bend = a - 2 * b + c;
    // An edge is a peak, steeper than the one after it: it bends down.
    const shift = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend));
    found.push({ index, t: reads.from + (at + shift) * reads.step });
  });
  // A point that strays from the middle of those beside it, as a stripe or a speck
  // across the rim makes one, is none.
  const kept =
    found.length < 2 * STRAY_REACH + 1
      ? found
      : found.filter(({ t }, at) => {
          const near: number[] = [];
          for (let step = -STRAY_REACH; step <= STRAY_REACH; step += 1) {
            near.push(
              (
                found[(at + step + found.length) % found.length] as {
                  t: number;
                }
              ).t,
            );
          }
          return Math.abs(t - middle(near)) <= STRAY;
        });
  const points = kept.map(({ index, t }): Point => {
    const [px, py] = places[index] as Point;
    const [nx, ny] = reads.normals[index] as Point;
    return [px + t * nx, py + t * ny];
  });
  return { points, support: points.length / places.length };
}

/**
 * The rim once more along a shape fitted to it, nearer, so that its corners, which the
 * rough outline cut, are read across their sides.
 */
export function rimNear(
  photo: Rgba,
  scale: number,
  loop: readonly Point[],
  way: Way,
  stripes: Stripes,
): Rim {
  return rimAcross(
    reader(photo, scale, way, stripes),
    scale,
    resampled(loop, EDGE_STEP),
    NEAR_REACH,
  );
}

/** A loop resampled every EDGE_STEP mm and smoothed by a spread in mm. */
function placesAlong(loop: readonly Point[], spread: number): Point[] {
  return resampled(
    smoothed(resampled(loop, EDGE_STEP), spread / EDGE_STEP),
    EDGE_STEP,
  );
}

/**
 * The exact rim of a blank along a rough outline in mm whose material lies on its right
 * (y down), from a scan of a scale in pixels per mm: the outline resampled every
 * EDGE_STEP mm and smoothed, the edges across it read in the colour of `way`,
 * chosen whole, each to a fraction of a pixel; then once more across the rim so found,
 * smoothed a little, nearer, so that no notch of the rough outline stays in it. Places
 * without an edge are left out. The rim is looked for within `reach` mm of the outline.
 */
export function rimAlong(
  photo: Rgba,
  scale: number,
  outline: readonly Point[],
  way: Way,
  stripes: Stripes,
  reach = EDGE_REACH,
): Rim {
  const read = reader(photo, scale, way, stripes);
  const first = rimAcross(
    read,
    scale,
    placesAlong(outline, ROUGH_SMOOTH),
    reach,
  );
  if (first.points.length < 12) {
    return first;
  }
  return rimAcross(
    read,
    scale,
    placesAlong(first.points, FINE_SMOOTH),
    FINE_REACH,
  );
}
