/**
 * Cut first, then print: the X1 cuts the parts of a design, the user lays them loose on
 * the O1's board, and its scan finds each. Each outline found is told by its shape as
 * the part of the design that it is, wherever and however it lies turned, also turned
 * over and touching another, and that part's print goes exactly onto it, without
 * marks, so that no edge that is printed is burnt afterwards. A part turned over takes
 * no print unless asked, as its back lies up: the user turns it over and scans again.
 * Plain functions, so that the window and the chat print alike.
 */
import { assignShapes, type Loops } from "../camera/shape-match.ts";
import { inZone, readingOrder, zoneArea } from "./bed.ts";
import { boardScanned } from "./board-plate.ts";
import { boxOf } from "./check.ts";
import { type Glided, glideFrames } from "./glide.ts";
import { laidCopies } from "./laid-copies.ts";
import { O1_PROCESSES } from "./machines.ts";
import {
  type Document,
  DocumentError,
  type Id,
  type Matrix,
  platesOf,
  processOf,
} from "./model.ts";
import { applyAll, type Operation } from "./operations.ts";
import { plateObjects } from "./plate-objects.ts";
import {
  type Bounds,
  boundsOf,
  outlinesOf,
  type Point,
  piecesOf,
} from "./region.ts";
import { projectSteps, stepStateEdit } from "./steps.ts";

/** The least area of a part in mm², below which a cut out loop is a speck. */
export const MIN_PART_AREA = 25;

/** A part of a design that the X1 cuts: its loops on the canvas, its outline first, and what is printed on it. */
export interface DesignPart {
  readonly loops: Loops;
  /** The objects printed on it, each whose middle lies on it. */
  readonly prints: readonly Id[];
  readonly bounds: Bounds;
}

/** Whether an object is printed by the O1: drawn, not a helper, of a process that the O1 does. */
function printed(document: Document, id: Id): boolean {
  const object = document.objects[id];
  return (
    object !== undefined &&
    object.helper !== true &&
    O1_PROCESSES.includes(processOf(document, id))
  );
}

/**
 * The parts of a plate's design that the X1 cuts, in the order that a reader goes: the
 * closed loops that it cuts, as the rule of even and odd makes them parts with holes,
 * each with what is printed on it; specks left out.
 */
export function designParts(
  document: Document,
  plate: number,
  ids?: readonly Id[],
): DesignPart[] {
  const chosen = ids ?? plateObjects(document, plate);
  const loops = chosen.flatMap((id) => {
    const object = document.objects[id];
    return object && object.helper !== true && processOf(document, id) === "cut"
      ? outlinesOf(object).loops
      : [];
  });
  const parts = piecesOf(loops)
    .map((piece) => {
      const shape: Loops = [piece.outline, ...piece.holes];
      return {
        loops: shape,
        area: zoneArea(shape),
        bounds: boundsOf([piece.outline]) as Bounds,
      };
    })
    .filter((part) => part.area >= MIN_PART_AREA);
  // Each print goes with the part that its middle lies on: the parts, made by the rule
  // of even and odd, never overlap, so it lies on one at most.
  const prints = chosen.filter((id) => printed(document, id));
  const owner = new Map<Id, number>();
  for (const id of prints) {
    const box = boxOf(
      document.objects[id] as NonNullable<Document["objects"][Id]>,
    );
    if (!box) {
      continue;
    }
    const middle: Point = [box.x + box.width / 2, box.y + box.height / 2];
    const on = parts.findIndex((part) => inZone(part.loops, middle));
    if (on >= 0) {
      owner.set(id, on);
    }
  }
  return readingOrder(
    parts.map((part, at) => ({
      loops: part.loops,
      bounds: part.bounds,
      prints: prints.filter((id) => owner.get(id) === at),
    })),
    ({ bounds }) => bounds,
  );
}

/** The plate of the design that the X1 cuts: the first other than the scan's whose objects cut. */
export function cutPlate(document: Document, scanPlate: number): number | null {
  const plates = Array.from({ length: platesOf(document) }, (_, at) => at);
  const cuts = (at: number) =>
    plateObjects(document, at).some(
      (id) =>
        document.objects[id]?.helper !== true &&
        processOf(document, id) === "cut",
    );
  return (
    plates.find((at) => at !== scanPlate && cuts(at)) ??
    (cuts(scanPlate) ? scanPlate : null)
  );
}

/** What became of the parts of a design printed onto the parts that a scan found. */
export interface OntoParts {
  readonly label: string;
  readonly operations: Operation[];
  /** How many parts the design has, and how many of them took their print. */
  readonly parts: number;
  readonly printed: number;
  /** The parts, numbered from 1 in the order that a reader goes, that the scan didn't find. */
  readonly missing: readonly number[];
  /** The parts found turned over, which took no print unless asked. */
  readonly turned: readonly number[];
  /** The parts found touching another, parted where they are narrowest. */
  readonly touching: readonly number[];
  /** How many outlines found are no part of the design, such as an offcut. */
  readonly strangers: number;
  /** The print copied onto each part found, by the part's number. */
  readonly copies: Readonly<Record<number, readonly Id[]>>;
  /** The objects of the design that were copied. */
  readonly prints: readonly Id[];
  /** The frames of the look: the outlines found, then each print gliding onto its part. */
  readonly frames: readonly Document[];
}

