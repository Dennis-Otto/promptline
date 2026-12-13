/**
 * The geometry of the live video, which the worker that draws it shares with the page:
 * the pixels per mm of the layer under the canvas, the picture of the sheet, the affine
 * map of a triangle of the grid, and what the worker says of the pictures it shows. A
 * module without the markup of the page, so that the worker's script stays small.
 */
import type { BedCamera } from "../shared/document/bed.ts";
import type { LivePlace } from "../shared/live.ts";

/** The pixels per mm of the layer of the canvas that the straight picture lies on, by camera. */
export const LIVE_SCALE: Record<BedCamera, number> = { far: 2.5, near: 8 };

/** The size of the picture of the sheet, in its pixels: 16:9, as the cameras send. */
export const PICTURE = { width: 640, height: 360 } as const;

/** The size of the layer of a place, in its pixels. */
export function layerSize(place: LivePlace): {
  width: number;
  height: number;
} {
  const scale = LIVE_SCALE[place.camera];
  return {
    width: Math.max(1, Math.round(place.width * scale)),
    height: Math.max(1, Math.round(place.height * scale)),
  };
}

/** A matrix of the plane, a to f as the canvas takes them. */
export type Affine = readonly [number, number, number, number, number, number];

/**
 * The affine map that takes three points to three others, a to f as the canvas's
 * setTransform takes them: for drawing the picture roughly in place where the worker
 * gets no WebGL, by the corners of its grid.
 */
export function affineOf(
  from: readonly (readonly [number, number])[],
  to: readonly (readonly [number, number])[],
): Affine {
  const [[x0, y0], [x1, y1], [x2, y2]] = from as [
    [number, number],
    [number, number],
    [number, number],
  ];
  const [[u0, v0], [u1, v1], [u2, v2]] = to as [
    [number, number],
    [number, number],
    [number, number],
  ];
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
  const c = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / det;
  const b = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / det;
  const d = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / det;
  return [a, b, c, d, u0 - a * x0 - c * y0, v0 - b * x0 - d * y0];
}

/**
 * Where a picture of a size lies in the box of the sheet, as large as it fits in the
 * middle; turned a quarter, as the close camera's, its width and height swap.
 */
export function pictureFit(
  width: number,
  height: number,
  turned: boolean,
  box: { readonly width: number; readonly height: number } = PICTURE,
): { x: number; y: number; width: number; height: number } {
  const [across, down] = turned ? [height, width] : [width, height];
  const scale = Math.min(box.width / across, box.height / down);
  const fitted = { width: across * scale, height: down * scale };
  return {
    x: (box.width - fitted.width) / 2,
    y: (box.height - fitted.height) / 2,
    ...fitted,
  };
}

/** How many times larger than 640 × 360 the picture of the sheet grows at most: 1920 × 1080. */
export const SHARP_MOST = 3;

/**
 * The size of the picture of the sheet, in its pixels: 640 × 360 as it lies in the
 * sheet; zoomed or over the whole screen (`sharp`), as large as the camera's own
 * pictures, up to 1920 × 1080, so that a zoom shows what the camera sees, not the
 * pixels of the small picture. Still 16:9, so that the page shows it the same.
 */
export function pictureBox(
  width: number,
  height: number,
  turned: boolean,
  sharp: boolean,
): { readonly width: number; readonly height: number } {
  if (!(sharp && width > 0 && height > 0)) {
    return PICTURE;
  }
  const [across, down] = turned ? [height, width] : [width, height];
  const grow = Math.min(
    SHARP_MOST,
    Math.max(1, across / PICTURE.width, down / PICTURE.height),
  );
  return {
    width: Math.round(PICTURE.width * grow),
    height: Math.round(PICTURE.height * grow),
  };
}

/** What the worker says of the pictures it shows. */
export interface LiveStats {
  /** The pictures shown in the last second. */
  readonly fps: number;
  /** The pictures shown since the video started, and those skipped. */
  readonly frames: number;
  readonly dropped: number;
  /** The camera of the last picture shown, and its size. */
  readonly camera: BedCamera | null;
  readonly width: number;
  readonly height: number;
}

export const NO_STATS: LiveStats = {
  fps: 0,
  frames: 0,
  dropped: 0,
  camera: null,
  width: 0,
  height: 0,
};
