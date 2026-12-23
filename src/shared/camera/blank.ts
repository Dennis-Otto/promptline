/**
 * The exact outline of each blank on a scan of the O1's board, whatever its material:
 * found roughly by its colour or its rim (blank-find.ts), its rim then followed across
 * at full resolution to a fraction of a pixel (blank-edge.ts), and its shape fitted by
 * lines, arcs and smooth curves (blank-fit.ts), with how far the rim lies from it. A
 * click on a blank that the search missed or wasn't sure of finds it by its rim closed
 * round the click. Each stage says what it found as it goes, so that the canvas shows
 * the outlines growing exact. Plain functions, so that the tests run them without a
 * window, and a thread of its own runs them in the app.
 */

import { loopsOf, turning } from "../document/trace.ts";
import {
  ANEW_REACH,
  colourOf,
  type Rim,
  rimAlong,
  rimNear,
  type Stripes,
  type Way,
} from "./blank-edge.ts";
import {
  type BoardLook,
  blankAt,
  type Cells,
  cellsOf,
  type RoughBlank,
  roughBlanks,
} from "./blank-find.ts";
import { type FittedLoop, fitLoop, type Primitive } from "./blank-fit.ts";
import type { Rgba } from "./lens.ts";
import { partAround } from "./material.ts";

/** A point in mm from the corner of the scan. */
export type Point = readonly [number, number];

/** A blank found, in mm from the corner of the scan. */
export interface Blank {
  /** Its outline and its holes, as points no more than 0.01 mm from the shape, outline first. */
  readonly loops: Point[][];
  /** The same as path data: lines, arcs and curves. */
  readonly d: string;
  /** The parts of each loop: lines, arcs and smooth curves. */
  readonly parts: readonly (readonly Primitive[])[];
  /** How far the rim's points lie from the shape, in mm: the root of their mean square, and the largest. */
  readonly rms: number;
  readonly max: number;
  /** Its area in mm², its holes left out. */
  readonly area: number;
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /** Its grey from 0 to 255. */
  readonly grey: number;
  /** Whether it shows the board through it and was found by its rim, as clear acrylic and glass are. */
  readonly clear: boolean;
  /** Whether its rim showed all round and its shape fits it closely; else a click finds it better. */
  readonly sure: boolean;
}

/** What a stage of the search found so far: the outlines of each blank, rough or exact. */
export interface BlankStage {
  readonly stage: "rough" | "rim" | "fitted";
  readonly loops: readonly (readonly (readonly Point[])[])[];
  /** The blanks followed exactly so far, of how many. */
  readonly done: number;
  readonly of: number;
}

/** How long each stage took, in ms. */
export interface BlankTimes {
  readonly rough: number;
  readonly rim: number;
  readonly fit: number;
  readonly total: number;
}

/** What the search gives: the blanks, largest first, and its times. */
export interface BlanksFound {
  readonly blanks: Blank[];
  readonly times: BlankTimes;
}

/** How the blanks are looked for. */
export interface BlankOptions {
  /** The colour of the bare board, as board.ts measures it. */
  readonly board: readonly [number, number, number];
  /** A point in mm on the blank that the user clicked, which is the only one looked for. */
  readonly point?: Point | undefined;
  /** Hears each stage as it is done. */
  readonly progress?: ((stage: BlankStage) => void) | undefined;
  /** The time in ms, for the times of the stages. */
  readonly now?: (() => number) | undefined;
}

/** A blank's rim showed along this share of its outline at least to be sure of it. */
const SURE_SUPPORT = 0.85;
/** …and its shape lies this near its rim, in mm. */
const SURE_RMS = 0.15;
const SURE_MAX = 1.2;
/** How many times as far from its rim as the first fit the second leaves a point, for the first to stay. */
const WORSE = 2;
/** A shape this near all of its rim, in mm, … */
const CLOSE_MAX = 0.2;
/** …which showed along this share of it, needs no other try. */
const CLOSE_SUPPORT = 0.97;
/** How many times nearer its rim the shape of another try lies, to take the place of the first. */
const NEARER = 1.5;
/** A colour this far from the board's, in steps of RGB, is read along its own way; nearer, as grey. */
const OWN_COLOUR = 20;

/** The loops of a rough blank in mm, its material on their right, y down, outline first. */
function roughLoops(blank: RoughBlank, cells: Cells): Point[][] {
  // The blank alone, not all of the board for each of many blanks.
  const part = partAround(blank.cells, cells.width, cells.height, 0);
  const size = cells.step / cells.scale;
  return loopsOf(part.cells, part.width, part.height)
    .map((loop) =>
      loop.map(
        ([x, y]): Point => [(x + part.left) * size, (y + part.top) * size],
      ),
    )
    .sort((one, two) => Math.abs(turning(two)) - Math.abs(turning(one)));
}

/** The mean colour of some cells. */
function meanColour(
  cells: Cells,
  list: readonly number[],
): [number, number, number] {
  const sums = [0, 0, 0];
  for (const at of list) {
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] =
        (sums[channel] as number) + (cells.rgb[at * 3 + channel] as number);
    }
  }
  return sums.map((sum) => sum / Math.max(1, list.length)) as [
    number,
    number,
    number,
  ];
}