/**
 * The step that prints the parts of a design onto the parts that the scan of the O1's
 * board under the drawing found: each found part told by its shape, and the print of
 * its part copied onto it, turned and moved as it lies. A part turned over takes its
 * print mirrored only with `mirrored`, else none; the design stays where it is.
 */
export function ontoPartsEdit(
  document: Document,
  options: {
    /** The plate of the design that the X1 cut; the first other than the scan's that cuts unless given. */
    readonly plate?: number | undefined;
    /** The objects of the design, cut lines and prints; all of its plate unless given. */
    readonly ids?: readonly Id[] | undefined;
    /** Whether a part turned over takes its print mirrored, onto its back. */
    readonly mirrored?: boolean | undefined;
  } = {},
): OntoParts {
  const scanned = boardScanned(document);
  if (!scanned) {
    throw new DocumentError(
      "No scan of the O1's board lies under the drawing: fetch_o1_scan puts the newest under it (start: true scans anew), or pass fetch: true.",
    );
  }
  const plate = options.plate ?? cutPlate(document, scanned.plate);
  if (plate === null || plate < 0 || plate >= platesOf(document)) {
    throw new DocumentError(
      "The drawing has no parts that the X1 cuts: a closed shape of the process cut on a plate is a part.",
    );
  }
  const parts = designParts(document, plate, options.ids);
  if (parts.length === 0) {
    throw new DocumentError(
      `Plate ${plate + 1} has no parts that the X1 cuts: a closed shape of the process cut is a part.`,
    );
  }
  if (!parts.some((part) => part.prints.length > 0)) {
    throw new DocumentError(
      "Nothing is printed on the parts: an object that the O1 prints (engrave or print-and-cut) whose middle lies on a part is its print.",
    );
  }
  const found = scanned.shapes.filter(
    (shape) => zoneArea(shape) >= MIN_PART_AREA,
  );
  if (found.length === 0) {
    throw new DocumentError(
      "The scan of the O1's board found no parts on it: lay them on the board and scan it again.",
    );
  }
  const assignment = assignShapes(
    parts.map((part) => part.loops),
    found,
    { flip: true },
  );
  const laying = assignment.matched.filter(
    (each) =>
      (parts[each.part] as DesignPart).prints.length > 0 &&
      (!each.match.flipped || options.mirrored === true),
  );
  // One copy of each print for each part found, in the order of the parts found.
  const operations: Operation[] = [];
  let working = document;
  const copies: Record<number, Id[]> = {};
  const glided: Glided[] = [];
  for (const each of laying) {
    const part = parts[each.part] as DesignPart;
    const laid = laidCopies(
      working,
      part.prints,
      [each.match.matrix],
      () => `Print on part ${each.part + 1}`,
    );
    operations.push(...laid.operations);
    working = laid.document;
    const ids = laid.copies[0] as Id[];
    copies[each.part + 1] = ids;
    glided.push({
      ids,
      placing: each.match.matrix as Matrix,
      middle: [
        part.bounds.x + part.bounds.width / 2,
        part.bounds.y + part.bounds.height / 2,
      ],
    });
  }
  if (laying.length > 0) {
    operations.push(...cutPlateDone(working, plate));
  }
  const taken = found.map((_, at) => laying.some((each) => each.found === at));
  const turned = assignment.matched
    .filter((each) => each.match.flipped)
    .map((each) => each.part + 1);
  return {
    label:
      laying.length === 1
        ? "Print onto 1 cut part"
        : `Print onto ${laying.length} cut parts`,
    operations,
    parts: parts.length,
    printed: laying.length,
    missing: assignment.missing.map((at) => at + 1),
    turned,
    touching: assignment.matched
      .filter((each) => each.touching)
      .map((each) => each.part + 1),
    strangers: assignment.strangers.length,
    copies,
    prints: laying.flatMap((each) => (parts[each.part] as DesignPart).prints),
    frames: glideFrames(working, glided, found, taken),
  };
}

/**
 * The steps of the plate that the X1 cut, marked done: its parts lie cut on the O1's
 * board, and their prints go onto the plate of the board instead of onto that plate,
 * so that the bar of the steps goes on with the board's print, and no print step of
 * the cut plate adds alignment marks (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
 */
function cutPlateDone(document: Document, plate: number): Operation[] {
  let working = document;
  const operations: Operation[] = [];
  for (const step of projectSteps(document).filter(
    (each) => each.plate === plate,
  )) {
    const edit = stepStateEdit(working, step, "done");
    if (edit) {
      operations.push(...edit.operations);
      working = applyAll(working, edit.operations).document;
    }
  }
  return operations;
}
