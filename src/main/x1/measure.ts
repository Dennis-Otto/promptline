/**
 * The thickness of the material at a point, as the red dot of the X1 measures it in
 * xTool Studio: the dot measures a block of the X1 as its reference, then the point;
 * where the material lies far below the dot, the bed rises first, so that the second
 * measurement is a precise one. The constants come from the X1 where it keeps them,
 * else xTool Studio's own (decision 0253).
 */

import type { Point } from "../../shared/document/bed.ts";

/** The constants of a measurement, in mm, as the X1 keeps them for its CO2 laser. */
export interface Force {
  readonly a: number;
  readonly b: number;
  readonly c: number;
}

/** xTool Studio's constants, where the X1 keeps none. */
export const FORCE: Force = { a: 2.347, b: 151, c: 1.192 };
/** Where the red dot lies from the spot of the laser, where the X1 keeps no offset. */
export const DOT_OFFSET: Point = [76.6, 50.3];
/** Where the head measures the block of the X1, its reference, in the laser's frame. */
export const CALIBRATION_BLOCK: Point = [43.3, 0.8];
/** Within this distance of the dot, in mm, a measurement is a precise one. */
export const PRECISE_RANGE = 40;
/** How far the bed rises at most, in mm. */
export const BED_TRAVEL = 153.5;
/** How thick the material may be at most, in mm. */
export const MAX_THICKNESS = 155;
/** How far the material stays below the reference when the bed rises, in mm. */
export const CLEARANCE = 5;
/** The speeds of the head and of the bed, as xTool Studio moves them. */
export const HEAD_SPEED = 30_000;
export const BED_SPEED = 2400;
/**
 * Where on the bed the red dot reaches, in mm from the laser's origin, as xTool Studio
 * lets a point be chosen: the dot lies beside the laser, so its reach is shifted.
 */
export const REACH = {
  left: -76.6,
  top: -13,
  right: 615 - 76.6,
  bottom: 320 - 50.3,
} as const;

const round = (value: number) => Math.round(value * 100) / 100;
/** A number of the X1's file; anything else is none. */
const numberOf = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
const within = (value: number, low: number, high: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;

/**
 * The constants in the X1's file of the measurement, for its CO2 laser, each within
 * the range that xTool Studio allows; xTool Studio's own where the file has none.
 */
export function forceOf(file: unknown): Force {
  const co2 = (file as { CO2?: unknown } | null)?.CO2;
  if (typeof co2 !== "object" || co2 === null) {
    return FORCE;
  }
  const { a, b, c, delta } = co2 as Record<string, unknown>;
  return {
    a: within(numberOf(a), -2, 5, FORCE.a),
    b: within(numberOf(b) + (numberOf(delta) || 0), 116, 154, FORCE.b),
    c: within(numberOf(c), 0, 60, FORCE.c),
  };
}

/** Where the red dot lies from the laser's spot, as the X1 keeps it; else the usual. */
export function dotOffsetOf(config: Readonly<Record<string, unknown>>): Point {
  // Only numbers count, as in xTool Studio; anything else is no offset.
  const x =
    numberOf(config.laserDotCo2OffsetX ?? config.laserDotCo2offsetX) || 0;
  const y =
    numberOf(config.laserDotCo2OffsetY ?? config.laserDotCo2offsetY) || 0;
  return x !== 0 || y !== 0 ? [x, y] : DOT_OFFSET;
}

/** Whether the red dot reaches a point of the bed. */
export function reaches([x, y]: Point): boolean {
  return (
    x >= REACH.left && x <= REACH.right && y >= REACH.top && y <= REACH.bottom
  );
}

/** Where the head goes so that the red dot falls on a point; never below zero. */
export function headFor([x, y]: Point, [dx, dy]: Point): Point {
  return [Math.max(0, round(x + dx)), Math.max(0, round(y + dy))];
}

/**
 * How high the bed rises so that the material comes within the precise range: its
 * rough thickness from the first measurement, then the clearance below the reference.
 */
export function liftFor(
  rough: number,
  reference: number,
  bed: number,
  force: Force = FORCE,
): number {
  return round(rough - reference - (force.c - force.a) - CLEARANCE + bed);
}

/** The thickness of the material from the distances at the point and at the block. */
export function thicknessOf(
  distance: number,
  reference: number,
  bed: number,
  force: Force = FORCE,
): number {
  return round(force.b - (distance - reference - (force.c - force.a)) - bed);
}
