/**
 * The job of the laser: how long it runs, and in which order it cuts. The time is
 * an estimate from the laser of each layer: lines at their speed as often as they
 * run, an engraved area line by line at the lines per mm of its picture or of the
 * machine, and the moves between the objects at the speed the head travels without
 * burning. A cut goes inside out, the holes of a part before the part, which would
 * fall and move once cut free; and from each part to the nearest next, which keeps
 * the moves short.
 */
import { boxOf, boxSeen } from "./check.ts";
import { DOTS_PER_MM, linesOf } from "./dither.ts";
import { outlineLength } from "./length.ts";
import { type Machine, machineOf } from "./machines.ts";
import { type Laser, laserOn } from "./materials.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  type Process,
  withoutHelpers,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** How fast the head moves without burning, in mm/s. */
export const TRAVEL_SPEED = 400;

/** The space between the lines of an engraved area, in mm, where nothing names the lines per mm. */
export const LINE_SPACING = 1 / DOTS_PER_MM;

/** The laser of a process where its layer has none, as a material starts. */
const START: Record<Process, Laser> = {
  cut: { power: 60, speed: 10, passes: 1 },
  score: { power: 15, speed: 150, passes: 1 },
  "engrave-vector": { power: 20, speed: 300, passes: 1 },
  "engrave-raster": { power: 25, speed: 350, passes: 1 },
  "print-and-cut": { power: 60, speed: 10, passes: 1 },
  none: { power: 0, speed: 1, passes: 0 },
};

/** The time of a job in seconds, of each process, and of the moves between the objects. */
export interface JobTime {
  readonly seconds: number;
  readonly processes: readonly {
    readonly process: Process;
    readonly seconds: number;
  }[];
  readonly travel: number;
}

const middle = (box: { x: number; y: number; width: number; height: number }) =>
  [box.x + box.width / 2, box.y + box.height / 2] as const;

/** The times and the orders found, by document, which never changes once made. */
const times = new WeakMap<
  Document,
  { readonly own: readonly Machine[]; readonly time: JobTime }
>();
/** No machines of the user's own, one list for all, so that the times found are kept. */
const NONE: readonly Machine[] = [];
const orders = new WeakMap<
  Document,
  { label: string; operations: Operation[] } | null
>();
/**
 * The order reckoned last, and what of the document it depends on: the id, the list
 * and the objects of each layer that cuts. A step that changes none of them, as each
 * step of a drawing whose cuts stay, keeps it, where the inspector asked it of each
 * new document and a large drawing took a tenth of a second for it.
 */
let lastOrder: {
  readonly of: readonly unknown[];
  readonly edit: { label: string; operations: Operation[] } | null;
} | null = null;

/** What of a document its order of the cuts depends on. */
function orderInputs(document: Document): unknown[] {
  const inputs: unknown[] = [];
  for (const layer of document.layers) {
    if (layer.process === "cut") {
      inputs.push(layer.id, layer.objects);
      for (const id of layer.objects) {
        inputs.push(document.objects[id]);
      }
    }
  }
  return inputs;
}

/**
 * How long the laser runs the document, by the laser of each layer: an engraved area
 * at the lines per mm of its picture, else at those of the machine of the artboard,
 * one of xTool's or of the user's own.
 */
export function jobTime(
  document: Document,
  own: readonly Machine[] = NONE,
): JobTime {
  const known = times.get(document);
  if (known?.own === own) {
    return known.time;
  }
  const time = timeOf(document, own);
  times.set(document, { own, time });
  return time;
}

/**
 * Takes the time of a document as jobTime gave it elsewhere for the same one, by the
 * machines of xTool alone; what is known already stays.
 */
export function seedJobTime(document: Document, time: JobTime): void {
  if (!times.has(document)) {
    times.set(document, { own: NONE, time });
  }
}

