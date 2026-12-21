/**
 * Gradients of a fill: linear at an angle, or radial from the middle, through two
 * colour stops or more, laid over the box of the shape so that they scale with it.
 * The canvas and the export draw them from the same geometry here, in the shape's
 * own coordinates. Plain functions, so that the tests run them without a canvas.
 */
import { outlineOf } from "./check.ts";
import type { DrawObject } from "./model.ts";

export interface GradientStop {
  /** Where the colour sits, from 0 at the start to 1 at the end. */
  readonly offset: number;
  /** A colour as #rrggbb. */
  readonly color: string;
}

export interface Gradient {
  readonly kind: "linear" | "radial";
  /** The direction of a linear gradient in degrees: 0 left to right, 90 top to bottom. */
  readonly angle: number;
  readonly stops: readonly GradientStop[];
}

/** The most stops a gradient takes. */
export const MAX_STOPS = 16;

const COLOR = /^#[0-9a-f]{6}$/;

/** Why a gradient is no gradient of Promptline, or null for one that is. */
export function gradientProblem(gradient: unknown): string | null {
  const raw = (gradient ?? {}) as Record<string, unknown>;
  if (raw.kind !== "linear" && raw.kind !== "radial") {
    return "its kind is linear or radial";
  }
  if (typeof raw.angle !== "number" || !Number.isFinite(raw.angle)) {
    return "its angle is a number of degrees";
  }
  const stops = raw.stops;
  if (!Array.isArray(stops) || stops.length < 2 || stops.length > MAX_STOPS) {
    return `it has 2 to ${MAX_STOPS} stops`;
  }
  for (const stop of stops as Record<string, unknown>[]) {
    if (
      typeof stop?.offset !== "number" ||
      !(stop.offset >= 0 && stop.offset <= 1) ||
      typeof stop.color !== "string" ||
      !COLOR.test(stop.color)
    ) {
      return "each stop has an offset from 0 to 1 and a colour as #rrggbb";
    }
  }
  return null;
}

/** The stops from the start to the end, as a gradient draws them. */
export function sortedStops(gradient: Gradient): GradientStop[] {
  return [...gradient.stops].sort((a, b) => a.offset - b.offset);
}

/** The box of a shape in its own coordinates: left, top, right, bottom; null for text. */
export function localBox(
  object: DrawObject,
): readonly [number, number, number, number] | null {
  switch (object.kind) {
    case "rect":
    case "image":
      return [0, 0, object.width, object.height];
    case "ellipse":
      return [-object.radiusX, -object.radiusY, object.radiusX, object.radiusY];
    case "path":
    case "text": {
      const points = (object.d ? outlineOf(object.d)?.points : null) ?? [];
      const first = points[0];
      if (!first) {
        return null;
      }
      // By a loop: a traced picture has more points than a function takes arguments.
      let [left, top] = first;
      let [right, bottom] = first;
      for (const [x, y] of points) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
      return [left, top, right, bottom];
    }
  }
}

export type GradientGeometry =
  | {
      readonly kind: "linear";
      readonly start: readonly [number, number];
      readonly end: readonly [number, number];
    }
  | {
      readonly kind: "radial";
      readonly centre: readonly [number, number];
      readonly radius: number;
    };

/**
 * Where a gradient runs over a shape, in its own coordinates: a linear one through
 * the middle of its box, from edge to edge in its direction; a radial one from the
 * middle to the corners. Null for a shape without a box.
 */
export function gradientGeometry(
  object: DrawObject,
  gradient: Gradient,
): GradientGeometry | null {
  const box = localBox(object);
  if (!box) {
    return null;
  }
  const [left, top, right, bottom] = box;
  const width = right - left;
  const height = bottom - top;
  const centre: [number, number] = [left + width / 2, top + height / 2];
  if (gradient.kind === "radial") {
    return {
      kind: "radial",
      centre,
      radius: Math.hypot(width, height) / 2 || 1,
    };
  }
  const radians = (gradient.angle * Math.PI) / 180;
  const dx = Math.cos(radians);
  const dy = Math.sin(radians);
  // Half of the box as long as its direction reaches across it.
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2 || 0.5;
  return {
    kind: "linear",
    start: [centre[0] - dx * half, centre[1] - dy * half],
    end: [centre[0] + dx * half, centre[1] + dy * half],
  };
}

function channels(color: string): [number, number, number] {
  return [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  ) as [number, number, number];
}

/** The colour of a gradient at an offset, between its stops. */
export function colorAt(gradient: Gradient, offset: number): string {
  const stops = sortedStops(gradient);
  const first = stops[0] as GradientStop;
  const last = stops.at(-1) as GradientStop;
  if (offset <= first.offset) {
    return first.color;
  }
  if (offset >= last.offset) {
    return last.color;
  }
  const after = stops.findIndex((stop) => stop.offset >= offset);
  const to = stops[after] as GradientStop;
  const from = stops[after - 1] as GradientStop;
  // The stop before lies below the offset, so that the two never meet.
  const share = (offset - from.offset) / (to.offset - from.offset);
  const [a, b] = [channels(from.color), channels(to.color)];
  return `#${a
    .map((value, index) =>
      Math.round(value + ((b[index] as number) - value) * share)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
