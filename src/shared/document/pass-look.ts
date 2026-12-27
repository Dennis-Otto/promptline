/**
 * Where the pixels of a picture with print passes lie on the board, and how its prints
 * look on the material there: the colour of UV ink is clear and darkens what lies
 * under it, as on dark wood, the white covers it, the varnish only shines. The window
 * shows it over the O1's scan of the board, and preview_print_passes shows the chat.
 */
import type { Pixels } from "../png.ts";
import type { Matrix } from "./model.ts";
import type { PictureMm } from "./pass-mask.ts";
import type { Point } from "./path-data.ts";
import type { Finish, PassInk } from "./print-passes.ts";

/** A picture as far as where it lies goes: its transform and its size in mm. */
export interface Placed {
  readonly transform: Matrix;
  readonly width: number;
  readonly height: number;
  /** Whether it goes all the way round a cup. */
  readonly wraps?: true | undefined;
}

/** The size of a picture on the canvas, in mm, as its transform scales it, and whether it goes all the way round a cup. */
export function placedSize(picture: Placed): PictureMm {
  const [a, b, c, d] = picture.transform;
  return {
    width: picture.width * Math.hypot(a, b),
    height: picture.height * Math.hypot(c, d),
    ...(picture.wraps ? { wraps: true } : {}),
  };
}

/**
 * The place on the canvas, in mm, of a point of a picture given as shares of its width
 * and height; mirrored, the picture's left lies on the right of its box, as it prints.
 */
export function boardPoint(
  picture: Placed,
  mirror: boolean,
  [u, v]: Point,
): Point {
  const [a, b, c, d, e, f] = picture.transform;
  const x = (mirror ? 1 - u : u) * picture.width;
  const y = v * picture.height;
  return [a * x + c * y + e, b * x + d * y + f];
}

/**
 * The point of a picture, as shares of its width and height, that lies at a place of
 * the canvas in mm; null outside the picture, or its nearest point on the edge where
 * clamped (as a stroke of the brush runs on along it), and null for a picture squashed
 * flat.
 */
export function pictureShare(
  picture: Placed,
  mirror: boolean,
  [x, y]: Point,
  clamped = false,
): Point | null {
  const [a, b, c, d, e, f] = picture.transform;
  const det = a * d - b * c;
  if (det === 0) {
    return null;
  }
  const dx = x - e;
  const dy = y - f;
  const lx = (d * dx - c * dy) / det;
  const ly = (a * dy - b * dx) / det;
  const within = (share: number) =>
    clamped ? Math.min(1, Math.max(0, share)) : share;
  const u = within(lx / picture.width);
  const v = within(ly / picture.height);
  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }
  return [mirror ? 1 - u : u, v];
}

/** A picture's box of the canvas, in mm. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The grey of the board where the scan doesn't reach. */
export const BOARD_GREY = [200, 200, 200] as const;

/** The board where nothing shows it: grey pixels, none of them clear. */
export function greyBoard(width: number, height: number): Pixels {
  const rgba = new Uint8Array(width * height * 4);
  const [red, green, blue] = BOARD_GREY;
  for (let at = 0; at < rgba.length; at += 4) {
    rgba[at] = red;
    rgba[at + 1] = green;
    rgba[at + 2] = blue;
    rgba[at + 3] = 255;
  }
  return { width, height, rgba };
}

/**
 * The scan under a picture, on the picture's own grid of `width` × `height` pixels: the
 * pixel of the scan under the middle of each, mirrored as the picture prints.
 */
export function scanUnder(
  scan: Pixels,
  box: Box,
  picture: Placed,
  mirror: boolean,
  width: number,
  height: number,
): Pixels {
  // On grey where the scan doesn't reach.
  const { rgba } = greyBoard(width, height);
  const [a, b, c, d, e, f] = picture.transform;
  for (let y = 0; y < height; y += 1) {
    const down = ((y + 0.5) / height) * picture.height;
    for (let x = 0; x < width; x += 1) {
      // As boardPoint, without a pair of numbers for each of a million pixels.
      const u = (x + 0.5) / width;
      const across = (mirror ? 1 - u : u) * picture.width;
      const bx = a * across + c * down + e;
      const by = b * across + d * down + f;
      const sx = Math.floor(((bx - box.x) / box.width) * scan.width);
      const sy = Math.floor(((by - box.y) / box.height) * scan.height);
      const to = (y * width + x) * 4;
      if (sx < 0 || sy < 0 || sx >= scan.width || sy >= scan.height) {
        continue;
      }
      const from = (sy * scan.width + sx) * 4;
      rgba[to] = scan.rgba[from] as number;
      rgba[to + 1] = scan.rgba[from + 1] as number;
      rgba[to + 2] = scan.rgba[from + 2] as number;
      rgba[to + 3] = 255;
    }
  }
  return { width, height, rgba };
}

