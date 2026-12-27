/**
 * The blank that a drawing is for, such as a tumbler, a slate or a block of crystal that
 * the user bought ready to be decorated: what the document keeps of it, so that a computer
 * whose shelf lacks the blank still knows its name, its size, its price and where it takes
 * print. The artboard is the blank's front, or the surface of a cup unrolled, and each
 * further plate of that size is one more of it. A file of an older Promptline has none, and
 * an older Promptline reads a newer file without it.
 */
import { type Point, zoneProblem, zoneTestOf } from "./bed.ts";
import { type Document, plateArtboard, platesOf } from "./model.ts";
import { type Bounds, boundsOf, toSegment } from "./region.ts";

/** The kinds of blanks: what is round and turns, a block of crystal, and what lies flat. */
export const BLANK_KINDS = [
  "cup",
  "crystal",
  "flat",
  "light",
  "picture",
] as const;
export type BlankKind = (typeof BLANK_KINDS)[number];

/** Closed loops in mm on the artboard, holes inside the loops that hold them. */
export type BlankShape = readonly (readonly Point[])[];

/** The longest name of a blank. */
export const MAX_BLANK_NAME = 80;

/** The highest price of a blank, in the currency of the settings. */
export const MAX_BLANK_PRICE = 100_000;

/** The longest side of a blank and the thickest one, in mm. */
export const MAX_BLANK_SIDE = 5000;
export const MAX_BLANK_THICKNESS = 300;

/** What a document keeps of the blank that it is for. */
export interface DocumentBlank {
  /** The blank on the user's shelf, by its id. */
  readonly id: string;
  readonly name: string;
  readonly kind: BlankKind;
  /** The artboard that it takes, in mm: once the artboard has another size, it is for the blank no more. */
  readonly width: number;
  readonly height: number;
  /** How thick a flat one is, in mm. */
  readonly thickness?: number | undefined;
  /** Its outline, where it isn't the whole artboard, such as a round coaster. */
  readonly outline?: BlankShape | undefined;
  /** Where it may be printed or engraved; all of it without. */
  readonly area?: BlankShape | undefined;
  /** What one costs to buy, in the currency of the settings. */
  readonly price?: number | undefined;
}

const within = (value: unknown, least: number, most: number): boolean =>
  typeof value === "number" && value >= least && value <= most;

/** Why the blank of a document is wrong, or null for one that is right. */
export function documentBlankProblem(raw: unknown): string | null {
  const blank = (raw ?? {}) as Record<string, unknown>;
  if (typeof blank.id !== "string" || !/^[\w-]{1,80}$/.test(blank.id)) {
    return "its id is of 1 to 80 letters, digits, dashes and underscores";
  }
  if (
    typeof blank.name !== "string" ||
    blank.name.trim() === "" ||
    blank.name.length > MAX_BLANK_NAME
  ) {
    return `its name has 1 to ${MAX_BLANK_NAME} characters`;
  }
  if (!(BLANK_KINDS as readonly unknown[]).includes(blank.kind)) {
    return `its kind is ${BLANK_KINDS.join(", ")}`;
  }
  if (
    !(
      within(blank.width, 1, MAX_BLANK_SIDE) &&
      within(blank.height, 1, MAX_BLANK_SIDE)
    )
  ) {
    return `its width and height are 1 to ${MAX_BLANK_SIDE} mm`;
  }
  if (
    blank.thickness !== undefined &&
    !within(blank.thickness, 0.01, MAX_BLANK_THICKNESS)
  ) {
    return `its thickness is 0.01 to ${MAX_BLANK_THICKNESS} mm`;
  }
  if (blank.price !== undefined && !within(blank.price, 0, MAX_BLANK_PRICE)) {
    return `its price is 0 to ${MAX_BLANK_PRICE}`;
  }
  for (const key of ["outline", "area"] as const) {
    const problem = blank[key] === undefined ? null : shapeProblem(blank[key]);
    if (problem) {
      return `its ${key} is wrong: ${problem}`;
    }
  }
  return null;
}

/** Why an outline is wrong, or null for one of a loop or more. */
export function shapeProblem(shape: unknown): string | null {
  return Array.isArray(shape) && shape.length === 0
    ? "it has a loop or more"
    : zoneProblem(shape);
}

/** How far the artboard may be from the size of the blank to still be its, in mm: what rounding leaves. */
const SAME_SIZE = 0.05;

const sameSize = (
  one: { readonly width: number; readonly height: number },
  other: { readonly width: number; readonly height: number },
): boolean =>
  Math.abs(one.width - other.width) <= SAME_SIZE &&
  Math.abs(one.height - other.height) <= SAME_SIZE;

/**
 * The blank that the drawing lies on: the one that it keeps, while the artboard still has
 * its size; null for a drawing of none, and once another size was set, as for another job.
 */
export function blankOn(document: Document): DocumentBlank | null {
  const { blank } = document;
  return blank && sameSize(blank, document.artboard) ? blank : null;
}

/** The plates that are each one of the blank, counted from 0: those of the artboard's size, a back being no other blank. */
export function blankPlates(document: Document): number[] {
  const blank = blankOn(document);
  if (!blank) {
    return [];
  }
  const backs = new Set((document.plateBacks ?? []).map(({ plate }) => plate));
  return Array.from({ length: platesOf(document) }, (_, at) => at).filter(
    (at) => !backs.has(at) && sameSize(blank, plateArtboard(document, at)),
  );
}

/** How far a point may lie outside an outline and still count as on it, in mm: what the corners of a round outline cut off. */
const ON_EDGE = 0.1;

/** Whether a point lies on an edge of an outline, or as good as on it. */
const onEdge = (shape: BlankShape, point: Point): boolean =>
  shape.some((loop) =>
    loop.some(
      (from, at) =>
        toSegment(point, from, loop[(at + 1) % loop.length] as Point) <=
        ON_EDGE,
    ),
  );

/** Whether a point lies on an outline, its edge included. */
export function onShape(shape: BlankShape): (point: Point) => boolean {
  const inside = zoneTestOf(shape);
  return (point) => inside(point) || onEdge(shape, point);
}

/** An outline turned a quarter with the artboard: what lay to its left lies at its top. */
export function turnedShape(shape: BlankShape, height: number): Point[][] {
  return shape.map((loop) => loop.map(([x, y]): Point => [height - y, x]));
}

/**
 * The blank turned a quarter, as the artboard is where its width and height change places,
 * such as a board from upright to lying; null for what can't lie turned, a cup.
 */
export function turnedBlank(blank: DocumentBlank): DocumentBlank | null {
  if (blank.kind === "cup") {
    return null;
  }
  const { width, height, outline, area } = blank;
  return {
    ...blank,
    width: height,
    height: width,
    ...(outline ? { outline: turnedShape(outline, height) } : {}),
    ...(area ? { area: turnedShape(area, height) } : {}),
  };
}

/**
 * What an agent reads of the blank that the drawing lies on: its measures, and the box of
 * where it takes print in mm on the artboard, as its outline may have hundreds of points;
 * whether it is no rectangle, and none once the artboard has another size.
 */
export function blankSeen(document: Document) {
  const blank = blankOn(document);
  if (!blank) {
    return null;
  }
  const { outline, area, ...rest } = blank;
  return {
    ...rest,
    ...(outline ? { outlined: true } : {}),
    area: area
      ? (boundsOf(area) as Bounds)
      : { x: 0, y: 0, width: blank.width, height: blank.height },
  };
}
