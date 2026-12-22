/**
 * The marks that a cut runs through by mistake: a text or a small closed shape that the
 * laser burns onto a part and that reaches a little over the part's edge, into a slot of
 * a finger joint or over a hole, so that the cut takes a piece of it away. Over the
 * outlines as polylines on the artboard, in mm, with a grid of cells that keeps each mark
 * to the outlines beside it.
 *
 * What crosses a cut by design stays out, rather a slip too many than a false alarm: a
 * pattern of many shapes or of many alike, an area with a bleed, which runs over the edge
 * across most of its own width, a mark that lies across several parts, one that covers
 * its part whole, and an ornament round a hole. A plain function, for the tests.
 */
import { type Point, zoneTest } from "./bed.ts";
import type { Line } from "./fabrication.ts";
import type { Id } from "./model.ts";
import { toSegment } from "./region.ts";

/** A text or a shape that the laser burns, by its outlines. */
export interface BurntMark {
  readonly id: Id;
  readonly text: boolean;
  readonly lines: readonly Line[];
}

/** A mark that a cut runs through: the mark, and the part or the hole that it reaches over. */
interface CutMark {
  readonly ids: readonly [Id, Id];
  readonly at: Point;
}

/**
 * How much of a mark lies within the box of its part at the least, as a fraction, and
 * how much within its outline, less, as the slots of a finger joint take much of a line
 * of words along them.
 */
const IN_BOX = 0.6;
const ON_PART = 1 / 3;

/** How far a mark reaches over a cut that counts, in mm: less touches the edge, as a frame along it. */
const REACH = 0.3;

/** The most of a mark that may lie on other parts, as a fraction: more lies across several. */
const ON_OTHERS = 0.1;

/** The least share of a shape's own width or height that its bleed runs over the edge. */
const BLEED = 0.6;

/** The most of a shape that lies beyond the cuts, as a fraction, for it to be a slip. */
const LOST = 0.25;

/** The most outlines of a shape: more are a pattern or a drawing, not a mark to fit in. */
const DRAWING = 24;

/** From how many marks alike on one part on they are a pattern. */
const ALIKE = 6;

/** How finely an outline is tested, in mm, and the most points of a mark. */
const STEP = 0.5;
const MOST_POINTS = 4000;

/** The most points beyond the cuts that look for the one that lies furthest over. */
const MOST_BEYOND = 64;

/** How many edges of an outline share a band, and the most bands. */
const BAND_EDGES = 4;
const MOST_BANDS = 1024;

/** The size of the cells that say which outlines lie beside a mark, in mm. */
const CELL = 20;

/** The least and the greatest x and y of points. */
interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

function boundsOf(points: Iterable<Point>): Bounds {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { left, top, right, bottom };
}

/** Whether two boxes meet. */
const meet = (one: Bounds, two: Bounds) =>
  one.left <= two.right &&
  two.left <= one.right &&
  one.top <= two.bottom &&
  two.top <= one.bottom;

/** Whether a point lies in a box. */
const holds = (box: Bounds, [x, y]: Point) =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

/** The middle of a box. */
const middleOf = (box: Bounds): Point => [
  (box.left + box.right) / 2,
  (box.top + box.bottom) / 2,
];

/** The area of a box. */
const areaOf = (box: Bounds) => (box.right - box.left) * (box.bottom - box.top);

/** An outline to cut, for the many marks that ask about it; what it takes to answer is made at the first. */
class Loop {
  readonly points: readonly Point[];
  readonly box: Bounds;
  #inside: ((point: Point) => boolean) | undefined;
  /** The boxes of its edges in bands across it, so that a small mark looks at the few beside it. */
  #bands: Bounds[][] | undefined;

  constructor(points: readonly Point[]) {
    this.points = points;
    this.box = boundsOf(points);
  }

  inside(point: Point): boolean {
    this.#inside ??= zoneTest([this.points]);
    return holds(this.box, point) && this.#inside(point);
  }

