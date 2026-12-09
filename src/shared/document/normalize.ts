/**
 * Paths made clean for the laser, as drawings from other programs seldom come: the
 * parts of each path turned as the rule of even and odd fills them, so that every
 * hole stays open; open parts whose ends meet joined; and lines that lie on other
 * lines taken away, so that the laser doesn't run along a line twice: a part that
 * others cover along its whole length, such as an outline drawn twice or a short line
 * on a long one, and the stretches of an open line that run along another. A line
 * that merely crosses or touches another stays. Plain functions, for the window and
 * the chat alike.
 */
import { JOIN_TOLERANCE, joinParts, worldParts } from "./join.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  stacked,
  withoutHelpers,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  type Anchor,
  type Draft,
  type Point,
  toPathData,
} from "./path-data.ts";
import { toSegment } from "./region.ts";
import { evenOddParts } from "./winding.ts";

/** The widest angle in degrees between two lines at which one still runs along the other. */
const ALONG = 10;
const ALONG_SINE = Math.sin((ALONG * Math.PI) / 180);

/** How many tolerances long a stretch of a line along another is, at least, to be cut away. */
const STRETCH = 4;

/** The most points that the lines are looked at by, so that a huge drawing stays quick. */
const MOST_POINTS = 400_000;

/** What cleaning the paths did, or would do. */
export interface Cleaned {
  /** The closed parts turned so that the rule of even and odd fills them. */
  readonly turned: number;
  /** The joins of open parts whose ends meet, and the closings of those that meet their start. */
  readonly joined: number;
  /** The parts that others cover along their whole length, taken away. */
  readonly duplicates: number;
  /** The stretches of open lines along other lines, cut away. */
  readonly overlaps: number;
}

/** A point along a part: on which of its segments, and where on it from 0 to 1. */
interface Sample {
  readonly at: Point;
  readonly segment: number;
  readonly t: number;
}

/** A piece of a part from one point to another: a straight line, or a cubic curve. */
type Piece = readonly [Point, Point, Point, Point, boolean];

/** The segment of a part from one of its points to the next, as a piece. */
function pieceOf(part: Draft, segment: number): Piece {
  const from = part.anchors[segment] as Anchor;
  const to = part.anchors[(segment + 1) % part.anchors.length] as Anchor;
  const straight = !(from.out || to.in);
  return [from.at, from.out ?? from.at, to.in ?? to.at, to.at, straight];
}

const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** The point at t of a piece: along the line, or on the curve. */
function pointOf([p0, p1, p2, p3, straight]: Piece, t: number): Point {
  if (straight) {
    return lerp(p0, p3, t);
  }
  const [a, b, c] = [lerp(p0, p1, t), lerp(p1, p2, t), lerp(p2, p3, t)];
  return lerp(lerp(a, b, t), lerp(b, c, t), t);
}

/** The part of a piece from t0 to t1, by the construction of de Casteljau. */
function pieceBetween(piece: Piece, t0: number, t1: number): Piece {
  const [p0, p1, p2, p3, straight] = piece;
  if (straight) {
    const [a, b] = [lerp(p0, p3, t0), lerp(p0, p3, t1)];
    return [a, a, b, b, true];
  }
  // The curve up to t1, then of that the part from t0 / t1 on.
  const split = (q: Piece, t: number): [Piece, Piece] => {
    const [a, b, c] = [
      lerp(q[0], q[1], t),
      lerp(q[1], q[2], t),
      lerp(q[2], q[3], t),
    ];
    const [d, e] = [lerp(a, b, t), lerp(b, c, t)];
    const f = lerp(d, e, t);
    return [
      [q[0], a, d, f, false],
      [f, e, c, q[3], false],
    ];
  };
  const [head] = split([p0, p1, p2, p3, false], t1);
  return t0 <= 0 ? head : split(head, t0 / t1)[1];
}

/** The points along a part, at most a step apart, each with its segment and its place on it. */
function samplesOf(part: Draft, step: number): Sample[] {
  const samples: Sample[] = [
    { at: (part.anchors[0] as Anchor).at, segment: 0, t: 0 },
  ];
  const segments = part.closed ? part.anchors.length : part.anchors.length - 1;
  for (let segment = 0; segment < segments; segment += 1) {
    const piece = pieceOf(part, segment);
    const reach =
      Math.hypot(piece[1][0] - piece[0][0], piece[1][1] - piece[0][1]) +
      Math.hypot(piece[2][0] - piece[1][0], piece[2][1] - piece[1][1]) +
      Math.hypot(piece[3][0] - piece[2][0], piece[3][1] - piece[2][1]);
    const count = Math.min(2000, Math.max(1, Math.ceil(reach / step)));
    for (let at = 1; at <= count; at += 1) {
      samples.push({ at: pointOf(piece, at / count), segment, t: at / count });
    }
  }
  return samples;
}

