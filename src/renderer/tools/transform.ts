/**
 * Scaling, turning and flipping the selection: the handles around its box, which a
 * drag scales by, the handle above it, which turns it about its middle, and the
 * flips of the context menu. Each is one step of the history.
 *
 * A change of size goes into the shapes themselves, not into their transforms: a
 * rectangle gets its new width and height, an ellipse its radii, a path new points.
 * So a line to cut keeps the width of its stroke at every size, as a laser needs it,
 * and the transforms keep only a turn, a flip and a place. As plain functions, so
 * that the tests run them without a canvas; CanvasKit moves the points of paths.
 */
import {
  generatorPath,
  generatorProblem,
} from "../../shared/document/generator.ts";
import type {
  Document,
  DrawObject,
  Id,
  Matrix,
} from "../../shared/document/model.ts";
import type { ObjectPatch } from "../../shared/document/operations.ts";
import type { Box, Edit } from "./shapes.ts";

/** A handle of the box of the selection, by the point of the compass, or the one that turns it. */
export type Handle =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w"
  | "rotate";

export const HANDLES: readonly Handle[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "rotate",
];

/** Moves the points of SVG path data by a matrix; null for data it can't read. */
export type TransformPath = (d: string, matrix: Matrix) => string | null;

/** The product a × b of two matrices: b first, then a. */
export function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

/**
 * Where each handle of the box sits, in mm; the turning one the gap above the middle
 * of its top edge.
 */
export function handlePoints(
  box: Box,
  gap: number,
): Record<Handle, readonly [number, number]> {
  const { x, y, width, height } = box;
  const middle = x + width / 2;
  const centre = y + height / 2;
  return {
    nw: [x, y],
    n: [middle, y],
    ne: [x + width, y],
    e: [x + width, centre],
    se: [x + width, y + height],
    s: [middle, y + height],
    sw: [x, y + height],
    w: [x, centre],
    rotate: [middle, y - gap],
  };
}

/** The handle within the tolerance of the point, in mm, or null where there is none. */
export function handleAt(
  box: Box,
  point: readonly [number, number],
  tolerance: number,
  gap: number,
): Handle | null {
  const points = handlePoints(box, gap);
  for (const handle of HANDLES) {
    const [x, y] = points[handle];
    if (
      Math.abs(point[0] - x) <= tolerance &&
      Math.abs(point[1] - y) <= tolerance
    ) {
      return handle;
    }
  }
  return null;
}

/** The cursor of CSS over a handle. */
export function cursorOf(handle: Handle): string {
  switch (handle) {
    case "nw":
    case "se":
      return "nwse-resize";
    case "ne":
    case "sw":
      return "nesw-resize";
    case "n":
    case "s":
      return "ns-resize";
    case "e":
    case "w":
      return "ew-resize";
    case "rotate":
      return "grab";
  }
}

/** Numbers of the shapes to a ten-thousandth of a mm, so that a turn leaves no dust. */
function tidy(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}

function tidyMatrix(matrix: Matrix): Matrix {
  return matrix.map(tidy) as unknown as Matrix;
}

/**
 * The change of an object that a matrix on the artboard makes. Where the matrix
 * turns and scales without shearing, the scale goes into the shape and the turn
 * and the flip stay in its transform; a shear stays in the transform as it is.
 */