function timeOf(document: Document, own: readonly Machine[]): JobTime {
  const machine = machineOf(document.artboard, own);
  const shown = withoutHelpers(document);
  const byProcess = new Map<Process, number>();
  let travel = 0;
  let at: readonly [number, number] = [0, 0];
  for (const layer of shown.layers.filter((each) => each.visible)) {
    for (const id of layer.objects) {
      const object = shown.objects[id] as DrawObject;
      const process = object.process ?? layer.process;
      const box = boxOf(object);
      if (process === "none" || !box) {
        continue;
      }
      const laser = laserOn(layer, process) ?? START[process];
      // An area is engraved line by line; a line is run along.
      const area =
        process === "engrave-raster" ||
        (process === "engrave-vector" && object.style.fill !== null);
      // At the lines per cm of the layer, which xTool Studio engraves at; without them a
      // picture at its own lines, and a filled shape at the machine's.
      const lines = laser.lines
        ? laser.lines / 10
        : object.kind === "image" && object.raster
          ? linesOf(object.raster, machine)
          : (machine?.linesPerMm ?? DOTS_PER_MM);
      const length = area
        ? (box.width + 2) * Math.ceil(box.height * lines - 1e-9)
        : (outlineLength(object) ?? 0);
      // A picture by dots, as the diode and the fiber laser engrave it, takes as long as
      // its dots burn, whatever the speed says.
      const seconds =
        (area && object.kind === "image" && laser.dot && laser.dpi
          ? box.width * box.height * (laser.dpi / 25.4) ** 2 * laser.dot * 1e-6
          : length / laser.speed) * laser.passes;
      byProcess.set(process, (byProcess.get(process) ?? 0) + seconds);
      const next = middle(box);
      travel += Math.hypot(next[0] - at[0], next[1] - at[1]);
      at = next;
    }
  }
  const processes = [...byProcess].map(([process, seconds]) => ({
    process,
    seconds,
  }));
  const moves = travel / TRAVEL_SPEED;
  return {
    seconds: processes.reduce((sum, each) => sum + each.seconds, 0) + moves,
    processes,
    travel,
  };
}

