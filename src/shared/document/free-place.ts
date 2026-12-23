/**
 * The free space of a plate or of a part, where nothing is drawn yet, and a place in it
 * for something of a size: in the middle of the largest free area, as "centred in the
 * free space of the lid" asks, or as near to a side or a corner as the free space lets,
 * with a margin to the edge and to what lies there. Found on a grid of cells, the
 * longer side of the area cut into FREE_CELLS, so to a cell's size. Plain functions,
 * for the chat and the measure of the free rest of a plate alike.
 */
import { zoneTestOf } from "./bed.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  isReserved,
  plateArtboard,
  plateLeft,
  plateTop,
} from "./model.ts";
import { plateObjects } from "./plates.ts";
import { namedOf } from "./refs.ts";
import {
  type Bounds,
  boundsOf,
  moved,
  type Outlines,
  outlinesOf,
  type Point,
  pieceLoops,
  segmentsOf,
} from "./region.ts";
import type { Anchor } from "./scale.ts";

/** Into how many cells the longer side of an area is cut, to find what is free. */
export const FREE_CELLS = 400;

/** The outlines of an object on the artboard: a picture by its frame. */
export function outlinesOfObject(object: DrawObject): Outlines {
  if (object.kind === "image") {
    const corners: Point[] = [
      [0, 0],
      [object.width, 0],
      [object.width, object.height],
      [0, object.height],
    ];
    return {
      loops: [corners.map((corner) => moved(object.transform, corner))],
      lines: [],
    };
  }
  return outlinesOf(object);
}

/** Where along a side an anchor lies: 0 at the start, 0.5 in the middle, 1 at the end. */
function shares(anchor: Anchor): [number, number] {
  const across = anchor.endsWith("left")
    ? 0
    : anchor.endsWith("right")
      ? 1
      : 0.5;
  const down = anchor.startsWith("top")
    ? 0
    : anchor.startsWith("bottom")
      ? 1
      : 0.5;
  return [across, down];
}

/**
 * The cells of an area, each free or taken: by what is drawn there, by lying off the
 * area, as outside a part's outline, in one of its holes or off the material.
 */
export class FreeGrid {
  readonly box: Bounds;
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
  readonly taken: Uint8Array;
  /**
   * The largest free rectangle, and how many cells are taken above and left of each,
   * worked out once until a cell is taken, as a place is looked for again and again.
   */
  #largestKnown: Bounds | null | undefined;
  #sumsKnown: Int32Array | undefined;

  constructor(box: Bounds, cells = FREE_CELLS) {
    this.box = box;
    this.cell = Math.max(box.width, box.height) / cells;
    this.columns = Math.max(1, Math.ceil(box.width / this.cell));
    this.rows = Math.max(1, Math.ceil(box.height / this.cell));
    this.taken = new Uint8Array(this.columns * this.rows);
  }

  /** Takes the cell of a point, where it lies in the grid: on its far edges, the last cell. */
  mark(x: number, y: number): void {
    this.#forget();
    const across = (x - this.box.x) / this.cell;
    const down = (y - this.box.y) / this.cell;
    if (
      across >= 0 &&
      across <= this.columns &&
      down >= 0 &&
      down <= this.rows
    ) {
      const column = Math.min(this.columns - 1, Math.floor(across));
      const row = Math.min(this.rows - 1, Math.floor(down));
      this.taken[row * this.columns + column] = 1;
    }
  }

