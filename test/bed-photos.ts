/**
 * Made-up photos of the bed of the X1, straight at 4 pixels per mm, for the tests of
 * what is found on it: the honeycomb, dark cells of 5 mm in bright walls of 1 mm, and
 * on it what a test lays there, such as boards, coasters, white clamps or the frame of
 * the bed, each a shape of its own colour, coarse where a texture is asked for. They are
 * drawn from numbers alone: no photo of a real bed goes into the tests.
 */
import type { Rgba } from "../src/shared/camera/lens.ts";

/** The pixels per mm of the photos. */
export const PHOTO_SCALE = 4;

/** Whether a point in mm lies in a shape. */
export type Shape = (x: number, y: number) => boolean;

/** A colour as red, green and blue from 0 to 255. */
export type Colour = readonly [number, number, number];

/** What lies on the bed: a shape, its colour, and how coarse it is. */
export interface Thing {
  readonly shape: Shape;
  readonly colour: Colour;
  /** How much the grey of each pixel strays, as slate or cork does; 0 for a smooth board. */
  readonly texture?: number;
  /** How much the grey wanders over a few mm, as a cleft of slate does. */
  readonly mottle?: number;
}

/** A rectangle from its top left corner in mm. */
export const rectangle =
  (left: number, top: number, width: number, height: number): Shape =>
  (x, y) =>
    x >= left && y >= top && x < left + width && y < top + height;

/** A disc around its middle in mm. */
export const disc =
  (cx: number, cy: number, radius: number): Shape =>
  (x, y) =>
    (x - cx) ** 2 + (y - cy) ** 2 < radius * radius;

/** A hexagon with its flat sides at the top and the bottom, its corners a radius from its middle. */
export const hexagon =
  (cx: number, cy: number, radius: number): Shape =>
  (x, y) => {
    const [dx, dy] = [Math.abs(x - cx), Math.abs(y - cy)];
    const half = (radius * Math.sqrt(3)) / 2;
    return dy < half && dx < radius - dy / Math.sqrt(3);
  };

/** The colours of the bed and what tests lay on it. */
export const WALL: Colour = [225, 225, 225];
export const CELL: Colour = [35, 35, 35];
export const POPLAR: Colour = [200, 172, 128];
export const SLATE: Colour = [72, 74, 78];
export const CLAMP: Colour = [238, 238, 236];
export const FRAME: Colour = [128, 130, 134];

/**
 * A photo of a bed of a width and a height in mm: the honeycomb, the things laid on it
 * one over the other in their order, and a little noise of the camera everywhere.
 */
export function bedPhoto(
  width: number,
  height: number,
  things: readonly Thing[],
  seed = 7,
): Rgba {
  const [columns, rows] = [width * PHOTO_SCALE, height * PHOTO_SCALE];
  const data = new Uint8ClampedArray(columns * rows * 4);
  let state = seed;
  // A number from -0.5 to 0.5, the same each run.
  const random = () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647 - 0.5;
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x, y] = [(column + 0.5) / PHOTO_SCALE, (row + 0.5) / PHOTO_SCALE];
      let colour = x % 6 < 1 || y % 6 < 1 ? WALL : CELL;
      let stray = 0;
      for (const thing of things) {
        if (thing.shape(x, y)) {
          colour = thing.colour;
          // Noise of a spread near the texture: the sum of three draws.
          stray =
            (thing.texture ?? 0) * 2 * (random() + random() + random()) +
            (thing.mottle ?? 0) *
              Math.sin(x / 2.3 + Math.sin(y / 3.7)) *
              Math.cos(y / 1.9);
        }
      }
      const noise = random() * 6 + stray;
      const at = (row * columns + column) * 4;
      data[at] = colour[0] + noise;
      data[at + 1] = colour[1] + noise;
      data[at + 2] = colour[2] + noise;
      data[at + 3] = 255;
    }
  }
  return { data, width: columns, height: rows };
}

/**
 * A photo darker to the right of a line in mm, as the bed is far from the fill light of
 * the camera: there, each pixel keeps a share of its light above the black of the
 * camera, `floor`, that falls from all of it over `over` mm to `least`. The walls of the
 * honeycomb fade into faint lines on the cells, as a real photo shows them.
 */
export function inShadow(
  photo: Rgba,
  from: number,
  over: number,
  least: number,
  floor: number,
): Rgba {
  const data = new Uint8ClampedArray(photo.data);
  for (let at = 0; at < data.length; at += 4) {
    const x = ((at / 4) % photo.width) / PHOTO_SCALE;
    const kept = Math.max(least, 1 - Math.max(0, x - from) / over);
    for (let channel = 0; channel < 3; channel += 1) {
      data[at + channel] =
        floor + kept * ((data[at + channel] as number) - floor);
    }
  }
  return { ...photo, data };
}

/**
 * A photo whose light falls off evenly from its left edge to a share of it at its right,
 * as the fill light of the X1 does across a large sheet.
 */
export function fallingOff(photo: Rgba, least: number): Rgba {
  const data = new Uint8ClampedArray(photo.data);
  for (let at = 0; at < data.length; at += 4) {
    const across = ((at / 4) % photo.width) / photo.width;
    for (let channel = 0; channel < 3; channel += 1) {
      data[at + channel] =
        (data[at + channel] as number) * (1 - (1 - least) * across);
    }
  }
  return { ...photo, data };
}

/**
 * A photo with the shadow of the lid left of a line in mm, which takes half of the light
 * and ends over so many mm: a hard one within 1 mm, a soft one over 10.
 */
export function shadowed(photo: Rgba, line: number, soft: number): Rgba {
  const data = new Uint8ClampedArray(photo.data);
  for (let at = 0; at < data.length; at += 4) {
    const x = ((at / 4) % photo.width) / PHOTO_SCALE;
    const share = 1 - 0.5 / (1 + Math.exp((x - line) / (soft / 4)));
    for (let channel = 0; channel < 3; channel += 1) {
      data[at + channel] = (data[at + channel] as number) * share;
    }
  }
  return { ...photo, data };
}