function transformedObject(
  object: DrawObject,
  world: Matrix,
  transformPath: TransformPath,
): ObjectPatch | null {
  const full = multiply(world, object.transform);
  const [a, b, c, d, e, f] = full;
  const scaleX = Math.hypot(a, b);
  const angle = Math.atan2(b, a);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // The second column in the turned frame: (shear, scaleY), its sign a flip.
  const shear = c * cos + d * sin;
  const scaleY = -c * sin + d * cos;
  const orthogonal =
    Math.abs(shear) <= 1e-9 * Math.max(1, Math.abs(scaleY)) && scaleX > 0;
  if (!orthogonal || object.kind === "text") {
    return { transform: tidyMatrix(full) };
  }
  const flip = scaleY < 0 ? -1 : 1;
  const sy = Math.abs(scaleY);
  const transform = tidyMatrix([cos, sin, -sin * flip, cos * flip, e, f]);
  switch (object.kind) {
    case "rect":
      return {
        transform,
        width: tidy(object.width * scaleX),
        height: tidy(object.height * sy),
        cornerRadius: tidy(object.cornerRadius * Math.min(scaleX, sy)),
      };
    case "ellipse":
      return {
        transform,
        radiusX: tidy(object.radiusX * scaleX),
        radiusY: tidy(object.radiusY * sy),
      };
    case "image":
      return {
        transform,
        width: tidy(object.width * scaleX),
        height: tidy(object.height * sy),
      };
    case "path": {
      if (scaleX === 1 && sy === 1) {
        return { transform };
      }
      const d = transformPath(object.d, [scaleX, 0, 0, sy, 0, 0]);
      if (d === null) {
        return { transform: tidyMatrix(full) };
      }
      // A parametric shape scaled the same both ways keeps its shape with larger
      // radii; scaled otherwise, it is a plain path from then on. A hinge fills its
      // new area with slits of the lengths it had.
      const generator = object.generator;
      if (!generator) {
        return { transform, d };
      }
      if (generator.type === "hinge") {
        const area = {
          ...generator,
          width: tidy(generator.width * scaleX),
          height: tidy(generator.height * sy),
        };
        return generatorProblem(area)
          ? { transform, d, generator: undefined }
          : { transform, d: generatorPath(area), generator: area };
      }
      if (Math.abs(scaleX - sy) > 1e-9) {
        return { transform, d, generator: undefined };
      }
      return {
        transform,
        d,
        generator:
          generator.type === "polygon"
            ? { ...generator, radius: tidy(generator.radius * scaleX) }
            : {
                ...generator,
                outer: tidy(generator.outer * scaleX),
                inner: tidy(generator.inner * scaleX),
              },
      };
    }
  }
}

/** The step that applies a matrix on the artboard to the objects; null without any. */
export function transformEdit(
  document: Document,
  ids: readonly Id[],
  world: Matrix,
  label: string,
  transformPath: TransformPath,
): Edit | null {
  // A locked object keeps its size, its turn and its place.
  ids = ids.filter((id) => !document.objects[id]?.locked);
  if (ids.length === 0) {
    return null;
  }
  return {
    label,
    operations: ids.map((id) => ({
      type: "update-object",
      id,
      patch: transformedObject(
        document.objects[id] as DrawObject,
        world,
        transformPath,
      ) as ObjectPatch,
    })),
  };
}

function named(document: Document, ids: readonly Id[]): string {
  return ids.length === 1
    ? (document.objects[ids[0] as Id] as DrawObject).name
    : `${ids.length} objects`;
}

/** The matrix that scales by sx, sy about a point that stays where it is. */
function scaleAbout(
  sx: number,
  sy: number,
  [x, y]: readonly [number, number],
): Matrix {
  return [sx, 0, 0, sy, x - sx * x, y - sy * y];
}

export interface ScaleOptions {
  /** Shift: the same factor both ways, at a corner. */
  readonly uniform: boolean;
  /** Alt: about the middle of the box instead of the opposite handle. */
  readonly centred: boolean;
}

/**
 * The factors and the fixed point of a drag of a handle to a point, in mm; null
 * where the box has no size that way, or the drag would flatten it.
 */
