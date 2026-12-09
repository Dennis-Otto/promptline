/**
 * A rubber stamp of a design, as the window and the chat ask for it: the margin of the
 * frame around the design, whether the frame has a notch that shows which way up the
 * stamp goes onto its handle, the names of what it makes, and the rubber that the
 * laser makes it of, which the library gets where it has none. Plain values and
 * functions; the window makes the stamp, as CanvasKit does its geometry.
 */
import type { Material } from "./materials.ts";
import { CUT_LAYERS } from "./print-cut.ts";

export interface Stamp {
  /** How far the frame lies from the design, in mm, all of it engraved away. */
  readonly margin: number;
  /** Whether the top edge of the frame has a small notch, where the top of the print is. */
  readonly handle: boolean;
}

export const DEFAULT_STAMP: Stamp = { margin: 3, handle: true };

/** The widest margin of a stamp, in mm. */
export const MAX_STAMP_MARGIN = 50;

/** Why the values of a stamp are wrong, or null where they are right. */
export function stampProblem(raw: unknown): string | null {
  const stamp = (raw ?? {}) as Record<string, unknown>;
  if (
    !(
      typeof stamp.margin === "number" &&
      stamp.margin > 0 &&
      stamp.margin <= MAX_STAMP_MARGIN
    )
  ) {
    return `its margin is above 0 and at most ${MAX_STAMP_MARGIN} mm`;
  }
  return typeof stamp.handle === "boolean"
    ? null
    : "whether it has the notch of its handle is true or false";
}

/** How deep the notch of the handle reaches into the margin, in mm: at most 2, and well clear of the design. */
export function notchDepth(margin: number): number {
  return Math.min(2, Math.round(margin * 6) / 10);
}

/** The names of a stamp and of what it makes, as the window or the chat gives them. */
export interface StampNames {
  readonly group: string;
  /** The area around the design that the laser engraves away. */
  readonly engraving: string;
  /** The outline of the frame that the laser cuts. */
  readonly outline: string;
  /** The layers that engrave and that cut, where the document has none. */
  readonly engraveLayer: string;
  readonly cutLayer: string;
}

export const STAMP_NAMES: StampNames = {
  group: "Stamp",
  engraving: "Stamp engraving",
  outline: "Stamp outline",
  engraveLayer: "Engrave",
  cutLayer: CUT_LAYERS[0] as string,
};

/**
 * Laser rubber of 2.3 mm, as a material of the user's: its design engraved deep in two
 * passes, so that the letters stand clear of the ink, and its frame cut. Starting
 * values for the X1, as the other materials have them: a test grid tells the best.
 */
export const STAMP_RUBBER: Material = {
  id: "own-stamp-rubber",
  name: { en: "Stamp rubber", de: "Stempelgummi" },
  thickness: 2.3,
  kerf: 0.2,
  laser: {
    cut: { power: 70, speed: 10, passes: 1 },
    score: { power: 15, speed: 200, passes: 1 },
    "engrave-vector": { power: 80, speed: 150, passes: 2 },
    "engrave-raster": { power: 80, speed: 200, passes: 2 },
  },
};

/** The rubber of a library: the one that stamps add, or another whose name says rubber; null for none. */
export function rubberIn(library: readonly Material[]): Material | null {
  return (
    library.find((each) => each.id === STAMP_RUBBER.id) ??
    library.find((each) =>
      /rubber|gummi/i.test(`${each.name.en} ${each.name.de}`),
    ) ??
    null
  );
}
