/**
 * A cup on the rotary attachment of the O1: the artboard is its surface unrolled, as
 * xTool Studio lays it out, as wide as the cup is round at its widest end, less what
 * its handle takes, and as high as the print is long along the cup. A cup that tapers
 * prints narrower towards its narrow end; xTool Studio's image correction makes up for
 * it, which the export turns on for such a cup.
 */
import type { Artboard, Cup } from "./model.ts";

/** The machine of the O1 round a cup. */
export const ROTARY = "o1-rotary";

/** The sizes of a cup that Promptline takes: its diameters and length in mm, its handle in degrees. */
export const CUP_RANGES = {
  diameter: [10, 300],
  handle: [0, 180],
  length: [1, 300],
} as const;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The cup of an artboard round one: the one that it keeps, or else a straight one as
 * round as the artboard is wide, without a handle.
 */
export function cupOf(artboard: Artboard): Cup {
  if (artboard.cup) {
    return artboard.cup;
  }
  const diameter = round(artboard.width / Math.PI);
  return { top: diameter, bottom: diameter, handle: 0 };
}

/** The width of a cup unrolled, in mm: round its widest end, less its handle. */
export function unrolledWidth(cup: Cup): number {
  return round(
    Math.PI * Math.max(cup.top, cup.bottom) * (1 - cup.handle / 360),
  );
}

/** How much narrower a cup prints at its narrow end, in whole percent; 0 where it is straight. */
export function narrower(cup: Cup): number {
  return Math.round(
    (1 - Math.min(cup.top, cup.bottom) / Math.max(cup.top, cup.bottom)) * 100,
  );
}

/** Why a cup is wrong, or null where it is right. */
export function cupProblem(raw: unknown): string | null {
  const cup = (raw ?? {}) as Record<string, unknown>;
  const [low, high] = CUP_RANGES.diameter;
  for (const key of ["top", "bottom"]) {
    const value = cup[key];
    if (!(typeof value === "number" && value >= low && value <= high)) {
      return `its ${key} diameter is ${low} to ${high} mm`;
    }
  }
  const [none, most] = CUP_RANGES.handle;
  const handle = cup.handle;
  return typeof handle === "number" && handle >= none && handle <= most
    ? null
    : `its handle takes ${none} to ${most} degrees`;
}

/** The artboard round a cup, the print as long as `length` along it. */
export function cupArtboard(cup: Cup, length: number): Artboard {
  return {
    width: unrolledWidth(cup),
    height: round(length),
    machine: ROTARY,
    cup: { top: round(cup.top), bottom: round(cup.bottom), handle: cup.handle },
  };
}