export function scaling(
  box: Box,
  handle: Exclude<Handle, "rotate">,
  to: readonly [number, number],
  options: ScaleOptions,
): { sx: number; sy: number; anchor: [number, number] } | null {
  const points = handlePoints(box, 0);
  const [hx, hy] = points[handle];
  const centre: [number, number] = [
    box.x + box.width / 2,
    box.y + box.height / 2,
  ];
  const opposite: Record<typeof handle, Exclude<Handle, "rotate">> = {
    nw: "se",
    n: "s",
    ne: "sw",
    e: "w",
    se: "nw",
    s: "n",
    sw: "ne",
    w: "e",
  };
  const anchor: [number, number] = options.centred
    ? centre
    : [...points[opposite[handle]]];
  const horizontal = handle !== "n" && handle !== "s";
  const vertical = handle !== "e" && handle !== "w";
  let sx =
    horizontal && hx !== anchor[0] ? (to[0] - anchor[0]) / (hx - anchor[0]) : 1;
  let sy =
    vertical && hy !== anchor[1] ? (to[1] - anchor[1]) / (hy - anchor[1]) : 1;
  if (options.uniform && horizontal && vertical) {
    const larger = Math.max(Math.abs(sx), Math.abs(sy));
    sx = Math.sign(sx || 1) * larger;
    sy = Math.sign(sy || 1) * larger;
  }
  if (sx === 0 || sy === 0) {
    return null;
  }
  return { sx, sy, anchor };
}

/** The step of a drag of a handle of the box of the selection; null where nothing changes. */
export function scaleEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  handle: Exclude<Handle, "rotate">,
  to: readonly [number, number],
  options: ScaleOptions,
  transformPath: TransformPath,
): Edit | null {
  const scaled = scaling(box, handle, to, options);
  if (!scaled || (scaled.sx === 1 && scaled.sy === 1)) {
    return null;
  }
  return transformEdit(
    document,
    ids,
    scaleAbout(scaled.sx, scaled.sy, scaled.anchor),
    `Scale ${named(document, ids)}`,
    transformPath,
  );
}

/** The step that sets the size of the box of the selection, its top left corner kept. */
export function resizeEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  width: number,
  height: number,
  transformPath: TransformPath,
): Edit | null {
  const sx = box.width > 0 ? width / box.width : 1;
  const sy = box.height > 0 ? height / box.height : 1;
  if (sx === 1 && sy === 1) {
    return null;
  }
  return transformEdit(
    document,
    ids,
    scaleAbout(sx, sy, [box.x, box.y]),
    `Scale ${named(document, ids)}`,
    transformPath,
  );
}

/** The angle of a drag about the middle of the box, in degrees; with Shift by 15 degrees. */
export function dragAngle(
  box: Box,
  from: readonly [number, number],
  to: readonly [number, number],
  snap: boolean,
): number {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const turned =
    ((Math.atan2(to[1] - cy, to[0] - cx) -
      Math.atan2(from[1] - cy, from[0] - cx)) *
      180) /
    Math.PI;
  const angle = snap ? Math.round(turned / 15) * 15 : turned;
  // Within -180 and 180, to a hundredth of a degree.
  const wrapped = ((((angle + 180) % 360) + 360) % 360) - 180;
  return Math.round(wrapped * 100) / 100 + 0;
}

/** The step that turns the objects by degrees, clockwise on the screen, about the middle of the box. */
export function rotateEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  degrees: number,
  transformPath: TransformPath,
): Edit | null {
  if (degrees === 0 || ids.length === 0) {
    return null;
  }
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return transformEdit(
    document,
    ids,
    [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy],
    `Rotate ${named(document, ids)} by ${degrees}°`,
    transformPath,
  );
}

/** The step that flips the objects about the middle of the box, side to side or upside down. */
export function flipEdit(
  document: Document,
  ids: readonly Id[],
  box: Box,
  axis: "horizontal" | "vertical",
  transformPath: TransformPath,
): Edit | null {
  const centre: [number, number] = [
    box.x + box.width / 2,
    box.y + box.height / 2,
  ];
  return transformEdit(
    document,
    ids,
    axis === "horizontal"
      ? scaleAbout(-1, 1, centre)
      : scaleAbout(1, -1, centre),
    `Flip ${named(document, ids)}`,
    transformPath,
  );
}

/** The turn of an object on the artboard, in degrees, to a hundredth. */
export function angleOf(object: DrawObject): number {
  const [a, b] = object.transform;
  return Math.round((Math.atan2(b, a) * 180 * 100) / Math.PI) / 100 + 0;
}