  /** Whether an edge of it passes a box, by the boxes of its edges. */
  passes(box: Bounds): boolean {
    this.#bands ??= this.#banded();
    for (let at = this.#band(box.top); at <= this.#band(box.bottom); at += 1) {
      if ((this.#bands[at] as Bounds[]).some((edge) => meet(edge, box))) {
        return true;
      }
    }
    return false;
  }

  /** How many bands it has. */
  get #count(): number {
    return Math.min(MOST_BANDS, Math.ceil(this.points.length / BAND_EDGES));
  }

  /** The band of a height, the first or the last for one above or below it. */
  #band(y: number): number {
    const { top, bottom } = this.box;
    const share = (y - top) / (bottom - top || 1);
    return Math.max(
      0,
      Math.min(this.#count - 1, Math.floor(share * this.#count)),
    );
  }

  #banded(): Bounds[][] {
    const bands: Bounds[][] = Array.from({ length: this.#count }, () => []);
    this.points.forEach((from, at) => {
      const to = this.points[(at + 1) % this.points.length] as Point;
      const edge = boundsOf([from, to]);
      for (
        let band = this.#band(edge.top);
        band <= this.#band(edge.bottom);
        band += 1
      ) {
        (bands[band] as Bounds[]).push(edge);
      }
    });
    return bands;
  }
}

/** The loop of each outline, kept with it: a check meets most outlines of the last one again. */
const loops = new WeakMap<readonly Point[], Loop>();

function loopOf(points: readonly Point[]): Loop {
  let loop = loops.get(points);
  if (!loop) {
    loop = new Loop(points);
    loops.set(points, loop);
  }
  return loop;
}

/** The box of a mark and what tells marks alike, also turned: how many outlines, points and mm it has. */
interface Shape {
  readonly box: Bounds;
  readonly alike: string;
}

/** The shape of each mark, kept with its outlines. */
const shapes = new WeakMap<readonly Line[], Shape>();

function shapeOf({ lines }: BurntMark): Shape {
  let shape = shapes.get(lines);
  if (!shape) {
    const points = lines.reduce((sum, line) => sum + line.points.length, 0);
    shape = {
      box: boundsOf(lines.flatMap((line) => line.points)),
      alike: `${lines.length} ${points} ${lengthOf(lines).toFixed(1)}`,
    };
    shapes.set(lines, shape);
  }
  return shape;
}

/** How long outlines are, in mm. */
const lengthOf = (lines: readonly Line[]) =>
  lines.reduce(
    (sum, { points, closed }) =>
      points.reduce((along, [x, y], at) => {
        const [toX, toY] =
          points[at + 1] ?? (closed ? (points[0] as Point) : [x, y]);
        return along + Math.hypot(toX - x, toY - y);
      }, sum),
    0,
  );

/** Points along the outlines of a mark, every STEP mm, or further apart along a long one. */
function pointsAlong(lines: readonly Line[]): Point[] {
  const step = Math.max(STEP, lengthOf(lines) / MOST_POINTS);
  const along: Point[] = [];
  for (const { points, closed } of lines) {
    // How far the next point lies from the start of the edge.
    let next = 0;
    for (let at = 0; at < points.length - (closed ? 0 : 1); at += 1) {
      const [x0, y0] = points[at] as Point;
      const [x1, y1] = points[(at + 1) % points.length] as Point;
      const length = Math.hypot(x1 - x0, y1 - y0);
      for (; next < length; next += step) {
        const share = next / length;
        along.push([x0 + (x1 - x0) * share, y0 + (y1 - y0) * share]);
      }
      next -= length;
    }
    if (!closed) {
      along.push(points.at(-1) as Point);
    }
  }
  return along;
}

/** How far a point lies from an outline, in mm. */
const distanceTo = (point: Point, points: readonly Point[]) =>
  points.reduce(
    (least, from, at) =>
      Math.min(
        least,
        toSegment(point, from, points[(at + 1) % points.length] as Point),
      ),
    Infinity,
  );

/** The outlines to cut beside marks, from the smallest to the largest, and which of them lie in each cell. */
class Cuts {
  readonly ids: readonly Id[];
  readonly loops: readonly Loop[];
  /** The outlines whose boxes reach into each cell of a mark, by their places, the smallest first. */
  readonly #cells: ReadonlyMap<number, number[]>;

