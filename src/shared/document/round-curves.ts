/**
 * Corners between curves made round: where a line turns sharply, a circle of a radius is
 * laid into the corner so that it touches both sides, however they bend, and the sides
 * end where it touches them. So the pointed ends inside traced letters, as of an e or an
 * l, come round in one step, where an agent took dozens of contours for each. A radius
 * that the sides can't hold shrinks until it fits. Plain functions on the parts of a path.
 */
import { arcSegments } from "./arcs.ts";
import {
  add,
  between,
  type Cubic,
  cross,
  cubicsOf,
  distance,
  dot,
  type Piece,
  partOf,
  type Sample,
  samplesOf,
  scale,
  split,
  sub,
  unit,
} from "./cubics.ts";
import type { Draft, Point } from "./path-data.ts";
import { evenOddParts } from "./winding.ts";

/** Which corners become round: every one, those that point into the material, as the ends inside letters, or those that point out of it. */
export const CORNER_SIDES = ["all", "inner", "outer"] as const;
export type CornerSide = (typeof CORNER_SIDES)[number];

/** Which corners become round, besides how far. */
export interface CornerPick {
  readonly side?: CornerSide | undefined;
  /** Points in mm: only the corner nearest each. */
  readonly near?: readonly Point[] | undefined;
}

/** The cosine of the least turn that is a corner between curves: 25 degrees. */
const TURN = Math.cos((25 * Math.PI) / 180);

/** How many points of each side the circle is looked for along, and how far, in radii. */
const LOOKED = 60;
const FAR = 12;

/** By how much a radius that doesn't fit shrinks each time, and down to which share. */
const SHRINK = 0.8;
const LEAST = 0.1;

/** A corner of a part: before which of its curves it lies, and the ways into it and out of it. */
interface Corner {
  readonly part: number;
  readonly curve: number;
  readonly at: Point;
  readonly turn: number;
}

/** The way that a curve leaves its start, or arrives at its end. */
const leaves = (curve: Cubic): Point => {
  const next = curve.find((each) => distance(each, curve[0]) > 1e-9);
  return unit(sub(next as Point, curve[0]));
};
const arrives = (curve: Cubic): Point =>
  scale(leaves([curve[3], curve[2], curve[1], curve[0]]), -1);

/** The corners of each part, those at the ends of an open one left out. */
function cornersOf(
  curves: readonly Cubic[],
  part: number,
  closed: boolean,
): Corner[] {
  return curves.flatMap((curve, index) => {
    if (index === 0 && !closed) {
      return [];
    }
    const before = curves.at(index - 1) as Cubic;
    const [into, out] = [arrives(before), leaves(curve)];
    return dot(into, out) < TURN
      ? [{ part, curve: index, at: curve[0], turn: cross(into, out) }]
      : [];
  });
}

/** Where two lines of points cross first, going along both from their starts: how far along each, in points. */
function firstCrossing(
  one: readonly Point[],
  other: readonly Point[],
): { on: number; off: number; at: Point } | null {
  for (let sum = 0; sum < one.length + other.length - 2; sum += 1) {
    for (
      let i = Math.max(0, sum - other.length + 2);
      i <= Math.min(sum, one.length - 2);
      i += 1
    ) {
      const j = sum - i;
      const [a, b] = [one[i], one[i + 1]] as [Point, Point];
      const [c, d] = [other[j], other[j + 1]] as [Point, Point];
      const [u, v] = [sub(b, a), sub(d, c)];
      const slant = cross(u, v);
      const s = cross(sub(c, a), v) / slant;
      const t = cross(sub(c, a), u) / slant;
      if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
        return { on: i + s, off: j + t, at: add(a, scale(u, s)) };
      }
    }
  }
  return null;
}

/** The place on the curves between two samples, one after the other along them, at a share of the way. */
function placeBetween(
  curves: readonly Cubic[],
  from: Sample,
  to: Sample,
  share: number,
): Sample {
  // A curve has a sample at its start, so that what lies before one is all of the curve before.
  const end = to.segment === from.segment && to.t > from.t ? to.t : 1;
  const t = from.t + share * (end - from.t);
  const at = split(curves[from.segment] as Cubic, t)[0][3];
  return { ...from, t, at };
}

/** Where a circle touches the sides of a corner, and its arc from one to the other. */
interface Fit {
  readonly from: Sample;
  readonly to: Sample;
  readonly arc: Piece[];
}

/**
 * The circle in a corner that touches both of its sides, each a list of samples from the
 * corner; null where none fits.
 */