/** A time as people say it: 45 s, 3 min 20 s, 1 h 5 min. */
export function spokenTime(seconds: number): string {
  const whole = Math.max(1, Math.round(seconds));
  if (whole < 60) {
    return `${whole} s`;
  }
  const minutes = Math.floor(whole / 60);
  if (minutes < 60) {
    return `${minutes} min ${whole % 60} s`;
  }
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * A grid over places, which finds what lies near a place by its cell rather than by a
 * look at everything: each cell as wide as the places are far apart on average. The
 * numbers of the things in each cell lie in one list, cell after cell, as the grid is
 * made once for the things it holds and never takes new ones.
 */
class Cells {
  readonly left: number;
  readonly top: number;
  readonly size: number;
  readonly columns: number;
  readonly rows: number;
  /** Where the numbers of each cell start in `numbers`, row by row; one more at the end. */
  readonly starts: Int32Array;
  /** The numbers of the things in each cell, cell after cell, each cell's in the order put. */
  readonly numbers: Int32Array;

  /**
   * A grid over the area from left, top to right, bottom, for about a count of things,
   * with the numbers that each cell holds: `cellsOf` puts each number into the cells of
   * its place or box through `into`, once to count and once to put.
   */
  constructor(
    left: number,
    top: number,
    right: number,
    bottom: number,
    count: number,
    cellsOf: (
      cells: Cells,
      into: (cell: number, number: number) => void,
    ) => void,
  ) {
    const side = Math.ceil(Math.sqrt(count));
    this.left = left;
    this.top = top;
    // An area of no size takes cells of 1 mm, all of it in the first.
    this.size = Math.max(right - left, bottom - top) / side || 1;
    this.columns = Math.floor((right - left) / this.size) + 1;
    this.rows = Math.floor((bottom - top) / this.size) + 1;
    const starts = new Int32Array(this.columns * this.rows + 1);
    cellsOf(this, (cell) => {
      starts[cell + 1] = (starts[cell + 1] as number) + 1;
    });
    for (let cell = 1; cell < starts.length; cell += 1) {
      starts[cell] = (starts[cell] as number) + (starts[cell - 1] as number);
    }
    const numbers = new Int32Array(starts[starts.length - 1] as number);
    const filled = starts.slice(0, -1);
    cellsOf(this, (cell, number) => {
      numbers[filled[cell] as number] = number;
      filled[cell] = (filled[cell] as number) + 1;
    });
    this.starts = starts;
    this.numbers = numbers;
  }

  /** The column of a place across, which may lie outside the grid. */
  column(x: number): number {
    return Math.floor((x - this.left) / this.size);
  }

  /** The row of a place down, which may lie outside the grid. */
  row(y: number): number {
    return Math.floor((y - this.top) / this.size);
  }

  /** The cell of a column and a row, row by row; -1 outside the grid. */
  cell(column: number, row: number): number {
    return column < 0 || row < 0 || column >= this.columns || row >= this.rows
      ? -1
      : row * this.columns + column;
  }
}

/** The smallest and the largest of numbers, of each count of them. */
function span(count: number, value: (at: number) => number): [number, number] {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (let at = 0; at < count; at += 1) {
    low = Math.min(low, value(at));
    high = Math.max(high, value(at));
  }
  return [low, high];
}

/** Boxes side by side, each its x, y, width and height at its number. */
interface Boxes {
  readonly count: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly width: Float64Array;
  readonly height: Float64Array;
}

/** Whether one box lies within another, as a hole lies in its part. */
function within(boxes: Boxes, inner: number, outer: number): boolean {
  const { x, y, width, height } = boxes;
  const ix = x[inner] as number;
  const iy = y[inner] as number;
  const iw = width[inner] as number;
  const ih = height[inner] as number;
  const ox = x[outer] as number;
  const oy = y[outer] as number;
  const ow = width[outer] as number;
  const oh = height[outer] as number;
  return (
    ix >= ox &&
    iy >= oy &&
    ix + iw <= ox + ow &&
    iy + ih <= oy + oh &&
    iw * ih < ow * oh
  );
}

/**
 * How many of the other boxes each box lies in. A box that holds another covers its
 * corner, so only those in the cell of the corner are looked at.
 */
function depthsOf(boxes: Boxes): Int32Array {
  const { count, x, y, width, height } = boxes;
  const [left] = span(count, (at) => x[at] as number);
  const [top] = span(count, (at) => y[at] as number);
  const [, right] = span(
    count,
    (at) => (x[at] as number) + (width[at] as number),
  );
  const [, bottom] = span(
    count,
    (at) => (y[at] as number) + (height[at] as number),
  );
  const cells = new Cells(left, top, right, bottom, count, (grid, into) => {
    for (let number = 0; number < count; number += 1) {
      const across = grid.column(
        (x[number] as number) + (width[number] as number),
      );
      const down = grid.row((y[number] as number) + (height[number] as number));
      for (let row = grid.row(y[number] as number); row <= down; row += 1) {
        for (
          let column = grid.column(x[number] as number);
          column <= across;
          column += 1
        ) {
          into(row * grid.columns + column, number);
        }
      }
    }
  });
  const { starts, numbers } = cells;
  const depths = new Int32Array(count);
  for (let number = 0; number < count; number += 1) {
    const cell = cells.cell(
      cells.column(x[number] as number),
      cells.row(y[number] as number),
    );
    let depth = 0;
    const end = starts[cell + 1] as number;
    for (let at = starts[cell] as number; at < end; at += 1) {
      const other = numbers[at] as number;
      if (other !== number && within(boxes, number, other)) {
        depth += 1;
      }
    }
    depths[number] = depth;
  }
  return depths;
}

/** A grid of the places not taken yet, each in the cell where it lies. */
function placesGrid(
  xs: Float64Array,
  ys: Float64Array,
  taken: Uint8Array,
  count: number,
): Cells {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let number = 0; number < xs.length; number += 1) {
    if (!taken[number]) {
      x0 = Math.min(x0, xs[number] as number);
      x1 = Math.max(x1, xs[number] as number);
      y0 = Math.min(y0, ys[number] as number);
      y1 = Math.max(y1, ys[number] as number);
    }
  }
  return new Cells(x0, y0, x1, y1, count, (grid, into) => {
    for (let number = 0; number < xs.length; number += 1) {
      if (!taken[number]) {
        into(
          grid.row(ys[number] as number) * grid.columns +
            grid.column(xs[number] as number),
          number,
        );
      }
    }
  });
}

/**
 * The nearest place found so far from where the head is, the first of equally near
 * ones: its number and its distance, as Math.hypot measures it. A place is measured
 * only where the square of its distance doesn't put it further than the nearest found
 * already, and a cell is looked into only where its nearest edge doesn't: both by a
 * margin far beyond what the rounding of the numbers can make, so that the same place
 * is found as when each is measured.
 */
