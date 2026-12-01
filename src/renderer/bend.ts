/**
 * Bending a text: up, along the top of a circle as a rainbow, or down, along its
 * bottom as a smile, by the angle of the circle that the text spans, so that 180° is
 * a half circle whatever the length of the text. The text keeps the radius of its
 * circle, as its layout says it; these plain functions turn one into the other.
 */

export type BendDirection = "none" | "up" | "down";

export const BEND_DIRECTIONS: readonly BendDirection[] = ["none", "up", "down"];

/** The angle of a whole circle, the most a text spans. */
export const MAX_BEND = 360;

/** The least angle the slider takes, which still bends the text a little. */
export const MIN_BEND = 5;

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