  /** Forgets what was worked out of the cells, as one is taken. */
  #forget(): void {
    this.#largestKnown = undefined;
    this.#sumsKnown = undefined;
  }

  /** Takes each cell that a line passes, cell by cell along it. */
  markLines(outlines: Outlines): void {
    for (const [from, to] of segmentsOf(outlines)) {
      const steps = Math.max(
        1,
        Math.ceil(
          Math.hypot(to[0] - from[0], to[1] - from[1]) / (this.cell / 2),
        ),
      );
      for (let step = 0; step <= steps; step += 1) {
        const share = step / steps;
        this.mark(
          from[0] + (to[0] - from[0]) * share,
          from[1] + (to[1] - from[1]) * share,
        );
      }
    }
  }

  /**
   * Where closed loops cross the middle of each row of cells, from the left, by the
   * rows that each edge spans, so that a loop of many points costs once, not once
   * for each row.
   */
  #crossings(loops: readonly (readonly Point[])[]): Map<number, number[]> {
    const rows = new Map<number, number[]>();
    for (const loop of loops) {
      loop.forEach((from, at) => {
        const to = loop[(at + 1) % loop.length] as Point;
        const low = Math.min(from[1], to[1]);
        const high = Math.max(from[1], to[1]);
        const first = Math.max(
          0,
          Math.floor((low - this.box.y) / this.cell - 0.5),
        );
        const last = Math.min(
          this.rows - 1,
          Math.ceil((high - this.box.y) / this.cell - 0.5),
        );
        for (let row = first; row <= last; row += 1) {
          const y = this.box.y + (row + 0.5) * this.cell;
          if (from[1] <= y !== to[1] <= y) {
            const list = rows.get(row) ?? [];
            rows.set(row, list);
            list.push(
              from[0] + ((y - from[1]) * (to[0] - from[0])) / (to[1] - from[1]),
            );
          }
        }
      });
    }
    for (const list of rows.values()) {
      list.sort((one, two) => one - two);
    }
    return rows;
  }

  /** The columns of a row between each two crossings, by the middles of the cells. */
  #between(crossings: readonly number[], each: (column: number) => void): void {
    for (let at = 0; at + 1 < crossings.length; at += 2) {
      const start = Math.max(
        0,
        Math.ceil(((crossings[at] as number) - this.box.x) / this.cell - 0.5),
      );
      const end = Math.min(
        this.columns - 1,
        Math.floor(
          ((crossings[at + 1] as number) - this.box.x) / this.cell - 0.5,
        ),
      );
      for (let column = start; column <= end; column += 1) {
        each(column);
      }
    }
  }

  /** Takes what an object draws: the cells along its lines and all that its closed outlines hold. */
  markOutlines(outlines: Outlines): void {
    this.#forget();
    this.markLines(outlines);
    for (const loop of outlines.loops) {
      for (const [row, crossings] of this.#crossings([loop])) {
        this.#between(crossings, (column) => {
          this.taken[row * this.columns + column] = 1;
        });
      }
    }
  }

  /**
   * Keeps only the cells inside an area of closed loops, an outline with its holes, by
   * the rule of even and odd; the cells along its lines are taken too, so that nothing
   * placed touches them.
   */
  keepInside(loops: readonly (readonly Point[])[]): void {
    this.#forget();
    this.markLines({ loops, lines: [] });
    const crossings = this.#crossings(loops);
    const inside = new Uint8Array(this.columns);
    for (let row = 0; row < this.rows; row += 1) {
      inside.fill(0);
      this.#between(crossings.get(row) ?? [], (column) => {
        inside[column] = 1;
      });
      for (let column = 0; column < this.columns; column += 1) {
        if (inside[column] === 0) {
          this.taken[row * this.columns + column] = 1;
        }
      }
    }
  }

  /** Keeps only the cells whose middles a test lets, such as those on the material. */
  keepWhere(inside: (point: Point) => boolean): void {
    this.#forget();
    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        if (
          !inside([
            this.box.x + (column + 0.5) * this.cell,
            this.box.y + (row + 0.5) * this.cell,
          ])
        ) {
          this.taken[row * this.columns + column] = 1;
        }
      }
    }
  }

  /** How many cells are taken above and left of each cell, to tell a free block at once. */
  #sums(): Int32Array {
    if (!this.#sumsKnown) {
      const stride = this.columns + 1;
      const sums = new Int32Array(stride * (this.rows + 1));
      for (let row = 0; row < this.rows; row += 1) {
        for (let column = 0; column < this.columns; column += 1) {
          sums[(row + 1) * stride + column + 1] =
            (this.taken[row * this.columns + column] as number) +
            (sums[row * stride + column + 1] as number) +
            (sums[(row + 1) * stride + column] as number) -
            (sums[row * stride + column] as number);
        }
      }
      this.#sumsKnown = sums;
    }
    return this.#sumsKnown;
  }

  /** The box of cells in mm, the last ones cut to the area's box. */
  #cells(column: number, row: number, columns: number, rows: number): Bounds {
    const x = this.box.x + column * this.cell;
    const y = this.box.y + row * this.cell;
    return {
      x,
      y,
      width: Math.min(this.box.x + this.box.width, x + columns * this.cell) - x,
      height: Math.min(this.box.y + this.box.height, y + rows * this.cell) - y,
    };
  }

  /** The largest free upright rectangle, in mm; null where every cell is taken. */
  largest(): Bounds | null {
    if (this.#largestKnown === undefined) {
      this.#largestKnown = this.#largest();
    }
    return this.#largestKnown;
  }

  /** The largest free upright rectangle, worked out. */
  #largest(): Bounds | null {
    const heights = new Array<number>(this.columns).fill(0);
    let best = { area: 0, row: 0, from: 0, to: 0, height: 0 };
    for (let row = 0; row < this.rows; row += 1) {
      for (let column = 0; column < this.columns; column += 1) {
        heights[column] = this.taken[row * this.columns + column]
          ? 0
          : (heights[column] as number) + 1;
      }
      const stack: number[] = [];
      for (let column = 0; column <= this.columns; column += 1) {
        const here = column === this.columns ? 0 : (heights[column] as number);
        while (
          stack.length > 0 &&
          (heights[stack.at(-1) as number] as number) >= here
        ) {
          const tall = heights[stack.pop() as number] as number;
          const from = stack.length === 0 ? 0 : (stack.at(-1) as number) + 1;
          const area = tall * (column - from);
          if (area > best.area) {
            best = { area, row, from, to: column, height: tall };
          }
        }
        stack.push(column);
      }
    }
    return best.area === 0
      ? null
      : this.#cells(
          best.from,
          best.row - best.height + 1,
          best.to - best.from,
          best.height,
        );
  }

  /**
   * Where a thing of a width and a height goes, with a margin free around it: in the
   * middle of the largest free rectangle for centre, where it fits there; else, and for
   * a side or a corner, at the free place nearest to that point of the largest free
   * rectangle or of the area's box. Its box in mm; null where it fits nowhere.
   */
  place(
    width: number,
    height: number,
    anchor: Anchor,
    margin: number,
  ): Bounds | null {
    const free = this.largest();
    if (!free) {
      return null;
    }
    const [across, down] = shares(anchor);
    const outer = { width: width + 2 * margin, height: height + 2 * margin };
    if (
      anchor === "centre" &&
      outer.width <= free.width &&
      outer.height <= free.height
    ) {
      return {
        x: free.x + (free.width - width) / 2,
        y: free.y + (free.height - height) / 2,
        width,
        height,
      };
    }
    const around = anchor === "centre" ? free : this.box;
    return this.#nearest(
      width,
      height,
      margin,
      [around.x + around.width * across, around.y + around.height * down],
      across,
      down,
    );
  }

  /**
   * Where a thing of a width and a height goes nearest to a point, its middle there where
   * it fits, with a margin free around it. Its box in mm; null where it fits nowhere.
   */
  placeNear(
    width: number,
    height: number,
    margin: number,
    target: Point,
  ): Bounds | null {
    return this.#nearest(width, height, margin, target, 0.5, 0.5);
  }

  /**
   * The free block of cells for a thing with its margin whose point at the shares across
   * and down lies nearest to a target, and the thing in it at those shares.
   */
  #nearest(
    width: number,
    height: number,
    margin: number,
    target: Point,
    across: number,
    down: number,
  ): Bounds | null {
    const outer = { width: width + 2 * margin, height: height + 2 * margin };
    const wide = Math.ceil(outer.width / this.cell - 1e-9);
    const tall = Math.ceil(outer.height / this.cell - 1e-9);
    // The last cells may reach beyond the area, which nothing placed does.
    if (
      wide > this.columns ||
      tall > this.rows ||
      outer.width > this.box.width + 1e-9 ||
      outer.height > this.box.height + 1e-9
    ) {
      return null;
    }
    const stride = this.columns + 1;
    const sums = this.#sums();
    // The rows and the columns of the blocks, the nearest to the target first, so that
    // the search ends once no block further away can be nearer; of blocks as near, the
    // first row by row, as a search through all of them would find.
    const along = (
      count: number,
      size: number,
      share: number,
      start: number,
      aim: number,
    ) =>
      Array.from({ length: count - size + 1 }, (_, at) => ({
        at,
        off: Math.abs(start + (at + size * share) * this.cell - aim),
      })).sort((one, two) => one.off - two.off || one.at - two.at);
    const rows = along(this.rows, tall, down, this.box.y, target[1]);
    const columns = along(this.columns, wide, across, this.box.x, target[0]);
    let best: { column: number; row: number; distance: number } | null = null;
    for (const { at: row, off: dy } of rows) {
      if (best && dy > best.distance) {
        break;
      }
      for (const { at: column, off: dx } of columns) {
        const distance = Math.hypot(dx, dy);
        if (best && distance > best.distance) {
          break;
        }
        const taken =
          (sums[(row + tall) * stride + column + wide] as number) -
          (sums[row * stride + column + wide] as number) -
          (sums[(row + tall) * stride + column] as number) +
          (sums[row * stride + column] as number);
        if (
          taken === 0 &&
          (!best ||
            distance < best.distance ||
            row * stride + column < best.row * stride + best.column)
        ) {
          best = { column, row, distance };
        }
      }
    }
    if (!best) {
      return null;
    }
    // In its block of cells as the anchor says: at its margin from the side named.
    const block = {
      x: this.box.x + best.column * this.cell,
      y: this.box.y + best.row * this.cell,
      width: wide * this.cell,
      height: tall * this.cell,
    };
    return {
      x: Math.min(
        block.x + margin + (block.width - outer.width) * across,
        this.box.x + this.box.width - margin - width,
      ),
      y: Math.min(
        block.y + margin + (block.height - outer.height) * down,
        this.box.y + this.box.height - margin - height,
      ),
      width,
      height,
    };
  }
}

