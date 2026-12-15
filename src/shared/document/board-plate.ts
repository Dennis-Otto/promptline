/**
 * The plate that a scan of the O1's board lies under, for a print onto what lies on the
 * board: the plate made on that board, the one shown where it is, else the first; else
 * a new plate after the last, made on that board. The artboard stays as it is, as the
 * design that goes onto the board, such as the parts that the X1 cut, lies on another
 * plate. Plain functions, so that the window and the chat lay a scan alike.
 */
import type { O1Board } from "../camera/board.ts";
import {
  type BedOutlines,
  type BedPhoto,
  type BedShape,
  photographedBed,
} from "./bed.ts";
import {
  bedPlate,
  canvasBed,
  type Document,
  DocumentError,
  plateArtboard,
  platesOf,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import { addPlateEdit, plateMachineEdit } from "./plates.ts";
import type { Point } from "./region.ts";

/** A scan of the O1's board: the board that it is of, the scan, the zone and the outlines found on it, on the board. */
export interface BoardScanOf {
  readonly board: O1Board;
  readonly photo: BedPhoto;
  readonly zone: readonly (readonly Point[])[];
  readonly outlines?: BedOutlines | undefined;
}

/** A plate made on a machine: the operations that make it, the drawing after them, and the plate. */
export interface PlateMade {
  readonly operations: Operation[];
  readonly document: Document;
  readonly plate: number;
  /** Whether a plate was added for the machine. */
  readonly added: boolean;
}

/**
 * The plate made on a machine, as a print or a cut goes onto it: one of `fitting`, the
 * plates made on it, the one shown where it is one, else the first; else a plate added
 * after the last and made on the machine.
 */
export function plateMadeOn(
  document: Document,
  machine: string,
  shown: number,
  fitting: readonly number[] = Array.from(
    { length: platesOf(document) },
    (_, at) => at,
  ).filter((at) => plateArtboard(document, at).machine === machine),
): PlateMade {
  const plate = fitting.includes(shown) ? shown : fitting[0];
  if (plate !== undefined) {
    return { operations: [], document, plate, added: false };
  }
  const added = addPlateEdit(document);
  if (!added) {
    throw new DocumentError(
      `No plate fits, and the drawing takes no plate more: make a plate on the ${machine} with set_plate_machine first.`,
    );
  }
  let working = applyAll(document, added.operations).document;
  const at = platesOf(working) - 1;
  // A new plate follows the artboard: made on the machine where that isn't.
  const made = plateMachineEdit(working, at, machine);
  working = applyAll(working, made?.operations ?? []).document;
  return {
    operations: [...added.operations, ...(made?.operations ?? [])],
    document: working,
    plate: at,
    added: true,
  };
}

/**
 * The operations that lay a scan of the O1's board under the plate made on that board:
 * the one shown where it is made on it, else the first; else a plate added after the
 * last and made on that board. The scan that lies there already stays.
 */
export function scanUnderBoardPlate(
  document: Document,
  scan: BoardScanOf,
  shown: number,
): PlateMade {
  const made = plateMadeOn(document, scan.board, shown);
  const { plate } = made;
  let working = made.document;
  const operations = [...made.operations];
  const photo = working.bed?.photo;
  if (
    !(
      photo?.camera === "board" &&
      photo.taken === scan.photo.taken &&
      bedPlate(working) === plate
    )
  ) {
    const bed = {
      type: "set-bed" as const,
      bed: photographedBed(
        working.bed,
        scan.photo,
        scan.zone,
        undefined,
        scan.outlines,
        plate,
      ),
    };
    working = applyAll(working, [bed]).document;
    operations.push(bed);
  }
  return { operations, document: working, plate, added: made.added };
}

/**
 * The plate that a scan of the O1's board lies under, and the outlines of what the scan
 * found there on the canvas, each outline first and its holes after it; null where no
 * scan of the O1's board lies under the drawing.
 */
export function boardScanned(
  document: Document,
): { readonly plate: number; readonly shapes: readonly BedShape[] } | null {
  const bed = canvasBed(document);
  return bed?.photo?.camera === "board"
    ? { plate: bedPlate(document), shapes: bed.pieces ?? [] }
    : null;
}
