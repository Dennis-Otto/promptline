/**
 * Parametric shapes, as decision 0040 decides: a polygon of n corners and a star of n
 * points keep the numbers they come from, and their outline is drawn from them again
 * after each change. The outline is centred on the origin of the path, its first
 * corner straight up. Plain functions, so that the window and the chat draw the same.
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
    };

/** The most corners a shape takes, so that a typo can't make a million. */
export const MAX_CORNERS = 360;

/** Why a generator makes no shape, or null for one that does. */
export function generatorProblem(generator: unknown): string | null {
  const raw = (generator ?? {}) as Record<string, unknown>;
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