/** How far from grey a cell's colour lies, the board's taken off, at which it is colourful. */
const COLOURFUL = 30;
/** The share of a blank's cells that, colourful, make the blank colourful. */
const COLOURFUL_SHARE = 0.05;

/**
 * How a blank's rim is read: along the difference of its colour from the board's, or
 * grey where that is small, and how colourful it is where enough of its cells are, as
 * on coloured material or print.
 */
function wayOf(
  cells: Cells,
  list: readonly number[],
  colour: readonly number[],
  board: readonly number[],
): Way {
  const difference = [0, 1, 2].map(
    (channel) => (colour[channel] as number) - (board[channel] as number),
  ) as [number, number, number];
  const length = Math.hypot(...difference);
  const along =
    length >= OWN_COLOUR
      ? (difference.map((value) => value / length) as [number, number, number])
      : ([1 / 3, 1 / 3, 1 / 3] as [number, number, number]);
  const colourful = colourOf(board as [number, number, number]);
  let many = 0;
  for (const at of list) {
    const rgb = cells.rgb;
    if (
      colourful(
        rgb[at * 3] as number,
        rgb[at * 3 + 1] as number,
        rgb[at * 3 + 2] as number,
      ) >= COLOURFUL
    ) {
      many += 1;
    }
  }
  return {
    along,
    board: board as [number, number, number],
    colourful: many >= COLOURFUL_SHARE * list.length,
  };
}

/** The area of a loop, whichever way it runs. */
function areaOf(loop: readonly Point[]): number {
  return Math.abs(turning(loop)) / 2;
}

/** A blank found roughly: its outline and holes in mm, how its rim is read, its grey, and whether it is clear. */
export interface RoughTrace {
  readonly loops: Point[][];
  readonly way: Way;
  readonly grey: number;
  readonly clear: boolean;
}

/**
 * What the rough search of a scan gives, from which each blank is followed by itself:
 * the blanks, and the stripes of the scanner, which are taken from what a rim reads.
 */
export interface RoughSearch {
  readonly blanks: readonly RoughTrace[];
  readonly stripes: Stripes;
}

/** The blanks on a scan at a scale of pixels per mm found roughly; only the one under `point` where given. */
export function roughSearch(
  photo: Rgba,
  scale: number,
  { board, point }: Pick<BlankOptions, "board" | "point">,
): RoughSearch {
  const { cells, look } = cellsOf(photo, scale, board);
  const found = point
    ? [blankAt(cells, look, point)].filter((each) => each !== null)
    : roughBlanks(cells, look);
  return {
    blanks: found.map((blank): RoughTrace => {
      const colour = meanColour(cells, blank.cells);
      return {
        loops: roughLoops(blank, cells),
        way: wayOf(cells, blank.cells, colour, look.colour),
        grey: Math.round((colour[0] + colour[1] + colour[2]) / 3),
        clear: blank.clear,
      };
    }),
    stripes: { rows: look.rows, columns: look.columns },
  };
}

/** The rims of a blank found roughly, its outline first, each followed at full resolution. */
export function rimsOf(
  photo: Rgba,
  scale: number,
  rough: RoughTrace,
  stripes: Stripes,
): Rim[] {
  return rough.loops.map((loop) =>
    rimAlong(photo, scale, loop, rough.way, stripes),
  );
}

/** How much larger one outline of a blank is at most than another, for both to be of it. */
const LARGER = 1.5;

/** Whether two loops are about as large: a rim that folds onto one side of its blank fits a line well, and is none. */
function alikeLarge(one: readonly Point[], two: readonly Point[]): boolean {
  const [a, b] = [areaOf(one), areaOf(two)];
  return Math.max(a, b) <= LARGER * Math.min(a, b);
}

/** How many points of a rim make a shape at least. */
const LEAST_POINTS = 12;

/** A rim read again, or the one read before where the new one shows too little of it. */
function enough(again: Rim, before: Rim): Rim {
  return [again, before].find(
    (rim) => rim.points.length >= LEAST_POINTS,
  ) as Rim;
}

/** A rim's shape: how it was fitted, and of how many of the rim's points, which showed along what share of it. */
interface Shaped {
  readonly fit: FittedLoop;
  readonly count: number;
  readonly support: number;
}

/**
 * The shape of a rim, fitted, then read once more along the shape so found and fitted
 * again: the second, unless it leaves the rim farther by far, as where it lost a corner
 * that the first had.
 */
function readTwice(
  photo: Rgba,
  scale: number,
  rim: Rim,
  way: Way,
  stripes: Stripes,
): Shaped {
  const shaped = ({ points, support }: Rim): Shaped => ({
    fit: fitLoop(points),
    count: points.length,
    support,
  });
  const first = shaped(rim);
  const second = shaped(
    enough(rimNear(photo, scale, first.fit.polygon, way, stripes), rim),
  );
  return second.fit.rms > first.fit.rms &&
    second.fit.max > WORSE * first.fit.max
    ? first
    : second;
}

