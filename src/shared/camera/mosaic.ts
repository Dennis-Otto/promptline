/**
 * The detail photo of the X1 (Detailfoto): the laser head moves in a grid over an area
 * of the bed, the close camera beside it takes a photo at each stop, and the photos lie
 * on one picture where the head was, overlapping, their seams blended. The area is the
 * one chosen, else the largest piece of the zone, else the whole bed. Plain functions,
 * so that the tests run them without a laser.
 */
import type { Point } from "../document/bed.ts";
import type { Rgba } from "./lens.ts";

/** An area of the bed in mm from the laser's origin. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How far neighbouring photos overlap at least, in mm, over which their seam blends. */
export const MOSAIC_OVERLAP = 20;

/**
 * The most pixels of a detail photo. The whole bed of the X1, 615 × 320 mm, at the
 * close camera's 8 px/mm would be 4920 × 2560 px, 12.6 million, whose blending takes
 * 100 MB and whose JPEG some MB in the project: a larger area is made at a lower scale,
 * so that it stays within 8 million, 6.3 px/mm for the whole bed.
 */
export const MOSAIC_MAX_PIXELS = 8_000_000;

/** About how long a stop takes, in s: the head moves, the camera takes its photo and sends it. */
export const SECONDS_PER_STOP = 6;

/** How long the fill light takes before the first photo, in s, as the window counts it. */
export const LIGHT_SECONDS = 3;

