/**
 * The 3D model as the window's 3D view takes it by IPC: each part's outline and holes
 * packed into one array of numbers, which the IPC copies as a block of memory and the
 * view hands on to the worker that makes the meshes, where the same points as arrays
 * of two numbers each took the IPC a second to copy at a thousand parts with wheels of
 * two thousand points, and the page as long to take in. The main process packs each
 * part once: a part that it made again, such as one placed elsewhere, keeps the packed
 * points of its outline while the outline is the same.
 */
import type { Point } from "../document/path-data.ts";
import type { ModelPart, SolidModel } from "./model.ts";

/** The outline and the holes of a part, packed. */
export interface PackedShape {
  /** The points of the outline and then of each hole, each its x and then its y, in mm from the top left corner of the part's box. */
  readonly points: Float64Array;
  /** How many points each line has, the outline first. */
  readonly sizes: readonly number[];
}

/** A part of the model with its outline and holes packed. */
export type PackedPart = Omit<ModelPart, "outline" | "holes"> & {
  readonly shape: PackedShape;
};

/** The model with the outlines of its parts packed. */
export type PackedModel = Omit<SolidModel, "parts"> & {
  readonly parts: readonly PackedPart[];
};

/** The outline and holes of a part, packed. */
export function packShape(
  outline: readonly Point[],
  holes: readonly (readonly Point[])[],
): PackedShape {
  const lines = [outline, ...holes];
  let count = 0;
  for (const line of lines) {
    count += line.length;
  }
  const points = new Float64Array(count * 2);
  let at = 0;
  for (const line of lines) {
    for (const [x, y] of line) {
      points[at] = x;
      points[at + 1] = y;
      at += 2;
    }
  }
  return { points, sizes: lines.map((line) => line.length) };
}

/** The outline and then the holes of a packed shape, as lines of points. */
export function shapeLines(shape: PackedShape): Point[][] {
  const lines: Point[][] = [];
  let at = 0;
  for (const size of shape.sizes) {
    const line: Point[] = [];
    for (let point = 0; point < size; point += 1) {
      line.push([shape.points[at] as number, shape.points[at + 1] as number]);
      at += 2;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * How far apart the points of two shapes may lie for the 3D view to draw both with one
 * mesh, in mm: a path keeps its points to thousandths of a mm, so that the copies of a
 * wheel elsewhere on a plate lie up to two thousandths apart from the corners of their
 * boxes, which no view shows.
 */
export const SAME_WITHIN = 0.0025;

/**
 * What says the shape of a part's outline and holes, wherever it lies: the size of its
 * box to a hundredth of a mm and how many points each line has, the same for the copies
 * of a wheel. The view draws parts of the same key with one mesh where sameShape finds
 * their points the same.
 */
export function shapeForm(
  shape: PackedShape,
  width: number,
  height: number,
): string {
  return `${Math.round(width * 100)}x${Math.round(height * 100)}:${shape.sizes.join(",")}`;
}

/** Whether two shapes have their points in the same places, line by line, within so many mm. */
export function sameShape(
  a: PackedShape,
  b: PackedShape,
  within = SAME_WITHIN,
): boolean {
  if (
    a.points.length !== b.points.length ||
    a.sizes.length !== b.sizes.length ||
    a.sizes.some((size, at) => size !== b.sizes[at])
  ) {
    return false;
  }
  for (let at = 0; at < a.points.length; at += 1) {
    if (
      Math.abs((a.points[at] as number) - (b.points[at] as number)) > within
    ) {
      return false;
    }
  }
  return true;
}

/** The packed shape of each outline with its holes, kept while they are the same arrays. */
const packedShapes = new WeakMap<
  readonly Point[],
  { readonly holes: readonly (readonly Point[])[]; readonly shape: PackedShape }
>();

/** The outline and holes of a part, packed once while they are the same arrays. */
export function packedLines(
  outline: readonly Point[],
  holes: readonly (readonly Point[])[],
): PackedShape {
  const kept = packedShapes.get(outline);
  if (kept?.holes === holes) {
    return kept.shape;
  }
  const shape = packShape(outline, holes);
  packedShapes.set(outline, { holes, shape });
  return shape;
}

/** Each part packed, kept for the part, which the model keeps while it doesn't change. */
const packedParts = new WeakMap<ModelPart, PackedPart>();

/** A part with its outline and holes packed. */
export function packedPart(part: ModelPart): PackedPart {
  let packed = packedParts.get(part);
  if (!packed) {
    const { outline, holes, ...rest } = part;
    packed = { ...rest, shape: packedLines(outline, holes) };
    packedParts.set(part, packed);
  }
  return packed;
}

/** The model with the outlines of its parts packed, each part packed once. */
export function packedModel(model: SolidModel): PackedModel {
  return { ...model, parts: model.parts.map(packedPart) };
}
