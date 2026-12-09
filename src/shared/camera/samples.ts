/**
 * An example photo of a material, which the recognition of a photo of the bed compares
 * with: made from the photo of the bed under the drawing, or from a picture file, it
 * keeps how the material looks on it, as the recognition measures a piece, and a small
 * picture of it for the user. On the photo of the bed it takes what the user marked,
 * else the zone where material was found, else the whole photo; of a picture file, its
 * middle, as a photo of a sheet shows it. Plain functions on pixels in RGBA, so that the
 * tests run them without a window.
 */
import type { BedPhoto, Point } from "../document/bed.ts";
import type { Sample } from "../document/materials.ts";
import type { Rgba } from "./lens.ts";
import { surfaceOf } from "./recognise.ts";

/** The longer side of the small picture of an example photo, in pixels. */
export const THUMBNAIL_SIZE = 96;

/**
 * The pixels per mm that a picture file is taken at: one, as its scale is not known,
 * which the texture of its look then leaves out.
 */
export const FILE_SCALE = 1;

/** What of a picture file an example photo takes: its middle, without this much of each side. */
const FILE_BORDER = 0.1;

/** A rectangle in mm. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What of a photo an example photo takes: loops in mm from the photo's corner, and their box. */
export interface SampleRegion {
  readonly loops: readonly (readonly Point[])[];
  readonly box: Box;
}

/** A rectangle as a region of its own. */
function rectangle(box: Box): SampleRegion {
  const { x, y, width, height } = box;
  return {
    loops: [
      [
        [x, y],
        [x + width, y],
        [x + width, y + height],
        [x, y + height],
      ],
    ],
    box,
  };
}

/**
 * The region of a photo of the bed that an example photo takes, in mm from the photo's
 * corner: the box on the artboard that the user marked, as far as the photo reaches,
 * else the zone where material lies, else the whole photo; null where the box or the
 * zone lies beyond the photo.
 */
export function bedRegion(
  photo: Pick<BedPhoto, "x" | "y" | "width" | "height">,
  zone?: readonly (readonly Point[])[],
  marked?: Box | null,
): SampleRegion | null {
  if (marked) {
    const left = Math.max(marked.x, photo.x);
    const top = Math.max(marked.y, photo.y);
    const right = Math.min(marked.x + marked.width, photo.x + photo.width);
    const bottom = Math.min(marked.y + marked.height, photo.y + photo.height);
    return right > left && bottom > top
      ? rectangle({
          x: left - photo.x,
          y: top - photo.y,
          width: right - left,
          height: bottom - top,
        })
      : null;
  }
  if (zone && zone.length > 0) {
    const loops = zone.map((loop) =>
      loop.map(([x, y]): Point => [x - photo.x, y - photo.y]),
    );
    const xs = loops.flat().map(([x]) => x);
    const ys = loops.flat().map(([, y]) => y);
    const left = Math.max(0, Math.min(...xs));
    const top = Math.max(0, Math.min(...ys));
    const right = Math.min(photo.width, Math.max(...xs));
    const bottom = Math.min(photo.height, Math.max(...ys));
    return right > left && bottom > top
      ? {
          loops,
          box: { x: left, y: top, width: right - left, height: bottom - top },
        }
      : null;
  }
  return rectangle({ x: 0, y: 0, width: photo.width, height: photo.height });
}

/** The region of a picture file that an example photo takes: its middle, at FILE_SCALE. */
export function fileRegion(
  picture: Pick<Rgba, "width" | "height">,
): SampleRegion {
  const width = picture.width / FILE_SCALE;
  const height = picture.height / FILE_SCALE;
  return rectangle({
    x: width * FILE_BORDER,
    y: height * FILE_BORDER,
    width: width * (1 - 2 * FILE_BORDER),
    height: height * (1 - 2 * FILE_BORDER),
  });
}

/**
 * A small picture of a box of a photo at a scale of pixels per mm, its longer side at
 * most THUMBNAIL_SIZE pixels, each pixel the mean of those it covers.
 */
export function thumbnailOf(photo: Rgba, scale: number, box: Box): Rgba {
  const left = Math.max(0, Math.floor(box.x * scale));
  const top = Math.max(0, Math.floor(box.y * scale));
  const right = Math.min(photo.width, Math.ceil((box.x + box.width) * scale));
  const bottom = Math.min(
    photo.height,
    Math.ceil((box.y + box.height) * scale),
  );
  const [across, down] = [Math.max(1, right - left), Math.max(1, bottom - top)];
  const step = Math.max(1, Math.max(across, down) / THUMBNAIL_SIZE);
  const width = Math.max(1, Math.round(across / step));
  const height = Math.max(1, Math.round(down / step));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const sums = [0, 0, 0];
      let count = 0;
      const [fromY, toY] = [
        top + Math.floor(row * step),
        Math.min(bottom, top + Math.floor((row + 1) * step)),
      ];
      const [fromX, toX] = [
        left + Math.floor(column * step),
        Math.min(right, left + Math.floor((column + 1) * step)),
      ];
      // Each pixel covers one of the photo at least, as the step is one or more.
      for (let y = fromY; y < toY; y += 1) {
        for (let x = fromX; x < toX; x += 1) {
          const at = (y * photo.width + x) * 4;
          for (let channel = 0; channel < 3; channel += 1) {
            sums[channel] =
              (sums[channel] as number) + (photo.data[at + channel] as number);
          }
          count += 1;
        }
      }
      const to = (row * width + column) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        data[to + channel] = (sums[channel] as number) / Math.max(1, count);
      }
      data[to + 3] = 255;
    }
  }
  return { data, width, height };
}

/**
 * An example photo of a region of a photo at a scale of pixels per mm, its small
 * picture made a data URL by `encode`; null where the region is too small to measure.
 */
export function sampleOf(
  photo: Rgba,
  scale: number,
  region: SampleRegion,
  made: Pick<Sample, "id" | "source" | "taken">,
  encode: (picture: Rgba) => string,
): Sample | null {
  const surface = surfaceOf(photo, scale, region);
  if (!surface) {
    return null;
  }
  return {
    id: made.id,
    surface,
    source: made.source,
    thumbnail: encode(thumbnailOf(photo, scale, region.box)),
    taken: made.taken,
  };
}