/** The grid of a detail photo: its area, where the head stops, the scale and about how long. */
export interface MosaicPlan {
  /** The area within the bed, in mm. */
  readonly area: Area;
  /** Where the head stops, in rows, each the other way than the last. */
  readonly stops: readonly Point[];
  /** The pixels per mm of the photo. */
  readonly scale: number;
  /** About how long it all takes, in s. */
  readonly seconds: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Where the frames of the photos begin along one side of the area: as few as cover it
 * with the overlap, spread evenly from one end to the other; one in the middle where a
 * frame covers it all.
 */
function spread(start: number, length: number, frame: number): number[] {
  if (length <= frame) {
    return [start + (length - frame) / 2];
  }
  const count = Math.ceil((length - MOSAIC_OVERLAP) / (frame - MOSAIC_OVERLAP));
  return Array.from(
    { length: count },
    (_, at) => start + (at * (length - frame)) / (count - 1),
  );
}

/**
 * The plan of a detail photo of an area, within the bed, by a camera whose frame of a
 * size begins at an offset from the head, at a scale in px/mm or lower where the area
 * would be too large; the whole bed without an area. The head stays within the bed.
 * Null where the area lies beyond the bed.
 */
export function mosaicPlan(
  area: Area | null,
  bed: { readonly width: number; readonly height: number },
  frame: { readonly width: number; readonly height: number },
  offset: Point,
  scale: number,
): MosaicPlan | null {
  const wanted = area ?? { x: 0, y: 0, ...bed };
  const left = Math.max(0, wanted.x);
  const top = Math.max(0, wanted.y);
  const right = Math.min(bed.width, wanted.x + wanted.width);
  const bottom = Math.min(bed.height, wanted.y + wanted.height);
  if (!(right - left >= 1 && bottom - top >= 1)) {
    return null;
  }
  const within: Area = {
    x: round(left),
    y: round(top),
    width: round(right - left),
    height: round(bottom - top),
  };
  const columns = spread(within.x, within.width, frame.width);
  const rows = spread(within.y, within.height, frame.height);
  const head = (corner: number, from: number, end: number) =>
    round(Math.min(end, Math.max(0, corner - from)));
  const stops = rows.flatMap((y, row) =>
    (row % 2 === 0 ? columns : [...columns].reverse()).map(
      (x): Point => [
        head(x, offset[0], bed.width),
        head(y, offset[1], bed.height),
      ],
    ),
  );
  const fits = Math.sqrt(MOSAIC_MAX_PIXELS / (within.width * within.height));
  return {
    area: within,
    stops,
    scale: Math.min(scale, Math.floor(fits * 100) / 100),
    seconds: stops.length * SECONDS_PER_STOP + LIGHT_SECONDS,
  };
}

/**
 * The area of a detail photo in the window: the selection's box where something is
 * selected, else the box of the largest piece of the zone, else none, the whole bed.
 */
export function mosaicArea(
  selected: Area | null,
  zone: readonly (readonly Point[])[] | undefined,
): Area | null {
  if (selected) {
    return selected;
  }
  const size = (loop: readonly Point[]) =>
    Math.abs(
      loop.reduce((sum, [x, y], at) => {
        const [nx, ny] = loop[(at + 1) % loop.length] as Point;
        return sum + x * ny - nx * y;
      }, 0),
    );
  const largest = [...(zone ?? [])].sort((a, b) => size(b) - size(a))[0];
  if (!largest) {
    return null;
  }
  const xs = largest.map(([x]) => x);
  const ys = largest.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** A detail photo as it grows: its pixels, and how much of the photos weighs on each. */
export interface Mosaic {
  readonly area: Area;
  readonly scale: number;
  readonly image: Rgba;
  readonly weights: Float32Array;
}

/** A detail photo of an area at a scale, with no photo on it yet. */
export function emptyMosaic(area: Area, scale: number): Mosaic {
  const width = Math.max(1, Math.round(area.width * scale));
  const height = Math.max(1, Math.round(area.height * scale));
  return {
    area,
    scale,
    image: { data: new Uint8ClampedArray(width * height * 4), width, height },
    weights: new Float32Array(width * height),
  };
}

/**
 * Lays a straight photo of a scale in px/mm onto the detail photo, its corner at a
 * point of the bed in mm: each of its pixels weighs the more the farther it lies from
 * the edge of the photo, up to the overlap, so that where two photos overlap the one
 * fades into the other. Where the photo shows nothing, it weighs nothing.
 */
export function layPhoto(
  mosaic: Mosaic,
  photo: Rgba,
  scale: number,
  [cornerX, cornerY]: Point,
): void {
  const { area, image, weights } = mosaic;
  const [width, height] = [photo.width / scale, photo.height / scale];
  // The pixels of the detail photo whose middles the photo covers.
  const first = (corner: number, origin: number) =>
    Math.max(0, Math.ceil((corner - origin) * mosaic.scale - 0.5));
  const end = (corner: number, size: number, origin: number, pixels: number) =>
    Math.min(pixels, Math.ceil((corner + size - origin) * mosaic.scale - 0.5));
  const [left, right] = [
    first(cornerX, area.x),
    end(cornerX, width, area.x, image.width),
  ];
  const [top, bottom] = [
    first(cornerY, area.y),
    end(cornerY, height, area.y, image.height),
  ];
  const out = image.data;
  for (let my = top; my < bottom; my += 1) {
    const v = area.y + (my + 0.5) / mosaic.scale - cornerY;
    const py = Math.min(photo.height - 1, Math.max(0, Math.floor(v * scale)));
    for (let mx = left; mx < right; mx += 1) {
      const u = area.x + (mx + 0.5) / mosaic.scale - cornerX;
      const px = Math.min(photo.width - 1, Math.max(0, Math.floor(u * scale)));
      const at = (py * photo.width + px) * 4;
      if ((photo.data[at + 3] as number) === 0) {
        continue;
      }
      const edge = Math.min(u, width - u, v, height - v);
      const weight = Math.max(0.001, Math.min(1, edge / MOSAIC_OVERLAP));
      const index = my * image.width + mx;
      const before = weights[index] as number;
      const total = before + weight;
      for (let channel = 0; channel < 3; channel += 1) {
        out[index * 4 + channel] =
          ((out[index * 4 + channel] as number) * before +
            (photo.data[at + channel] as number) * weight) /
          total;
      }
      out[index * 4 + 3] = 255;
      weights[index] = total;
    }
  }
}