/** How long a part is, near enough: along its points a mm apart. */
function lengthOf(part: Draft): number {
  const samples = samplesOf(part, 1);
  let sum = 0;
  for (let at = 1; at < samples.length; at += 1) {
    const [p, q] = [(samples[at - 1] as Sample).at, (samples[at] as Sample).at];
    sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  return sum;
}

/** A part from one point along it to another, as an open part with the handles of its curves. */
function partBetween(part: Draft, from: Sample, to: Sample): Draft {
  const pieces: Piece[] = [];
  for (let segment = from.segment; segment <= to.segment; segment += 1) {
    const t0 = segment === from.segment ? from.t : 0;
    const t1 = segment === to.segment ? to.t : 1;
    if (t1 - t0 > 1e-9) {
      pieces.push(pieceBetween(pieceOf(part, segment), t0, t1));
    }
  }
  const anchors: Anchor[] = [];
  pieces.forEach((piece, index) => {
    const before = pieces[index - 1];
    anchors.push({
      at: piece[0],
      ...(before && !before[4] ? { in: before[2] } : {}),
      ...(piece[4] ? {} : { out: piece[1] }),
    });
  });
  const last = pieces.at(-1) as Piece;
  anchors.push({ at: last[3], ...(last[4] ? {} : { in: last[2] }) });
  return { closed: false, anchors };
}

/** A short line of a part, with the part it belongs to. */
interface Edge {
  readonly a: Point;
  readonly b: Point;
  readonly owner: number;
}

/** The short lines of the parts sorted into the cells of a grid, so that those near a point are found quickly. */
class Edges {
  readonly #cells = new Map<string, Edge[]>();
  readonly #size: number;

  constructor(size: number) {
    this.#size = size;
  }

  add(edge: Edge): void {
    const size = this.#size;
    for (
      let x = Math.floor(Math.min(edge.a[0], edge.b[0]) / size);
      x <= Math.floor(Math.max(edge.a[0], edge.b[0]) / size);
      x += 1
    ) {
      for (
        let y = Math.floor(Math.min(edge.a[1], edge.b[1]) / size);
        y <= Math.floor(Math.max(edge.a[1], edge.b[1]) / size);
        y += 1
      ) {
        const key = `${x},${y}`;
        const cell = this.#cells.get(key);
        if (cell) {
          cell.push(edge);
        } else {
          this.#cells.set(key, [edge]);
        }
      }
    }
  }

  /** The lines in the cells within a reach of a point. */
  *near([x, y]: Point, reach: number): Generator<Edge> {
    const size = this.#size;
    for (
      let cx = Math.floor((x - reach) / size);
      cx <= Math.floor((x + reach) / size);
      cx += 1
    ) {
      for (
        let cy = Math.floor((y - reach) / size);
        cy <= Math.floor((y + reach) / size);
        cy += 1
      ) {
        yield* this.#cells.get(`${cx},${cy}`) ?? [];
      }
    }
  }
}

/** A part of a path, with the path that it belongs to and the points along it. */
interface Line {
  readonly owner: number;
  readonly part: Draft;
  readonly samples: readonly Sample[];
  gone: boolean;
}

/**
 * The parts of paths with the lines that lie on others taken away: from the top down,
 * each part that others cover along its whole length, a closed part only by closed
 * parts, so that no fill or hole is lost; then the stretches of open parts that run
 * along another for at least STRETCH tolerances, each cut where the other line ends.
 * How many of each.
 */
function withoutDoubles(
  paths: readonly (readonly Draft[])[],
  tolerance: number,
): { paths: Draft[][]; duplicates: number; overlaps: number } {
  const all = paths.flatMap((parts, owner) =>
    parts.map((part) => ({ owner, part })),
  );
  // The points a tolerance apart, or farther where the drawing is huge.
  const length = all.reduce((sum, { part }) => sum + lengthOf(part), 0);
  const step = Math.max(tolerance, length / MOST_POINTS);
  const edges = new Edges(Math.max(4 * tolerance, 4 * step));
  // The points and the ends of the parts, where a line along another may leave it.
  const corners = new Edges(Math.max(4 * tolerance, 4 * step));
  const lines: Line[] = [];
  const add = (owner: number, part: Draft) => {
    const samples = samplesOf(part, step);
    const index = lines.length;
    lines.push({ owner, part, samples, gone: false });
    for (const { at } of part.anchors) {
      corners.add({ a: at, b: at, owner: index });
    }
    // A closed part's last point is its first again, so that its lines go round.
    for (let at = 1; at < samples.length; at += 1) {
      const [a, b] = [
        (samples[at - 1] as Sample).at,
        (samples[at] as Sample).at,
      ];
      if (a[0] !== b[0] || a[1] !== b[1]) {
        edges.add({ a, b, owner: index });
      }
    }
  };
  for (const { owner, part } of all) {
    add(owner, part);
  }
  /** Which points of a line lie on another line that runs along it. */
  const covered = (index: number): boolean[] => {
    const line = lines[index] as Line;
    const { samples } = line;
    return samples.map((sample, at) => {
      // The ways into the point and out of it, which differ at a corner.
      const ways = [samples[at - 1], samples[at + 1]].flatMap((other) => {
        if (!other) {
          return [];
        }
        const way: Point = [
          other.at[0] - sample.at[0],
          other.at[1] - sample.at[1],
        ];
        const size = Math.hypot(...way);
        return size > 0 ? [[way[0] / size, way[1] / size] as Point] : [];
      });
      for (const edge of edges.near(sample.at, tolerance)) {
        const other = lines[edge.owner] as Line;
        if (
          edge.owner === index ||
          other.gone ||
          (line.part.closed && !other.part.closed) ||
          toSegment(sample.at, edge.a, edge.b) > tolerance
        ) {
          continue;
        }
        const [ex, ey] = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
        const size = Math.hypot(ex, ey);
        // A point alone has no way to run; it lies on whatever it lies on.
        if (
          ways.length === 0 ||
          ways.some(
            ([wx, wy]) => Math.abs(wx * ey - wy * ex) <= ALONG_SINE * size,
          )
        ) {
          return true;
        }
      }
      return false;
    });
  };
  /**
   * Where a stretch along another line starts or ends on a straight piece: at the point
   * of the piece nearest to a corner or an end of the other line, if one lies within a
   * tolerance of it, else at the point along the line, which lies up to a step off.
   */
  const snapped = (index: number, sample: Sample): Sample => {
    const piece = pieceOf((lines[index] as Line).part, sample.segment);
    if (!piece[4]) {
      return sample;
    }
    const [a, , , b] = piece;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const squared = Math.max(dx * dx + dy * dy, 1e-12);
    let best = sample;
    let nearest = tolerance + step;
    for (const corner of corners.near(sample.at, nearest)) {
      if (corner.owner === index || (lines[corner.owner] as Line).gone) {
        continue;
      }
      const [cx, cy] = corner.a;
      const t = Math.min(
        1,
        Math.max(0, ((cx - a[0]) * dx + (cy - a[1]) * dy) / squared),
      );
      const at = lerp(a, b, t);
      const far = Math.hypot(at[0] - sample.at[0], at[1] - sample.at[1]);
      if (Math.hypot(cx - at[0], cy - at[1]) <= tolerance && far < nearest) {
        best = { at, segment: sample.segment, t };
        nearest = far;
      }
    }
    return best;
  };
  let duplicates = 0;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (covered(index).every(Boolean)) {
      (lines[index] as Line).gone = true;
      duplicates += 1;
    }
  }
  let overlaps = 0;
  const count = lines.length;
  for (let index = count - 1; index >= 0; index -= 1) {
    const line = lines[index] as Line;
    if (line.gone || line.part.closed) {
      continue;
    }
    const on = covered(index);
    // The stretches along others that are long enough to cut away.
    const cut: [number, number][] = [];
    let start = -1;
    on.forEach((each, at) => {
      if (each && start < 0) {
        start = at;
      }
      if (start >= 0 && (!each || at === on.length - 1)) {
        const end = each ? at : at - 1;
        let along = 0;
        for (let k = start; k < end; k += 1) {
          const [p, q] = [
            (line.samples[k] as Sample).at,
            (line.samples[k + 1] as Sample).at,
          ];
          along += Math.hypot(q[0] - p[0], q[1] - p[1]);
        }
        if (along >= STRETCH * tolerance) {
          cut.push([start, end]);
        }
        start = -1;
      }
    });
    if (cut.length === 0) {
      continue;
    }
    overlaps += cut.length;
    line.gone = true;
    // What lies between the stretches stays, each a part of its own.
    let from = line.samples[0] as Sample;
    let at = 0;
    const stretches: (readonly [number, number])[] = [
      ...cut,
      [line.samples.length, -1],
    ];
    for (const [first, last] of stretches) {
      const to =
        first < line.samples.length
          ? snapped(index, line.samples[first] as Sample)
          : (line.samples.at(-1) as Sample);
      if (
        first > at &&
        (to.segment > from.segment ||
          (to.segment === from.segment && to.t > from.t))
      ) {
        add(line.owner, partBetween(line.part, from, to));
      }
      if (last >= 0) {
        from = snapped(index, line.samples[last] as Sample);
        at = last;
      }
    }
  }
  const made: Draft[][] = paths.map(() => []);
  for (const line of lines) {
    if (!line.gone) {
      (made[line.owner] as Draft[]).push(line.part);
    }
  }
  return { paths: made, duplicates, overlaps };
}

