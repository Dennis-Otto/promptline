/**
 * A sheet or an offcut of the stock laid under a drawing, and the parts of the drawing
 * nested onto it: the steps that do it, and what a nesting is asked to find out whether all
 * of them fit. Plain functions, so that the window and the chat lay the same.
 */

import { type Point, zoneArea } from "../document/bed.ts";
import { designParts } from "../document/cut-parts.ts";
import {
  type BlankShape,
  MAX_BLANK_NAME,
  turnedShape,
} from "../document/document-blank.ts";
import { documentMaterial, LOOKS } from "../document/look.ts";
import { machineOf, sizesItself } from "../document/machines.ts";
import {
  chooseMaterialEdit,
  type Material,
  materialOf,
  type ProcessModules,
} from "../document/materials.ts";
import {
  type Artboard,
  type Document,
  type DrawObject,
  type Id,
  platesOf,
} from "../document/model.ts";
import { NEST_MARGIN } from "../document/nest.ts";
import type { NestAsk } from "../document/nest-job.ts";
import { applyAll, type Operation } from "../document/operations.ts";
import { plateObjects } from "../document/plate-objects.ts";
import {
  artboardOperations,
  looseParts,
  partsToNest,
} from "../document/plates.ts";
import { simplified } from "../document/trace.ts";
import type { Locale } from "../i18n.ts";
import { insetShape, outlineOf, type Shaped } from "./rest.ts";
import { recordArea, type StockRecord } from "./stock-record.ts";

/** What laying a sheet or an offcut under the drawing goes by. */
export interface TakingStock {
  readonly library: readonly Material[];
  readonly locale: Locale;
  readonly modules?: ProcessModules | undefined;
  /** What the record goes by, as the drawing keeps it. */
  readonly name: string;
  /** Whether it lies turned a quarter. */
  readonly turned?: boolean | undefined;
  /** How far from its edges the parts keep, in mm, 3 unless given. */
  readonly margin?: number | undefined;
  /** Whether the parts may turn by the degree; unless given, they may on a material without a grain. */
  readonly free?: boolean | undefined;
}

/** Whether the parts may turn by the degree on a record: on acrylic or card, not on wood nor on what nobody knows. */
export function turnsFreely(
  { material }: StockRecord,
  free?: boolean,
): boolean {
  return free ?? LOOKS[material?.id ?? ""]?.grain === null;
}

/** A sheet or an offcut with its box and its outline as it lies, also turned a quarter. */
export function asItLies(record: Shaped, turned = false): Shaped {
  const { width, height, outline } = record;
  return turned
    ? {
        width: height,
        height: width,
        ...(outline ? { outline: turnedShape(outline, height) } : {}),
      }
    : { width, height, ...(outline ? { outline } : {}) };
}

/** The most that a machine takes; no end for a drawing for none, or for what lies on no bed. */
function reach(artboard: Artboard): { width: number; height: number } {
  const machine = machineOf(artboard);
  return machine && !sizesItself(machine)
    ? machine
    : { width: Number.POSITIVE_INFINITY, height: Number.POSITIVE_INFINITY };
}

/**
 * The ways that a piece can lie: as it is and turned a quarter, the one that the machine
 * takes all of first; that one alone where the parts turn by the degree anyway.
 */
export function waysToLie(
  record: Shaped,
  artboard: Artboard,
  free = false,
): boolean[] {
  const { width, height, outline } = record;
  if (!outline && width === height) {
    return [false];
  }
  const most = reach(artboard);
  const takes = (across: number, down: number) =>
    across <= most.width && down <= most.height;
  const ways =
    !takes(width, height) && takes(height, width)
      ? [true, false]
      : [false, true];
  return free ? ways.slice(0, 1) : ways;
}

/**
 * The artboard for a piece as it lies: for a sheet its size, as much of it as the machine
 * takes; for an offcut the one that there is, larger where the offcut is. One round a cup
 * or inside a crystal gives way to the bed of the X1.
 */
function artboardFor(
  { artboard }: Document,
  { kind }: StockRecord,
  { width, height }: Shaped,
): Artboard {
  const machine = machineOf(artboard);
  const own =
    machine && sizesItself(machine)
      ? { width: 1, height: 1, machine: "x1" }
      : artboard;
  const most = reach(own);
  const least = kind === "sheet" ? { width: 1, height: 1 } : own;
  return {
    ...own,
    width: Math.max(least.width, Math.min(most.width, width)),
    height: Math.max(least.height, Math.min(most.height, height)),
  };
}

/** What the drawing keeps under it: the outline of an offcut as its material; of a sheet nothing, as the artboard is it. */
function bedFor(
  document: Document,
  record: StockRecord,
  lies: Shaped,
  margin: number,
): Operation[] {
  if (record.kind === "offcut") {
    const outline = outlineOf(lies);
    return [
      {
        type: "set-bed",
        bed: {
          shown: true,
          kept: false,
          zone: insetShape(outline, margin),
          zoneBy: "user",
          pieces: [outline],
        },
      },
    ];
  }
  // The outline of the offcut before is no material any more; a photo stays.
  return document.stock?.kind === "offcut" &&
    document.bed &&
    !document.bed.photo
    ? [{ type: "set-bed", bed: null }]
    : [];
}

/**
 * The operations that lay a sheet or an offcut under the drawing: the artboard, its material
 * with the values of the layers, its outline where it is an offcut, and what the drawing
 * keeps of it.
 */