class Nearest {
  x = 0;
  y = 0;
  best = -1;
  distance = Number.POSITIVE_INFINITY;
  /** The square of the distance and its margin, beyond which a place is further for sure; infinite where it would leave the range of the numbers. */
  square = Number.POSITIVE_INFINITY;

  /** From a place anew, nothing found yet. */
  from(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.best = -1;
    this.distance = Number.POSITIVE_INFINITY;
    this.square = Number.POSITIVE_INFINITY;
  }

  /** Measures a place, which is nearest where no other is nearer, of equally near the first. */
  look(xs: Float64Array, ys: Float64Array, number: number): void {
    const dx = (xs[number] as number) - this.x;
    const dy = (ys[number] as number) - this.y;
    if (dx * dx + dy * dy > this.square) {
      return;
    }
    const far = Math.hypot(dx, dy);
    if (far < this.distance || (far === this.distance && number < this.best)) {
      this.best = number;
      this.distance = far;
      this.square =
        far > 1e-100 && far < 1e100
          ? far * far * (1 + 1e-9)
          : Number.POSITIVE_INFINITY;
    }
  }

  /**
   * Whether a cell of a grid may hold a place nearer than the nearest found: its edges
   * widened by `slack`, which covers a place that the rounding put into it from beyond.
   */
  mayHold(cells: Cells, column: number, row: number, slack: number): boolean {
    const left = cells.left + column * cells.size - slack;
    const right = cells.left + (column + 1) * cells.size + slack;
    const top = cells.top + row * cells.size - slack;
    const bottom = cells.top + (row + 1) * cells.size + slack;
    const dx =
      this.x < left ? left - this.x : this.x > right ? this.x - right : 0;
    const dy =
      this.y < top ? top - this.y : this.y > bottom ? this.y - bottom : 0;
    return !(dx * dx + dy * dy > this.square);
  }
}

/**
 * The places in the order that a head takes them from a start, each time to the
 * nearest one left, the first of equally near ones: their numbers. From a place in
 * the grid, the rings of cells around it are looked through until a ring lies further
 * out than the nearest found, by two cells, so that a place that the rounding put one
 * cell off is still seen; from a place outside the grid, such as the start, all are
 * looked at. The grid of the places left is made again, coarser, each time half of
 * them are taken, so that the rings looked through stay few.
 */
function nearestFirst(
  xs: Float64Array,
  ys: Float64Array,
  start: readonly [number, number],
): Int32Array {
  const count = xs.length;
  const order = new Int32Array(count);
  const taken = new Uint8Array(count);
  const nearest = new Nearest();
  let [atX, atY] = start;
  let cells = placesGrid(xs, ys, taken, count);
  let built = count;
  for (let remaining = count; remaining > 0; remaining -= 1) {
    if (remaining * 2 <= built) {
      cells = placesGrid(xs, ys, taken, remaining);
      built = remaining;
    }
    const { columns, rows, size, starts, numbers } = cells;
    const column = cells.column(atX);
    const row = cells.row(atY);
    nearest.from(atX, atY);
    if (cells.cell(column, row) < 0) {
      for (let number = 0; number < count; number += 1) {
        if (!taken[number]) {
          nearest.look(xs, ys, number);
        }
      }
    } else {
      // Far more than the rounding of a place into its cell, a millionth of a cell.
      const slack =
        1e-6 * size +
        1e-9 *
          (Math.abs(cells.left) +
            Math.abs(cells.top) +
            size * (columns + rows) +
            Math.abs(atX) +
            Math.abs(atY));
      const last = Math.max(column, columns - 1 - column, row, rows - 1 - row);
      for (
        let ring = 0;
        ring <= last && (ring - 2) * size <= nearest.distance;
        ring += 1
      ) {
        const down = Math.min(rows - 1, row + ring);
        for (let y = Math.max(0, row - ring); y <= down; y += 1) {
          // The top and the bottom row of the ring whole, of the others both ends.
          const step = y === row - ring || y === row + ring ? 1 : 2 * ring;
          for (let x = column - ring; x <= column + ring; x += step) {
            if (x >= 0 && x < columns && nearest.mayHold(cells, x, y, slack)) {
              const cell = y * columns + x;
              const end = starts[cell + 1] as number;
              for (let at = starts[cell] as number; at < end; at += 1) {
                const number = numbers[at] as number;
                if (!taken[number]) {
                  nearest.look(xs, ys, number);
                }
              }
            }
          }
        }
      }
    }
    const best = nearest.best;
    order[count - remaining] = best;
    taken[best] = 1;
    atX = xs[best] as number;
    atY = ys[best] as number;
  }
  return order;
}

