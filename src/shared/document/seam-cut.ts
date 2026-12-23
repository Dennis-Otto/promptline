/**
 * Shapes cut in two along a seam: the outline of a part with its holes, an engraved area
 * and lines to score alike. Each curve is split where the seam passes it and stays a
 * curve, and an area closes along the seam, its tabs included, so that the two sides laid
 * together give the shape again. Plain functions, so that the window, the chat and the
 * tests cut alike.
 */
import { inZone } from "./bed.ts";
import type { Anchor, Draft, Point } from "./path-data.ts";
import {
  overSeam,
  placedAnchors,
  type Seam,
  seamLine,
  seamPoint,
  tabOutline,
} from "./seam.ts";

/** A line from one point to another, or a cubic curve by its two handles. */
interface Segment {
  readonly from: Point;
  readonly to: Point;
  readonly handles?: readonly [Point, Point];
}

/** What of a shape lies before the seam and what after it. */
export interface Sides {
  readonly before: readonly Draft[];
  readonly after: readonly Draft[];
}

/**
 * How a shape is cut: an outline as an area by the rule of even and odd, whichever way its
 * parts turn; a fill as an area that keeps the way its parts turn, as the canvas and the
 * laser fill by their winding; and lines, which end at the seam.
 */
export type CutAs = "outline" | "fill" | "lines";

/** How far a curve may lie from the short lines that find where it passes another, in mm. */
const FLAT = 0.002;

/** The most short lines of a curve. */
const MOST_CHORDS = 512;

/**
 * How far the seam moves where it passes a shape exactly through a corner or along an
 * edge, so that which side that lies on is no question: far less than a laser sees. Each
 * is tried after the one before.
 */
const HAIRS = [0, 3e-5, -4e-5, 7e-5, -9e-5, 1.3e-4, -1.7e-4, 2.3e-4] as const;

const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** The curve up to a share of it and the curve from there, by the points of de Casteljau. */
function halves(
  { from, to, handles }: Segment,
  t: number,
): readonly [Segment, Segment] {
  if (!handles) {
    const at = mix(from, to, t);
    return [
      { from, to: at },
      { from: at, to },
    ];
  }
  const [a, b, c] = [
    mix(from, handles[0], t),
    mix(handles[0], handles[1], t),
    mix(handles[1], to, t),
  ];
  const [ab, bc] = [mix(a, b, t), mix(b, c, t)];
  const at = mix(ab, bc, t);
  return [
    { from, handles: [a, ab], to: at },
    { from: at, handles: [bc, c], to },
  ];
}

const pointAt = (segment: Segment, t: number): Point =>
  halves(segment, t)[0].to;

/** A segment from one share of it to a later one. */
function stretch(segment: Segment, from: number, to: number): Segment {
  const rest = from > 0 ? halves(segment, from)[1] : segment;
  return to < 1 ? halves(rest, (to - from) / (1 - from))[0] : rest;
}

/** The segments from one place along them to a later one, each place a segment and a share of it. */
function stretches(
  segments: readonly Segment[],
  from: number,
  to: number,
): Segment[] {
  const [first, last] = [Math.floor(from), Math.floor(to)];
  return segments
    .slice(first, last + 1)
    .map((segment, at) =>
      stretch(
        segment,
        at === 0 ? from - first : 0,
        first + at === last ? to - last : 1,
      ),
    );
}

const lengthOf = ({ from, to }: Segment) =>
  Math.hypot(to[0] - from[0], to[1] - from[1]);

const reversed = ({ from, to, handles }: Segment): Segment => ({
  from: to,
  to: from,
  ...(handles ? { handles: [handles[1], handles[0]] as const } : {}),
});