/** The paths among ids, from the bottom up; of the whole drawing without helpers where none are named. */
function pathsOf(
  document: Document,
  ids?: readonly Id[],
): (DrawObject & { kind: "path" })[] {
  const shown = withoutHelpers(document);
  const named =
    ids ??
    shown.layers
      .filter((layer) => layer.visible && !layer.locked)
      .flatMap((layer) => layer.objects);
  return stacked(document, named)
    .map((id) => document.objects[id] as DrawObject)
    .filter(
      (object): object is DrawObject & { kind: "path" } =>
        object.kind === "path",
    );
}

/** The parts of paths cleaned, and what that did. */
function cleaned(
  paths: readonly (DrawObject & { kind: "path" })[],
  tolerance: number,
): {
  inputs: Draft[][];
  parts: Draft[][];
  turns: number[];
  joins: number[];
  done: Cleaned;
} {
  const joins: number[] = [];
  const joined = paths.map((path) => {
    const parts = worldParts(path);
    const made = joinParts(parts, tolerance);
    joins.push(made.joins);
    return made.joins > 0 ? made.parts : parts;
  });
  const single = withoutDoubles(joined, tolerance);
  const turns: number[] = [];
  const parts = single.paths.map((each) => {
    const made = evenOddParts(each);
    turns.push(made.turned);
    return made.parts;
  });
  return {
    inputs: joined,
    parts,
    joins,
    turns,
    done: {
      turned: turns.reduce((sum, each) => sum + each, 0),
      joined: joins.reduce((sum, each) => sum + each, 0),
      duplicates: single.duplicates,
      overlaps: single.overlaps,
    },
  };
}