export function takeStockEdit(
  document: Document,
  record: StockRecord,
  { library, locale, modules, name, turned, margin }: TakingStock,
): { label: string; operations: Operation[] } {
  const lies = asItLies(record, turned);
  const artboard = artboardFor(document, record, lies);
  const { width, height } = document.artboard;
  const same =
    artboard.width === width &&
    artboard.height === height &&
    artboard.machine === document.artboard.machine;
  const material = record.material && materialOf(record.material.id, library);
  return {
    label:
      record.kind === "sheet"
        ? `Lay onto the sheet ${name}`
        : `Lay onto the offcut ${name}`,
    operations: [
      ...(document.blank ? [{ type: "set-blank", blank: null } as const] : []),
      ...(same ? [] : artboardOperations(document, artboard)),
      ...(record.material && document.material?.id !== record.material.id
        ? material
          ? chooseMaterialEdit(document, material, locale, modules).operations
          : [{ type: "set-material", material: record.material } as const]
        : []),
      ...bedFor(document, record, lies, margin ?? NEST_MARGIN),
      {
        type: "set-stock",
        stock: {
          id: record.id,
          kind: record.kind as "sheet" | "offcut",
          name: name.slice(0, MAX_BLANK_NAME),
          ...lies,
          material: record.material?.id,
          ...(record.price ? { price: record.price } : {}),
        },
      },
    ],
  };
}

/** The step after which the drawing is cut from nothing of the stock; its artboard and its material stay. Null where it is from none. */
export function leaveStockEdit(
  document: Document,
): { label: string; operations: Operation[] } | null {
  const { stock, bed } = document;
  if (!stock) {
    return null;
  }
  return {
    label: `Cut from the stock no more: ${stock.name}`,
    operations: [
      ...(stock.kind === "offcut" && bed && !bed.photo
        ? [{ type: "set-bed", bed: null } as const]
        : []),
      { type: "set-stock", stock: null },
    ],
  };
}

/** The parts of a drawing that a nesting onto other material moves: all that is made, on every plate of one side. */
export function allParts(document: Document): Id[][] {
  const seen = new Set(
    document.layers.flatMap((layer) => (layer.visible ? layer.objects : [])),
  );
  const ids = Array.from({ length: platesOf(document) }, (_, at) =>
    plateObjects(document, at),
  )
    .flat()
    .filter(
      (id) =>
        seen.has(id) && (document.objects[id] as DrawObject).helper !== true,
    );
  return looseParts(document, partsToNest(document, ids).parts).parts;
}

/**
 * A drawing with a sheet or an offcut under it, before its parts move, with the steps to
 * there and what its nesting is asked: onto an offcut alone, or onto as many sheets as the
 * parts take.
 */
export function stockNest(
  document: Document,
  record: StockRecord,
  taking: TakingStock,
): {
  label: string;
  operations: Operation[];
  document: Document;
  ask: NestAsk;
} {
  const { label, operations } = takeStockEdit(document, record, taking);
  const laid = applyAll(document, operations).document;
  return {
    label,
    operations,
    document: laid,
    ask: {
      parts: allParts(laid),
      ...(record.kind === "offcut" ? { limit: 1 } : {}),
      turn: turnsFreely(record, taking.free),
      ...(taking.margin === undefined ? {} : { margin: taking.margin }),
    },
  };
}

/** How far the thickness of an offcut may be from that of the material of the drawing, in mm. */
const SAME_THICKNESS = 0.5;

/** Whether a sheet or an offcut is of the material of the drawing and as thick; any is for a drawing of none. */
export function ofMaterial(
  document: Document,
  { material, thickness }: StockRecord,
  library: readonly Material[],
): boolean {
  const id = documentMaterial(document);
  const known = id && materialOf(id, library);
  return (
    id === null ||
    (material?.id === id &&
      (thickness === undefined ||
        !known ||
        Math.abs(thickness - known.thickness) <= SAME_THICKNESS))
  );
}

/**
 * The offcuts that the parts of the drawing may fit onto, the smallest first: those of its
 * material that are as large as the parts together. The nesting says whether they do.
 */
export function offcutsToTry(
  document: Document,
  records: readonly StockRecord[],
  library: readonly Material[],
): StockRecord[] {
  let area = 0;
  for (let at = 0; at < platesOf(document); at += 1) {
    for (const { loops } of designParts(document, at)) {
      area += zoneArea(loops);
    }
  }
  return records
    .filter(
      (record) =>
        record.kind === "offcut" &&
        ofMaterial(document, record, library) &&
        recordArea(record) >= area,
    )
    .sort((one, other) => recordArea(one) - recordArea(other));
}

/** The sheets of the material of the drawing that there are, the smallest first. */
export function sheetsFor(
  document: Document,
  records: readonly StockRecord[],
  library: readonly Material[],
): StockRecord[] {
  return records
    .filter(
      (record) =>
        record.kind === "sheet" &&
        record.count > 0 &&
        ofMaterial(document, record, library),
    )
    .sort((one, other) => recordArea(one) - recordArea(other));
}

/** How far the drawing of the parts on an offcut may stray from them, in mm, and the most points of it. */
const LOOK = 0.4;
const LOOK_POINTS = 3000;

/** The outlines of the parts as a nesting laid them onto the first plate, to show them on their offcut. */
export function laidParts(document: Document): BlankShape {
  const loops: Point[][] = [];
  let points = 0;
  for (const part of designParts(document, 0)) {
    for (const loop of part.loops) {
      const line = simplified([...loop, loop[0] as Point], LOOK).slice(0, -1);
      points += line.length;
      if (line.length > 2 && points <= LOOK_POINTS) {
        loops.push(line);
      }
    }
  }
  return loops;
}