/**
 * The objects of a plate that take room: helpers left out, but for the areas kept free,
 * such as a clamp, on which the check lets nothing lie.
 */
export function drawnOn(document: Document, plate: number): DrawObject[] {
  return plateObjects(document, plate)
    .map((id) => document.objects[id] as DrawObject)
    .filter((object) => object.helper !== true || isReserved(object));
}

/**
 * The cells of a plate: free where nothing is drawn, and on the plate that the photo
 * of the bed lies under, only within the zone of the material.
 */
export function plateGrid(
  document: Document,
  plate: number,
  cells = FREE_CELLS,
): FreeGrid {
  // Its own size, where the plate is made on another machine than the artboard's.
  const { width, height } = plateArtboard(document, plate);
  const left = plateLeft(document, plate);
  const top = plateTop(document, plate);
  const grid = new FreeGrid({ x: left, y: top, width, height }, cells);
  // Off the material, where the photo of the bed lies under the plate.
  const zone = plate === bedPlate(document) ? document.bed?.zone : undefined;
  if (zone) {
    // Of thousands of points, where a photo of the bed found it, asked for each cell.
    const inside = zoneTestOf(zone);
    grid.keepWhere(([x, y]) => inside([x - left, y - top]));
  }
  for (const object of drawnOn(document, plate)) {
    grid.markOutlines(outlinesOfObject(object));
  }
  return grid;
}

