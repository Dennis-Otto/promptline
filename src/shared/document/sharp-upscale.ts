/**
 * A picture made larger and sharp, for a part that is larger than its pixels allow:
 * Real-ESRGAN, a model under the BSD-3-Clause licence, makes each tile of it four
 * times larger in the worker of the window, and the tiles are laid together here; or,
 * where the model can't come, as offline, Lanczos and a little unsharp masking make it
 * larger here on the computer, which is sharper than smooth but makes up no detail.
 * Plain functions on pixels in RGBA, for the window and the tests.
 */
import type { Pixels } from "../png.ts";

/** How much larger the model makes a picture. */
export const MODEL_SCALE = 4;

/** The side of a tile that the model gets, in pixels of the picture, and how far tiles overlap. */
export const UPSCALE_TILE = 160;
export const UPSCALE_OVERLAP = 12;

/** The most pixels of a picture made larger, which a project file still holds well. */
export const MOST_UPSCALED = 24_000_000;

/** A box of pixels. */
export interface PixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A tile: the pixels that the model gets, with their overlap, and the part of them that is kept. */
export interface Tile extends PixelBox {
  readonly inner: PixelBox;
}

/**
 * The tiles of a picture: a grid of tiles of `tile` pixels, each given to the model
 * with `overlap` pixels more on each side that the picture has, so that no seam shows
 * where they meet; of each answer only its own part is kept.
 */
export function tilesOf(
  width: number,
  height: number,
  tile = UPSCALE_TILE,
  overlap = UPSCALE_OVERLAP,
): Tile[] {
  const tiles: Tile[] = [];
  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      const inner = {
        x,
        y,
        width: Math.min(tile, width - x),
        height: Math.min(tile, height - y),
      };
      const left = Math.max(0, x - overlap);
      const top = Math.max(0, y - overlap);
      const right = Math.min(width, x + inner.width + overlap);
      const bottom = Math.min(height, y + inner.height + overlap);
      tiles.push({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
        inner,
      });
    }
  }
  return tiles;
}

/**
 * The input of the model for a tile: its red, green and blue from 0 to 1, plane after
 * plane, as the model takes them, 1 × 3 × height × width.
 */
export function tileTensor(pixels: Pixels, tile: PixelBox): Float32Array {
  const plane = tile.width * tile.height;
  const tensor = new Float32Array(plane * 3);
  for (let y = 0; y < tile.height; y += 1) {
    for (let x = 0; x < tile.width; x += 1) {
      const from = ((tile.y + y) * pixels.width + tile.x + x) * 4;
      const to = y * tile.width + x;
      for (let channel = 0; channel < 3; channel += 1) {
        tensor[channel * plane + to] =
          (pixels.rgba[from + channel] as number) / 255;
      }
    }
  }
  return tensor;
}

/**
 * Lays the answer of the model for a tile into the larger picture: its own part only,
 * each value from 0 to 1 as a byte; the alpha stays as it is.
 */
export function placeTile(
  out: Pixels,
  values: Float32Array,
  tile: Tile,
  scale: number,
): void {
  const width = tile.width * scale;
  const plane = width * tile.height * scale;
  const fromX = (tile.inner.x - tile.x) * scale;
  const fromY = (tile.inner.y - tile.y) * scale;
  const innerWidth = tile.inner.width * scale;
  const innerHeight = tile.inner.height * scale;
  for (let y = 0; y < innerHeight; y += 1) {
    for (let x = 0; x < innerWidth; x += 1) {
      const from = (fromY + y) * width + fromX + x;
      const to =
        ((tile.inner.y * scale + y) * out.width + tile.inner.x * scale + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const value = values[channel * plane + from] as number;
        out.rgba[to + channel] = Math.round(
          Math.min(1, Math.max(0, value)) * 255,
        );
      }
    }
  }
}

/** The weight of Lanczos with three lobes at a distance. */
function lanczos(distance: number): number {
  if (distance === 0) {
    return 1;
  }
  if (Math.abs(distance) >= 3) {
    return 0;
  }
  const pi = Math.PI * distance;
  return (3 * Math.sin(pi) * Math.sin(pi / 3)) / (pi * pi);
}

/** One pass of Lanczos along rows, from `from` pixels across to `to`, the rows as they are. */
function across(
  rgba: Uint8Array,
  from: number,
  to: number,
  rows: number,
): Uint8Array {
  const out = new Uint8Array(to * rows * 4);
  const scale = to / from;
  // Made smaller, the filter widens, so that no pixel is skipped.
  const stretch = Math.max(1, 1 / scale);
  const reach = 3 * stretch;
  for (let x = 0; x < to; x += 1) {
    const centre = (x + 0.5) / scale - 0.5;
    const first = Math.max(0, Math.ceil(centre - reach));
    const last = Math.min(from - 1, Math.floor(centre + reach));
    const weights: number[] = [];
    let sum = 0;
    for (let at = first; at <= last; at += 1) {
      const weight = lanczos((at - centre) / stretch);
      weights.push(weight);
      sum += weight;
    }
    for (let row = 0; row < rows; row += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        let value = 0;
        for (let at = first; at <= last; at += 1) {
          value +=
            (rgba[(row * from + at) * 4 + channel] as number) *
            (weights[at - first] as number);
        }
        out[(row * to + x) * 4 + channel] = Math.round(
          Math.min(255, Math.max(0, value / sum)),
        );
      }
    }
  }
  return out;
}

