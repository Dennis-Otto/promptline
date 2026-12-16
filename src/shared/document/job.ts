/**
 * The job of the laser: how long it runs, and in which order it cuts. The time is
 * an estimate from the laser of each layer: lines at their speed as often as they
 * run, an engraved area line by line at the lines per mm of its picture or of the
 * machine, and the moves between the objects at the speed the head travels without
 * burning. A cut goes inside out, the holes of a part before the part, which would
 * fall and move once cut free; and from each part to the nearest next, which keeps
 * the moves short.
 */
import { boxOf } from "./check.ts";
import { DOTS_PER_MM, linesOf } from "./dither.ts";
import { outlineLength } from "./length.ts";
import { type Machine, machineOf } from "./machines.ts";
import type { Laser } from "./materials.ts";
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
      const laser = layer.laser ?? START[process];
      // An area is engraved line by line; a line is run along.
      const area =
        process === "engrave-raster" ||
        (process === "engrave-vector" && object.style.fill !== null);
      // A picture at its own lines, as it is engraved; a filled shape at the machine's.
      const lines =
        object.kind === "image" && object.raster
          ? linesOf(object.raster, machine)
          : (machine?.linesPerMm ?? DOTS_PER_MM);
      const length = area
        ? (box.width + 2) * Math.ceil(box.height * lines - 1e-9)
        : (outlineLength(object) ?? 0);
      const seconds = (length / laser.speed) * laser.passes;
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

/** Whether one box lies within another, as a hole lies in its part. */
function within(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height &&
    inner.width * inner.height < outer.width * outer.height
  );
}

type Box = { x: number; y: number; width: number; height: number };

/** What a grid holds outside its cells: nothing, and nothing is ever put there. */
const NOWHERE: readonly number[] = Object.freeze([]);

/**
 * A grid over places, which finds what lies near a place by its cell rather than by
 * a look at everything: each cell as wide as the places are far apart on average.
 */
class Cells {
  readonly left: number;
  readonly top: number;
  readonly size: number;
  readonly columns: number;
  readonly rows: number;
  /** The numbers of the things in each cell, row by row, each in the order put. */
  readonly #cells: number[][];

  /** A grid over the area from left, top to right, bottom, for about a count of things. */
  constructor(
    left: number,
    top: number,
    right: number,
    bottom: number,
    count: number,
  ) {
    const side = Math.ceil(Math.sqrt(count));
    this.left = left;
    this.top = top;
    // An area of no size takes cells of 1 mm, all of it in the first.
    this.size = Math.max(right - left, bottom - top) / side || 1;
    this.columns = Math.floor((right - left) / this.size) + 1;
    this.rows = Math.floor((bottom - top) / this.size) + 1;
    this.#cells = Array.from({ length: this.columns * this.rows }, () => []);
  }

  /** The column of a place across, which may lie outside the grid. */
  column(x: number): number {
    return Math.floor((x - this.left) / this.size);
  }

  /** The row of a place down, which may lie outside the grid. */
  row(y: number): number {
    return Math.floor((y - this.top) / this.size);
  }

