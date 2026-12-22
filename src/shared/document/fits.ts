/**
 * How many more fit: copies of a part laid onto the free material one after the
 * other, as many as fit beside what lies there already, with the gap of the nesting
 * between them. The free material is that of the plate that the part lies on: the zone
 * where the camera of the laser found material, or else its artboard less its margin;
 * every object on it already, the part itself among them, keeps its room. Each copy lands as high and then as far
 * left as it fits by its shape, as the nesting lays parts, and lies as the part lies
 * or half round, which keeps the grain of wood, or where turning is asked for at any
 * whole degree that lays it flat (turnsOf). Copies laid in rows, every one in the same way, as a hand lays balls
 * or coasters (lattice.ts), often fit more: where they do, the rows are the count.
 * The count stops at MAX_FITS. A plain function, so that the window and the chat
 * count the same.
 */
import type { BoxOf } from "./align.ts";
import type { Bed } from "./bed.ts";
import { latticeSpots } from "./lattice.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  IDENTITY,
  type Id,
  type Matrix,
  plateArtboard,
  plateAt,
  plateLeft,
  plateTop,
} from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import { applyAll, type Operation } from "./operations.ts";
import type { Point } from "./path-data.ts";
import { blocksNesting } from "./plates.ts";
import { type Bounds, boundsOf } from "./region.ts";
import { copiesAt } from "./repeat.ts";
import {
  copyTaken,
  cover,
  firstFit,
  laidTransform,
  linesOf,
  type Raster,
  rasterOf,
  shapeOf,
  sheetOf,
  take,
  takenOf,
  turnsOf,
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
  /** Where each copy lies, the transform that it is laid by, as fitsAt places them again. */
  readonly matrices: readonly Matrix[];
}

/** How the copies are laid: the gap between them, whether they turn, the margin and the zone. */
export interface FitOptions {
  readonly gap?: number | undefined;
  readonly turn?: boolean | undefined;
  readonly margin?: number | undefined;
  /** The zone of the material on the plate of the part, that of the bed where it lies there unless another or none (null) is given. */
  readonly zone?: Bed["zone"] | null | undefined;
  /** The most copies to count, MAX_FITS unless given. */
  readonly limit?: number | undefined;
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

/** What the step of a count is called, by the part: its one object, or how many. */
function nameOf(document: Document, members: readonly Id[]): string {
  return members.length === 1
    ? (document.objects[members[0] as Id] as DrawObject).name
    : `${members.length} objects`;
}

/**
 * The count of the copies of a part laid by these transforms, as a worker that counts
 * off the page gives them: the same step that fitSteps gives, made on the page.
 */
export function fitsAt(
  document: Document,
  ids: readonly Id[],
  matrices: readonly Matrix[],
  capped: boolean,
): Fits {
  const members = ids.filter((id) => document.objects[id]);
  const made = copiesAt(
    document,
    members,
    matrices,
    firstNumber(document, members),
  );
  return {
    count: matrices.length,
    capped,
    label: `Place ${matrices.length} more of ${nameOf(document, members)}`,
    operations: made.operations,
    ids: made.ids,
    matrices,
  };
}

/**
 * A step of laying the copies: one of the setting up, a copy laid by its transform, the
 * search for rows that lay more, which takes longest, or the copies laid anew from none,
 * as rows lay more than one by one did.
 */
export type Laying =
  | { readonly kind: "preparing" }
  | { readonly kind: "laid"; readonly matrix: Matrix }
  | { readonly kind: "searching" }
  | { readonly kind: "again" };

const PREPARING: Laying = { kind: "preparing" };
const SEARCHING: Laying = { kind: "searching" };
const AGAIN: Laying = { kind: "again" };

/**
 * Where the copies of a part, the objects named as one, fit onto the free material,
 * copy by copy, without the step that places them: what a worker counts off the page,
 * which reads the document and never writes it. A step of the setting up comes after
 * each object that keeps its room and each way the part may lie, so that a window
 * spreads it over its frames too. At its end, whether it stopped at its most; null for
 * a part without a size.
 */
export function* fitMatrices(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  options: FitOptions = {},
): Generator<Laying, { readonly capped: boolean } | null> {
  const members = ids.filter((id) => document.objects[id]);
  const { lines, bounds } = shapeOf(document, members, boxOf);
  if (lines.length === 0) {
    return null;
  }
  const gap = options.gap ?? NEST_GAP;
  const margin = options.margin ?? NEST_MARGIN;
  // On the plate that the part lies on, by its middle: the sheet begins at its corner.
  const { x, y, width: wide, height: tall } = boundsOf(lines) as Bounds;
  const plate = plateAt(document, x + wide / 2, y + tall / 2);
  const left = plateLeft(document, plate);
  const top = plateTop(document, plate);
  const zone =
    options.zone !== undefined
      ? options.zone
      : plate === bedPlate(document)
        ? document.bed?.zone
        : null;
  const limit = options.limit ?? MAX_FITS;
  const artboard = plateArtboard(document, plate);
  const { width, height } = artboard;
  const side = Math.max(width, height);
  // On the cells of the nesting.
  const cell = Math.max(0.5, side / 1200);
  const by = Math.ceil(gap / cell + 1);
  // Without material found, the artboard less its margin is where the copies go: all of
  // an artboard too small for the usual margin, but nowhere where the call gave one that
  // leaves no room.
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
      : options.margin
        ? []
        : null);
  const sheet = sheetOf(artboard, cell, by, area);
  const taken = takenOf(sheet);
  // What lies on the plate already keeps its room, the part among them: what the
  // machine makes, and the helpers that keep a place free (blocksNesting).
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      const covered = blocksNesting(document, id)
        ? silhouetteOf(document.objects[id] as DrawObject, boxOf, cell)
        : null;
      if (covered) {
        cover(sheet, taken, {
          ...covered,
          x: covered.x - left,
          y: covered.y - top,
        });
        yield PREPARING;
      }
    }
  }
  const ways: Way[] = [];
  for (const degrees of turnsOf(lines, options.turn ?? false)) {
    ways.push(wayOf(lines, degrees, cell, gap, by, bounds));
    yield PREPARING;
  }
  // The sheet before the copies, for the rows to try on.
  const free = copyTaken(taken);
  // Where each way first fitted: as the sheet only fills, no copy of it fits before.
  const from = ways.map(() => ({ x: sheet.startX, y: sheet.startY }));
  /** Where a way first fits from where it last did, from the top and then from the left. */
  const first = (way: Way, at: number) => {
    const start = from[at] as { x: number; y: number };
    const spot = firstFit(sheet, taken, way, start.x, start.y);
    from[at] = spot.resume;
    return spot.fits ? { x: spot.x, y: spot.y } : null;
  };
  /** A copy laid at x, y in a way. */
  const laid = (way: Way, x: number, y: number): Laying => ({
    kind: "laid",
    matrix: laidTransform(sheet, way, x, y, IDENTITY, left, top),
  });
  let count = 0;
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
    count += 1;
    yield laid(way, x, y);
  }
  // Where rows lay more copies, the rows: laid again from the first copy.
  if (count < limit) {
    yield SEARCHING;
  }
  const rows =
    count < limit ? latticeSpots(sheet, free, ways.slice(0, 8), limit) : [];
  if (rows.length > count) {
    count = 0;
    yield AGAIN;
    for (const spot of rows) {
      count += 1;
      yield laid(ways[spot.way] as Way, spot.x, spot.y);
    }
  }
  return { capped: count === limit };
}