/** An area to place in: a part or a closed shape, with its holes, on its plate. */
export interface PlaceArea {
  /** What the call named, as the answer gives it. */
  readonly name: string;
  readonly plate: number;
  /** Its outline first, then its holes, on the artboard. */
  readonly loops: readonly (readonly Point[])[];
  /** The objects that the area is made of, which take no room in it. */
  readonly own: readonly Id[];
}

/**
 * The cells of a part or a shape: free inside its outline, off its holes and what lies
 * on it, of the objects drawn on its plate, or of those given, such as the ones near it.
 */
export function areaGrid(
  document: Document,
  area: PlaceArea,
  cells = FREE_CELLS,
  drawn: readonly DrawObject[] = drawnOn(document, area.plate),
): FreeGrid {
  const box = boundsOf([area.loops[0] as readonly Point[]]) as Bounds;
  const grid = new FreeGrid(box, cells);
  grid.keepInside(area.loops);
  const own = new Set(area.own);
  for (const object of drawn) {
    if (own.has(object.id)) {
      continue;
    }
    const outlines = outlinesOfObject(object);
    // What lies around all of the area, such as the part that an engraved frame is
    // on, takes only where its lines pass, not all that it holds.
    const around = boundsOf(outlines.loops);
    if (
      around &&
      around.x <= box.x &&
      around.y <= box.y &&
      around.x + around.width >= box.x + box.width &&
      around.y + around.height >= box.y + box.height
    ) {
      grid.markLines(outlines);
    } else {
      grid.markOutlines(outlines);
    }
  }
  return grid;
}

