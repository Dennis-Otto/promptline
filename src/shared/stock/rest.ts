/**
 * What is left of a sheet or an offcut once the parts of a drawing are cut out of it: the
 * sheet by its real outline, with a hole where each part was, or the pieces of material that
 * a photo of the bed or a scan found, so that the next nesting lays its parts round them.
 * Plain functions of the drawing alone.
 */
import { grownMask, loopsInMm, shrunk } from "../camera/material.ts";
import {
  type Bed,
  type Point,
  zoneArea,
  zoneCells,
  zoneTestOf,
} from "../document/bed.ts";
import { designParts } from "../document/cut-parts.ts";
import { type BlankShape, onShape } from "../document/document-blank.ts";
import { type DocumentStock, stockOn } from "../document/document-stock.ts";
import {
  backAt,
  bedPlate,
  type Document,
  plateArtboard,
  plateLeft,
  platesOf,
  plateTop,
} from "../document/model.ts";
import { type Bounds, boundsOf, piecesOf } from "../document/region.ts";
import { remnantOf, sheetOf, takenOf } from "../document/shape-nest.ts";
import { simplified } from "../document/trace.ts";
import { cornered, type StockRecord } from "./stock-record.ts";

/** The outline of an offcut with the size of its box, as a record of the stock has it. */
export type Shaped = Pick<StockRecord, "width" | "height" | "outline">;

/** What a plate leaves of its material. */
export interface Rest extends Shaped {
  /** The plate, counted from 0. */
  readonly plate: number;
  /** The largest rectangle that it still has room for, in mm. */
  readonly largest: { readonly width: number; readonly height: number };
}

/** The shortest side of the largest rectangle of a rest that is worth keeping, in mm. */
export const LEAST_REST = 40;

/** The most loops and points of the outline of a rest, which each computer that shares the stock copies. */
const MOST_LOOPS = 200;
const MOST_POINTS = 4000;

/** How far the outline of a rest may stray from the cuts, in mm. */
const FINE = 0.1;

/** The least area of a piece of a rest in mm²: smaller ones are crumbs. */
const CRUMB = 400;

/** The plain rectangle of a size as an outline. */
export function rectangle(width: number, height: number): BlankShape {
  return [
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
  ];
}

/** The outline of a sheet or an offcut, also of a plain rectangle. */
export function outlineOf({ width, height, outline }: Shaped): BlankShape {
  return outline ?? rectangle(width, height);
}

const shifted = (shape: BlankShape, by: number, down: number): Point[][] =>
  shape.map((loop) => loop.map(([x, y]): Point => [x + by, y + down]));

/**
 * An outline on cells of half a mm, or of more where it is large, with a border round it,
 * and its loops back in mm.
 */
function onCells(shape: BlankShape) {
  const box = boundsOf(shape) as Bounds;
  const cell = Math.max(0.5, Math.max(box.width, box.height) / 2000);
  const columns = Math.ceil(box.width / cell) + 6;
  const rows = Math.ceil(box.height / cell) + 6;
  const [left, top] = [box.x - 3 * cell, box.y - 3 * cell];
  const maskOf = (of: BlankShape) => ({
    cells: zoneCells(of, columns, rows, cell, left, top),
    width: columns,
    height: rows,
  });
  return {
    cell,
    maskOf,
    // The loops come as if a cell were half a mm.
    loops: (mask: ReturnType<typeof maskOf>): Point[][] =>
      loopsInMm(mask)
        .filter((loop) => loop.length > 2)
        .map((loop) =>
          loop.map(
            ([x, y]): Point => [x * 2 * cell + left, y * 2 * cell + top],
          ),
        ),
  };
}

/**
 * An outline less a margin from each of its edges, those of its holes too, which is where
 * parts may lie on it; none where nothing is left.
 */
export function insetShape(shape: BlankShape, by: number): BlankShape {
  const { x, y, width, height } = boundsOf(shape) as Bounds;
  if (!cornered(shape).outline) {
    return width > 2 * by && height > 2 * by
      ? shifted(rectangle(width - 2 * by, height - 2 * by), x + by, y + by)
      : [];
  }
  const grid = onCells(shape);
  // A cell counts only where its neighbours do, which takes the first of the margin.
  return grid.loops(
    shrunk(grid.maskOf(shape), Math.max(0, by / grid.cell - 1)),
  );
}

/** How two outlines lie to each other: the share of the points of one that lie in the other. */
function shareIn(
  loop: readonly Point[],
  test: (point: Point) => boolean,
): number {
  return loop.filter(test).length / loop.length;
}

/** Whether two boxes meet. */
const meet = (one: Bounds, other: Bounds): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height;

/** An outline with holes where parts were cut out of it; empty where nothing but crumbs is left. */
export function cutOut(
  base: BlankShape,
  all: readonly (readonly Point[])[],
): BlankShape {
  const on = onShape(base);
  const box = boundsOf(base) as Bounds;
  // A part that lies beside it, as on another piece of the bed, takes nothing of it.
  const parts = all.filter((part) => meet(boundsOf([part]) as Bounds, box));
  const tests = parts.map((part) => zoneTestOf([part]));
  // A part within another, as a small one in the hole of a ring, goes with that one.
  const within = parts.map((part, at) =>
    Math.max(
      0,
      ...tests.map((test, other) => (other === at ? 0 : shareIn(part, test))),
    ),
  );
  const outer = parts.filter((_, at) => within[at] !== 1);
  // Each part wholly on the material and off the others is a hole of its own.
  const clean =
    within.every((share) => share === 0 || share === 1) &&
    parts.every(
      (part, at) =>
        part.every(on) &&
        !base.some((loop) => loop.some(tests[at] as (point: Point) => boolean)),
    );
  if (clean) {
    return [...base, ...outer];
  }
  const grid = onCells(base);
  const left = grid.maskOf(base);
  for (const part of outer) {
    // A cell counts only where its neighbours do, and the cut takes those as well.
    const gone = grownMask(grid.maskOf([part]), 2).cells;
    gone.forEach((cut, at) => {
      if (cut) {
        left.cells[at] = 0;
      }
    });
  }
  return piecesOf(grid.loops(left))
    .map(({ outline, holes }) => [outline, ...holes])
    .filter((piece) => zoneArea(piece) >= CRUMB)
    .flat();
}