/** The pixels turned a quarter, rows to columns, so that one pass serves both ways. */
function turned(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(rgba.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (x * height + y) * 4;
      out[to] = rgba[from] as number;
      out[to + 1] = rgba[from + 1] as number;
      out[to + 2] = rgba[from + 2] as number;
      out[to + 3] = rgba[from + 3] as number;
    }
  }
  return out;
}

/** Pixels made another size by Lanczos with three lobes, larger or smaller. */
export function lanczosResized(
  pixels: Pixels,
  width: number,
  height: number,
): Pixels {
  const wide = across(pixels.rgba, pixels.width, width, pixels.height);
  const tall = across(
    turned(wide, width, pixels.height),
    pixels.height,
    height,
    width,
  );
  return { width, height, rgba: turned(tall, height, width) };
}

/**
 * Pixels a little sharper: each moves away from the mean of itself and its eight
 * neighbours by `amount`, its alpha as it is.
 */
export function unsharp(pixels: Pixels, amount = 0.5): Pixels {
  const { width, height, rgba } = pixels;
  const out = new Uint8Array(rgba);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = Math.min(width - 1, Math.max(0, x + dx));
            const ny = Math.min(height - 1, Math.max(0, y + dy));
            sum += rgba[(ny * width + nx) * 4 + channel] as number;
          }
        }
        const at = (y * width + x) * 4 + channel;
        const own = rgba[at] as number;
        out[at] = Math.round(
          Math.min(255, Math.max(0, own + amount * (own - sum / 9))),
        );
      }
    }
  }
  return { width, height, rgba: out };
}

/** A picture made `factor` times larger here on the computer: Lanczos, then a little sharper. */
export function sharperUpscale(pixels: Pixels, factor: number): Pixels {
  return unsharp(
    lanczosResized(
      pixels,
      Math.round(pixels.width * factor),
      Math.round(pixels.height * factor),
    ),
  );
}

/**
 * The factor that a picture is made larger by: the one asked, a whole one from 2 to 4,
 * smaller where the larger picture would have more than MOST_UPSCALED pixels; 1 where
 * even twice is too many.
 */
export function upscaleFactor(
  width: number,
  height: number,
  asked: number,
): number {
  let factor = Math.max(2, Math.min(MODEL_SCALE, Math.round(asked)));
  while (factor > 1 && width * height * factor * factor > MOST_UPSCALED) {
    factor -= 1;
  }
  return factor;
}

/** How the model makes a tile larger: its answer, or null where it failed. */
export type RunTile = (
  tensor: Float32Array,
  width: number,
  height: number,
) => Promise<Float32Array | null>;

/**
 * The tiles of a picture made four times larger by the model, placed into `out`, up to
 * `lanes` of them at once, as `progress` hears how many of how many are done. Each
 * tile keeps only its own part, so the order in which they come changes nothing. False
 * where the model failed on a tile, after which no tile starts and none is placed.
 */
export async function placeModelTiles(
  out: Pixels,
  pixels: Pixels,
  run: RunTile,
  progress: (done: number, total: number) => void,
  lanes: number,
): Promise<boolean> {
  const tiles = tilesOf(pixels.width, pixels.height);
  progress(0, tiles.length);
  let next = 0;
  let done = 0;
  let failed = false;
  const lane = async () => {
    while (!failed && next < tiles.length) {
      const tile = tiles[next] as Tile;
      next += 1;
      const values = await run(
        tileTensor(pixels, tile),
        tile.width,
        tile.height,
      );
      if (!values || failed) {
        failed = true;
        return;
      }
      placeTile(out, values, tile, MODEL_SCALE);
      done += 1;
      progress(done, tiles.length);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(lanes, tiles.length)) }, lane),
  );
  return !failed;
}

/**
 * A picture made `factor` times larger by the model, tile by tile, up to `lanes` tiles
 * at once, as `progress` hears how many of how many are done; the alpha made larger by
 * Lanczos, and the whole made smaller again by Lanczos where the factor is less than
 * the model's. Null where the model failed on a tile.
 */
export async function modelUpscale(
  pixels: Pixels,
  factor: number,
  run: RunTile,
  progress: (done: number, total: number) => void = () => {},
  lanes = 1,
): Promise<Pixels | null> {
  const scale = MODEL_SCALE;
  const out: Pixels = {
    width: pixels.width * scale,
    height: pixels.height * scale,
    rgba: new Uint8Array(pixels.width * scale * pixels.height * scale * 4),
  };
  if (!(await placeModelTiles(out, pixels, run, progress, lanes))) {
    return null;
  }
  const alpha = lanczosResized(pixels, out.width, out.height);
  for (let at = 3; at < out.rgba.length; at += 4) {
    out.rgba[at] = alpha.rgba[at] as number;
  }
  return factor === scale
    ? out
    : lanczosResized(
        out,
        Math.round(pixels.width * factor),
        Math.round(pixels.height * factor),
      );
}
