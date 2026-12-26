/**
 * What the photo of the bed found, put to use on the drawing. The holders that hold the
 * material down, such as clamps, weights or magnets, become areas kept free, one turned
 * rectangle each with a margin around it, which the check and the nesting keep the
 * parts off; and the outline of a piece of material becomes a path to draw on, such as
 * the line to cut a coaster's shape again. Each is one step, which an undo takes back.
 * Plain functions, so that the window and the chat do it alike.
 */
import { type Bed, type BedShape, inZone, type Point } from "./bed.ts";
import { reservedOutlines } from "./check.ts";
import {
  canvasBed,
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Layer,
  topOpenLayer,
} from "./model.ts";
import { newIds } from "./new-ids.ts";
import type { Operation } from "./operations.ts";
import { leastBox, type TurnedBox } from "./region.ts";
import { simplified, smoothLoop } from "./trace.ts";

/** How far around a holder the area that keeps it free reaches, in mm. */
export const HOLDER_MARGIN = 2;

/** How near an outline of a piece follows the photo's edge, in mm, before it goes on smoothly. */
const OUTLINE_TOLERANCE = 0.4;

/** The names of what the steps add, in the language of the window; English unless given. */
export interface BedShapeNames {
  /** The name of an area that keeps a holder free, with the holder's number: Holder 2. */
  readonly holder: string;
  /** The name of the outline of a piece, with the piece's number: Outline of piece 1. */
  readonly outline: string;
}

/** The names in English, as the chat gets them. */
export const BED_SHAPE_NAMES: BedShapeNames = {
  holder: "Holder",
  outline: "Outline of piece",
};

/** A step: its label, its operations, and the ids of what it adds. */
export interface BedShapeEdit {
  readonly label: string;
  readonly operations: Operation[];
  readonly ids: Id[];
}

/** The rectangle of the least area round a holder, which its area kept free is laid round, and whose middle says whether one covers it. */
const boxOfHolder = (holder: BedShape): TurnedBox =>
  leastBox(holder[0] as Point[]);

/**
 * The holders of the bed that no area kept free covers yet, by their numbers from 1 in
 * the order that the bed lists them: those whose middle lies in no area kept free. Each
 * area counts by itself: where the areas of two clamps side by side overlap, the rule of
 * even and odd over both took the ground that they share for free ground, so that a
 * holder kept free counted as open.
 */
export function freeHolders(document: Document): number[] {
  const kept = new Map<Id, (readonly Point[])[]>();
  for (const { part, points, closed } of reservedOutlines(document)) {
    if (closed) {
      kept.set(part, [...(kept.get(part) ?? []), points]);
    }
  }
  const areas = [...kept.values()];
  return (canvasBed(document)?.holders ?? []).flatMap((holder, index) => {
    const { centre } = boxOfHolder(holder);
    return areas.some((area) => inZone(area, centre)) ? [] : [index + 1];
  });
}

/** The numbers asked for, or all, each a number of one of a count of things of a kind. */
function numbersOf(
  asked: readonly number[] | undefined,
  count: number,
  kind: string,
): number[] {
  const numbers = asked ?? Array.from({ length: count }, (_, at) => at + 1);
  for (const number of numbers) {
    if (!Number.isInteger(number) || number < 1 || number > count) {
      throw new DocumentError(
        `${number} is no number of a ${kind} on the photo of the bed, which has ${count}: they count from 1, as read_bed lists them.`,
      );
    }
  }
  return [...new Set(numbers)];
}

/** A millimetre value without the noise of the sums, to a thousandth. */
const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;

/**
 * The operations that add objects to the end of a layer, one after the other, each made
 * by its id, which no object of the document nor one made before has.
 */
export function added(
  document: Document,
  layer: Layer,
  prefix: string,
  count: number,
  made: (id: Id, index: number) => DrawObject,
): { operations: Operation[]; ids: Id[] } {
  const fresh = newIds(document);
  const ids = Array.from({ length: count }, () => fresh.next(prefix));
  return {
    operations: ids.map((id, index) => ({
      type: "add-object",
      layer: layer.id,
      index: layer.objects.length + index,
      object: made(id, index),
    })),
    ids,
  };
}

/** The layer that a step adds to: the one named, else the top one that shows and isn't locked. */
export function layerOf(document: Document, layer: Id | undefined): Layer {
  const found = layer
    ? document.layers.find((each) => each.id === layer)
    : topOpenLayer(document);
  if (!found) {
    throw new DocumentError(
      layer
        ? `${layer} is no layer of the document.`
        : "Every layer is locked; name a layer, or unlock one first.",
    );
  }
  return found;
}

