/**
 * Paths made clean for the laser, as drawings from other programs seldom come: the
 * parts of each path turned as the rule of even and odd fills them, so that every
 * hole stays open; open parts whose ends meet joined; and lines that lie on other
 * lines taken away, so that the laser doesn't run along a line twice: a part that
 * others cover along its whole length, such as an outline drawn twice or a short line
 * on a long one, and the stretches of an open line that run along another. A line
 * that merely crosses or touches another stays, and so does one of other work: the
 * outline that cuts a part out never goes for the engraving of the same shape, nor an
 * engraved area for the outlines round it. Plain functions, for the window and the
 * chat alike.
 */
import { heldPins } from "./constraints.ts";
import { joinParts, worldParts, worldStyle } from "./join.ts";
import {
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  layerHolding,
  processOf,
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
import { type Bounds, boundsOf, toSegment } from "./region.ts";
import { JOIN_TOLERANCE } from "./rings.ts";
import { evenOddParts } from "./winding.ts";

/** The widest angle in degrees between two lines at which one still runs along the other. */
const ALONG = 10;
const ALONG_SINE = Math.sin((ALONG * Math.PI) / 180);

/** How many tolerances long a stretch of a line along another is, at least, to be cut away. */
const STRETCH = 4;

/** The most points that the lines are looked at by, so that a huge drawing stays quick. */
const MOST_POINTS = 400_000;

/**
 * What is done with a path, as far as its lines take the place of others: only lines of
 * the same key do, which tells what is made from what only helps. `lines` where the
 * laser or the blade follows them, so that one line of several is enough; `paint` where
 * they are drawn, so that the upper covers the lower; `area` where what they enclose is
 * made, which other outlines round it never make.
 */
interface Work {
  readonly key: string;
  readonly kind: "lines" | "paint" | "area";
  /** Whether the path stays as it is, as a locked one does, though others go for it. */
  readonly fixed: boolean;
}

/** What is done with a path of a document. */
function workOf(document: Document, path: DrawObject): Work {
  const process = processOf(document, path.id);
  const { cutMode, visible } = layerHolding(document, path.id);
  // A helper, an area kept free and what lies on a hidden layer are never made, so that
  // none of them takes the place of a line that is.
  const unmade = path.reserved ? "reserved " : path.helper ? "helper " : "";
  const work = `${visible ? "" : "hidden "}${unmade}${process}`;
  const fixed = path.locked === true;
  if (process === "cut" || process === "score") {
    // Whatever their colours; but a kiss cut isn't one through the backing.
    return { key: `${work} ${cutMode ?? ""}`, kind: "lines", fixed };
  }
  const { fill, stroke, strokeWidth, gradient } = path.style;
  const filled = fill !== null || Boolean(gradient);
  if (process === "engrave-vector" && !filled) {
    return { key: work, kind: "lines", fixed };
  }
  const style = [fill, stroke, strokeWidth, gradient ?? null];
  return {
    key: `${work} ${JSON.stringify(style)}`,
    kind: filled ? "area" : process === "none" ? "lines" : "paint",
    fixed,
  };
}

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

/**
 * A part from one point along it to another, as an open part with the handles of its
 * curves; null where the two are the same place, as the end of a segment and the start of
 * the next are.
 */
function partBetween(part: Draft, from: Sample, to: Sample): Draft | null {
  const pieces: Piece[] = [];
  for (let segment = from.segment; segment <= to.segment; segment += 1) {
    const t0 = segment === from.segment ? from.t : 0;
    const t1 = segment === to.segment ? to.t : 1;
    if (t1 - t0 > 1e-9) {
      pieces.push(pieceBetween(pieceOf(part, segment), t0, t1));
    }
  }
  const last = pieces.at(-1);
  if (!last) {
    return null;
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
  anchors.push({ at: last[3], ...(last[4] ? {} : { in: last[2] }) });
  return { closed: false, anchors };
}

/** A short line of a part, with the part it belongs to. */
interface Edge {
  readonly a: Point;
  readonly b: Point;
  readonly owner: number;
}

/** How many cells of the grid lie one under the other, by which a cell has one number. */
const CELLS_DOWN = 2 ** 26;

/** The short lines of the parts sorted into the cells of a grid, so that those near a point are found quickly. */
class Edges {
  readonly #cells = new Map<number, Edge[]>();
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
        const key = x * CELLS_DOWN + y;
        const cell = this.#cells.get(key);
        if (cell) {
          cell.push(edge);
        } else {
          this.#cells.set(key, [edge]);
        }
      }
    }
  }

  /** Whether a test passes one of the lines in the cells within a reach of a point, asked until one does. */
  some([x, y]: Point, reach: number, test: (edge: Edge) => boolean): boolean {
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
        for (const edge of this.#cells.get(cx * CELLS_DOWN + cy) ?? []) {
          if (test(edge)) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

/**
 * Which parts come within a reach of another of the same work, by their boxes: only
 * those can lie on others, so that the many shapes of a drawing that stand apart cost
 * no look at their points.
 */
function nearOthers(
  parts: readonly { readonly part: Draft; readonly work: Work }[],
  reach: number,
): boolean[] {
  const near = parts.map(() => false);
  const boxes = parts.map(({ part, work }, index) => {
    // The handles too, between which and the points each curve lies.
    const { x, y, width, height } = boundsOf([
      part.anchors.flatMap(({ at, in: before, out }) => [
        at,
        before ?? at,
        out ?? at,
      ]),
    ]) as Bounds;
    return {
      index,
      key: work.key,
      left: x - reach,
      top: y - reach,
      right: x + width,
      bottom: y + height,
    };
  });
  boxes.sort((one, other) => one.left - other.left);
  // The boxes that reach at least to where the next begins.
  let open: typeof boxes = [];
  for (const box of boxes) {
    open = open.filter((other) => other.right >= box.left);
    for (const other of open) {
      if (
        other.key === box.key &&
        other.top <= box.bottom &&
        box.top <= other.bottom
      ) {
        near[other.index] = true;
        near[box.index] = true;
      }
    }
    open.push(box);
  }
  return near;
}

/** A part of a path, with the path that it belongs to and the points along it. */
interface Line {
  readonly owner: number;
  readonly part: Draft;
  readonly work: Work;
  readonly samples: readonly Sample[];
  gone: boolean;
}

/**
 * The parts of paths with the lines that lie on others of the same work taken away: from
 * the top down, each part that others cover along its whole length, a closed part only
 * by closed parts, so that no hole is lost; then the stretches of open parts that run
 * along another for at least STRETCH tolerances, each cut where the other line ends. An
 * area goes only where another path above it is the same. How many of each.
 */
function withoutDoubles(
  paths: readonly (readonly Draft[])[],
  works: readonly Work[],
  tolerance: number,
): { paths: Draft[][]; duplicates: number; overlaps: number } {
  const all = paths.flatMap((parts, owner) =>
    parts.map((part) => ({ owner, part, work: works[owner] as Work })),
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
    lines.push({
      owner,
      part,
      work: works[owner] as Work,
      samples,
      gone: false,
    });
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
  // Those that no other comes near stay as they are, without a look at their points.
  const near = nearOthers(all, 2 * (tolerance + step));
  all.forEach(({ owner, part, work }, index) => {
    if (near[index]) {
      add(owner, part);
    } else {
      lines.push({ owner, part, work, samples: [], gone: false });
    }
  });
  /**
   * Whether a point of a line lies on another line of its work that runs along it, or on
   * the one given; where lines are drawn, only on one above it, so that nothing between
   * them shows that didn't.
   */
  const covers = (index: number, by?: number) => {
    const line = lines[index] as Line;
    const { samples } = line;
    const takes = (other: number) =>
      by === undefined
        ? other !== index && (line.work.kind === "lines" || other > index)
        : other === by;
    return (sample: Sample, at: number): boolean => {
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
      return edges.some(sample.at, tolerance, ({ a, b, owner }) => {
        const other = lines[owner] as Line;
        if (
          !takes(owner) ||
          other.gone ||
          other.work.key !== line.work.key ||
          (line.part.closed && !other.part.closed) ||
          toSegment(sample.at, a, b) > tolerance
        ) {
          return false;
        }
        const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
        const size = Math.hypot(ex, ey);
        // A point alone has no way to run; it lies on whatever it lies on.
        return (
          ways.length === 0 ||
          ways.some(
            ([wx, wy]) => Math.abs(wx * ey - wy * ex) <= ALONG_SINE * size,
          )
        );
      });
    };
  };
  /** Whether a line lies along others of its work, or along the one given, all the way. */
  const wholly = (index: number, by?: number): boolean =>
    (lines[index] as Line).samples.every(covers(index, by));
  /**
   * Where a stretch along another line starts or ends on a straight piece: at the point
   * of the piece nearest to a corner or an end of the other line, if one lies within a
   * tolerance of it, else at the point along the line, which lies up to a step off.
   */
  const snapped = (index: number, sample: Sample): Sample => {
    const line = lines[index] as Line;
    const piece = pieceOf(line.part, sample.segment);
    if (!piece[4]) {
      return sample;
    }
    const [a, , , b] = piece;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const squared = Math.max(dx * dx + dy * dy, 1e-12);
    let best = sample;
    let nearest = tolerance + step;
    corners.some(sample.at, nearest, ({ a: [cx, cy], owner }) => {
      const other = lines[owner] as Line;
      if (owner !== index && !other.gone && other.work.key === line.work.key) {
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
      return false;
    });
    return best;
  };
  let duplicates = 0;
  const take = (index: number) => {
    (lines[index] as Line).gone = true;
    duplicates += 1;
  };
  /** The lines with the same outline as one, each of the two wholly along the other. */
  const twinsOf = (index: number): number[] => {
    const { samples, part, work } = lines[index] as Line;
    const found = new Set<number>();
    edges.some((samples[0] as Sample).at, tolerance, ({ owner }) => {
      const other = lines[owner] as Line;
      if (
        owner !== index &&
        !other.gone &&
        other.work.key === work.key &&
        other.part.closed === part.closed
      ) {
        found.add(owner);
      }
      return false;
    });
    return [...found].filter(
      (other) => wholly(index, other) && wholly(other, index),
    );
  };
  // The areas: a part twice in its own path goes once, and a path goes for one above it
  // that is the same in all its parts, never for neighbours that each lie along a side.
  let first = 0;
  const owned = paths.map((parts) => {
    const own = parts.map((_, at) => first + at);
    first += parts.length;
    return own;
  });
  const stay = (owner: number) =>
    (owned[owner] as number[]).filter((index) => !(lines[index] as Line).gone);
  const areas = [...works.keys()].filter((owner) => {
    const { kind, fixed } = works[owner] as Work;
    return kind === "area" && !fixed;
  });
  for (const owner of areas) {
    for (const index of owned[owner] as number[]) {
      if (
        near[index] &&
        twinsOf(index).some((twin) => (lines[twin] as Line).owner === owner)
      ) {
        take(index);
      }
    }
  }
  for (const owner of areas) {
    const own = stay(owner);
    if (own.length === 0 || !own.every((index) => near[index])) {
      continue;
    }
    // The paths above that hold a twin of each part so far, and no part beside them.
    let same: number[] | null = null;
    for (const index of own) {
      const above = twinsOf(index).map((twin) => (lines[twin] as Line).owner);
      same = (same ?? above).filter(
        (other) =>
          other > owner &&
          above.includes(other) &&
          stay(other).length === own.length,
      );
      if (same.length === 0) {
        break;
      }
    }
    if (same && same.length > 0) {
      own.forEach(take);
    }
  }
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const { work } = lines[index] as Line;
    if (near[index] && work.kind !== "area" && !work.fixed && wholly(index)) {
      take(index);
    }
  }
  let overlaps = 0;
  const count = lines.length;
  for (let index = count - 1; index >= 0; index -= 1) {
    const line = lines[index] as Line;
    if (
      !near[index] ||
      line.gone ||
      line.part.closed ||
      line.work.kind === "area" ||
      line.work.fixed
    ) {
      continue;
    }
    const on = line.samples.map(covers(index));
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
      const left =
        first > at &&
        (to.segment > from.segment ||
          (to.segment === from.segment && to.t > from.t))
          ? partBetween(line.part, from, to)
          : null;
      if (left) {
        add(line.owner, left);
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

/** The parts of paths cleaned, and what that did; a locked path stays as it is. */
function cleaned(
  document: Document,
  paths: readonly (DrawObject & { kind: "path" })[],
  tolerance: number,
): {
  inputs: Draft[][];
  parts: Draft[][];
  turns: number[];
  joins: number[];
  done: Cleaned;
} {
  const works = paths.map((path) => workOf(document, path));
  const joins: number[] = [];
  const joined = paths.map((path, index) => {
    const parts = worldParts(path);
    const made = works[index]?.fixed
      ? { parts, joins: 0 }
      : joinParts(parts, tolerance);
    joins.push(made.joins);
    return made.joins > 0 ? made.parts : parts;
  });
  const single = withoutDoubles(joined, works, tolerance);
  const turns: number[] = [];
  const parts = single.paths.map((each, index) => {
    const made = works[index]?.fixed
      ? { parts: each, turned: 0 }
      : evenOddParts(each);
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
  return cleaned(document, pathsOf(document, ids), tolerance).done;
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
  const { inputs, parts, joins, turns, done } = cleaned(
    document,
    paths,
    tolerance,
  );
  if (done.turned + done.joined + done.duplicates + done.overlaps === 0) {
    return null;
  }
  const removed: Id[] = [];
  const operations: Operation[] = paths.flatMap((path, index): Operation[] => {
    const made = parts[index] as Draft[];
    const before = inputs[index] as Draft[];
    const same =
      (joins[index] as number) === 0 &&
      (turns[index] as number) === 0 &&
      made.length === before.length &&
      made.every((part, at) => part === before[at]);
    if (!same && made.length === 0) {
      removed.push(path.id);
      return [{ type: "remove-object", id: path.id }];
    }
    return same
      ? []
      : [
          {
            type: "update-object",
            id: path.id,
            patch: {
              d: toPathData(made),
              transform: IDENTITY,
              ...worldStyle(path),
              generator: undefined,
              constraints: undefined,
            },
          },
        ];
  });
  return {
    label: `Clean up ${paths.filter((path) => !path.locked).length} path(s)`,
    operations: heldPins(document, operations),
    done,
    removed,
  };
}