/** The largest rectangle that an outline has room for, with its place, in mm. */
export function largestIn(shape: BlankShape): Bounds {
  const box = boundsOf(shape) as Bounds;
  const { width, height, outline } = cornered(shape);
  if (!outline) {
    return box;
  }
  const cell = Math.max(0.5, Math.max(width, height) / 600);
  const sheet = sheetOf({ width, height }, cell, 0, outline);
  const free = remnantOf(sheet, takenOf(sheet));
  // The cells begin one before the corner of the sheet.
  return {
    x: box.x + (free.column - 1) * cell,
    y: box.y + (free.row - 1) * cell,
    width: free.columns * cell,
    height: free.rows * cell,
  };
}

/** An outline with no more points than it needs; the largest rectangle of it where it has too many still. */
function kept(shape: BlankShape): BlankShape {
  const loops = shape
    .map((loop) => simplified([...loop, loop[0] as Point], FINE).slice(0, -1))
    .filter((loop) => loop.length > 2);
  if (loops.length <= MOST_LOOPS && loops.flat().length <= MOST_POINTS) {
    return loops;
  }
  const { x, y, width, height } = largestIn(loops);
  return shifted(rectangle(width, height), x, y);
}

/** The pieces of material that the bed under the drawing has, each by its outline: those found, else those of its zone. */
function bedPieces(bed: Bed | undefined): BlankShape[] {
  return bed?.pieces?.length
    ? [...bed.pieces]
    : piecesOf(bed?.zone ?? []).map(({ outline, holes }) => [
        outline,
        ...holes,
      ]);
}

/** The most pieces of a photo that are offered as offcuts. */
const MOST_PIECES = 12;

/**
 * The pieces of material on the photo of the bed or on the scan under the drawing, the
 * largest first, each as an offcut to keep.
 */
export function foundPieces(document: Document): Shaped[] {
  return bedPieces(document.bed)
    .filter((piece) => zoneArea(piece) >= CRUMB)
    .sort((one, other) => zoneArea(other) - zoneArea(one))
    .slice(0, MOST_PIECES)
    .map((piece) => cornered(kept(piece)));
}

/** A sheet as it lies on a plate, turned where that is how it covers it; the plate's own size where it doesn't. */
function sheetOn(
  plate: { readonly width: number; readonly height: number },
  stock: DocumentStock | null,
): BlankShape {
  const [width, height] = [stock?.width ?? 0, stock?.height ?? 0];
  const covers = (across: number, down: number) =>
    across >= plate.width - 1 && down >= plate.height - 1;
  return covers(width, height)
    ? rectangle(width, height)
    : covers(height, width)
      ? rectangle(height, width)
      : rectangle(plate.width, plate.height);
}

/**
 * What the parts of a plate are cut from, in mm on its artboard: the piece of material
 * under it that most of them lie on, the offcut or the sheet of the stock, or the artboard.
 */
function materialUnder(
  document: Document,
  at: number,
  parts: readonly (readonly Point[])[],
): BlankShape {
  const stock = stockOn(document);
  if (at === bedPlate(document)) {
    const [best] = bedPieces(document.bed)
      .map((piece) => {
        const test = zoneTestOf(piece);
        return {
          piece,
          parts: parts.filter((part) => shareIn(part, test) > 0.5).length,
        };
      })
      .sort((one, other) => other.parts - one.parts);
    if (best && best.parts > 0) {
      return best.piece;
    }
    if (stock?.kind === "offcut") {
      return outlineOf(stock);
    }
  }
  return sheetOn(
    plateArtboard(document, at),
    stock?.kind === "sheet" ? stock : null,
  );
}

/**
 * What each plate leaves that is worth keeping: its material less the parts that are cut
 * out of it, holes and all, as long as a rectangle of LEAST_REST fits onto it still. A plate
 * that nothing is cut from is used as a whole and leaves none.
 */
export function restsOf(document: Document): Rest[] {
  return Array.from({ length: platesOf(document) }, (_, at) => at).flatMap(
    (at): Rest[] => {
      if (backAt(document, at)) {
        return [];
      }
      const parts = designParts(document, at).map(
        ({ loops }) =>
          shifted(
            [loops[0] as readonly Point[]],
            -plateLeft(document, at),
            -plateTop(document, at),
          )[0] as Point[],
      );
      const left =
        parts.length > 0
          ? cutOut(materialUnder(document, at, parts), parts)
          : [];
      if (left.length === 0) {
        return [];
      }
      const shape = kept(left);
      const { width, height } = largestIn(shape);
      return Math.min(width, height) >= LEAST_REST
        ? [
            {
              plate: at,
              ...cornered(shape),
              largest: {
                width: Math.floor(width),
                height: Math.floor(height),
              },
            },
          ]
        : [];
    },
  );
}