/** How often a count off the thread that shows it says where its copies lie so far, in ms. */
export const FIT_PROGRESS_MS = 100;

/** Where the copies of a part lie at the end of a count, and whether it stopped at its most. */
export interface FitsLaid {
  readonly matrices: readonly Matrix[];
  readonly capped: boolean;
}

/**
 * Where the copies of a part fit, as fitMatrices lays them, in one go, for a thread
 * beside the one that shows them: `say` hears every so often where those laid so far
 * lie, and before the search for rows, which takes longest; they start from none again
 * where rows lay more. The step that places them is
 * made with fitsAt where the document is written. Null for a part without a size.
 */
export function layFits(
  document: Document,
  ids: readonly Id[],
  boxOf: BoxOf,
  options: FitOptions,
  say?: (matrices: readonly Matrix[]) => void,
  now: () => number = () => performance.now(),
  every = FIT_PROGRESS_MS,
): FitsLaid | null {
  const laying = fitMatrices(document, ids, boxOf, options);
  const matrices: Matrix[] = [];
  let said = now();
  for (;;) {
    const next = laying.next();
    if (next.done) {
      return next.value && { matrices, capped: next.value.capped };
    }
    if (next.value.kind === "again") {
      matrices.length = 0;
    } else if (next.value.kind === "laid") {
      matrices.push(next.value.matrix);
    }
    if (next.value.kind === "searching" || now() - said >= every) {
      said = now();
      say?.([...matrices]);
    }
  }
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
  const laying = fitMatrices(document, members, boxOf, options);
  const preparing: Fits = {
    count: 0,
    capped: false,
    label: "",
    operations: [],
    ids: [],
    matrices: [],
  };
  const number = firstNumber(document, members);
  const name = nameOf(document, members);
  // The copies laid so far, each added onto the document as it is laid.
  let running = document;
  const operations: Operation[] = [];
  const copies: Id[] = [];
  const matrices: Matrix[] = [];
  const counted = (capped: boolean): Fits => ({
    count: matrices.length,
    capped,
    label: `Place ${matrices.length} more of ${name}`,
    operations: [...operations],
    ids: [...copies],
    matrices: [...matrices],
  });
  for (;;) {
    const next = laying.next();
    if (next.done) {
      return next.value && counted(next.value.capped);
    }
    const step = next.value;
    if (step.kind === "searching") {
      continue;
    }
    if (step.kind === "preparing") {
      yield preparing;
    } else if (step.kind === "again") {
      running = document;
      operations.length = 0;
      copies.length = 0;
      matrices.length = 0;
    } else {
      const made = copiesAt(
        running,
        members,
        [step.matrix],
        number + matrices.length,
      );
      operations.push(...made.operations);
      copies.push(...made.ids);
      matrices.push(step.matrix);
      running = applyAll(running, made.operations).document;
      yield counted(false);
    }
  }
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