/**
 * What cleaning the paths among ids would do, of all of the drawing where none are
 * named, without changing them: how many parts it would turn and join, and how many
 * lines lie on others.
 */
export function pathTrouble(
  document: Document,
  ids?: readonly Id[],
  tolerance = JOIN_TOLERANCE,
): Cleaned {
  return cleaned(pathsOf(document, ids), tolerance).done;
}

/**
 * The step that cleans the paths among ids, of all of the drawing where none are
 * named, each in its place on the artboard; a path left without a line goes. What it
 * did, and how many lines lie on others after it, which is none unless a line is so
 * short that nothing can be cut from it. Null where nothing would change.
 */
export function normalizeEdit(
  document: Document,
  ids?: readonly Id[],
  tolerance = JOIN_TOLERANCE,
): {
  label: string;
  operations: Operation[];
  done: Cleaned;
  removed: Id[];
} | null {
  const paths = pathsOf(document, ids);
  const { inputs, parts, joins, turns, done } = cleaned(paths, tolerance);
  if (done.turned + done.joined + done.duplicates + done.overlaps === 0) {
    return null;
  }
  const removed: Id[] = [];
  const operations: Operation[] = paths.flatMap((path, index): Operation[] => {
    const made = parts[index] as Draft[];
    if (made.length === 0) {
      removed.push(path.id);
      return [{ type: "remove-object", id: path.id }];
    }
    const before = inputs[index] as Draft[];
    const same =
      (joins[index] as number) === 0 &&
      (turns[index] as number) === 0 &&
      made.length === before.length &&
      made.every((part, at) => part === before[at]);
    return same
      ? []
      : [
          {
            type: "update-object",
            id: path.id,
            patch: {
              d: toPathData(made),
              transform: IDENTITY,
              generator: undefined,
              constraints: undefined,
            },
          },
        ];
  });
  return {
    label: `Clean up ${paths.length} path(s)`,
    operations,
    done,
    removed,
  };
}