function fitted(
  curves: readonly Cubic[],
  into: readonly Sample[],
  out: readonly Sample[],
  turn: number,
  radius: number,
): Fit | null {
  const side = Math.sign(turn);
  for (let r = radius; r >= LEAST * radius; r *= SHRINK) {
    const beside = ({ at, way }: Sample): Point => [
      at[0] - side * r * way[1],
      at[1] + side * r * way[0],
    ];
    const met = firstCrossing(into.map(beside), out.map(beside));
    if (met) {
      const [on, off] = [Math.floor(met.on), Math.floor(met.off)];
      const from = placeBetween(
        curves,
        into[on + 1] as Sample,
        into[on] as Sample,
        1 - (met.on - on),
      );
      const to = placeBetween(
        curves,
        out[off] as Sample,
        out[off + 1] as Sample,
        met.off - off,
      );
      const [a, b] = [sub(from.at, met.at), sub(to.at, met.at)];
      const sweep = Math.atan2(cross(a, b), dot(a, b));
      if (Math.sign(sweep) === side) {
        const circle = { cx: met.at[0], cy: met.at[1], r };
        return { from, to, arc: arcSegments(circle, from.at, sweep, to.at) };
      }
    }
  }
  return null;
}

/**
 * The parts with the corners between their curves rounded by a radius in mm, all of them,
 * those of one side or those nearest points, and how many that rounded.
 */
export function roundCurves(
  parts: readonly Draft[],
  radius: number,
  { side = "all", near }: CornerPick = {},
): { parts: Draft[]; rounded: number } {
  // Outlines clockwise and holes the other way, so that a turn says where a corner points.
  const facing = evenOddParts(parts).parts;
  const each = facing.map(cubicsOf);
  const corners = each.flatMap((curves, part) =>
    cornersOf(curves, part, (facing[part] as Draft).closed),
  );
  const sided = corners.filter(
    ({ turn }) => side === "all" || turn < 0 === (side === "inner"),
  );
  const chosen = near
    ? new Set(
        near.flatMap((point) =>
          [...sided]
            .sort((a, b) => distance(a.at, point) - distance(b.at, point))
            .slice(0, 1),
        ),
      )
    : new Set(sided);
  let rounded = 0;
  const made = parts.map((part, index) => {
    const curves = each[index] as Cubic[];
    const own = corners.filter((corner) => corner.part === index);
    if (!own.some((corner) => chosen.has(corner))) {
      return part;
    }
    const step = (FAR * radius) / LOOKED;
    const samples = samplesOf(curves, step);
    const count = samples.length;
    const starts = own.map(({ curve }) =>
      samples.findIndex(({ segment }) => segment === curve),
    );
    // Each side as far as half the way to the next corner, which may become round too.
    const cuts = own.flatMap((corner, at) => {
      const start = starts[at] as number;
      const reach = (other: number, way: 1 | -1) => {
        const next =
          (starts[(at + other + own.length) % own.length] as number) - start;
        const gap = part.closed
          ? ((way * next + count - 1) % count) + 1
          : way === 1
            ? at + 1 < own.length
              ? next
              : 2 * (count - start)
            : at > 0
              ? -next
              : 2 * start;
        return Math.min(LOOKED, Math.floor(gap / 2));
      };
      const sideOf = (length: number, way: 1 | -1) =>
        Array.from(
          { length: length + 1 },
          (_, by) =>
            samples[
              (start + way * (way === 1 ? by : by + 1) + 2 * count) % count
            ] as Sample,
        );
      const fit = chosen.has(corner)
        ? fitted(
            curves,
            sideOf(reach(-1, -1), -1),
            sideOf(reach(1, 1), 1),
            corner.turn,
            radius,
          )
        : null;
      return fit ? [fit] : [];
    });
    if (cuts.length === 0) {
      return part;
    }
    rounded += cuts.length;
    const placeOf = ({ segment, t }: Sample) => segment + t;
    const first = cuts[0] as Fit;
    // Each arc, and the way from it to the next, or to the end of an open part.
    const end: Sample = {
      ...(samples.at(-1) as Sample),
      segment: curves.length - 1,
      t: 1,
    };
    const pieces = cuts.flatMap(({ to, arc }, at) => {
      const next = cuts[at + 1]?.from ?? (part.closed ? first.from : end);
      const whole = placeOf(next) < placeOf(to) ? 1 : 0;
      return [...arc, ...between(curves, to, next, whole)];
    });
    if (part.closed) {
      return partOf(first.from.at, pieces);
    }
    const start = samples[0] as Sample;
    const before = between(curves, start, first.from, 0);
    return { ...partOf(start.at, [...before, ...pieces]), closed: false };
  });
  return { parts: made, rounded };
}
