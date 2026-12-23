/**
 * A series on loose blanks: keychains, coasters or tags lie loose on the O1's board,
 * its scan finds each, and a design goes onto each one, as xTool Studio's batch fill
 * does. Where the design lies on a blank already, as the user placed and sized it
 * there, each blank of the same outline takes it the same way, turned and moved as
 * that blank lies, its holes and corners where they are; every other blank takes it in
 * its middle, turned as it lies and made smaller where it is larger than the blank,
 * never larger, and the blanks of its outline after it the same way. In the next round of
 * a series (board-series.ts), the design still lies where the blank of the round before
 * lay, which tells how it goes onto the new ones. Plain functions, so that the window and
 * the chat lay a series alike.
 */
import { matchShape } from "../camera/shape-match.ts";
import { type BedShape, inZone, readingOrder, zoneArea } from "./bed.ts";
import { boardScanned } from "./board-plate.ts";
import { type Glided, glideFrames } from "./glide.ts";
import { laidCopies } from "./laid-copies.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Matrix,
} from "./model.ts";
import type { Operation } from "./operations.ts";
import {
  type BedPiece,
  designOf,
  laidOn,
  MIN_PIECE_AREA,
  PIECE_MARGIN,
  pieceOf,
  times,
} from "./pieces.ts";
import { plateOf } from "./plate-objects.ts";
import type { Point } from "./region.ts";

const STILL: Matrix = [1, 0, 0, 1, 0, 0];

/** A design laid onto the blanks that a scan of the O1's board found. */
export interface OnBlanks {
  readonly label: string;
  readonly operations: Operation[];
  /** How many blanks the scan found, each of which took the design. */
  readonly blanks: number;
  /** The blank, numbered from 1, that the design lay on already, which the others of its outline follow. */
  readonly from: number | null;
  /** How many copies were made smaller to fit their blank. */
  readonly smaller: number;
  /** The objects of the design on each blank, in the order of the blanks. */
  readonly copies: readonly (readonly Id[])[];
  /** The outline of the blank that the design itself lies on, where it lies on one. */
  readonly own?: BedShape;
  /** The frames of the look: the outlines of the blanks, then each copy gliding onto its blank. */
  readonly frames: readonly Document[];
}

/** The blanks that a scan of the O1's board found on the canvas, in the order that a reader goes. */
export function blanksOf(document: Document): BedPiece[] {
  const scanned = boardScanned(document);
  if (!scanned) {
    throw new DocumentError(
      "No scan of the O1's board lies under the drawing: fetch_o1_scan puts the newest under it (start: true scans anew), or pass fetch: true.",
    );
  }
  const blanks = scanned.shapes
    .filter((shape) => zoneArea(shape) >= MIN_PIECE_AREA)
    .map((shape) => pieceOf(shape));
  if (blanks.length === 0) {
    throw new DocumentError(
      "The scan of the O1's board found no blanks on it: lay them on the board, apart from each other, and scan it again.",
    );
  }
  return readingOrder(blanks, ({ bounds }) => bounds);
}

/** The middle of the box of a design. */
function middleOf(objects: readonly DrawObject[]): Point | null {
  const { box } = designOf(objects);
  return box ? [box.x + box.width / 2, box.y + box.height / 2] : null;
}

/**
 * The step that lays a design onto each blank that the scan of the O1's board under the
 * drawing found: where the design lies on a blank already, that blank keeps it and each
 * blank of the same outline takes it alike; every other blank takes it in its middle,
 * turned as it lies and never larger, and those of its outline alike. A design on the
 * plate of the scan goes onto the first blank itself, one elsewhere stays and copies
 * go onto every blank. `before` is the outline of the blank that the design lay on in the
 * round before: while it still lies there, it goes onto the new blanks of that outline as
 * it lay on that one, wherever the new ones lie.
 */
export function onBlanksEdit(
  document: Document,
  ids: readonly Id[],
  margin = PIECE_MARGIN,
  before?: BedShape,
): OnBlanks {
  const blanks = blanksOf(document);
  const scanPlate = boardScanned(document)?.plate as number;
  const objects = ids.flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
  const middle = middleOf(objects);
  const { box, design } = designOf(objects);
  if (!(box && middle)) {
    throw new DocumentError(
      "Choose the design to lay onto the blanks: it draws nothing yet.",
    );
  }
  const onPlate = objects.every(
    (object) => plateOf(document, object.id) === scanPlate,
  );
  const from = onPlate
    ? blanks.findIndex((blank) => inZone(blank.loops, middle))
    : -1;
  // The blank of the round before, where the design still lies on it.
  const last = onPlate && before && inZone(before, middle) ? before : undefined;
  // The blanks laid so far, each a way to lay the blanks of its outline.
  const ways: { readonly loops: BedShape; readonly matrix: Matrix }[] = last
    ? [{ loops: last, matrix: STILL }]
    : from >= 0
      ? [{ loops: (blanks[from] as BedPiece).loops, matrix: STILL }]
      : [];
  let smaller = 0;
  const matrices = blanks.map((blank, at) => {
    if (at === from && !last) {
      return STILL;
    }
    for (const way of ways) {
      const match = matchShape(way.loops, blank.loops);
      if (match) {
        return times(match.matrix, way.matrix);
      }
    }
    const laid = laidOn(blank, design, box, margin);
    if (laid.scale < 1 - 1e-9) {
      smaller += 1;
    }
    ways.push({ loops: blank.loops, matrix: laid.matrix });
    return laid.matrix;
  });
  // The design takes its own blank, else the first, where it lies on the plate of the
  // scan; elsewhere it stays, and every blank takes a copy.
  const first = onPlate ? Math.max(0, from) : -1;
  const order =
    first >= 0
      ? [first, ...blanks.flatMap((_, at) => (at === first ? [] : [at]))]
      : blanks.map((_, at) => at);
  const laid = laidCopies(
    document,
    objects.map((object) => object.id),
    order.map((at) => matrices[at] as Matrix),
    (at) => `Blank ${(order[at] as number) + 1}`,
    first >= 0,
  );
  const copies: Id[][] = blanks.map(() => []);
  order.forEach((at, place) => {
    copies[at] = laid.copies[place] as Id[];
  });
  const glided: Glided[] = order.flatMap((at, place) =>
    place === 0 && first === from && from >= 0 && !last
      ? []
      : [
          {
            ids: laid.copies[place] as Id[],
            placing: matrices[at] as Matrix,
            middle,
          },
        ],
  );
  return {
    label:
      blanks.length === 1
        ? "Place on 1 blank"
        : `Place on ${blanks.length} blanks`,
    operations: laid.operations,
    blanks: blanks.length,
    from: from >= 0 && !last ? from + 1 : null,
    smaller,
    copies,
    ...(first >= 0 ? { own: (blanks[first] as BedPiece).loops } : {}),
    frames: glideFrames(
      laid.document,
      glided,
      blanks.map((blank) => blank.loops),
      blanks.map(() => true),
    ),
  };
}
