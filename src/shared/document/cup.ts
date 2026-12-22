/**
 * A cup on a rotary attachment, the O1's or the X1's: the artboard is its surface
 * unrolled, as the cup stands upright, as wide as it is round at its widest end, less
 * what its handle takes, and as high as the design is long along the cup. A cup that
 * tapers comes out narrower towards its narrow end; xTool Studio's image correction makes
 * up for it, which the export turns on for such a cup. How the X1's attachment holds the
 * cup, and how the design lies on xTool Studio's canvas of the X1, is in x1-rotary.ts.
 */
import type { Artboard, Cup, Document } from "./model.ts";
import type { Operation } from "./operations.ts";

/** The machine of the O1 round a cup. */
export const ROTARY = "o1-rotary";

/** The machine of the X1 round a cup, on its rotary attachment RA3. */
export const X1_ROTARY = "x1-rotary";

/** The machines round a cup. */
export const ROTARIES = [ROTARY, X1_ROTARY] as const;
export type Rotary = (typeof ROTARIES)[number];

/** Whether a machine works round a cup, on its rotary attachment. */
export function isRotary(machine: string | undefined): machine is Rotary {
  return machine === ROTARY || machine === X1_ROTARY;
}

/**
 * What holds an object in the rotary attachment of the X1: the jaws of its chuck from
 * outside or from inside, or its rollers from below.
 */
export const CUP_GRIPS = ["outside", "inside", "rollers"] as const;
export type CupGrip = (typeof CUP_GRIPS)[number];

/** The end of an object that lies at the motor of the X1's rotary attachment. */
export const CUP_ENDS = ["top", "bottom"] as const;
export type CupEnd = (typeof CUP_ENDS)[number];

/** The sizes of a cup that Promptline takes: its diameters in mm, its handle in degrees. */
export const CUP_RANGES = {
  diameter: [10, 300],
  handle: [0, 180],
} as const;

/**
 * The diameters that the X1 takes, in mm: the least that its attachment holds, such as a
 * pen, and the most whose surface xTool Studio's canvas of it has room for, 630 mm round.
 */
export const X1_DIAMETERS = [5, 200] as const;

/** How the X1's attachment holds a cup until told: from outside, its top at the motor, as xTool shows a tumbler. */
export const X1_HOLD = { grip: "outside", motorEnd: "top" } as const;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The cup of an artboard round one: the one that it keeps, or else a straight one as
 * round as the artboard is wide, without a handle; on the X1 with how it is held.
 */
export function cupOf(artboard: Artboard): Cup {
  const diameter = round(artboard.width / Math.PI);
  const cup = artboard.cup ?? { top: diameter, bottom: diameter, handle: 0 };
  return artboard.machine === X1_ROTARY ? heldCup(cup) : cup;
}

/** A cup on the X1 with how its attachment holds it, as X1_HOLD where it doesn't say. */
function heldCup(cup: Cup): Cup {
  return {
    ...cup,
    grip: cup.grip ?? X1_HOLD.grip,
    motorEnd: cup.motorEnd ?? X1_HOLD.motorEnd,
  };
}

/** The width of a cup unrolled, in mm: round its widest end, less its handle. */
export function unrolledWidth(cup: Cup): number {
  return round(
    Math.PI * Math.max(cup.top, cup.bottom) * (1 - cup.handle / 360),
  );
}

/** How much narrower a cup comes out at its narrow end, in whole percent; 0 where it is straight. */
export function narrower(cup: Cup): number {
  return Math.round(
    (1 - Math.min(cup.top, cup.bottom) / Math.max(cup.top, cup.bottom)) * 100,
  );
}

/** The least and the greatest diameter of a cup, in mm: the X1's where it says how it is held. */
export function cupDiameters(
  cup: Partial<Pick<Cup, "grip">>,
): readonly [number, number] {
  return cup.grip === undefined ? CUP_RANGES.diameter : X1_DIAMETERS;
}

/** Why a cup is wrong, or null where it is right. */
export function cupProblem(raw: unknown): string | null {
  const cup = (raw ?? {}) as Record<string, unknown>;
  for (const [key, choices] of [
    ["grip", CUP_GRIPS],
    ["motorEnd", CUP_ENDS],
  ] as const) {
    const value = cup[key];
    if (
      value !== undefined &&
      !(choices as readonly unknown[]).includes(value)
    ) {
      return `its ${key} is ${choices.join(" or ")}`;
    }
  }
  const [low, high] = cupDiameters(cup as Partial<Cup>);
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

/**
 * The artboard round a cup, the design as long as `length` along it: on the O1's
 * attachment unless told, on the X1's with how it holds the cup.
 */
export function cupArtboard(
  cup: Cup,
  length: number,
  machine: Rotary = ROTARY,
): Artboard {
  const { grip, motorEnd } = cup;
  const bare = {
    top: round(cup.top),
    bottom: round(cup.bottom),
    handle: cup.handle,
  };
  return {
    width: unrolledWidth(cup),
    height: round(length),
    machine,
    cup: machine === X1_ROTARY ? heldCup({ ...bare, grip, motorEnd }) : bare,
  };
}

/**
 * The artboard round a cup that a drawing takes from its machine alone: the cup that it
 * lies round already on the other attachment, as the same cup goes from the O1 to the
 * X1; null where it lies round none that the machine takes.
 */
export function movedCup(artboard: Artboard, machine: string): Artboard | null {
  if (
    !(isRotary(machine) && isRotary(artboard.machine)) ||
    machine === artboard.machine
  ) {
    return null;
  }
  const moved = cupArtboard(cupOf(artboard), artboard.height, machine);
  return cupProblem(moved.cup) ? null : moved;
}

/**
 * The operation that takes the picture of the bed away, with what was found and measured
 * on it, as a step lays the artboard round a cup: nothing of a flat bed or board lies
 * under the surface of a cup. None where there is no bed.
 */
export function bedAway(document: Document): Operation[] {
  return document.bed ? [{ type: "set-bed", bed: null }] : [];
}