/** A part as the chat names it: by its id or its name in list_parts. */
export interface NamedPart {
  readonly id: string;
  readonly name: string;
  readonly plate: number;
  readonly outline: readonly Point[];
  readonly holeLines: readonly (readonly Point[])[];
  readonly sources: readonly { readonly object: Id }[];
}

/**
 * The area that a call names to place in: a part of list_parts by its id or its name;
 * else an object or a group by its id or its name, by the part that it cuts, the
 * largest where it cuts several, or by its own largest closed outline with the holes
 * in it. A DocumentError where it names nothing, or nothing closed.
 */
export function placeArea(
  document: Document,
  ref: string,
  parts: readonly NamedPart[],
  plateOf: (id: Id) => number,
): PlaceArea {
  const asPart = (part: NamedPart): PlaceArea => ({
    name: part.name,
    plate: part.plate,
    loops: [part.outline, ...part.holeLines],
    own: part.sources.map((source) => source.object),
  });
  const key = ref.trim().toLocaleLowerCase();
  const part =
    parts.find((each) => each.id === ref) ??
    parts.find((each) => each.name.toLocaleLowerCase() === key);
  if (part) {
    return asPart(part);
  }
  const named = namedOf(document, ref);
  const ids = new Set(named.ids);
  const cut = parts
    .filter((each) => ids.has(each.sources[0]?.object as Id))
    .map((each) => ({
      each,
      size: Math.abs(signedArea(each.outline)),
    }))
    .sort((one, two) => two.size - one.size)[0];
  if (cut) {
    return { ...asPart(cut.each), name: named.name };
  }
  // A shape that isn't cut, such as a frame to engrave: its largest closed outline.
  const loops = named.ids.flatMap((id) =>
    outlinesOfObject(document.objects[id] as DrawObject).loops.map((loop) => ({
      loop,
      id,
    })),
  );
  const pieces = pieceLoops(loops.map((each) => each.loop))
    .map((piece) => ({
      piece,
      size: Math.abs(
        signedArea((loops[piece.outline] as (typeof loops)[number]).loop),
      ),
    }))
    .sort((one, two) => two.size - one.size);
  const largest = pieces[0];
  if (!largest) {
    throw new DocumentError(
      `${named.name} has no closed outline to place in: name a part of list_parts, a closed shape or a group with one.`,
    );
  }
  const outline = loops[largest.piece.outline] as (typeof loops)[number];
  return {
    name: named.name,
    plate: plateOf(outline.id),
    loops: [
      outline.loop,
      ...largest.piece.holes.map(
        (at) => (loops[at] as (typeof loops)[number]).loop,
      ),
    ],
    own: named.ids,
  };
}

/** The area of a closed loop, by the shoelace formula, signed by the way it turns. */
function signedArea(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nx, ny] = loop[(at + 1) % loop.length] as Point;
    twice += x * ny - nx * y;
  });
  return twice / 2;
}
