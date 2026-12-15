/**
 * What a jig for a series is, as its group keeps it, so that it is filled again later
 * and kept as a template: the blank that each pocket holds, how much room the pocket
 * leaves round it, where the pockets lie on the jig, how large the jig is, and where it
 * lies on the O1's board against its corner stop.
 */

/** A jig for a series of blanks, cut by the X1, which the O1 prints into. */
export interface Jig {
  /** The outline of a blank in mm about its middle, as each pocket holds it. */
  readonly blank: readonly (readonly [number, number])[];
  /** The room in mm that a pocket leaves round its blank. */
  readonly clearance: number;
  /** The middle of the blank in each pocket, in mm from the jig's top left corner. */
  readonly pockets: readonly (readonly [number, number])[];
  /** The size of the jig in mm. */
  readonly width: number;
  readonly height: number;
  /** The board of the O1 that the jig lies on. */
  readonly board: "o1" | "o1-small";
  /** Where the jig's top left corner lies on that board against the corner stop, in mm. */
  readonly corner: readonly [number, number];
}

/** The most pockets that a jig has. */
export const MAX_POCKETS = 200;

const isPoint = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((each) => typeof each === "number" && Number.isFinite(each));

/** Why a jig is wrong, or null for one that is right. */
export function jigProblem(jig: unknown): string | null {
  if (typeof jig !== "object" || jig === null) {
    return "it is the numbers of a jig";
  }
  const { blank, clearance, pockets, width, height, board, corner } =
    jig as Record<string, unknown>;
  if (!(Array.isArray(blank) && blank.length >= 3 && blank.every(isPoint))) {
    return "its blank is an outline of at least 3 points";
  }
  if (
    !(Array.isArray(pockets) && pockets.length >= 1) ||
    pockets.length > MAX_POCKETS ||
    !pockets.every(isPoint)
  ) {
    return `it has 1 to ${MAX_POCKETS} pockets, each a point`;
  }
  const sizes = [clearance, width, height];
  if (
    !sizes.every(
      (size) => typeof size === "number" && Number.isFinite(size) && size >= 0,
    ) ||
    (width as number) <= 0 ||
    (height as number) <= 0
  ) {
    return "its clearance and size are numbers of mm, its size more than 0";
  }
  if (board !== "o1" && board !== "o1-small") {
    return "it lies on the board o1 or o1-small";
  }
  if (!isPoint(corner)) {
    return "its corner is a point";
  }
  return null;
}
