/**
 * Parametric shapes, as decision 0040 decides: a polygon of n corners, a star of n
 * points and a living hinge keep the numbers they come from, and their outline is
 * drawn from them again after each change. A polygon and a star are centred on the
 * origin of the path, their first corner straight up; a hinge fills its area from the
 * origin. Plain functions, so that the window and the chat draw the same.
 */

export type Generator =
  | {
      readonly type: "polygon";
      /** The number of corners, 3 or more. */
      readonly sides: number;
      /** The distance of the corners from the middle, in mm. */
      readonly radius: number;
    }
  | {
      readonly type: "star";
      /** The number of points, 3 or more. */
      readonly points: number;
      /** The distance of the points and of the inner corners from the middle, in mm. */
      readonly outer: number;
      readonly inner: number;
    }
  | {
      /**
       * A living hinge: rows of slits that make a panel bend, each column offset by
       * half a slit from the last, all in mm.
       */
      readonly type: "hinge";
      /** The area that the slits fill, from the origin. */
      readonly width: number;
      readonly height: number;
      /** How long a slit is, how much material stays between two, and how far the columns lie apart. */
      readonly slit: number;
      readonly bridge: number;
      readonly spacing: number;
    };

/** The most slits a hinge takes, so that a typo can't make a million. */
export const MAX_SLITS = 20_000;

/** The columns of a hinge over its width, at most its spacing apart, and the slits of each. */
function hingeColumns(
  width: number,
  height: number,
  spacing: number,
  period: number,
): { columns: number; rows: number } {
  return {
    columns: Math.max(2, Math.round(width / spacing) + 1),
    rows: Math.ceil(height / period) + 1,
  };
}

/** The most corners a shape takes, so that a typo can't make a million. */
export const MAX_CORNERS = 360;

/** Why a generator makes no shape, or null for one that does. */
export function generatorProblem(generator: unknown): string | null {
  const raw = (generator ?? {}) as Record<string, unknown>;
  if (raw.type === "hinge") {
    const lengths = [raw.width, raw.height, raw.slit, raw.bridge, raw.spacing];
    if (
      !lengths.every(
        (length) =>
          typeof length === "number" && length > 0 && Number.isFinite(length),
      )
    ) {
      return "its lengths are more than 0 mm";
    }
    const [width, height, slit, bridge, spacing] = lengths as number[];
    if ((bridge as number) >= (slit as number)) {
      return "its bridges are shorter than its slits";
    }
    const { columns, rows } = hingeColumns(
      width as number,
      height as number,
      spacing as number,
      (slit as number) + (bridge as number),
    );
    if (columns * rows > MAX_SLITS) {
      return `it has at most ${MAX_SLITS} slits`;
    }
    return null;
  }
  const count = raw.type === "polygon" ? raw.sides : raw.points;
  if (raw.type !== "polygon" && raw.type !== "star") {
    return "its type is polygon or star";
  }
  if (
    !Number.isInteger(count) ||
    (count as number) < 3 ||
    (count as number) > MAX_CORNERS
  ) {
    return `it has 3 to ${MAX_CORNERS} corners`;
  }
  const lengths =
    raw.type === "polygon" ? [raw.radius] : [raw.outer, raw.inner];
  if (
    !lengths.every(
      (length) =>
        typeof length === "number" && length > 0 && Number.isFinite(length),
    )
  ) {
    return "its radii are more than 0 mm";
  }
  return null;
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The outline of a generator as path data, centred on the origin, the first corner up. */
export function generatorPath(generator: Generator): string {
  if (generator.type === "hinge") {
    return hingePath(generator);
  }
  const corners: [number, number][] = [];
  const count =
    generator.type === "polygon" ? generator.sides : generator.points * 2;
  for (let at = 0; at < count; at += 1) {
    const radius =
      generator.type === "polygon"
        ? generator.radius
        : at % 2 === 0
          ? generator.outer
          : generator.inner;
    const angle = -Math.PI / 2 + (at * 2 * Math.PI) / count;
    corners.push([
      tidy(radius * Math.cos(angle)),
      tidy(radius * Math.sin(angle)),
    ]);
  }
  const [first, ...rest] = corners.map(([x, y]) => `${x} ${y}`);
  return `M${first} L${rest.join(" L")} Z`;
}

/**
 * The slits of a hinge as path data: columns from the left to the right edge of its
 * area, each a row of slits from the top down, every other column half a period on,
 * all cut off at the top and the bottom of the area, so that its box is the area.
 */
function hingePath(generator: Extract<Generator, { type: "hinge" }>): string {
  const { width, height, slit, bridge, spacing } = generator;
  const period = slit + bridge;
  const { columns, rows } = hingeColumns(width, height, spacing, period);
  const step = width / (columns - 1);
  const lines: string[] = [];
  for (let column = 0; column < columns; column += 1) {
    const x = tidy(column * step);
    const shift = column % 2 === 0 ? 0 : -period / 2;
    for (let row = 0; row < rows; row += 1) {
      const top = Math.max(0, shift + row * period);
      const bottom = Math.min(height, shift + row * period + slit);
      if (bottom - top > 1e-6) {
        lines.push(`M${x} ${tidy(top)} L${x} ${tidy(bottom)}`);
      }
    }
  }
  return lines.join(" ");
}
