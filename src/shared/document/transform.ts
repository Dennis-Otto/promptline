/**
 * A matrix on the artboard applied to objects, as scaling, turning and flipping do it
 * on the canvas and in the chat alike.
 *
 * A change of size goes into the shapes themselves, not into their transforms: a
 * rectangle gets its new width and height, an ellipse its radii, a path new points, a
 * text a larger font where it grows the same both ways.
 * So a line to cut keeps the width of its stroke at every size, as a laser needs it,
 * and the transforms keep only a turn, a flip and a place. The window moves the points
 * of paths with CanvasKit; elsewhere the path data moves them.
 */
import { scaledCode } from "./code-spec.ts";
import { transformedConstraints } from "./constraints.ts";
import {
  generatorPath,
  generatorProblem,
  scaledGenerator,
} from "./generator.ts";
import type { Document, DrawObject, Id, Matrix, Text } from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";
import { transformedPath } from "./path-data.ts";

/** Moves the points of SVG path data by a matrix; null for data it can't read. */
export type TransformPath = (d: string, matrix: Matrix) => string | null;

/** A step of the history, as a label and its operations. */
export interface TransformStep {
  readonly label: string;
  readonly operations: readonly Operation[];
}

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

/** The matrix that scales by sx, sy about a point that stays where it is. */
export function scaleAbout(
  sx: number,
  sy: number,
  [x, y]: readonly [number, number],
): Matrix {
  return [sx, 0, 0, sy, x - sx * x, y - sy * y];
}

/** The matrix that turns by degrees, clockwise on the screen, about a point. */
export function turnAbout(
  degrees: number,
  [x, y]: readonly [number, number],
): Matrix {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
}

/** Numbers of the shapes to a ten-thousandth of a mm, so that a turn leaves no dust. */
function tidy(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}

function tidyMatrix(matrix: Matrix): Matrix {
  return matrix.map(tidy) as unknown as Matrix;
}

/**
 * How much longer a matrix makes an axis of a shape. The matrix of a turn is kept to
 * four decimals, so its axes are a hair too long or short: without that hair, as each
 * turn took it for a scale and made the shape a little smaller, 0.1 mm of 300 mm in a
 * round.
 */
function stretchOf(length: number, own: number): number {
  const stretch = Math.abs(own - 1) <= 1e-4 ? length / own : length;
  return Math.abs(stretch - 1) < 1e-9 ? 1 : stretch;
}

/**
 * The change of a text that is scaled the same both ways: a larger font, with its
 * spacing, its arc and its outline, so that its size says how large it is. Null where
 * the scale stays in the transform: before the font gave its outline, and for a text that
 * runs along a curve or takes the radius of another object, which the history lays out by
 * them.
 */
