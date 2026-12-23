/**
 * The view of the canvas: how many pixels a millimetre takes, and where the origin of
 * the artboard lies on the screen. A view is a plain value, as the document is.
 */
import type { Artboard, Matrix } from "../../shared/document/model.ts";

export interface View {
  /** The pixels of the screen that one millimetre takes. */
  readonly scale: number;
  /** Where the origin of the artboard lies, in pixels from the top left. */
  readonly offsetX: number;
  readonly offsetY: number;
}

/** The space around the artboard when it fits the canvas, in pixels. */
export const MARGIN = 32;
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 400;

/** The parts of the canvas, in pixels from each edge, that the controls cover. */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * The view that shows the whole artboard in the middle of the part of a canvas of
 * width × height pixels that the controls leave free.
 */
export function fit(
  artboard: Artboard,
  width: number,
  height: number,
  insets: Insets = NO_INSETS,
): View {
  return fitBox(
    { x: 0, y: 0, width: artboard.width, height: artboard.height },
    width,
    height,
    insets,
  );
}

/** The least size in mm that a box fills the canvas with, so that a line or a point keeps some room. */
export const LEAST_FIT = 1;

/**
 * The view that shows a box of the artboard in mm, such as that of the selection, in the
 * middle of the free part of the canvas, as large as it fits.
 */
export function fitBox(
  box: { x: number; y: number; width: number; height: number },
  width: number,
  height: number,
  insets: Insets = NO_INSETS,
): View {
  const free = {
    width: width - insets.left - insets.right,
    height: height - insets.top - insets.bottom,
  };
  const scale = clampScale(
    Math.min(
      (free.width - 2 * MARGIN) / Math.max(box.width, LEAST_FIT),
      (free.height - 2 * MARGIN) / Math.max(box.height, LEAST_FIT),
    ),
  );
  return {
    scale,
    offsetX: insets.left + free.width / 2 - (box.x + box.width / 2) * scale,
    offsetY: insets.top + free.height / 2 - (box.y + box.height / 2) * scale,
  };
}

/**
 * Whether a drawing that comes in place of another fits into the view anew: where its
 * artboard has another size, as that of a project opened in place of the empty one, and
 * the view is still the one that fitted the artboard before, which the user never moved.
 */
export function fitsAnew(
  before: { readonly width: number; readonly height: number } | undefined,
  now: { readonly width: number; readonly height: number },
  untouched: boolean,
): boolean {
  return (
    untouched &&
    before !== undefined &&
    (before.width !== now.width || before.height !== now.height)
  );
}

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** The view zoomed by a factor, keeping the point (x, y) of the screen in place. */
export function zoom(view: View, factor: number, x: number, y: number): View {
  const scale = clampScale(view.scale * factor);
  const applied = scale / view.scale;
  return {
    scale,
    offsetX: x - (x - view.offsetX) * applied,
    offsetY: y - (y - view.offsetY) * applied,
  };
}

/** The view moved by dx, dy pixels. */
export function pan(view: View, dx: number, dy: number): View {
  return { ...view, offsetX: view.offsetX + dx, offsetY: view.offsetY + dy };
}

/** The point of the artboard, in mm, at the point (x, y) of the screen. */
export function toDocument(view: View, x: number, y: number): [number, number] {
  return [(x - view.offsetX) / view.scale, (y - view.offsetY) / view.scale];
}

/** The transform from mm to the pixels of the screen, as a matrix of the document. */
export function viewMatrix(view: View): Matrix {
  return [view.scale, 0, 0, view.scale, view.offsetX, view.offsetY];
}

/**
 * How much a transform enlarges what it moves at most, in the direction in which it does
 * so most: a shape drawn three times as wide and as high as it was has 3.
 */
export function mostEnlarged([a, b, c, d]: Matrix): number {
  const squares = a * a + b * b + c * c + d * d;
  const area = a * d - b * c;
  return Math.sqrt(
    (squares + Math.sqrt(Math.max(0, squares * squares - 4 * area * area))) / 2,
  );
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