  constructor(lines: readonly Line[], marks: readonly Bounds[]) {
    // Only the cells of the marks, as most outlines of a large drawing lie beside none.
    const cells = new Map(
      marks.flatMap((box) =>
        cellsOf(box).map((key): [number, number[]] => [key, []]),
      ),
    );
    const beside = lines
      .map((line) => {
        const loop = loopOf(line.points);
        const keys = cellsOf(loop.box).filter((key) => cells.has(key));
        return { id: line.id, loop, keys };
      })
      .filter(({ keys }) => keys.length > 0)
      .sort((one, two) => areaOf(one.loop.box) - areaOf(two.loop.box));
    beside.forEach(({ keys }, at) => {
      for (const key of keys) {
        (cells.get(key) as number[]).push(at);
      }
    });
    this.ids = beside.map(({ id }) => id);
    this.loops = beside.map(({ loop }) => loop);
    this.#cells = cells;
  }

  /** Whether an edge of an outline passes a box. */
  pass(box: Bounds): boolean {
    const asked = new Set<number>();
    for (const key of cellsOf(box)) {
      for (const at of this.#cells.get(key) as number[]) {
        if (!asked.has(at)) {
          asked.add(at);
          const loop = this.loops[at] as Loop;
          if (meet(loop.box, box) && loop.passes(box)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /** The outlines whose boxes may hold a point of a mark, the smallest first. */
  near(point: Point): readonly number[] {
    return this.#cells.get(cellOf(point)) as number[];
  }
}

const cellAt = (value: number) => Math.floor(value / CELL);

/** The key of a cell; two cells that share one, kilometres apart, only look at more outlines. */
const cellKey = (column: number, row: number) => column * 1_000_003 + row;

/** The key of the cell of a point. */
const cellOf = ([x, y]: Point) => cellKey(cellAt(x), cellAt(y));

/**
 * How far beyond a box its cells reach, in mm: far more than the rounding of a point
 * along an edge of it.
 */
const HAIR = 1e-6;

/** The keys of the cells that a box reaches into. */
function cellsOf({ left, top, right, bottom }: Bounds): number[] {
  const keys: number[] = [];
  const [last, lowest] = [cellAt(right + HAIR), cellAt(bottom + HAIR)];
  for (let column = cellAt(left - HAIR); column <= last; column += 1) {
    for (let row = cellAt(top - HAIR); row <= lowest; row += 1) {
      keys.push(cellKey(column, row));
    }
  }
  return keys;
}

/**
 * The marks that a cut runs through by mistake, each with the part that it lies on, or
 * the hole of it that it reaches over, and the place furthest over the cut. The lines
 * are closed outlines to cut; one inside another is its hole, by the rule of even and
 * odd.
 */
export function marksOnCuts(
  marks: readonly BurntMark[],
  lines: readonly Line[],
): CutMark[] {
  const cuts = new Cuts(
    lines,
    marks.map((mark) => shapeOf(mark).box),
  );
  // How many marks of each shape have their middles in the box of a part, looked up by
  // the cells once a mark slips over its cuts.
  let marked: Map<number, BurntMark[]> | undefined;
  const counts = new Map<number, Map<string, number>>();
  const alikeOn = (part: number, shape: string): number => {
    let count = counts.get(part);
    if (!count) {
      marked ??= Map.groupBy(marks, (mark) =>
        cellOf(middleOf(shapeOf(mark).box)),
      );
      count = new Map();
      const around = (cuts.loops[part] as Loop).box;
      for (const mark of cellsOf(around).flatMap(
        (key) => marked?.get(key) ?? [],
      )) {
        const { box, alike } = shapeOf(mark);
        if (holds(around, middleOf(box))) {
          count.set(alike, (count.get(alike) ?? 0) + 1);
        }
      }
      counts.set(part, count);
    }
    return count.get(shape) ?? 0;
  };
  return marks.flatMap((mark): CutMark[] => {
    const { box, alike } = shapeOf(mark);
    // Most marks lie clear of every cut.
    const slip = cuts.pass(box) ? slipOf(mark, box, cuts) : null;
    const place =
      slip && alikeOn(slip.part, alike) < ALIKE ? furthestOf(slip, cuts) : null;
    return place
      ? [{ ids: [mark.id, cuts.ids[place.cut] as Id], at: place.point }]
      : [];
  });
}

/** A point of a mark beyond a cut: that of the outline of its part, or of a hole in it, by its place among the cuts. */
interface Beyond {
  readonly point: Point;
  readonly cut: number;
}

/** How a mark slips over the cuts of the part that it lies on. */
interface Slip {
  readonly part: number;
  readonly beyond: readonly Beyond[];
}

/** How a mark slips over the cuts of the part that it lies on; null where it doesn't, or does so by design. */
function slipOf(mark: BurntMark, box: Bounds, cuts: Cuts): Slip | null {
  if (!mark.text && mark.lines.length > DRAWING) {
    return null;
  }
  const points = pointsAlong(mark.lines);
  // How many points lie within the box of each outline, and within the outline.
  const boxed = new Map<number, number>();
  const held = new Map<number, number>();
  /** The outlines round each point, the innermost first. */
  const rounds = points.map((point) =>
    cuts.near(point).filter((at) => {
      const loop = cuts.loops[at] as Loop;
      if (!holds(loop.box, point)) {
        return false;
      }
      boxed.set(at, (boxed.get(at) ?? 0) + 1);
      const inside = loop.inside(point);
      if (inside) {
        held.set(at, (held.get(at) ?? 0) + 1);
      }
      return inside;
    }),
  );
  // The part is the smallest outline that most of the mark lies on.
  const part = Math.min(
    ...[...held]
      .filter(
        ([at, count]) =>
          count >= points.length * ON_PART &&
          (boxed.get(at) as number) >= points.length * IN_BOX,
      )
      .map(([at]) => at),
  );
  const within = rounds.find((round) => round.includes(part));
  // An outline round it that lies in another is a hole, such as the place of a blank in
  // a jig, where the mark lies on something else.
  if (!within || (within.length - within.indexOf(part)) % 2 === 0) {
    return null;
  }
  let others = 0;
  const beyond: Beyond[] = [];
  rounds.forEach((round, index) => {
    const at = round.indexOf(part);
    const point = points[index] as Point;
    if (at < 0 ? round.length % 2 === 1 : at > 0 && at % 2 === 0) {
      // On another part, beside this one or within a hole of it.
      others += 1;
    } else if (at !== 0) {
      // Beside all parts, or in a hole of this one.
      beyond.push({ point, cut: at < 0 ? part : (round[at - 1] as number) });
    }
  });
  const around = (cuts.loops[part] as Loop).box;
  if (
    beyond.length === 0 ||
    others > beyond.length ||
    others > points.length * ON_OTHERS ||
    // It covers its part whole, as a background or a pattern of words does.
    (box.left <= around.left &&
      box.right >= around.right &&
      box.top <= around.top &&
      box.bottom >= around.bottom) ||
    (!mark.text && byDesign(box, points.length, beyond, part, cuts))
  ) {
    return null;
  }
  return { part, beyond };
}

/** The place of a mark furthest over a cut, among some evenly along it; null where it only touches it. */
function furthestOf({ beyond }: Slip, cuts: Cuts): Beyond | null {
  const every = Math.ceil(beyond.length / MOST_BEYOND);
  let furthest: Beyond | null = null;
  let most = REACH;
  for (const each of beyond.filter((_, index) => index % every === 0)) {
    const reach = distanceTo(each.point, (cuts.loops[each.cut] as Loop).points);
    if (reach > most) {
      furthest = each;
      most = reach;
    }
  }
  return furthest;
}

/** Whether a shape runs over the cuts by design: with a bleed, or round a hole in its own middle. */
function byDesign(
  box: Bounds,
  count: number,
  beyond: readonly Beyond[],
  part: number,
  cuts: Cuts,
): boolean {
  const over = boundsOf(beyond.map(({ point }) => point));
  return (
    beyond.length > count * LOST ||
    over.right - over.left > (box.right - box.left) * BLEED ||
    over.bottom - over.top > (box.bottom - box.top) * BLEED ||
    beyond.some(
      ({ cut }) =>
        cut !== part && (cuts.loops[cut] as Loop).inside(middleOf(box)),
    )
  );
}