/**
 * The shape of a rim. Where it leaves some of the rim, or the rim has gaps, the rim is
 * followed anew from that shape, which is smoother than the cells that it was first
 * followed from: a speck of dust beside a blank draws these out farther than the rim is
 * looked for. That shape takes the place of the first where it lies clearly nearer its rim.
 */
function shapeOf(
  photo: Rgba,
  scale: number,
  rim: Rim,
  way: Way,
  stripes: Stripes,
): Shaped {
  const shaped = readTwice(photo, scale, rim, way, stripes);
  if (shaped.fit.max <= CLOSE_MAX && shaped.support >= CLOSE_SUPPORT) {
    return shaped;
  }
  const anew = rimAlong(
    photo,
    scale,
    shaped.fit.polygon,
    way,
    stripes,
    ANEW_REACH,
  );
  const other = readTwice(photo, scale, enough(anew, rim), way, stripes);
  return other.fit.max * NEARER < shaped.fit.max &&
    other.support >= SURE_SUPPORT &&
    alikeLarge(other.fit.polygon, shaped.fit.polygon)
    ? other
    : shaped;
}

/**
 * A blank from its rims, the outline's first, its shape fitted; null where the scan shows
 * too little of its outline, as a hole that shows is no outline.
 */
export function blankOf(
  photo: Rgba,
  scale: number,
  { loops: found, way, grey, clear }: RoughTrace,
  rims: readonly Rim[],
  stripes: Stripes,
): Blank | null {
  const loops = rims.filter((rim) => rim.points.length >= LEAST_POINTS);
  if (loops.length === 0 || loops[0] !== rims[0]) {
    return null;
  }
  const finals = loops.map((rim) => shapeOf(photo, scale, rim, way, stripes));
  const fitted = finals.map((each) => each.fit);
  const outline = fitted[0]?.polygon as Point[];
  const rough = found[0] as Point[];
  const count = finals.reduce((sum, each) => sum + each.count, 0);
  const rms = Math.sqrt(
    finals.reduce(
      (sum, each) => sum + each.fit.rms * each.fit.rms * each.count,
      0,
    ) / count,
  );
  const max = Math.max(...fitted.map((fit) => fit.max));
  // The share of the places along all its loops where the rim showed, a small hole's
  // few places weighing little.
  const support =
    count / finals.reduce((sum, each) => sum + each.count / each.support, 0);
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return {
    loops: fitted.map((fit) => fit.polygon),
    d: fitted.map((fit) => fit.d).join(" "),
    parts: fitted.map((fit) => fit.parts),
    rms,
    max,
    area:
      areaOf(outline) -
      fitted.slice(1).reduce((sum, fit) => sum + areaOf(fit.polygon), 0),
    box: {
      x: left,
      y: top,
      width: Math.max(...xs) - left,
      height: Math.max(...ys) - top,
    },
    grey,
    clear,
    sure:
      support >= SURE_SUPPORT &&
      rms <= SURE_RMS &&
      max <= SURE_MAX &&
      alikeLarge(outline, rough),
  };
}

/** Blanks traced, in the order that they were found in, without those that showed no rim: the largest first. */
export function largestFirst(traced: readonly (Blank | null)[]): Blank[] {
  return traced
    .filter((blank) => blank !== null)
    .sort((one, two) => two.area - one.area);
}

/** The last stage of a search: the shapes of the blanks found. */
export function fittedStage(blanks: readonly Blank[]): BlankStage {
  return {
    stage: "fitted",
    loops: blanks.map((blank) => blank.loops),
    done: blanks.length,
    of: blanks.length,
  };
}

/**
 * The blanks on a scan at a scale of pixels per mm: each found roughly, its rim then
 * followed exactly and its shape fitted; only the one under `point` where given. The app
 * shares many blanks out among its threads (src/main/blank-work.ts).
 */
export function findBlanks(
  photo: Rgba,
  scale: number,
  options: BlankOptions,
): BlanksFound {
  const now = options.now ?? (() => performance.now());
  const started = now();
  const { blanks: rough, stripes } = roughSearch(photo, scale, options);
  const roughDone = now();
  const loops = rough.map((each) => each.loops);
  const of = rough.length;
  options.progress?.({ stage: "rough", loops: [...loops], done: 0, of });
  const rims = rough.map((each, at) => {
    const own = rimsOf(photo, scale, each, stripes);
    loops[at] = own.map((rim) => rim.points);
    options.progress?.({ stage: "rim", loops: [...loops], done: at + 1, of });
    return own;
  });
  const rimDone = now();
  const blanks = largestFirst(
    rough.map((each, at) =>
      blankOf(photo, scale, each, rims[at] as Rim[], stripes),
    ),
  );
  const fitDone = now();
  options.progress?.(fittedStage(blanks));
  return {
    blanks,
    times: {
      rough: roughDone - started,
      rim: rimDone - roughDone,
      fit: fitDone - rimDone,
      total: fitDone - started,
    },
  };
}

export type { BoardLook };