/** The segments of points with handles, back to the first where they close. */
function segmentsOf(anchors: readonly Anchor[], closed: boolean): Segment[] {
  const ends = closed ? [...anchors.slice(1), anchors[0]] : anchors.slice(1);
  return (ends as Anchor[]).flatMap((end, at): Segment[] => {
    const start = anchors[at] as Anchor;
    const bare = !(start.out || end.in);
    return bare && start.at[0] === end.at[0] && start.at[1] === end.at[1]
      ? []
      : [
          {
            from: start.at,
            to: end.at,
            ...(bare
              ? {}
              : {
                  handles: [start.out ?? start.at, end.in ?? end.at] as const,
                }),
          },
        ];
  });
}

/** Segments one after the other as a part of a path. */
function draftOf(segments: readonly Segment[], closed: boolean): Draft {
  const anchors: Anchor[] = segments.map((segment, at) => {
    const before = segments[at === 0 && closed ? segments.length - 1 : at - 1];
    return {
      at: segment.from,
      ...(before?.handles ? { in: before.handles[1] } : {}),
      ...(segment.handles ? { out: segment.handles[0] } : {}),
    };
  });
  const last = segments.at(-1) as Segment;
  return {
    closed,
    anchors: closed
      ? anchors
      : [
          ...anchors,
          { at: last.to, ...(last.handles ? { in: last.handles[1] } : {}) },
        ],
  };
}

/** The box round a segment and its handles: left, top, right and bottom. */
function boxOf({ from, to, handles = [from, to] }: Segment) {
  const xs = [from[0], to[0], handles[0][0], handles[1][0]];
  const ys = [from[1], to[1], handles[0][1], handles[1][1]];
  return [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ] as const;
}

type Box = ReturnType<typeof boxOf>;

const meet = (a: Box, b: Box) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** The points of the short lines of a segment, each with its share of the segment. */
type Chords = readonly (readonly [number, Point])[];

function chordsOf(segment: Segment): Chords {
  const { from, to, handles } = segment;
  if (!handles) {
    return [
      [0, from],
      [1, to],
    ];
  }
  const bend = Math.max(
    Math.hypot(
      from[0] - 2 * handles[0][0] + handles[1][0],
      from[1] - 2 * handles[0][1] + handles[1][1],
    ),
    Math.hypot(
      handles[0][0] - 2 * handles[1][0] + to[0],
      handles[0][1] - 2 * handles[1][1] + to[1],
    ),
  );
  const count = Math.min(
    MOST_CHORDS,
    Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / FLAT))),
  );
  return Array.from({ length: count + 1 }, (_, at) => [
    at / count,
    pointAt(segment, at / count),
  ]);
}

/** The shares of a closed part's points as short lines, for its area and what lies in it. */
export function pointsOf(part: Draft): Point[] {
  const points = segmentsOf(part.anchors, true).flatMap((segment) =>
    chordsOf(segment)
      .slice(0, -1)
      .map(([, point]) => point),
  );
  // A dot is a point still, though it goes nowhere.
  return points.length > 0 ? points : part.anchors.map(({ at }) => at);
}

/** The area that a closed part holds, in mm², to the last digit, its curves as curves. */
export function areaOf(part: Draft): number {
  const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
  const sum = segmentsOf(part.anchors, true).reduce(
    (all, { from: a, to: d, handles }) => {
      if (!handles) {
        return all + cross(a, d) / 2;
      }
      const [b, c] = handles;
      return (
        all +
        (6 * cross(a, b) +
          3 * cross(a, c) +
          cross(a, d) +
          3 * cross(b, c) +
          3 * cross(b, d) +
          6 * cross(c, d)) /
          20
      );
    },
    0,
  );
  return Math.abs(sum);
}

/** The direction and the point of a segment at a share of it. */
function slopeAt(segment: Segment, t: number): readonly [Point, Point] {
  const near = 1e-6;
  const [low, high] = [Math.max(0, t - near), Math.min(1, t + near)];
  const [a, b] = [pointAt(segment, low), pointAt(segment, high)];
  const at = pointAt(segment, t);
  return [at, [(b[0] - a[0]) / (high - low), (b[1] - a[1]) / (high - low)]];
}