  /** The numbers in the cell of a column and a row; NOWHERE outside the grid. */
  at(column: number, row: number): readonly number[] {
    return column < 0 || row < 0 || column >= this.columns || row >= this.rows
      ? NOWHERE
      : (this.#cells[row * this.columns + column] as number[]);
  }

  /** Puts a number into the cell of a place, which lies in the grid. */
  put(x: number, y: number, number: number): void {
    (this.at(this.column(x), this.row(y)) as number[]).push(number);
  }

  /** Takes a number out of the cell of a place, where it was put. */
  take(x: number, y: number, number: number): void {
    const cell = this.at(this.column(x), this.row(y)) as number[];
    cell.splice(cell.indexOf(number), 1);
  }

  /** Puts a number into every cell of a box, which lies in the grid. */
  cover(box: Box, number: number): void {
    const right = this.column(box.x + box.width);
    const bottom = this.row(box.y + box.height);
    for (let row = this.row(box.y); row <= bottom; row += 1) {
      for (let column = this.column(box.x); column <= right; column += 1) {
        (this.at(column, row) as number[]).push(number);
      }
    }
  }
}

/** The smallest and the largest of numbers, without spreading them into arguments. */
function span(values: readonly number[]): [number, number] {
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return [low, high];
}

/**
 * How many of the other boxes each box lies in. A box that holds another covers its
 * corner, so only those in the cell of the corner are looked at.
 */
function depthsOf(boxes: readonly Box[]): number[] {
  const [left] = span(boxes.map((box) => box.x));
  const [top] = span(boxes.map((box) => box.y));
  const [, right] = span(boxes.map((box) => box.x + box.width));
  const [, bottom] = span(boxes.map((box) => box.y + box.height));
  const cells = new Cells(left, top, right, bottom, boxes.length);
  boxes.forEach((box, number) => {
    cells.cover(box, number);
  });
  return boxes.map(
    (box, number) =>
      cells
        .at(cells.column(box.x), cells.row(box.y))
        .filter((other) => other !== number && within(box, boxes[other] as Box))
        .length,
  );
}

/** A grid of the places not taken yet, each in the cell where it lies. */
function placesGrid(
  places: readonly (readonly [number, number])[],
  taken: readonly boolean[],
  count: number,
): Cells {
  const left = places.filter((_, number) => !taken[number]);
  const [x0, x1] = span(left.map(([x]) => x));
  const [y0, y1] = span(left.map(([, y]) => y));
  const cells = new Cells(x0, y0, x1, y1, count);
  places.forEach(([x, y], number) => {
    if (!taken[number]) {
      cells.put(x, y, number);
    }
  });
  return cells;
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
  places: readonly (readonly [number, number])[],
  start: readonly [number, number],
): number[] {
  const order: number[] = [];
  const taken = places.map(() => false);
  let at = start;
  let cells = placesGrid(places, taken, places.length);
  let built = places.length;
  for (let remaining = places.length; remaining > 0; remaining -= 1) {
    if (remaining * 2 <= built) {
      cells = placesGrid(places, taken, remaining);
      built = remaining;
    }
    const column = cells.column(at[0]);
    const row = cells.row(at[1]);
    let best = -1;
    let distance = Number.POSITIVE_INFINITY;
    const look = (number: number) => {
      const [px, py] = places[number] as readonly [number, number];
      const far = Math.hypot(px - at[0], py - at[1]);
      if (far < distance || (far === distance && number < best)) {
        best = number;
        distance = far;
      }
    };
    if (cells.at(column, row) === NOWHERE) {
      places.forEach((_, number) => {
        if (!taken[number]) {
          look(number);
        }
      });
    } else {
      const last = Math.max(
        column,
        cells.columns - 1 - column,
        row,
        cells.rows - 1 - row,
      );
      for (
        let ring = 0;
        ring <= last && (ring - 2) * cells.size <= distance;
        ring += 1
      ) {
        for (
          let y = Math.max(0, row - ring);
          y <= Math.min(cells.rows - 1, row + ring);
          y += 1
        ) {
          // The top and the bottom row of the ring whole, of the others both ends.
          const step = y === row - ring || y === row + ring ? 1 : 2 * ring;
          for (let x = column - ring; x <= column + ring; x += step) {
            cells.at(x, y).forEach(look);
          }
        }
      }
    }
    order.push(best);
    taken[best] = true;
    at = places[best] as readonly [number, number];
    cells.take(at[0], at[1], best);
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
  const found = ids.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [{ id, box }] : [];
  });
  // How many others each lies in, which stays as the others are taken.
  const depths = found.length > 0 ? depthsOf(found.map((one) => one.box)) : [];
  const order: Id[] = [];
  let at: readonly [number, number] = [0, 0];
  for (const depth of [...new Set(depths)].sort((a, b) => b - a)) {
    const level = found.filter((_, number) => depths[number] === depth);
    const places = level.map((one) => middle(one.box));
    for (const number of nearestFirst(places, at)) {
      order.push((level[number] as { id: Id }).id);
      at = places[number] as readonly [number, number];
    }
  }
  // Those without a box keep their place, after the others.
  const ordered = new Set(order);
  return [...order, ...ids.filter((id) => !ordered.has(id))];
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
