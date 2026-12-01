/**
 * Bending a text: up, along the top of a circle as a rainbow, or down, along its
 * bottom as a smile, by the angle of the circle that the text spans, so that 180° is
 * a half circle whatever the length of the text. The text keeps the radius of its
 * circle, as its layout says it; these plain functions turn one into the other.
 */

export type BendDirection = "none" | "up" | "down";

/** The angle of a whole circle, the most a text spans. */
export const MAX_BEND = 360;

/** How near the middle of the slider a text that is let go goes straight, in degrees. */
export const SNAP_BEND = 8;

/**
 * How a text of a width in mm is bent by the radius of its arc: its direction, and the
 * angle in degrees that it spans, at most a whole circle; null where its width is
 * unknown yet, as before its font is read.
 */
export function bendOf(
  arc: number | undefined,
  width: number | null,
): { direction: BendDirection; degrees: number | null } {
  const radius = arc ?? 0;
  if (radius === 0) {
    return { direction: "none", degrees: 0 };
  }
  return {
    direction: radius > 0 ? "up" : "down",
    degrees: width
      ? Math.min(
          MAX_BEND,
          Math.round(((width / Math.abs(radius)) * 180) / Math.PI),
        )
      : null,
  };
}

/**
 * The radius of the arc of a text of a width in mm that spans an angle in degrees, up
 * or down, to a hundredth of a mm; 0 for a straight one.
 */
export function arcFor(
  direction: BendDirection,
  degrees: number,
  width: number,
): number {
  if (direction === "none" || !(degrees > 0) || !(width > 0)) {
    return 0;
  }
  const radius =
    Math.round(
      (width / ((Math.min(degrees, MAX_BEND) * Math.PI) / 180)) * 100,
    ) / 100;
  return direction === "up" ? radius : -radius;
}

/**
 * The angle of the bend of a text as its slider has it, from the middle: above 0
 * where it bends up, below where it bends down, 0 for a straight one; null where its
 * width is unknown yet.
 */
export function signedBend(
  arc: number | undefined,
  width: number | null,
): number | null {
  const { direction, degrees } = bendOf(arc, width);
  return degrees === null ? null : direction === "down" ? -degrees : degrees;
}

/** The radius of the arc of a text of a width that the slider bends by an angle from its middle. */
export function arcForSigned(degrees: number, width: number): number {
  return arcFor(
    degrees > 0 ? "up" : degrees < 0 ? "down" : "none",
    Math.abs(degrees),
    width,
  );
}

/** The angle of the slider as it was let go: straight near its middle, whole degrees elsewhere. */
export function snapBend(degrees: number): number {
  return Math.abs(degrees) < SNAP_BEND ? 0 : Math.round(degrees);
}
