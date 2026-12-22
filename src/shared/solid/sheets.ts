/**
 * The sheets of an assembly whose parts aren't all as thick as the material, as a base of
 * 5 mm under walls of 3 mm. The placement of a part says how thick it is where it is cut
 * from another sheet, as the decision on parts of several thicknesses says; what a plate
 * is cut from follows from its parts, and a part placed anew takes it over. Plain
 * functions, so that the window, the chat and the tests tell the sheets alike.
 */
import type { Document, Id } from "../document/model.ts";
import { type SolidPart, solidParts } from "./parts.ts";

/** How near a thickness lies to that of the material to be the same sheet, in mm. */
const SAME_SHEET = 0.001;

/** How thick some parts are, by their ids or by their plate. */
export interface SheetAsked {
  /** How thick, in mm; null for as thick as the material again. */
  readonly thickness: number | null;
  /** The ids of the parts. */
  readonly parts?: readonly string[] | undefined;
  /** The plate, counted from 0, whose parts all are. */
  readonly plate?: number | undefined;
}

/**
 * The thickness of its own that a part takes for one asked: none where it is that of the
 * material, so that the part follows the material as the others do.
 */
export function ownThickness(
  asked: number | null,
  material: number | null,
): number | undefined {
  return asked === null ||
    (material !== null && Math.abs(asked - material) < SAME_SHEET)
    ? undefined
    : asked;
}

/**
 * The thickness of the sheet that each plate is cut from, by the plate counted from 0,
 * where its placed parts all have the same one of their own; none for a plate of the
 * material, or of parts of several thicknesses.
 */
export function plateSheets(
  document: Document,
  parts: readonly SolidPart[],
): Map<number, number> {
  const placed = document.assembly?.parts ?? {};
  const sheets = new Map<number, number | undefined>();
  for (const { id, plate } of parts) {
    const placement = placed[id];
    if (placement) {
      const own = placement.thickness;
      const same = !sheets.has(plate) || sheets.get(plate) === own;
      sheets.set(plate, same ? own : undefined);
    }
  }
  return new Map(
    [...sheets].flatMap(([plate, own]) =>
      own === undefined ? [] : [[plate, own] as const],
    ),
  );
}

/**
 * How thick each part is that isn't as thick as the material, by its id: as asked, else
 * as its placement says; one not placed yet, as the sheet of its plate.
 */
export function ownThicknesses(
  document: Document,
  parts: readonly SolidPart[],
  material: number | null,
  asked: readonly SheetAsked[] = [],
): Map<string, number> {
  const placed = document.assembly?.parts ?? {};
  const sheets = plateSheets(document, parts);
  const own = new Map<string, number>();
  const set = (id: string, thickness: number | undefined) => {
    if (thickness === undefined) {
      own.delete(id);
    } else {
      own.set(id, thickness);
    }
  };
  for (const { id, plate } of parts) {
    set(id, placed[id] ? placed[id].thickness : sheets.get(plate));
  }
  for (const { thickness, parts: named, plate } of asked) {
    const ids = new Set(named);
    for (const part of parts) {
      if (ids.has(part.id) || part.plate === plate) {
        set(part.id, ownThickness(thickness, material));
      }
    }
  }
  return own;
}

/**
 * How thick the parts are that aren't as thick as the material, by the objects of their
 * outlines and holes: none in a drawing without such parts, at once.
 */
export function objectSheets(
  document: Document,
  material: number | null,
): ReadonlyMap<Id, number> {
  const placed = Object.values(document.assembly?.parts ?? {});
  const sheets = new Map<Id, number>();
  if (placed.every((placement) => placement.thickness === undefined)) {
    return sheets;
  }
  const parts = solidParts(document);
  const own = ownThicknesses(document, parts, material);
  for (const part of parts) {
    const thickness = own.get(part.id);
    if (thickness !== undefined) {
      for (const { object } of part.sources) {
        sheets.set(object, thickness);
      }
    }
  }
  return sheets;
}