/** The place and the size of the area that keeps a holder free: its rectangle, HOLDER_MARGIN larger on every side. */
function areaOfHolder(
  holder: BedShape,
): Pick<DrawObject & { kind: "rect" }, "transform" | "width" | "height"> {
  const box = boxOfHolder(holder);
  const [width, height] = [
    box.width + 2 * HOLDER_MARGIN,
    box.height + 2 * HOLDER_MARGIN,
  ];
  const turn = (box.angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return {
    // The rectangle turned with the holder, its middle on the holder's.
    transform: [
      tidy(cos),
      tidy(sin),
      tidy(-sin),
      tidy(cos),
      tidy(box.centre[0] - (cos * width - sin * height) / 2),
      tidy(box.centre[1] - (sin * width + cos * height) / 2),
    ],
    width: tidy(width),
    height: tidy(height),
  };
}

/**
 * Keeps holders of the bed free, by their numbers from 1, else every one: an area kept
 * free on a layer for each that no area covers yet, the rectangle of the least area
 * round it turned with it, HOLDER_MARGIN larger on every side, named by its number.
 * Nothing to do where every one of them is covered already, so that none is covered twice.
 */
export function keepHoldersFreeEdit(
  document: Document,
  numbers?: readonly number[],
  layer?: Id,
  names: BedShapeNames = BED_SHAPE_NAMES,
): BedShapeEdit {
  const holders = canvasBed(document)?.holders ?? [];
  if (holders.length === 0) {
    throw new DocumentError(
      "The photo of the bed found no holders, such as clamps, that hold the material down.",
    );
  }
  const open = new Set(freeHolders(document));
  const chosen = numbersOf(numbers, holders.length, "holder").filter((number) =>
    open.has(number),
  );
  const { operations, ids } = added(
    document,
    layerOf(document, layer),
    "reserved",
    chosen.length,
    (id, index) => {
      const number = chosen[index] as number;
      return {
        id,
        name: `${names.holder} ${number}`,
        kind: "rect",
        ...areaOfHolder(holders[number - 1] as BedShape),
        cornerRadius: 0,
        style: DEFAULT_STYLE,
        process: null,
        helper: true,
        reserved: true,
      };
    },
  );
  return {
    label:
      chosen.length === 1 ? "Keep the holder free" : "Keep the holders free",
    operations,
    ids,
  };
}

/** The label of the step that takes away what the photo took for a holder. */
export const NO_HOLDERS_LABEL = "Take away what is no holder";

/**
 * Takes away what the photo of the bed took for holders, such as the edge of the bed, by
 * their numbers from 1, with the areas that keepHoldersFreeEdit laid round them, where
 * those lie as it laid them.
 */
export function noHoldersEdit(
  document: Document,
  numbers: readonly number[],
): Omit<BedShapeEdit, "ids"> {
  const holders = canvasBed(document)?.holders ?? [];
  const wrong = new Set(numbersOf(numbers, holders.length, "holder"));
  const areas = [...wrong].map((number) =>
    areaOfHolder(holders[number - 1] as BedShape),
  );
  const near = (one: number, other: number) => Math.abs(one - other) < 0.01;
  const laid = Object.values(document.objects).filter(
    (object) =>
      object.kind === "rect" &&
      object.reserved === true &&
      areas.some(
        (area) =>
          near(area.width, object.width) &&
          near(area.height, object.height) &&
          area.transform.every((value, at) =>
            near(value, object.transform[at] as number),
          ),
      ),
  );
  const { holders: all, ...rest } = document.bed as Bed;
  const stay = (all as readonly BedShape[]).filter(
    (_, at) => !wrong.has(at + 1),
  );
  return {
    label: NO_HOLDERS_LABEL,
    operations: [
      ...laid.map(({ id }) => ({ type: "remove-object" as const, id })),
      {
        type: "set-bed",
        bed: { ...rest, ...(stay.length > 0 ? { holders: stay } : {}) },
      },
    ],
  };
}

/**
 * The outlines of pieces of the bed as paths, by their numbers from 1, else of every
 * piece: one path each on a layer, its holes in it, curved where the edge goes on
 * smoothly and with corners where it turns, named by its number.
 */
export function pieceOutlinesEdit(
  document: Document,
  numbers?: readonly number[],
  layer?: Id,
  names: BedShapeNames = BED_SHAPE_NAMES,
): BedShapeEdit {
  const pieces = canvasBed(document)?.pieces ?? [];
  if (pieces.length === 0) {
    throw new DocumentError(
      "The photo of the bed found no pieces of material whose outlines it keeps: capture_bed takes a new photo.",
    );
  }
  const chosen = numbersOf(numbers, pieces.length, "piece");
  const { operations, ids } = added(
    document,
    layerOf(document, layer),
    "path",
    chosen.length,
    (id, index) => {
      const number = chosen[index] as number;
      return {
        id,
        kind: "path",
        name: `${names.outline} ${number}`,
        transform: [1, 0, 0, 1, 0, 0],
        style: DEFAULT_STYLE,
        process: null,
        d: (pieces[number - 1] as BedShape)
          .map((loop) =>
            smoothLoop(
              simplified([...loop, loop[0] as Point], OUTLINE_TOLERANCE).slice(
                0,
                -1,
              ),
              tidy,
            ),
          )
          .join(" "),
      };
    },
  );
  return {
    label:
      chosen.length === 1 ? "Outline of a piece as path" : "Outlines as paths",
    operations,
    ids,
  };
}

/** The number from 1 of the piece of the bed under a point in mm on the artboard; null for none. */
export function pieceAt(bed: Bed | undefined, point: Point): number | null {
  const found = (bed?.pieces ?? []).findIndex((piece) => inZone(piece, point));
  return found < 0 ? null : found + 1;
}