function sizedText(
  text: Text,
  scale: number,
  transformPath: TransformPath,
): ObjectPatch | null {
  if (scale === 1) {
    return {};
  }
  const d =
    text.d === undefined || text.along || text.arcFrom
      ? null
      : transformPath(text.d, [scale, 0, 0, scale, 0, 0]);
  return d === null
    ? null
    : {
        d,
        fontSize: tidy(text.fontSize * scale),
        ...(text.letterSpacing === undefined
          ? {}
          : { letterSpacing: tidy(text.letterSpacing * scale) }),
        ...(text.arc === undefined ? {} : { arc: tidy(text.arc * scale) }),
      };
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
  along: (id: Id) => boolean,
): ObjectPatch | null {
  const full = multiply(world, object.transform);
  const [a, b, c, d, e, f] = full;
  const [ownA, ownB, ownC, ownD] = object.transform;
  const scaleX = stretchOf(Math.hypot(a, b), Math.hypot(ownA, ownB));
  const angle = Math.atan2(b, a);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // The second column in the turned frame: (shear, across), its sign a flip.
  const shear = c * cos + d * sin;
  const across = -c * sin + d * cos;
  const orthogonal =
    Math.abs(shear) <= 1e-9 * Math.max(1, Math.abs(across)) && scaleX > 0;
  if (!orthogonal) {
    return { transform: tidyMatrix(full) };
  }
  const flip = across < 0 ? -1 : 1;
  const sy = stretchOf(Math.abs(across), Math.hypot(ownC, ownD));
  const transform = tidyMatrix([cos, sin, -sin * flip, cos * flip, e, f]);
  switch (object.kind) {
    case "text": {
      const sized =
        Math.abs(scaleX - sy) <= 1e-9
          ? sizedText(object, scaleX, transformPath)
          : null;
      return sized ? { ...sized, transform } : { transform: tidyMatrix(full) };
    }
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
      // The numbers of its constraints go with its points.
      const constraints = object.constraints
        ? {
            constraints: transformedConstraints(
              object.d,
              object.constraints,
              [scaleX, sy],
              world,
              along,
            ),
          }
        : {};
      if (scaleX === 1 && sy === 1) {
        return { transform, ...constraints };
      }
      const d = transformPath(object.d, [scaleX, 0, 0, sy, 0, 0]);
      if (d === null) {
        return { transform: tidyMatrix(full) };
      }
      // A parametric shape scaled the same both ways keeps its shape with larger
      // radii; scaled otherwise, it is a plain path from then on. A hinge fills its
      // new area with slits of the lengths it had, a puzzle with as many pieces.
      const generator = object.generator;
      if (!generator) {
        // A code keeps its size, so that its sheet opens it as large as it is.
        return object.code
          ? { transform, d, code: scaledCode(object.code, scaleX, sy) }
          : { transform, d, ...constraints };
      }
      if (generator.type === "hinge" || generator.type === "puzzle") {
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
      return { transform, d, generator: scaledGenerator(generator, scaleX) };
    }
  }
}

/**
 * The change that gives a rectangle, an ellipse or a picture a width or a height in mm,
 * along the side of the shape as it is turned, its left edge staying, or its top one:
 * also of one that is flipped or turned round, whose own corner is the edge on the
 * other side. Null for another object, and where it is as large already.
 */
export function resizedPatch(
  object: DrawObject,
  key: "width" | "height",
  size: number,
): ObjectPatch | null {
  const wide = key === "width";
  const before =
    object.kind === "ellipse"
      ? 2 * (wide ? object.radiusX : object.radiusY)
      : object.kind === "rect" || object.kind === "image"
        ? object[key]
        : null;
  if (before === null || size === before) {
    return null;
  }
  const [a, b, c, d, e, f] = object.transform;
  // The way of the side on the artboard, and whether it leads to the left, or straight up.
  const [x, y] = wide ? [a, b] : [c, d];
  const [along, across] = wide ? [a, b] : [d, c];
  const back = Math.abs(along) > 1e-9 ? along < 0 : across < 0;
  const grown = size - before;
  // The middle of an ellipse goes half as far as it grows, away from the edge that
  // stays; the corner of a rectangle stays, or goes where the side leads back.
  const share = object.kind === "ellipse" ? (back ? -0.5 : 0.5) : back ? -1 : 0;
  return {
    ...(object.kind === "ellipse"
      ? { [wide ? "radiusX" : "radiusY"]: size / 2 }
      : { [key]: size }),
    ...(share === 0
      ? {}
      : {
          transform: [
            a,
            b,
            c,
            d,
            tidy(e + share * grown * x),
            tidy(f + share * grown * y),
          ],
        }),
  };
}

/** The step that applies a matrix on the artboard to the objects; null without any. */
export function transformEdit(
  document: Document,
  ids: readonly Id[],
  world: Matrix,
  label: string,
  transformPath: TransformPath = transformedPath,
): TransformStep | null {
  // A locked object keeps its size, its turn and its place.
  ids = ids.filter((id) => !document.objects[id]?.locked);
  if (ids.length === 0) {
    return null;
  }
  const chosen = new Set(ids);
  return {
    label,
    operations: ids.map((id) => ({
      type: "update-object",
      id,
      patch: transformedObject(
        document.objects[id] as DrawObject,
        world,
        transformPath,
        (other) => chosen.has(other),
      ) as ObjectPatch,
    })),
  };
}