/** One print as the preview lays it: its ink, its finish, and its picture with its mask in the alpha. */
export interface LookPrint {
  readonly ink: PassInk;
  readonly finish?: Finish | undefined;
  readonly pixels: Pixels;
}

/** How much of what lies under it the white of UV ink covers. */
export const WHITE_COVER = 0.9;
/** The white of UV ink. */
export const INK_WHITE = [248, 248, 244] as const;
/** The gold of the foil that is stamped onto its varnish. */
export const GOLD = [212, 175, 55] as const;

/**
 * The prints laid on the material one after the other, on the same grid: white covers
 * what lies under it, colour darkens it as clear ink does, varnish shines a little, and
 * its gold is the foil's. `white` false leaves the white out, to see the material show
 * through the colour.
 */
export function materialLook(
  material: Pixels,
  prints: readonly LookPrint[],
  white: boolean,
): Pixels {
  const rgba = Uint8Array.from(material.rgba);
  const [whiteRed, whiteGreen, whiteBlue] = INK_WHITE;
  const [goldRed, goldGreen, goldBlue] = GOLD;
  /** Lays a colour over a pixel by a share, a million times for each print. */
  const cover = (
    i: number,
    red: number,
    green: number,
    blue: number,
    share: number,
  ) => {
    const rest = 1 - share;
    rgba[i] = Math.round((rgba[i] as number) * rest + red * share);
    rgba[i + 1] = Math.round((rgba[i + 1] as number) * rest + green * share);
    rgba[i + 2] = Math.round((rgba[i + 2] as number) * rest + blue * share);
  };
  for (const print of prints) {
    const { ink } = print;
    const whiteUnder =
      white &&
      (ink === "white" ||
        ink === "raised-white" ||
        ink === "color-white" ||
        ink === "relief");
    const colour = ink === "color" || ink === "color-white" || ink === "relief";
    const varnish = ink === "varnish" || ink === "raised-varnish";
    const gold = print.finish === "gold";
    const under = print.pixels.rgba;
    /** A channel of what lies there, dyed by the ink over it. */
    const dyed = (i: number) =>
      ((rgba[i] as number) * (under[i] as number)) / 255;
    for (let at = 0; at < material.width * material.height; at += 1) {
      const i = at * 4;
      const m = (under[i + 3] as number) / 255;
      if (m === 0) {
        continue;
      }
      if (whiteUnder) {
        cover(i, whiteRed, whiteGreen, whiteBlue, m * WHITE_COVER);
      }
      if (colour) {
        cover(i, dyed(i), dyed(i + 1), dyed(i + 2), m);
      }
      if (varnish) {
        if (gold) {
          cover(i, goldRed, goldGreen, goldBlue, m);
        } else {
          cover(i, 255, 255, 255, m * 0.08);
        }
      }
    }
  }
  return { width: material.width, height: material.height, rgba };
}

/**
 * Pixels made smaller, each the mean of those of the picture under it, its colour
 * weighed by how clear it is; as they are where they are small enough already.
 */
export function shrunkPixels(
  pixels: Pixels,
  width: number,
  height: number,
): Pixels {
  if (width >= pixels.width && height >= pixels.height) {
    return pixels;
  }
  const rgba = new Uint8Array(width * height * 4);
  const fx = pixels.width / width;
  const fy = pixels.height / height;
  for (let y = 0; y < height; y += 1) {
    const top = Math.floor(y * fy);
    const bottom = Math.max(top + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < width; x += 1) {
      const left = Math.floor(x * fx);
      const right = Math.max(left + 1, Math.floor((x + 1) * fx));
      let [r, g, b, a] = [0, 0, 0, 0];
      for (let sy = top; sy < bottom; sy += 1) {
        for (let sx = left; sx < right; sx += 1) {
          const at = (sy * pixels.width + sx) * 4;
          const alpha = pixels.rgba[at + 3] as number;
          r += (pixels.rgba[at] as number) * alpha;
          g += (pixels.rgba[at + 1] as number) * alpha;
          b += (pixels.rgba[at + 2] as number) * alpha;
          a += alpha;
        }
      }
      const to = (y * width + x) * 4;
      const count = (bottom - top) * (right - left);
      rgba[to] = a === 0 ? 0 : Math.round(r / a);
      rgba[to + 1] = a === 0 ? 0 : Math.round(g / a);
      rgba[to + 2] = a === 0 ? 0 : Math.round(b / a);
      rgba[to + 3] = Math.round(a / count);
    }
  }
  return { width, height, rgba };
}
