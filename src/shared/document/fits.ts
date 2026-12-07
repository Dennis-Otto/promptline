/**
 * How many more fit: copies of a part laid onto the free material one after the
 * other, as many as fit beside what lies there already, with the gap of the nesting
 * between them. The free material is the zone where the camera of the laser found
 * material, or else the artboard less its margin; every object on it already, the
 * part itself among them, keeps its room. Each copy lands as high and then as far
 * left as it fits by its shape, as the nesting lays parts, and lies as the part lies
 * or half round, which keeps the grain of wood, or where turning is asked for in any
 * step of 15°. Copies laid in rows, every one in the same way, as a hand lays balls
 * or coasters (lattice.ts), often fit more: where they do, the rows are the count.
 * The count stops at MAX_FITS. A plain function, so that the window and the chat
 * count the same.
 */
import type { BoxOf } from "./align.ts";
import type { Bed } from "./bed.ts";
import { latticeSpots } from "./lattice.ts";
import { type Document, type DrawObject, IDENTITY, type Id } from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import { applyAll, type Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { copiesAt } from "./repeat.ts";
import {
  ALL_TURNS,
  fitsAt,
  KEPT_TURNS,
  keptAt,
  laidTransform,
  linesOf,
  type Raster,
  rasterOf,
  type Sheet,
  sheetOf,
  take,
  type Way,
  wayOf,
} from "./shape-nest.ts";

/** The most copies that a count lays, so that it stays quick. */
export const MAX_FITS = 200;

/** A count: how many copies fit, and the step that places them there. */
export interface Fits {
  readonly count: number;
  /** Whether the count stopped at its most, so that more may fit. */
  readonly capped: boolean;
  readonly label: string;
  readonly operations: Operation[];
  /** The ids of the copies, which the step adds. */
  readonly ids: Id[];
}

/** How the copies are laid: the gap between them, whether they turn, the margin and the zone. */
export interface FitOptions {
  readonly gap?: number | undefined;
  readonly turn?: boolean | undefined;
  readonly margin?: number | undefined;
  /** The zone of the material, that of the bed unless another or none (null) is given. */
  readonly zone?: Bed["zone"] | null | undefined;
  /** The most copies to count, MAX_FITS unless given. */
  readonly limit?: number | undefined;
}

/**
 * Marks the cells that an object on the artboard covers as taken: each cell of its
 * silhouette takes every cell of the sheet that it overlaps, so that a copy keeps
 * its gap from it.
 */
function cover(sheet: Sheet, taken: Uint32Array, raster: Raster): void {
  const { cell, by, columns, rows, stride } = sheet;
  // The sheet's column `by + 1` begins at 0 mm.
  const column = (mm: number) => Math.floor(mm / cell) + by + 1;
  for (let y = 0; y < raster.height; y += 1) {
    const top = raster.y + y * cell;
    const fromRow = Math.max(0, column(top));
    const toRow = Math.min(rows - 1, column(top + cell * 0.999));
    for (let x = 0; x < raster.width; x += 1) {
      if (!raster.cells[y * raster.width + x]) {
        continue;
      }
      const left = raster.x + x * cell;
      const fromColumn = Math.max(0, column(left));
      const toColumn = Math.min(columns - 1, column(left + cell * 0.999));
      for (let row = fromRow; row <= toRow; row += 1) {
        for (let at = fromColumn; at <= toColumn; at += 1) {
          const word = row * stride + (at >> 5);
          taken[word] = (taken[word] as number) | (1 << (at & 31));
        }
      }
    }
  }
}

/**
 * The silhouettes of the objects, by the way their boxes are measured and the object,
 * at the size of cell they were made at: the next count, after a click on another
 * part, finds those of the objects that stayed as they were.
 */
const silhouettes = new WeakMap<
  BoxOf,
  WeakMap<DrawObject, { readonly cell: number; readonly raster: Raster | null }>
>();

/** The silhouette of an object on the artboard at the size of cell; null for one without lines. */
function silhouetteOf(
  object: DrawObject,
  boxOf: BoxOf,
  cell: number,
): Raster | null {
  let byObject = silhouettes.get(boxOf);
  if (!byObject) {
    byObject = new WeakMap();
    silhouettes.set(boxOf, byObject);
  }
  const known = byObject.get(object);
  if (known?.cell === cell) {
    return known.raster;
  }
  const lines = linesOf(object, boxOf);
  const raster = lines.length > 0 ? rasterOf(lines, cell) : null;
  byObject.set(object, { cell, raster });
  return raster;
}

/**
 * The first number from 2 that no copy of the objects or of their group has yet, as
 * the names of the copies take it, so that each name stays one of its own.
 */
function firstNumber(document: Document, ids: readonly Id[]): number {
  const names = new Set(
    ids.flatMap((id) => {
      const object = document.objects[id] as DrawObject;
      const group = object.group ? document.groups?.[object.group] : undefined;
      return group ? [object.name, group.name] : [object.name];
    }),
  );
  let most = 1;
  for (const named of [
    ...Object.values(document.objects),
    ...Object.values(document.groups ?? {}),
  ]) {
    const found = /^(.*) (\d+)$/.exec(named.name);
    if (found && names.has(found[1] as string)) {
      most = Math.max(most, Number(found[2]));
    }
  }
  return most + 1;
}

/**
 * The count of the copies of a part, the objects named as one, that fit onto the free
 * material, copy by copy: each copy laid comes as the count so far, with the step that
 * places the copies laid, so that the window can show it and stay responsive; the
 * count comes at the end. Null for a part without a size. Before the first copy, a
 * count of 0 comes after each object that keeps its room and each way the part may
 * lie, so that a window spreads the setting up over its frames too.
 */
export function* fitSteps(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  options: FitOptions = {},
): Generator<Fits, Fits | null> {
  const members = ids.filter((id) => document.objects[id]);
  const lines = members.flatMap((id) =>
    linesOf(document.objects[id] as DrawObject, boxOf),
  );
  if (lines.length === 0) {
    return null;
  }
  const gap = options.gap ?? NEST_GAP;
  const margin = options.margin ?? NEST_MARGIN;
  const zone =
    options.zone === undefined ? document.bed?.zone : (options.zone ?? null);
  const limit = options.limit ?? MAX_FITS;
  const { width, height } = document.artboard;
  const side = Math.max(width, height);
  // On the cells of the nesting: a little coarser where 24 ways are tried.
  const cell = options.turn
    ? Math.max(0.75, side / 800)
    : Math.max(0.5, side / 1200);
  const by = Math.ceil(gap / cell + 1);
  // Without material found, the artboard less its margin is where the copies go.
  const area =
    zone ??
    (margin > 0 && 2 * margin < Math.min(width, height)
      ? [
          [
            [margin, margin],
            [width - margin, margin],
            [width - margin, height - margin],
            [margin, height - margin],
          ] as Point[],
        ]
      : null);
  const sheet = sheetOf(document.artboard, cell, by, area);
  const taken = new Uint32Array(sheet.stride * sheet.rows);
  const preparing: Fits = {
    count: 0,
    capped: false,
    label: "",
    operations: [],
    ids: [],
  };
  // What lies on the artboard already keeps its room: the visible objects that the
  // machine makes, the part among them.
  for (const layer of document.layers) {
    if (!layer.visible) {
      continue;
    }
    for (const id of layer.objects) {
      const object = document.objects[id] as DrawObject;
      const covered = object.helper ? null : silhouetteOf(object, boxOf, cell);
      if (covered) {
        cover(sheet, taken, covered);
        yield preparing;
      }
    }
  }
  const ways: Way[] = [];
  for (const degrees of options.turn ? ALL_TURNS : KEPT_TURNS) {
    ways.push(wayOf(lines, degrees, cell, gap, by, area !== null));
    yield preparing;
  }
  // The sheet before the copies, for the rows to try on.
  const free = taken.slice();
  // Where each way first fitted: as the sheet only fills, no copy of it fits before.
  const from = ways.map(() => ({ x: sheet.startX, y: sheet.startY }));
  /** Where a way first fits from where it last did, from the top and then from the left. */
  const first = (way: Way, at: number) => {
    const lastX = sheet.reachX - way.halo.width;
    const lastY = sheet.rows - way.halo.height;
    const start = from[at] as { x: number; y: number };
    for (let y = start.y; y <= lastY; y += 1) {
      for (let x = y === start.y ? start.x : sheet.startX; x <= lastX; x += 1) {
        if (fitsAt(sheet, taken, way, x, y) && keptAt(sheet, way, x, y)) {
          from[at] = { x, y };
          return { x, y };
        }
      }
    }
    from[at] = { x: sheet.startX, y: lastY + 1 };
    return null;
  };
  const number = firstNumber(document, members);
  const name =
    members.length === 1
      ? (document.objects[members[0] as Id] as DrawObject).name
      : `${members.length} objects`;
  // The copies laid so far, each added onto the document as it is laid.
  let running = document;
  const operations: Operation[] = [];
  const copies: Id[] = [];
  let count = 0;
  const counted = (capped: boolean): Fits => ({
    count,
    capped,
    label: `Place ${count} more of ${name}`,
    operations: [...operations],
    ids: [...copies],
  });
  /** A copy laid at x, y in a way, added onto the document. */
  const lay = (way: Way, x: number, y: number) => {
    const made = copiesAt(
      running,
      members,
      [laidTransform(sheet, way, x, y, IDENTITY)],
      number + count,
    );
    operations.push(...made.operations);
    copies.push(...made.ids);
    running = applyAll(running, made.operations).document;
    count += 1;
  };
  while (count < limit) {
    // Of the ways, the one whose bottom lands highest, then the one furthest left.
    let best: { way: Way; x: number; y: number; bottom: number } | null = null;
    ways.forEach((way, at) => {
      const spot = first(way, at);
      const bottom = spot ? spot.y + way.part.height : 0;
      if (
        spot &&
        (!best ||
          bottom < best.bottom ||
          (bottom === best.bottom && spot.x < best.x))
      ) {
        best = { way, ...spot, bottom };
      }
    });
    if (!best) {
      break;
    }
    const { way, x, y } = best as { way: Way; x: number; y: number };
    take(sheet, taken, way, x, y);
    lay(way, x, y);
    yield counted(false);
  }
  // Where rows lay more copies, the rows: laid again from the first copy.
  const rows = count < limit ? latticeSpots(sheet, free, ways, limit) : [];
  if (rows.length > count) {
    [running, count] = [document, 0];
    operations.length = 0;
    copies.length = 0;
    for (const spot of rows) {
      lay(ways[spot.way] as Way, spot.x, spot.y);
      yield counted(false);
    }
  }
  return counted(count === limit);
}

/** The count of fitSteps at once, without its steps between. */
export function countFits(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  options: FitOptions = {},
): Fits | null {
  const steps = fitSteps(document, ids, boxOf, options);
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return next.value;
    }
  }
}