/**
 * The order of the objects of a layer that cuts: those inside others first, the
 * deepest first, and among each depth from the nearest to the next, beginning at the
 * origin. The time grows with the number of the objects, not with its square: a grid
 * of cells finds the boxes that may hold a box, and the nearest next.
 */
export function cutOrder(document: Document, ids: readonly Id[]): Id[] {
  const found: Id[] = [];
  // Those without a box keep their place, after the others.
  const boxless: Id[] = [];
  const boxes = {
    x: new Float64Array(ids.length),
    y: new Float64Array(ids.length),
    width: new Float64Array(ids.length),
    height: new Float64Array(ids.length),
  };
  for (const id of ids) {
    const box = boxSeen(document.objects[id] as DrawObject);
    if (box) {
      boxes.x[found.length] = box.x;
      boxes.y[found.length] = box.y;
      boxes.width[found.length] = box.width;
      boxes.height[found.length] = box.height;
      found.push(id);
    } else {
      boxless.push(id);
    }
  }
  // How many others each lies in, which stays as the others are taken.
  const depths =
    found.length > 0
      ? depthsOf({ count: found.length, ...boxes })
      : new Int32Array(0);
  const order: Id[] = [];
  let at: readonly [number, number] = [0, 0];
  for (const depth of [...new Set(depths)].sort((a, b) => b - a)) {
    const level: number[] = [];
    for (let number = 0; number < found.length; number += 1) {
      if (depths[number] === depth) {
        level.push(number);
      }
    }
    const xs = new Float64Array(level.length);
    const ys = new Float64Array(level.length);
    level.forEach((number, place) => {
      xs[place] =
        (boxes.x[number] as number) + (boxes.width[number] as number) / 2;
      ys[place] =
        (boxes.y[number] as number) + (boxes.height[number] as number) / 2;
    });
    const picked = nearestFirst(xs, ys, at);
    for (const number of picked) {
      order.push(found[level[number] as number] as Id);
    }
    // A depth has a place at least: the head is at its last.
    const end = picked[picked.length - 1] as number;
    at = [xs[end] as number, ys[end] as number];
  }
  return [...order, ...boxless];
}

/** The step that puts each layer that cuts in its order; null where it is in it already. */
export function cutOrderEdit(
  document: Document,
): { label: string; operations: Operation[] } | null {
  if (orders.has(document)) {
    return orders.get(document) as {
      label: string;
      operations: Operation[];
    } | null;
  }
  const of = orderInputs(document);
  const edit =
    lastOrder &&
    lastOrder.of.length === of.length &&
    lastOrder.of.every((input, at) => input === of[at])
      ? lastOrder.edit
      : orderOf(document);
  lastOrder = { of, edit };
  orders.set(document, edit);
  return edit;
}

function orderOf(
  document: Document,
): { label: string; operations: Operation[] } | null {
  const operations: Operation[] = document.layers
    .filter((layer) => layer.process === "cut")
    .flatMap((layer) => {
      // Each move takes the next object to its place; those before it are in theirs,
      // and the others after them in the order of the layer. So the object at the
      // place is the first of the layer not yet placed, found without moving any: a
      // copy of the list moved at each step took seconds for 10,000 cuts.
      const placed = new Set<Id>();
      let first = 0;
      return cutOrder(document, layer.objects).flatMap((id, index) => {
        while (placed.has(layer.objects[first] as Id)) {
          first += 1;
        }
        placed.add(id);
        if (layer.objects[first] === id) {
          return [];
        }
        return [{ type: "move-object" as const, id, layer: layer.id, index }];
      });
    });
  return operations.length > 0
    ? { label: "Order the cuts inside out", operations }
    : null;
}