/** A segment as short lines, and its box. */
interface Lined {
  readonly segment: Segment;
  readonly chords: Chords;
  readonly box: Box;
}

const linedOf = (segment: Segment): Lined => ({
  segment,
  chords: chordsOf(segment),
  box: boxOf(segment),
});

/** The shares of two segments where they pass each other, sharpened from about there by a few steps of Newton. */
function sharpened(
  one: Segment,
  other: Segment,
  start: readonly [number, number],
): readonly [number, number] {
  let [t, u] = start;
  for (let step = 0; step < 4; step += 1) {
    const [p, dp] = slopeAt(one, t);
    const [q, dq] = slopeAt(other, u);
    const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
    const det = dp[1] * dq[0] - dp[0] * dq[1];
    t = Math.min(1, Math.max(0, t + (ey * dq[0] - ex * dq[1]) / det));
    u = Math.min(1, Math.max(0, u + (ey * dp[0] - ex * dp[1]) / det));
  }
  return [t, u];
}

/** Where a segment passes another: the share of each. */
function crossings(one: Lined, other: Lined): (readonly [number, number])[] {
  const found: (readonly [number, number])[] = [];
  const [left, top, right, bottom] = other.box;
  const curved = one.segment.handles || other.segment.handles;
  for (let i = 0; i + 1 < one.chords.length; i += 1) {
    const [t0, a] = one.chords[i] as Chords[number];
    const [t1, b] = one.chords[i + 1] as Chords[number];
    if (
      (a[0] < left && b[0] < left) ||
      (a[0] > right && b[0] > right) ||
      (a[1] < top && b[1] < top) ||
      (a[1] > bottom && b[1] > bottom)
    ) {
      continue;
    }
    for (let j = 0; j + 1 < other.chords.length; j += 1) {
      const [u0, c] = other.chords[j] as Chords[number];
      const [u1, d] = other.chords[j + 1] as Chords[number];
      const over =
        (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
      const by =
        ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / over;
      const on =
        ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / over;
      // Of two short lines that follow each other, the later one has the point where they meet.
      if (by >= 0 && by < 1 && on >= 0 && on < 1) {
        const near = [t0 + (t1 - t0) * by, u0 + (u1 - u0) * on] as const;
        found.push(curved ? sharpened(one.segment, other.segment, near) : near);
      }
    }
  }
  return found;
}

/** A place where a part of the shape passes the seam. */
interface Passing {
  /** Where along the part, by its segment and a share of it. */
  readonly along: number;
  /** Where along the seam, by its segment and a share of it. */
  readonly on: number;
  readonly point: Point;
}

/** A stretch of a part between two places where it passes the seam, or from an end of it. */
interface Run {
  readonly segments: readonly Segment[];
  readonly before: boolean;
  /** The passings where it starts and ends; none for the end of an open part. */
  readonly start: Passing | null;
  readonly end: Passing | null;
}

/** The seam as its line, moved by a hair, and the side of a point. */
class Line {
  readonly segments: readonly Segment[];
  readonly #lined: readonly Lined[];
  readonly #band: Box;
  readonly #seam: Seam;
  readonly #grown: number;
  readonly #hair: number;
  readonly #tabs: readonly (readonly Point[])[];

  constructor(
    seam: Seam,
    grown: number,
    reach: readonly [number, number],
    hair: number,
  ) {
    this.#seam = { ...seam, at: seam.at + hair };
    this.#grown = grown;
    this.#hair = hair;
    // Along the seam as well, as the middle of a tab may lie on a line across it.
    const place = ([along, over]: Point) =>
      seamPoint(this.#seam, [along + hair, over]);
    this.segments = segmentsOf(
      placedAnchors(seamLine(seam, reach, grown), place),
      false,
    );
    this.#lined = this.segments.map(linedOf);
    const side = (at: 0 | 1 | 2 | 3) => this.#lined.map(({ box }) => box[at]);
    this.#band = [
      Math.min(...side(0)),
      Math.min(...side(1)),
      Math.max(...side(2)),
      Math.max(...side(3)),
    ];
    this.#tabs = seam.tabs.map((tab) =>
      pointsOf({ closed: true, anchors: tabOutline(seam.joint, tab, grown) }),
    );
  }

  /** Whether a point lies before the seam: on that side of its line, or in one of its tabs. */
  before(point: Point): boolean {
    const [along, over] = overSeam(this.#seam, point);
    return over < this.#grown || inZone(this.#tabs, [along - this.#hair, over]);
  }

  /** Where a segment passes the line, by the segment of the line and a share of it. */
  passings(segment: Segment): { t: number; on: number; point: Point }[] {
    if (!meet(boxOf(segment), this.#band)) {
      return [];
    }
    const lined = linedOf(segment);
    return this.#lined.flatMap((own, at) =>
      meet(lined.box, own.box)
        ? crossings(lined, own).map(([t, u]) => ({
            t,
            on: at + u,
            point: pointAt(own.segment, u),
          }))
        : [],
    );
  }

  /** The line from one place of it to another, either way round. */
  between(from: number, to: number): Segment[] {
    if (from > to) {
      return this.between(to, from).reverse().map(reversed);
    }
    return stretches(this.segments, from, to);
  }
}

/** Whether a place lies so near an end of a segment that the side of what follows is not sure, or is none. */
const atEnd = (share: number) => {
  const rest = share - Math.floor(share);
  return !(rest > 1e-9 && rest < 1 - 1e-9);
};

/** The runs of a part between its passings, in the order that it goes. */
function runsOf(
  line: Line,
  segments: readonly Segment[],
  passings: readonly Passing[],
  closed: boolean,
): Run[] {
  const count = segments.length;
  const run = (start: Passing | null, end: Passing | null): Run => {
    const [from, to] = [start?.along ?? 0, end?.along ?? count];
    // The last run of a closed part goes on past its start.
    const own =
      to > from
        ? stretches(segments, from, to)
        : [...stretches(segments, from, count), ...stretches(segments, 0, to)];
    const [first, last] = [own[0], own.at(-1)];
    // From the very point of the seam to the very point of it, where both sides meet.
    const ends = own.map((segment) => ({
      ...segment,
      ...(segment === first && start ? { from: start.point } : {}),
      ...(segment === last && end ? { to: end.point } : {}),
    }));
    const longest = ends.reduce((best, each) =>
      lengthOf(each) > lengthOf(best) ? each : best,
    );
    return {
      segments: ends,
      before: line.before(pointAt(longest, 0.5)),
      start,
      end,
    };
  };
  const between = passings
    .slice(1)
    .map((end, at) => run(passings[at] as Passing, end));
  const [first, last] = [passings[0] as Passing, passings.at(-1) as Passing];
  return closed
    ? [...between, run(last, first)]
    : [run(null, first), ...between, run(last, null)];
}

/**
 * The areas of a side: its runs joined along the seam where that lies in the shape, by the
 * rule of even and odd between the first and the second passing, the third and the fourth
 * and so on, a run taken backwards where the parts of the shape turn alike.
 */
function closedAlong(
  line: Line,
  runs: readonly Run[],
  order: readonly Passing[],
): Draft[] {
  const starts = new Map(runs.map((run) => [run.start, run]));
  const ends = new Map(runs.map((run) => [run.end, run]));
  const place = new Map(order.map((passing, at) => [passing, at]));
  const left = new Set<Run | undefined>(runs);
  return runs.flatMap((begun) => {
    const segments: Segment[] = [];
    let run: Run | undefined = begun;
    let back = false;
    while (run && left.delete(run)) {
      segments.push(
        ...(back ? [...run.segments].reverse().map(reversed) : run.segments),
      );
      const end = (back ? run.start : run.end) as Passing;
      // The passing at the other end of the stretch of the seam within the shape.
      const across = order[(place.get(end) as number) ^ 1] as Passing;
      segments.push(...line.between(end.on, across.on));
      back = !starts.has(across);
      run = starts.get(across) ?? ends.get(across);
    }
    return segments.length > 0 ? [draftOf(segments, true)] : [];
  });
}

/** Whether a shape winds once at most round each point of the seam, as one without overlaps does. */
function windsOnce(runs: readonly Run[], order: readonly Passing[]): boolean {
  const enters = new Set(
    runs.filter((run) => run.before).map((run) => run.start),
  );
  // The first passing says which way the outline of the shape turns.
  const first = enters.has(order[0] as Passing);
  let winding = 0;
  return order.every((passing) => {
    winding += enters.has(passing) === first ? 1 : -1;
    return winding === 0 || winding === 1;
  });
}

/** Cuts a shape along a line; null where the line passes a corner of it. */
function cutBy(line: Line, shape: readonly Draft[], as: CutAs): Sides | null {
  const [before, after]: [Draft[], Draft[]] = [[], []];
  const runs: Run[] = [];
  for (const draft of shape) {
    const closed = draft.closed || as !== "lines";
    const segments = segmentsOf(draft.anchors, closed);
    const passings = segments
      .flatMap((segment, at) =>
        line
          .passings(segment)
          .map(({ t, on, point }) => ({ along: at + t, on, point })),
      )
      .sort((one, other) => one.along - other.along);
    if (passings.some(({ along, on }) => atEnd(along) || atEnd(on))) {
      return null;
    }
    if (passings.length === 0) {
      const [first] = segments;
      const point = first ? pointAt(first, 0.5) : draft.anchors[0]?.at;
      (line.before(point as Point) ? before : after).push(draft);
    } else {
      runs.push(...runsOf(line, segments, passings, closed));
    }
  }
  const order = runs
    .flatMap(({ start }) => (start ? [start] : []))
    .sort((one, other) => one.on - other.on);
  const plain = as === "outline" || windsOnce(runs, order);
  for (const [side, kept] of [
    [true, before],
    [false, after],
  ] as const) {
    const own = runs.filter((run) => run.before === side);
    kept.push(
      ...(as === "lines"
        ? own.map((run) => draftOf(run.segments, false))
        : plain
          ? closedAlong(line, own, order)
          : // Parts that lie on each other: each run closes along the seam by itself,
            // which leaves how often the shape winds round each point as it was.
            own.map(({ segments, start, end }) =>
              draftOf(
                [
                  ...segments,
                  ...line.between((end as Passing).on, (start as Passing).on),
                ],
                true,
              ),
            )),
    );
  }
  return { before, after };
}

/** How far the line of a seam runs beyond the shape at both of its ends, in mm. */
const BEYOND = 10;

/**
 * A shape cut along a seam, its edge moved by `grown` as seamLine moves it: what lies
 * before the seam and what after it, a part that the seam doesn't pass as it was; null
 * where the shape can't be cut there, as its outline runs back and forth on the seam.
 */
export function cutAlong(
  shape: readonly Draft[],
  seam: Seam,
  as: CutAs,
  grown = 0,
): Sides | null {
  const along = shape.flatMap((part) =>
    part.anchors.flatMap(({ at, in: into = at, out = at }) =>
      [at, into, out].map((point) => overSeam(seam, point)[0]),
    ),
  );
  let [from, to] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const each of along) {
    from = Math.min(from, each);
    to = Math.max(to, each);
  }
  for (const tab of seam.tabs) {
    from = Math.min(from, tab.at - 2 * tab.size - tab.half);
    to = Math.max(to, tab.at + 2 * tab.size + tab.half);
  }
  for (const hair of HAIRS) {
    const sides = cutBy(
      new Line(seam, grown, [from - BEYOND, to + BEYOND], hair),
      shape,
      as,
    );
    if (sides) {
      return sides;
    }
  }
  return null;
}
