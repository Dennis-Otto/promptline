/**
 * The clear rim round what a picture shows, such as the margins of a cut-out or of a
 * logo saved with a transparent background. A size of 100 mm, the middle of a part, the
 * room that a picture takes on a plate: all of them go by the frame of a picture, while
 * whoever looks at it goes by what it shows. So the rim goes where a picture is cut out
 * or placed, and frame and motif are one again. Plain functions, for the page, the
 * thread of the work and the tests.
 */
import {
  CHUNK_HEAD,
  decodePng,
  encodePng,
  type Pixels,
  pngChunks,
} from "./png.ts";

/** Below this alpha, 3 %, a pixel shows nothing: a model leaves such a haze where it cuts out. */
const FAINT = 8;

/** The least share of a side that a clear rim takes for it to go; a narrower one, nobody sees. */
const WORTH = 0.01;

/** A box of whole pixels, from the top left corner of a picture. */
export interface PixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The box of the pixels that show, where a clear rim round them is worth cutting off;
 * null where none is, or where nothing shows at all.
 */
export function shownBox({ width, height, rgba }: Pixels): PixelBox | null {
  const shows = (x: number, y: number) =>
    (rgba[(y * width + x) * 4 + 3] as number) >= FAINT;
  const inRow = (y: number, from: number, to: number) => {
    for (let x = from; x < to; x += 1) {
      if (shows(x, y)) {
        return true;
      }
    }
    return false;
  };
  let top = 0;
  while (top < height && !inRow(top, 0, width)) {
    top += 1;
  }
  if (top === height) {
    return null;
  }
  let bottom = height;
  while (!inRow(bottom - 1, 0, width)) {
    bottom -= 1;
  }
  // The sides row by row, each only as far as another pixel could still widen the box.
  let [left, right] = [width, 0];
  for (let y = top; y < bottom; y += 1) {
    for (let x = 0; x < left; x += 1) {
      if (shows(x, y)) {
        left = x;
      }
    }
    for (let x = width - 1; x >= right; x -= 1) {
      if (shows(x, y)) {
        right = x + 1;
      }
    }
  }
  const worth =
    Math.max(left, width - right) >= width * WORTH ||
    Math.max(top, height - bottom) >= height * WORTH;
  return worth
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : null;
}

/** The pixels of a box of a picture, each as it is. */
export function pixelsIn(pixels: Pixels, box: PixelBox): Pixels {
  const rgba = new Uint8Array(box.width * box.height * 4);
  for (let y = 0; y < box.height; y += 1) {
    const from = ((box.y + y) * pixels.width + box.x) * 4;
    rgba.set(
      pixels.rgba.subarray(from, from + box.width * 4),
      y * box.width * 4,
    );
  }
  return { width: box.width, height: box.height, rgba };
}

/** A PNG without its clear rim, and where it lay in the whole one. */
export interface Trimmed {
  readonly png: Uint8Array;
  readonly box: PixelBox;
  /** The size of the whole picture, in pixels. */
  readonly width: number;
  readonly height: number;
}

/** What a PNG says of its colours and its density, which stays true of a part of it. */
const KEPT_CHUNKS = new Set(["cHRM", "cICP", "gAMA", "iCCP", "pHYs", "sRGB"]);

/** The colour types of PNG with an alpha channel, grey and RGB, and that of a palette. */
const [GREY_ALPHA, RGB_ALPHA, PALETTE] = [4, 6, 3];

/**
 * Whether a PNG can have a clear rim, as its head says without a look at its pixels: an
 * alpha channel, or a palette with clear colours. A photo, a JPEG and a screenshot can't,
 * so that nobody waits for their pixels.
 */
export function mayHaveRim(bytes: Uint8Array): boolean {
  const type = bytes[CHUNK_HEAD.type];
  const names = pngChunks(bytes).map(({ name }) => name);
  return (
    names.length > 0 &&
    (type === RGB_ALPHA ||
      (type === PALETTE && names.includes("tRNS")) ||
      // A profile of grey is wrong for the RGB that Promptline writes.
      (type === GREY_ALPHA && !names.includes("iCCP")))
  );
}

/** A PNG cut to what it shows, its colours and its density as they were; null where it has no clear rim. */
export function trimmedPng(bytes: Uint8Array): Trimmed | null {
  const pixels = mayHaveRim(bytes) ? decodePng(bytes) : null;
  const box = pixels && shownBox(pixels);
  if (!(pixels && box)) {
    return null;
  }
  const cut = encodePng(pixelsIn(pixels, box));
  const kept = pngChunks(bytes)
    .filter(({ name }) => KEPT_CHUNKS.has(name))
    .map(({ from, to }) => bytes.subarray(from, to));
  // They come right after the header, before the pixels.
  const parts = [
    cut.subarray(0, CHUNK_HEAD.end),
    ...kept,
    cut.subarray(CHUNK_HEAD.end),
  ];
  const png = new Uint8Array(parts.reduce((sum, each) => sum + each.length, 0));
  let at = 0;
  for (const part of parts) {
    png.set(part, at);
    at += part.length;
  }
  return { png, box, width: pixels.width, height: pixels.height };
}
