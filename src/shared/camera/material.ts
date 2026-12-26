/**
 * Where material lies on the bed, from a straight photo of it: the honeycomb is busy,
 * dark cells behind bright walls, while a sheet of wood, card or acrylic is even. Each
 * patch of the photo whose grey varies little around it is material, grown back to
 * the edge that the window of the measure takes from it; patches smaller than a coin
 * are none, as the pins of the bed are. Where a light material has a mark much darker
 * than itself, a burn of an earlier job, that is no material either; a hole shows the
 * honeycomb through it, which is no material by itself. A mark of colour on it, such as
 * print or a knot of the wood, is the material's own, as the grain is, and so is print
 * darker than it at its edge, which a clamp that reaches over the edge is not. The
 * zone where objects belong is the material less a margin from each edge, each hole
 * and each burn. A clear acrylic shows the honeycomb through it and isn't found: the
 * user or the assistant names it then. What the photo doesn't show, clear where a straight photo ends, and
 * what lies outside the area asked for, the laser's reach, is no material either.
 * Plain functions on pixels in RGBA, so that the tests run them without a window.
 */
import { zoneCells } from "../document/bed.ts";
import { hullOf, leastBox, type TurnedBox } from "../document/region.ts";
import { loopsOf, simplified } from "../document/trace.ts";
import type { Point, Rgba } from "./lens.ts";

/** The pixels per mm that material is looked for on. */
export const MATERIAL_SCALE = 2;
/** The margin in mm that objects keep from the edges of the material, its holes and burns. */
export const MATERIAL_MARGIN = 3;
/** The smallest piece of material, in mm², below which a patch is a pin or a speck. */
export const MIN_PIECE = 400;
/**
 * The smallest hole or burn in a piece, in mm²: a smaller gap is the grain of the
 * material, which cork and coarse wood show in specks as dark as burns, and the
 * piece's own.
 */
export const MIN_HOLE = 2;
/**
 * How colourful a gap in a piece is at least, as the largest less the smallest of its
 * mean red, green and blue, to be a mark of the material, as print or a knot of the
 * wood is, which the material keeps: the honeycomb that a hole shows is grey, and a
 * burn of an earlier job is black or nearly so.
 */
export const MARK_CHROMA = 40;
/** The share of a gap that the photo may leave unseen, as a scan clears the bare mat, and still be a mark. */
const MARK_UNSEEN = 0.1;

/** How far around a pixel the grey is measured, in pixels: a window of 5.5 mm. */
const REACH = 5;
/** Below this spread of grey a window is even, as material is; the honeycomb's spreads more. */
const EVEN = 9;
/** Below this spread a pixel near material may still be its edge. */
const EDGE = 20;
/**
 * Darker than this, a patch shows nothing that tells it: the cells of the honeycomb
 * in shadow, whose walls the photo loses, as the close camera's do far from its light.
 * Black acrylic under the fill light is lighter.
 */
const DARK = 12;
/** A light material, whose much darker marks are burns. */
const LIGHT = 90;
/** How much darker than its material a burn is, in the light that falls on it there. */
const BURN = 0.6;

/** A mask of pixels at MATERIAL_SCALE: 1 where it holds. */
export interface Mask {
  readonly cells: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** A rectangle in mm from the corner of the photo. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A piece of material found on the bed, in mm from the corner of the photo. */
export interface Piece {
  /** Its outline and the outlines of its holes and burns, closed loops in mm. */
  readonly loops: readonly (readonly Point[])[];
  /** Its area in mm², holes and burns left out. */
  readonly area: number;
  /** Its box in mm. */
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  /** Its grey from 0 to 255: dark for black acrylic or slate, light for wood or card. */
  readonly grey: number;
}

/**
 * The grey of a photo at MATERIAL_SCALE, from one at a scale of pixels per mm, and
 * which of its pixels the photo shows all of: none that is clear.
 */
export function greyOf(
  photo: Rgba,
  scale: number,
): Mask & { grey: Float32Array; seen: Uint8Array } {
  const step = scale / MATERIAL_SCALE;
  const width = Math.max(1, Math.floor(photo.width / step));
  const height = Math.max(1, Math.floor(photo.height / step));
  const grey = new Float32Array(width * height);
  const counts = new Uint16Array(width * height);
  const seen = new Uint8Array(width * height).fill(1);
  // The column of the grey that each column of the photo falls in.
  const columns = new Int32Array(photo.width);
  for (let x = 0; x < photo.width; x += 1) {
    columns[x] = Math.min(width - 1, Math.floor(x / step));
  }
  const { data } = photo;
  for (let y = 0, at = 0; y < photo.height; y += 1) {
    const row = Math.min(height - 1, Math.floor(y / step)) * width;
    for (let x = 0; x < photo.width; x += 1, at += 4) {
      const to = row + (columns[x] as number);
      grey[to] =
        (grey[to] as number) +
        ((data[at] as number) +
          (data[at + 1] as number) +
          (data[at + 2] as number)) /
          3;
      counts[to] = (counts[to] as number) + 1;
      // Not seen once a pixel in it is clear.
      seen[to] = (seen[to] as number) * Number(data[at + 3] !== 0);
    }
  }
  for (let at = 0; at < grey.length; at += 1) {
    grey[at] = (grey[at] as number) / Math.max(1, counts[at] as number);
  }
  return { grey, seen, cells: new Uint8Array(width * height), width, height };
}

/** The spread of grey in a square window round each pixel, by sums over the rows and columns. */
export function spreadOf(
  grey: Float32Array,
  width: number,
  height: number,
  reach: number,
): Float32Array {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  const squares = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let [row, rowSquares] = [0, 0];
    for (let x = 0; x < width; x += 1) {
      const value = grey[y * width + x] as number;
      row += value;
      rowSquares += value * value;
      sums[(y + 1) * stride + x + 1] =
        (sums[y * stride + x + 1] as number) + row;
      squares[(y + 1) * stride + x + 1] =
        (squares[y * stride + x + 1] as number) + rowSquares;
    }
  }
  const spread = new Float32Array(width * height);
  for (let y = 0, at = 0; y < height; y += 1) {
    const top = Math.max(0, y - reach) * stride;
    const bottom = Math.min(height, y + reach + 1) * stride;
    const rows = (bottom - top) / stride;
    for (let x = 0; x < width; x += 1, at += 1) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const count = rows * (right - left);
      // The sums of the window from the tables: the corner below right, less those
      // above and left of it, and the one above left added back.
      const mean =
        ((sums[bottom + right] as number) -
          (sums[top + right] as number) -
          (sums[bottom + left] as number) +
          (sums[top + left] as number)) /
        count;
      const meanSquare =
        ((squares[bottom + right] as number) -
          (squares[top + right] as number) -
          (squares[bottom + left] as number) +
          (squares[top + left] as number)) /
        count;
      spread[at] = Math.sqrt(Math.max(0, meanSquare - mean * mean));
    }
  }
  return spread;
}

/**
 * How far each pixel of a mask lies inside it, in pixels, to the nearest pixel outside
 * it: the distance of a chamfer of 2 and 3, halved, which is near enough to the true
 * one for margins of a few mm. Beyond the border of the photo the mask goes on, as the
 * material does where the photo ends.
 */
export function insideDistance(mask: Mask): Float32Array {
  const { cells, width, height } = mask;
  const far = 1e9;
  // The distances with a border of a pixel all round, infinitely far, which no
  // pixel's distance takes: beyond the border, none is nearer than far, as the mask
  // goes on there. A pixel outside the mask stays at 0.
  const across = width + 2;
  const distance = new Float32Array(across * (height + 2)).fill(
    Number.POSITIVE_INFINITY,
  );
  // Down and to the right, from the neighbours before.
  for (let y = 0; y < height; y += 1) {
    for (
      let x = 0, from = y * width, at = (y + 1) * across + 1;
      x < width;
      x += 1, from += 1, at += 1
    ) {
      if (!cells[from]) {
        distance[at] = 0;
        continue;
      }
      const above = at - across;
      distance[at] = Math.min(
        far,
        (distance[at - 1] as number) + 2,
        (distance[above] as number) + 2,
        (distance[above - 1] as number) + 3,
        (distance[above + 1] as number) + 3,
      );
    }
  }
  // Up and to the left, from the neighbours after: a pixel inside the mask lies 2 or
  // more from the outside, which is 0.
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let at = (y + 1) * across + width; at > (y + 1) * across; at -= 1) {
      const here = distance[at] as number;
      if (here === 0) {
        continue;
      }
      const below = at + across;
      distance[at] = Math.min(
        here,
        (distance[at + 1] as number) + 2,
        (distance[below] as number) + 2,
        (distance[below + 1] as number) + 3,
        (distance[below - 1] as number) + 3,
      );
    }
  }
  const inside = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (
      let index = y * width, at = (y + 1) * across + 1;
      index < (y + 1) * width;
      index += 1, at += 1
    ) {
      inside[index] = (distance[at] as number) / 2;
    }
  }
  return inside;
}

/** The mask shrunk by a distance in pixels. */
export function shrunk(mask: Mask, by: number): Mask {
  const distance = insideDistance(mask);
  const cells = new Uint8Array(distance.length);
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] = Number((distance[at] as number) > by);
  }
  return { ...mask, cells };
}

/**
 * The mask grown by a square of a reach in pixels: each pixel that a square window of
 * that reach round it finds a pixel of the mask in, which gives back what the window
 * of the measure took from a piece, along its corners too.
 */
export function squareGrown(mask: Mask, by: number): Mask {
  const { cells, width, height } = mask;
  const across = new Uint8Array(cells.length);
  const sums = new Int32Array(Math.max(width, height) + 1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      sums[x + 1] = (sums[x] as number) + (cells[y * width + x] as number);
    }
    for (let x = 0; x < width; x += 1) {
      across[y * width + x] = Number(
        (sums[Math.min(width, x + by + 1)] as number) >
          (sums[Math.max(0, x - by)] as number),
      );
    }
  }
  const grown = new Uint8Array(cells.length);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      sums[y + 1] = (sums[y] as number) + (across[y * width + x] as number);
    }
    for (let y = 0; y < height; y += 1) {
      grown[y * width + x] = Number(
        (sums[Math.min(height, y + by + 1)] as number) >
          (sums[Math.max(0, y - by)] as number),
      );
    }
  }
  return { cells: grown, width, height };
}

/** The mask grown by a distance in pixels. */
export function grownMask(mask: Mask, by: number): Mask {
  const outside = new Uint8Array(mask.cells.length);
  for (let at = 0; at < outside.length; at += 1) {
    outside[at] = 1 - (mask.cells[at] as number);
  }
  const away = insideDistance({ ...mask, cells: outside });
  const cells = new Uint8Array(away.length);
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] = Number((away[at] as number) <= by);
  }
  return { ...mask, cells };
}

/** The pieces of a mask that touch along a side, each as the list of its pixels. */
export function piecesOf(mask: Mask): number[][] {
  const { cells, width } = mask;
  // Each pixel goes onto the stack once, as it is seen when it does.
  const stack = new Int32Array(cells.length);
  const pieces: number[][] = [];
  // 1 where a pixel may still be visited: in the mask and not seen yet.
  const open = new Uint8Array(cells.length);
  for (let at = 0; at < cells.length; at += 1) {
    open[at] = Number(cells[at] !== 0);
  }
  for (let start = 0; start < cells.length; start += 1) {
    if (!open[start]) {
      continue;
    }
    const piece: number[] = [];
    open[start] = 0;
    stack[0] = start;
    let top = 1;
    while (top > 0) {
      top -= 1;
      const at = stack[top] as number;
      piece.push(at);
      const x = at % width;
      // The neighbours left, right, above and below go onto the stack in turn, each
      // where it is open; one beyond the mask's rows and columns is the pixel itself,
      // which is no longer open.
      const left = at - Number(x > 0);
      stack[top] = left;
      top += open[left] as number;
      open[left] = 0;
      const right = at + Number(x < width - 1);
      stack[top] = right;
      top += open[right] as number;
      open[right] = 0;
      const above = at - width * Number(at >= width);
      stack[top] = above;
      top += open[above] as number;
      open[above] = 0;
      const below = at + width * Number(at + width < cells.length);
      stack[top] = below;
      top += open[below] as number;
      open[below] = 0;
    }
    pieces.push(piece);
  }
  return pieces;
}

/** The pixels outside a mask that no way along the sides of pixels links to the border: its holes. */
export function holesOf(mask: Mask): Uint8Array {
  const { cells, width, height } = mask;
  // 1 where a pixel lies outside the mask and no way from the border has reached it
  // yet: once all ways have gone, the holes.
  const open = new Uint8Array(cells.length);
  for (let at = 0; at < cells.length; at += 1) {
    open[at] = Number(cells[at] === 0);
  }
  const stack = new Int32Array(cells.length);
  let top = 0;
  // A pixel goes onto the stack where it is open, and is open no more.
  const reach = (at: number) => {
    stack[top] = at;
    top += open[at] as number;
    open[at] = 0;
  };
  for (let x = 0; x < width; x += 1) {
    reach(x);
    reach((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    reach(y * width);
    reach(y * width + width - 1);
  }
  while (top > 0) {
    top -= 1;
    const at = stack[top] as number;
    const x = at % width;
    // Left, right, above and below, as reach takes them, written out as the loop
    // runs for every pixel; one beyond the mask's rows and columns is the pixel
    // itself, which is open no more.
    const left = at - Number(x > 0);
    stack[top] = left;
    top += open[left] as number;
    open[left] = 0;
    const right = at + Number(x < width - 1);
    stack[top] = right;
    top += open[right] as number;
    open[right] = 0;
    const above = at - width * Number(at >= width);
    stack[top] = above;
    top += open[above] as number;
    open[above] = 0;
    const below = at + width * Number(at + width < cells.length);
    stack[top] = below;
    top += open[below] as number;
    open[below] = 0;
  }
  return open;
}

/**
 * The loops of a mask in mm from its corner, made straight within a quarter mm; of a
 * part of a larger mask, from the corner of that one, the part's corner given in pixels.
 */
export function loopsInMm(mask: Mask, left = 0, top = 0): Point[][] {
  return loopsOf(mask.cells, mask.width, mask.height).map((loop) => {
    const closed = [...loop, loop[0] as Point];
    return simplified(closed, MATERIAL_SCALE / 4)
      .slice(0, -1)
      .map(
        ([x, y]): Point => [
          (x + left) / MATERIAL_SCALE,
          (y + top) / MATERIAL_SCALE,
        ],
      );
  });
}

/**
 * What was found on the bed: the material as a mask at MATERIAL_SCALE, its pieces, and
 * what holds them down.
 */
export interface Found {
  readonly mask: Mask;
  readonly pieces: readonly Piece[];
  /**
   * What holds the material down on a photo of the bed, such as clamps, weights or
   * magnets: small things of another colour at the edge of a piece or on it, each with
   * its outline, which is no material; none on a scan.
   */
  readonly holders: readonly Piece[];
}

/** What a photo shows, which tells what on it is material. */
export interface MaterialOptions {
  /**
   * Whether it is a photo of the bed of the X1, whose frame is never material and whose
   * pieces clamps, weights or magnets may hold: true, unless it is a scan of the C1.
   */
  readonly bed?: boolean;
  /**
   * Whether a calm patch on a piece or at its edge lighter than it, as white ink is,
   * is print, as the cut around the print may be told: else it is a holder, as a white
   * magnet is, which the photo doesn't tell from it.
   */
  readonly light?: boolean;
}

/** The pixels at MATERIAL_SCALE whose middles lie in an area, or all without one. */
function areaCells(width: number, height: number, inside?: Area): Uint8Array {
  const cells = new Uint8Array(width * height).fill(1);
  if (!inside) {
    return cells;
  }
  for (let at = 0; at < cells.length; at += 1) {
    const x = ((at % width) + 0.5) / MATERIAL_SCALE;
    const y = (Math.floor(at / width) + 0.5) / MATERIAL_SCALE;
    cells[at] =
      x >= inside.x &&
      y >= inside.y &&
      x <= inside.x + inside.width &&
      y <= inside.y + inside.height
        ? 1
        : 0;
  }
  return cells;
}

/** A part of a mask, and where its corner lies in the whole one, in pixels. */
export interface Part extends Mask {
  readonly left: number;
  readonly top: number;
}

/** A box in pixels: left, top, right and bottom, the last two past them. */
type PixelBox = readonly [number, number, number, number];

/** The box of pixels of a mask of a width. */
function boxOfPixels(pixels: readonly number[], width: number): PixelBox {
  let left = width;
  let top = Number.MAX_SAFE_INTEGER;
  let right = 0;
  let bottom = 0;
  for (const at of pixels) {
    const x = at % width;
    const y = (at - x) / width;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + 1);
    bottom = Math.max(bottom, y + 1);
  }
  return [left, top, right, bottom];
}

/**
 * The part of a mask of a width and a height around some of its pixels, as far beyond
 * them as a margin of pixels on each side reaches within it, with only those pixels on.
 */
export function partAround(
  pixels: readonly number[],
  width: number,
  height: number,
  margin: number,
): Part {
  const [left, top, right, bottom] = boxOfPixels(pixels, width);
  const from = [Math.max(0, left - margin), Math.max(0, top - margin)] as const;
  const across = Math.min(width, right + margin) - from[0];
  const down = Math.min(height, bottom + margin) - from[1];
  const cells = new Uint8Array(across * down);
  for (const at of pixels) {
    cells[
      (Math.floor(at / width) - from[1]) * across + (at % width) - from[0]
    ] = 1;
  }
  return { cells, width: across, height: down, left: from[0], top: from[1] };
}

/** The place in the whole mask of a width of each pixel of a part, by its place in the part. */
function inWhole(part: Part, width: number, at: number): number {
  return (
    (Math.floor(at / part.width) + part.top) * width +
    (at % part.width) +
    part.left
  );
}

/**
 * Of the pixels that may be material, the share that spreads less than the honeycomb:
 * where most of the photo shows the honeycomb, the spread at this share is its own.
 */
const BUSY = 0.75;
/** A patch that spreads less than this share of the honeycomb's spread is calm, as coarse slate is. */
const CALM_SHARE = 0.25;
/** The most spread that counts as calm, however busy the honeycomb is. */
const CALM = 20;
/** A calm patch whose middle spreads this much or more is coarse, and counts whole. */
const COARSE = 7;

/**
 * The spread below which a patch is calm: that of an even sheet, or more where the
 * honeycomb of the photo is busier, a share of its spread up to CALM, so that a coarse
 * material such as slate counts as well.
 */
export function calmLimit(spread: Float32Array, allowed: Uint8Array): number {
  const counts = new Uint32Array(257);
  let total = 0;
  for (let at = 0; at < spread.length; at += 1) {
    if (allowed[at]) {
      const bin = Math.min(256, Math.floor(spread[at] as number));
      counts[bin] = (counts[bin] as number) + 1;
      total += 1;
    }
  }
  let [level, below] = [0, counts[0] as number];
  // The last bin holds the rest, so the share is reached by it at the latest.
  while (below < BUSY * total) {
    level += 1;
    below += counts[level] as number;
  }
  return Math.max(EVEN, Math.min(CALM, CALM_SHARE * level));
}

/** The middle of the values of some pixels, the larger of the two middle ones for an even count. */
function middleOf(values: Float32Array, pixels: readonly number[]): number {
  const taken = new Float32Array(pixels.length);
  for (let index = 0; index < taken.length; index += 1) {
    taken[index] = values[pixels[index] as number] as number;
  }
  taken.sort();
  return taken[Math.floor(taken.length / 2)] as number;
}

/**
 * The pieces of a mask, each what grows from one patch of seeds within it: a pixel goes
 * to the seed nearest to it along the mask, so that two pieces that touch at a neck
 * narrower than their seeds, as two round coasters do, stay two. A pixel that no seed
 * reaches belongs to none.
 */
export function grownFrom(mask: Mask, seeds: Uint8Array): number[][] {
  const { cells, width } = mask;
  const owner = new Int32Array(cells.length).fill(-1);
  const queue = new Int32Array(cells.length);
  let end = 0;
  const patches = piecesOf({ ...mask, cells: seeds });
  patches.forEach((patch, index) => {
    for (const at of patch) {
      owner[at] = index;
      queue[end] = at;
      end += 1;
    }
  });
  for (let head = 0; head < end; head += 1) {
    const at = queue[head] as number;
    const own = owner[at] as number;
    const x = at % width;
    // Left, right, above and below in turn: each of the mask without a seed goes to
    // this one's (-1 + 1 · (own + 1)) and onto the queue. One beyond the mask's rows
    // and columns is the pixel itself, which has a seed.
    const left = at - Number(x > 0);
    const right = at + Number(x < width - 1);
    const above = at - width * Number(at >= width);
    const below = at + width * Number(at + width < cells.length);
    let taken = Number(cells[left] !== 0) * Number((owner[left] as number) < 0);
    queue[end] = left;
    end += taken;
    owner[left] = (owner[left] as number) + taken * (own + 1);
    taken = Number(cells[right] !== 0) * Number((owner[right] as number) < 0);
    queue[end] = right;
    end += taken;
    owner[right] = (owner[right] as number) + taken * (own + 1);
    taken = Number(cells[above] !== 0) * Number((owner[above] as number) < 0);
    queue[end] = above;
    end += taken;
    owner[above] = (owner[above] as number) + taken * (own + 1);
    taken = Number(cells[below] !== 0) * Number((owner[below] as number) < 0);
    queue[end] = below;
    end += taken;
    owner[below] = (owner[below] as number) + taken * (own + 1);
  }
  const pieces = patches.map((): number[] => []);
  for (let at = 0; at < owner.length; at += 1) {
    const own = owner[at] as number;
    if (own >= 0) {
      (pieces[own] as number[]).push(at);
    }
  }
  return pieces;
}

/**
 * The calm pixels of a photo, below a limit of spread, and the pieces that they make:
 * the calm patches without what is thinner than the margin, grown back as far where
 * the grey is calm enough to be their edge, each piece what grew from one patch.
 */
function calmPieces(
  spread: Float32Array,
  allowed: Uint8Array,
  width: number,
  height: number,
  limit: number,
  edge: number,
): { readonly calm: Uint8Array; readonly pieces: number[][] } {
  const calm = new Uint8Array(spread.length);
  for (let at = 0; at < calm.length; at += 1) {
    calm[at] = (spread[at] as number) < limit && allowed[at] ? 1 : 0;
  }
  const core = shrunk(
    { cells: calm, width, height },
    MATERIAL_MARGIN * MATERIAL_SCALE,
  );
  const back = grownMask(core, MATERIAL_MARGIN * MATERIAL_SCALE);
  const cells = back.cells;
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] =
      cells[at] && allowed[at] && (spread[at] as number) < edge ? 1 : 0;
  }
  return { calm, pieces: grownFrom({ cells, width, height }, core.cells) };
}

/**
 * The pieces of the even patches and of the coarse ones together: each coarse one
 * whole, as the even measure finds only bits of it, and each even one that lies mostly
 * outside them, without what of it they took.
 */
function joined(
  coarse: readonly number[][],
  even: readonly number[][],
  size: number,
): number[][] {
  const taken = new Uint8Array(size);
  for (const piece of coarse) {
    for (const at of piece) {
      taken[at] = 1;
    }
  }
  return [
    ...coarse,
    ...even.flatMap((piece) => {
      const left = piece.filter((at) => !taken[at]);
      return left.length * 2 > piece.length ? [left] : [];
    }),
  ];
}

/**
 * How far each pixel of a mask lies inside it, in pixels, to the nearest pixel outside
 * it or to its border: where a photo ends, what it shows ends too.
 */
export function edgeDistance(mask: Mask): Float32Array {
  const { cells, width, height } = mask;
  const wide = width + 2;
  const padded = new Uint8Array(wide * (height + 2));
  for (let y = 0; y < height; y += 1) {
    padded.set(cells.subarray(y * width, (y + 1) * width), (y + 1) * wide + 1);
  }
  const distance = insideDistance({
    cells: padded,
    width: wide,
    height: height + 2,
  });
  const inside = new Float32Array(cells.length);
  for (let y = 0; y < height; y += 1) {
    inside.set(
      distance.subarray((y + 1) * wide + 1, (y + 1) * wide + 1 + width),
      y * width,
    );
  }
  return inside;
}

/** A band of the frame of the bed is at most this wide in mm… */
const FRAME_WIDTH = 30;
/** …at least this many times as long as it is wide… */
const FRAME_LENGTH = 3;
/** …and this share of it lies this near the border of what the photo shows, in mm. */
const FRAME_SHARE = 0.6;
const FRAME_NEAR = 25;
/** A strip this thin in mm and this many times as long is an edge of the honeycomb, wherever it lies. */
const STRIP_WIDTH = 12;
const STRIP_LENGTH = 10;
/** A bit of the frame is smaller than this in mm², and lies nearly all this near the border in mm. */
const FRAME_BIT = 1500;
const FRAME_BIT_SHARE = 0.8;
const FRAME_BIT_NEAR = 12;

/**
 * Whether a piece found is the frame of the bed or an edge of its honeycomb rather than
 * material: a band no wider than FRAME_WIDTH and a few times as long, that lies mostly
 * along the border of what the photo shows, where the frame is; a thin long strip
 * anywhere; or a small bit that lies nearly all along that border. `border` is how far
 * each pixel lies from that border, in pixels.
 */
export function isFrame(
  pixels: readonly number[],
  width: number,
  border: Float32Array,
): boolean {
  const part = partAround(pixels, width, Number.MAX_SAFE_INTEGER, 0);
  const inside = edgeDistance(part);
  let deepest = 0;
  for (const value of inside) {
    deepest = Math.max(deepest, value);
  }
  const thickness = (2 * deepest) / MATERIAL_SCALE;
  const area = pixels.length / (MATERIAL_SCALE * MATERIAL_SCALE);
  const length = area / thickness;
  const near = (mm: number) =>
    pixels.filter((at) => (border[at] as number) <= mm * MATERIAL_SCALE)
      .length / pixels.length;
  return (
    (thickness <= FRAME_WIDTH &&
      length >= FRAME_LENGTH * thickness &&
      near(FRAME_NEAR) >= FRAME_SHARE) ||
    (thickness <= STRIP_WIDTH && length >= STRIP_LENGTH * thickness) ||
    (area <= FRAME_BIT && near(FRAME_BIT_NEAR) >= FRAME_BIT_SHARE)
  );
}

/**
 * Darker than this, a calm piece may be the honeycomb in shadow: far from the fill
 * light, the photo loses most of the light of its walls, and the window of the measure,
 * which spans a cell, finds it as even as black acrylic.
 */
const SHADED = 40;
/** The squares in mm that the walls of the honeycomb are looked for in, about one cell each. */
const SHADE_TILE = 10;
/** A square counts where this share of a whole one is of the piece, as at its edge. */
const SHADE_TILE_FULL = 0.5;
/** How far in from its edge in mm a piece is looked at, clear of the honeycomb beside it. */
const SHADE_INSET = 2;
/**
 * A pixel this much lighter than the middle of its square, or this share of it if that
 * is more, lies on a wall; as much darker, it lies in a dark mark.
 */
const WALL_STEP = 7;
const WALL_SHARE = 0.25;
/** A square shows walls where this share of its pixels lie on them at least… */
const WALLED = 0.03;
/** …this many times as many as lie in dark marks, as walls are light lines on the dark… */
const WALL_OVER_DARK = 1.5;
/**
 * …and its grey spreads this many times as much as the noise of the camera from pixel
 * to pixel, as the walls fade into the cells smoothly, while the grain of slate or
 * leather is that noise.
 */
const SMOOTH = 2.5;
/** The noise of a pixel from the middle of the steps between neighbours, as for a normal spread. */
const STEP_NOISE = 1 / (0.6745 * Math.SQRT2);
/** The piece is honeycomb where this share of its squares show walls, as they run all through it. */
const SHADE_SHARE = 0.6;

/** A square of a piece: its pixels in the whole mask and the steps of grey between neighbours in it. */
interface ShadeSquare {
  readonly pixels: number[];
  readonly steps: number[];
}

/**
 * Whether a dark piece found is the honeycomb in shadow rather than material: in most
 * of its squares of the size of a cell, faint light lines run smoothly into darker
 * cells, the walls that MATERIAL_SCALE and the window of the measure average away.
 * Black acrylic is even, and white text on it or a gleam lies in a few squares only;
 * the grain of slate or leather is noise from pixel to pixel; and the grain of wood is
 * as dark as it is light. A dark sheet engraved all over in thin light lines looks as
 * the honeycomb in shadow does, and goes with it. `grey` is the photo at MATERIAL_SCALE
 * in a mask of a width and a height.
 */
export function inShade(
  patch: { readonly pixels: readonly number[]; readonly median: number },
  grey: Float32Array,
  width: number,
  height: number,
): boolean {
  if (patch.median > SHADED) {
    return false;
  }
  // Inside the piece, clear of its edge, as its window took the honeycomb beside it.
  // The part has a margin round the piece, so that no pixel of it lies at the last
  // column or row, and its neighbours to the right and below lie in the part.
  const part = partAround(patch.pixels, width, height, 1);
  const { cells } = shrunk(part, SHADE_INSET * MATERIAL_SCALE);
  const tile = SHADE_TILE * MATERIAL_SCALE;
  const across = Math.ceil(part.width / tile);
  const squares: ShadeSquare[] = Array.from(
    { length: across * Math.ceil(part.height / tile) },
    () => ({ pixels: [], steps: [] }),
  );
  const greyAt = (at: number) => grey[inWhole(part, width, at)] as number;
  cells.forEach((on, at) => {
    if (!on) {
      return;
    }
    const [x, y] = [at % part.width, Math.floor(at / part.width)];
    const square = squares[
      Math.floor(y / tile) * across + Math.floor(x / tile)
    ] as ShadeSquare;
    square.pixels.push(inWhole(part, width, at));
    for (const next of [at + 1, at + part.width]) {
      if (cells[next]) {
        square.steps.push(Math.abs(greyAt(next) - greyAt(at)));
      }
    }
  });
  const full = squares.filter(
    ({ pixels }) => pixels.length >= SHADE_TILE_FULL * tile * tile,
  );
  const walled = full.filter((square) => showsWalls(square, grey));
  return walled.length > 0 && walled.length >= SHADE_SHARE * full.length;
}

/** Whether a square of a piece shows the walls of the honeycomb in shadow, as `inShade` tells them. */
function showsWalls(
  { pixels, steps }: ShadeSquare,
  grey: Float32Array,
): boolean {
  const middle = middleOf(grey, pixels);
  const values = pixels.map((at) => grey[at] as number);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const spread = Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length,
  );
  const sorted = steps.sort((one, two) => one - two);
  const noise = STEP_NOISE * (sorted[Math.floor(sorted.length / 2)] as number);
  const step = Math.max(WALL_STEP, WALL_SHARE * middle);
  const light = values.filter((value) => value > middle + step).length;
  const dark = values.filter((value) => value < middle - step).length;
  return (
    spread >= SMOOTH * noise &&
    light >= WALLED * values.length &&
    light >= WALL_OVER_DARK * dark
  );
}

/**
 * How near the patches of a list come to each other, in pixels along the sides, up to
 * a reach from each: the gap between each two that come nearer, as the number of
 * pixels between them, keyed "a b" by their places in the list, the smaller first.
 */
export function gapsOf(
  patches: readonly (readonly number[])[],
  width: number,
  height: number,
  reach: number,
): Map<string, number> {
  const owner = new Int32Array(width * height).fill(-1);
  const away = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  let end = 0;
  const gaps = new Map<string, number>();
  const meet = (one: number, two: number, gap: number) => {
    const key = one < two ? `${one} ${two}` : `${two} ${one}`;
    gaps.set(key, Math.min(gap, gaps.get(key) ?? gap));
  };
  patches.forEach((patch, index) => {
    for (const at of patch) {
      const other = owner[at] as number;
      if (other >= 0) {
        meet(other, index, 0);
      } else {
        owner[at] = index;
        queue[end] = at;
        end += 1;
      }
    }
  });
  const step = (next: number, own: number, steps: number) => {
    const other = owner[next] as number;
    if (other < 0 && steps < reach) {
      owner[next] = own;
      away[next] = steps + 1;
      queue[end] = next;
      end += 1;
    } else if (other >= 0 && other !== own) {
      meet(own, other, steps + (away[next] as number));
    }
  };
  for (let head = 0; head < end; head += 1) {
    const at = queue[head] as number;
    const [own, steps, x] = [
      owner[at] as number,
      away[at] as number,
      at % width,
    ];
    if (x > 0) {
      step(at - 1, own, steps);
    }
    if (x < width - 1) {
      step(at + 1, own, steps);
    }
    if (at >= width) {
      step(at - width, own, steps);
    }
    if (at + width < owner.length) {
      step(at + width, own, steps);
    }
  }
  return gaps;
}

/** The mean colour of pixels at MATERIAL_SCALE on a photo of a scale, from some of them. */
function colourOf(
  photo: Rgba,
  scale: number,
  pixels: readonly number[],
  width: number,
): [number, number, number] {
  const step = scale / MATERIAL_SCALE;
  const every = Math.max(1, Math.ceil(pixels.length / 4000));
  const sums = [0, 0, 0];
  let count = 0;
  for (let index = 0; index < pixels.length; index += every) {
    const at = pixels[index] as number;
    const x = Math.min(
      photo.width - 1,
      Math.floor(((at % width) + 0.5) * step),
    );
    const y = Math.min(
      photo.height - 1,
      Math.floor((Math.floor(at / width) + 0.5) * step),
    );
    const from = (y * photo.width + x) * 4;
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] =
        (sums[channel] as number) + (photo.data[from + channel] as number);
    }
    count += 1;
  }
  return sums.map((sum) => sum / count) as [number, number, number];
}

/** The smallest holder in mm², below which a patch is a speck. */
const MIN_HOLDER = 12;
/** The largest holder in mm²… */
const MAX_HOLDER = 2500;
/** …and the largest share of the area of the piece that it holds. */
const HOLDER_SHARE = 1 / 3;
/**
 * How far from the piece that it holds a holder may lie, in mm: the edge that the
 * window of the measure takes from both counted, it touches the piece or lies on it.
 */
const HOLDER_NEAR = 8;
/** How far apart in RGB the colours of a holder and of its piece lie at least. */
const HOLDER_COLOUR = 40;
/**
 * How far round a holder its rim reaches, in mm, beyond its outline: where the holder
 * reaches over the edge of the material, as a clamp does, the rim shows the bed…
 */
const HOLDER_RIM = 2;
/** …along this share of it at least. */
const RIM_SHARE = 0.2;
/**
 * A holder over the edge is at most this many times as long as it is wide, as clamps
 * and weights are: a longer one is a band of the frame.
 */
const HOLDER_LENGTH = 3;
/**
 * A piece darker than this may be the honeycomb in shade or the shadow of a holder,
 * whose walls the photo loses: it outlines no material that a holder sticks out of.
 */
const SHADE = 40;
/**
 * What lies wholly on the material holds it down only as a magnet or a weight does,
 * lighter than the material round it and as round or as square as one: no longer than
 * this in mm…
 */
const MAGNET_SIZE = 40;
/** …at most this many times as long as it is wide… */
const MAGNET_LENGTH = 1.5;
/** …and filling this share of the least rectangle round it at least, as a disc (π/4) does. */
const MAGNET_FILL = 0.7;

/** A patch found on the photo: its pixels, their grey and colour, and what of its holes lies where. */
interface Patch {
  readonly pixels: readonly number[];
  readonly median: number;
  readonly colour: readonly [number, number, number];
  /** Whether it reaches out to its edges already, as a piece found does. */
  readonly whole?: boolean;
}

/** The holes of each patch asked for and the part that they lie in, as a sheet is asked for each print on it. */
const holesOfPatches = new WeakMap<
  Patch,
  { readonly part: Part; readonly holes: Uint8Array }
>();

/** Whether a pixel of a mask of a width and a height lies in a hole of a patch of it. */
function inHole(
  patch: Patch,
  at: number,
  width: number,
  height: number,
): boolean {
  let known = holesOfPatches.get(patch);
  if (!known) {
    const part = partAround(patch.pixels, width, height, 1);
    known = { part, holes: holesOf(part) };
    holesOfPatches.set(patch, known);
  }
  const { part, holes } = known;
  const [x, y] = [(at % width) - part.left, Math.floor(at / width) - part.top];
  return (
    x >= 0 &&
    y >= 0 &&
    x < part.width &&
    y < part.height &&
    holes[y * part.width + x] === 1
  );
}

/**
 * The corners of the pixels at the ends of each row of some pixels of a mask of a
 * width, which are all that their hull and the least rectangle round them need.
 */
function rowEnds(pixels: readonly number[], width: number): Point[] {
  const ends = new Map<number, [number, number]>();
  for (const at of pixels) {
    const [x, y] = [at % width, Math.floor(at / width)];
    const row = ends.get(y);
    ends.set(y, row ? [Math.min(row[0], x), Math.max(row[1], x)] : [x, x]);
  }
  const corners: Point[] = [];
  for (const [y, [left, right]] of ends) {
    corners.push([left, y], [right + 1, y], [left, y + 1], [right + 1, y + 1]);
  }
  return corners;
}

/** The least rectangle round pixels of a mask of a width, turned as they lie, in pixels. */
function leastBoxOf(pixels: readonly number[], width: number): TurnedBox {
  return leastBox(rowEnds(pixels, width));
}

/**
 * Whether a point lies within a hull of 3 points or more, as hullOf turns it, or no
 * further outside it than a slack.
 */
export function inHull(
  hull: readonly Point[],
  [x, y]: Point,
  slack = 0,
): boolean {
  return hull.every(([x0, y0], at) => {
    const [x1, y1] = hull[(at + 1) % hull.length] as Point;
    const [dx, dy] = [x1 - x0, y1 - y0];
    return dx * (y - y0) - dy * (x - x0) >= -slack * Math.hypot(dx, dy);
  });
}

/** Whether a point lies within a turned box, or no further outside it than a slack. */
export function inBox(box: TurnedBox, [x, y]: Point, slack = 0): boolean {
  const turn = (box.angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [dx, dy] = [x - box.centre[0], y - box.centre[1]];
  return (
    Math.abs(dx * cos + dy * sin) <= box.width / 2 + slack &&
    Math.abs(-dx * sin + dy * cos) <= box.height / 2 + slack
  );
}

/** How far beyond the box of a piece a mark at its edge may reach, in mm, as its pixels round it. */
const BOX_SLACK = 1;
/** The share of a patch at least that lies within the box of a piece, for it to be a mark at its edge. */
const BOX_SHARE = 0.9;

/** The least rectangle round each piece asked for, as a sheet is asked for each print at its edge. */
const boxesOfPieces = new WeakMap<Patch, TurnedBox>();

/**
 * Whether a patch beside a piece lies within the least rectangle round the piece, as
 * print at the edge of a board does, which takes a bite out of its outline; a clamp
 * over its edge sticks out of it.
 */
function inBoxOf(piece: Patch, patch: Patch, width: number): boolean {
  const box = boxesOfPieces.get(piece) ?? leastBoxOf(piece.pixels, width);
  boxesOfPieces.set(piece, box);
  const inside = patch.pixels.filter((at) =>
    inBox(box, middleOfPixel(at, width), BOX_SLACK * MATERIAL_SCALE),
  ).length;
  return inside >= BOX_SHARE * patch.pixels.length;
}

/** The middle of a pixel of a mask of a width, in pixels. */
const middleOfPixel = (at: number, width: number): Point => [
  (at % width) + 0.5,
  Math.floor(at / width) + 0.5,
];

/** A mark found among the patches: print on a piece or at its edge, and the piece. */
interface Mark {
  readonly patch: Patch;
  readonly piece: Patch;
  /** Whether it lies at the edge of the piece rather than in a hole of it. */
  readonly edge: boolean;
}

/**
 * What the material covers on a photo, made of its pieces and its calm patches, out to
 * the edges that the window of the measure took from the calm patches, and with all
 * that they surround: 1 where it does.
 */
function coveredBy(
  all: readonly Patch[],
  width: number,
  height: number,
): Uint8Array {
  const calm = new Uint8Array(width * height);
  for (const { pixels, whole } of all) {
    for (const at of whole ? [] : pixels) {
      calm[at] = 1;
    }
  }
  const { cells } = squareGrown({ cells: calm, width, height }, REACH);
  for (const { pixels, whole } of all) {
    for (const at of whole ? pixels : []) {
      cells[at] = 1;
    }
  }
  const holes = holesOf({ cells, width, height });
  for (let at = 0; at < cells.length; at += 1) {
    cells[at] = (cells[at] as number) | (holes[at] as number);
  }
  return cells;
}

/**
 * The test whether a patch of a photo that looks as a holder does, by its place among
 * all its pieces and patches, holds the material down. Reaching over the edge of the
 * material, where the rim round it shows the bed and it sticks out of the hull of the
 * pieces near it, as print at the edge of a board doesn't, it is a clamp or a weight,
 * unless it is a band of the frame by its shape; of those pieces, the ones darker than
 * it and than SHADE may be its shadow or the honeycomb in shade, which outline no
 * material. On the material, at its edge too, it is a magnet or a weight only where it
 * is lighter than each piece near it and as round or as square as one.
 * Else it is the material's own: print, or a part printed or cut in it. `near` tells
 * which of all lie near each other.
 */
function holdTest(
  pieces: readonly Patch[],
  all: readonly Patch[],
  width: number,
  height: number,
  near: (one: number, two: number) => boolean,
): (patch: Patch, index: number) => boolean {
  let covered: Uint8Array | null = null;
  const hulls = new Map<Patch, Point[]>();
  /** Whether the bed shows along RIM_SHARE of the rim round pixels at least. */
  const overEdge = (pixels: readonly number[]): boolean => {
    if (covered === null) {
      covered = coveredBy(all, width, height);
    }
    const material = covered;
    const reach = HOLDER_RIM * MATERIAL_SCALE;
    const part = partAround(pixels, width, height, reach + 1);
    const { cells } = squareGrown(part, reach);
    let [rim, bed] = [0, 0];
    cells.forEach((on, at) => {
      if (on && !part.cells[at]) {
        rim += 1;
        bed += 1 - (material[inWhole(part, width, at)] as number);
      }
    });
    return bed >= RIM_SHARE * rim;
  };
  /** The hull of a piece, in pixels, once for each. */
  const hullOfPiece = (piece: Patch): Point[] => {
    const known = hulls.get(piece);
    if (known) {
      return known;
    }
    const hull = hullOf(rowEnds(piece.pixels, width));
    hulls.set(piece, hull);
    return hull;
  };
  /**
   * Whether more than a slack of pixels sticks out of pieces: out of their hull, and out
   * of the least rectangle round them, whose straight sides go on where print takes a
   * corner of a board. Out of no pieces at all, they stick out.
   */
  const sticksOut = (pixels: readonly number[], of: readonly Patch[]) => {
    if (of.length === 0) {
      return true;
    }
    const hull = hullOf(of.flatMap(hullOfPiece));
    const box = leastBox(hull);
    const slack = BOX_SLACK * MATERIAL_SCALE;
    const outside = pixels.filter((at) => {
      const point = middleOfPixel(at, width);
      return !inHull(hull, point, slack) && !inBox(box, point, slack);
    }).length;
    return outside > (1 - BOX_SHARE) * pixels.length;
  };
  return (patch, index) => {
    const solid = patch.whole
      ? patch.pixels
      : solidPixels(patch, width, height);
    const box = leastBoxOf(solid, width);
    const long = Math.max(box.width, box.height);
    const short = Math.min(box.width, box.height);
    // The pieces near it, those at least as light as it or out of the shade: the
    // material that it would hold, and the print on it.
    const around = pieces.filter(
      (piece, at) =>
        at !== index &&
        near(at, index) &&
        piece.median >= Math.min(patch.median, SHADE),
    );
    if (overEdge(solid) && sticksOut(solid, around)) {
      return long <= HOLDER_LENGTH * short;
    }
    return (
      around.every((piece) => piece.median < patch.median) &&
      long <= MAGNET_SIZE * MATERIAL_SCALE &&
      long <= MAGNET_LENGTH * short &&
      solid.length >= MAGNET_FILL * long * short
    );
  };
}

/**
 * The holders among the pieces found and the calm patches beside them: small things of
 * another colour that touch a piece or lie on it, such as white clamps, weights or
 * magnets, a third of its area at most. Inside a piece, only what is lighter than it
 * lies on it: a darker mark there is one of the material, such as a burn or a knot. At
 * its edge, what sticks out of its box holds it, as a clamp over the edge does, and so
 * does what is lighter than it; a darker patch within its box is print at its edge. With
 * `light`, what is lighter than a piece is print too, inside it or at its edge, as white
 * ink is, which the photo doesn't tell from a magnet. The pieces without the holders
 * and the marks, the holders, and the marks.
 */
function holdersAmong(
  pieces: readonly Patch[],
  patches: readonly Patch[],
  width: number,
  height: number,
  light = false,
): {
  readonly pieces: Patch[];
  readonly holders: Patch[];
  readonly marks: Mark[];
} {
  const all = [...pieces, ...patches];
  const gaps = gapsOf(
    all.map(({ pixels }) => pixels),
    width,
    height,
    HOLDER_NEAR * MATERIAL_SCALE,
  );
  const near = (one: number, two: number) =>
    (gaps.get(`${Math.min(one, two)} ${Math.max(one, two)}`) ??
      Number.POSITIVE_INFINITY) <=
    HOLDER_NEAR * MATERIAL_SCALE;
  const holders: Patch[] = [];
  const marks: Mark[] = [];
  const holds = holdTest(pieces, all, width, height, near);
  /** A holder where it holds the material down, else a mark of the piece beside it. */
  const hold = (patch: Patch, index: number, piece: Patch, edge: boolean) => {
    if (holds(patch, index)) {
      holders.push(patch);
    } else {
      marks.push({ patch, piece, edge });
    }
  };
  all.forEach((patch, index) => {
    if (patch.pixels.length > MAX_HOLDER * MATERIAL_SCALE * MATERIAL_SCALE) {
      return;
    }
    // Lighter than a piece, it looks as a holder does.
    const holderLike = (piece: Patch) => patch.median > piece.median && !light;
    for (const [at, piece] of pieces.entries()) {
      if (
        at === index ||
        patch.pixels.length > HOLDER_SHARE * piece.pixels.length ||
        !near(at, index) ||
        Math.hypot(
          patch.colour[0] - piece.colour[0],
          patch.colour[1] - piece.colour[1],
          patch.colour[2] - piece.colour[2],
        ) < HOLDER_COLOUR
      ) {
        continue;
      }
      if (inHole(piece, patch.pixels[0] as number, width, height)) {
        // A darker mark inside is the material's, as before.
        if (patch.median > piece.median) {
          if (holderLike(piece)) {
            hold(patch, index, piece, false);
          } else {
            marks.push({ patch, piece, edge: false });
          }
          return;
        }
        continue;
      }
      if (!holderLike(piece) && inBoxOf(piece, patch, width)) {
        marks.push({ patch, piece, edge: true });
      } else {
        hold(patch, index, piece, true);
      }
      return;
    }
  });
  const taken = new Set([...holders, ...marks.map(({ patch }) => patch)]);
  return {
    pieces: pieces.filter((piece) => !taken.has(piece)),
    holders,
    marks,
  };
}

/** What lies this near the border of the photo in mm, without its edge that the window of the measure took, lies at the rim of the bed… */
const RIM_NEAR = 5;
/** …and in a row with the next there, where no more than this many mm lie between them. */
const ROW_GAP = 20;
/** A row at the rim is the frame of the bed from this many on: nobody lays as many clamps side by side there. */
const ROW_COUNT = 4;

/**
 * The holders without the frame of the bed: a rail in the light that the walls and the
 * notches of the bed cut up shows as a row of small light patches along one side of what
 * the photo shows, each as large as a clamp. A row of ROW_COUNT or more along a side, as
 * long as a band of the frame is, goes; a clamp or three at the edge stay. A row of 24 of
 * them stood as 24 holders below a board, which kept a job from xTool Studio.
 */
function withoutRimRows(
  holders: readonly Patch[],
  allowed: Uint8Array,
  width: number,
): readonly Patch[] {
  if (holders.length < ROW_COUNT) {
    return holders;
  }
  const shown: number[] = [];
  allowed.forEach((on, at) => {
    if (on) {
      shown.push(at);
    }
  });
  const [left, top, right, bottom] = boxOfPixels(shown, width);
  const boxes = holders.map((holder) => boxOfPixels(holder.pixels, width));
  const frame = new Set<Patch>();
  // Each side: how far a box lies from it, how deep it reaches in, and its ends along it.
  for (const side of [
    ([x0, y0, x1, y1]) => [y0 - top, y1 - top, x0, x1],
    ([x0, y0, x1, y1]) => [bottom - y1, bottom - y0, x0, x1],
    ([x0, y0, x1, y1]) => [x0 - left, x1 - left, y0, y1],
    ([x0, y0, x1, y1]) => [right - x1, right - x0, y0, y1],
  ] satisfies ((box: PixelBox) => PixelBox)[]) {
    const rows: { holders: Patch[]; deep: number; from: number; to: number }[] =
      [];
    const along = holders
      .map((holder, at) => {
        const [away, deep, from, to] = side(boxes[at] as PixelBox);
        return { holder, away, deep, from, to };
      })
      .filter(({ away }) => away <= RIM_NEAR * MATERIAL_SCALE)
      .sort((one, two) => one.from - two.from);
    for (const { holder, deep, from, to } of along) {
      const row = rows.at(-1);
      if (row && from - row.to <= ROW_GAP * MATERIAL_SCALE) {
        row.holders.push(holder);
        row.deep = Math.max(row.deep, deep);
        row.to = Math.max(row.to, to);
      } else {
        rows.push({ holders: [holder], deep, from, to });
      }
    }
    for (const row of rows) {
      if (
        row.holders.length >= ROW_COUNT &&
        row.to - row.from >= FRAME_LENGTH * row.deep
      ) {
        for (const holder of row.holders) {
          frame.add(holder);
        }
      }
    }
  }
  return holders.filter((each) => !frame.has(each));
}

/**
 * The pixels of a calm patch out to its edges, which the window of the measure took
 * from it, and with what it surrounds, as a holder's outline is all that it covers.
 */
function solidPixels(patch: Patch, width: number, height: number): number[] {
  const part = partAround(patch.pixels, width, height, REACH + 1);
  const grown = squareGrown(part, REACH);
  const holes = holesOf(grown);
  const pixels: number[] = [];
  grown.cells.forEach((on, at) => {
    if (on || holes[at]) {
      pixels.push(inWhole(part, width, at));
    }
  });
  return pixels;
}

/**
 * A patch of a mask as a piece: its loops and box in mm from the photo's corner, its
 * area and grey; with `solid`, out to its edges, which the window of the measure took
 * from a calm patch, and without holes, as a holder is, whose outline is all that it
 * covers.
 */
function pieceOf(
  patch: Patch,
  width: number,
  height: number,
  solid = false,
): Piece {
  let part = partAround(patch.pixels, width, height, solid ? REACH + 1 : 1);
  if (solid) {
    const grown = patch.whole ? part : squareGrown(part, REACH);
    const holes = holesOf(grown);
    for (let at = 0; at < holes.length; at += 1) {
      grown.cells[at] = (grown.cells[at] as number) | (holes[at] as number);
    }
    part = { ...part, cells: grown.cells };
  }
  const pixels: number[] = [];
  part.cells.forEach((on, at) => {
    if (on) {
      pixels.push(inWhole(part, width, at));
    }
  });
  const [left, top, right, bottom] = boxOfPixels(pixels, width);
  return {
    loops: loopsInMm(part, part.left, part.top),
    area: pixels.length / (MATERIAL_SCALE * MATERIAL_SCALE),
    box: {
      x: left / MATERIAL_SCALE,
      y: top / MATERIAL_SCALE,
      width: (right - left) / MATERIAL_SCALE,
      height: (bottom - top) / MATERIAL_SCALE,
    },
    grey: Math.round(patch.median),
  };
}

/**
 * The grey of the honeycomb around the material: the middle grey of what may be
 * material but is busy, as the honeycomb is, or none where nothing is.
 */
function groundOf(
  grey: Float32Array,
  spread: Float32Array,
  allowed: Uint8Array,
): number | null {
  const counts = new Uint32Array(256);
  let total = 0;
  for (let at = 0; at < grey.length; at += 1) {
    if (allowed[at] && (spread[at] as number) >= EDGE) {
      const value = Math.round(grey[at] as number);
      counts[value] = (counts[value] as number) + 1;
      total += 1;
    }
  }
  if (total === 0) {
    return null;
  }
  let value = 0;
  let seen = counts[0] as number;
  while (seen * 2 <= total) {
    value += 1;
    seen += counts[value] as number;
  }
  return value;
}

/** The middle grey of a pixel and the eight around it, as far as the photo goes. */
function middleAround(
  grey: Float32Array,
  at: number,
  width: number,
  height: number,
): number {
  const [x, y] = [at % width, Math.floor(at / width)];
  const values: number[] = [];
  for (
    let row = Math.max(0, y - 1);
    row <= Math.min(height - 1, y + 1);
    row += 1
  ) {
    for (
      let column = Math.max(0, x - 1);
      column <= Math.min(width - 1, x + 1);
      column += 1
    ) {
      values.push(grey[row * width + column] as number);
    }
  }
  values.sort((one, two) => one - two);
  return values[values.length >> 1] as number;
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * A dark piece out to its edge, which the window of the measure took from it: what
 * goes on from it, pixel by pixel, whose grey, the middle of it and the eight around
 * it so that the grain of slate stops it nowhere, lies nearer its own than half the
 * way to the grey of the honeycomb, as the dark cells of the honeycomb don't. A gap
 * that the grain left in the edge is the piece's; its own holes stay.
 */
function darkGrown(
  part: Part,
  near: Mask,
  median: number,
  ground: number,
  grey: Float32Array,
  allowed: Uint8Array,
  width: number,
  height: number,
): number[] {
  const alike = Math.min(0.2 * median + 12, Math.abs(median - ground) / 2);
  const taken = part.cells.slice();
  const queue = new Int32Array(taken.length);
  let end = 0;
  taken.forEach((on, at) => {
    if (on) {
      queue[end] = at;
      end += 1;
    }
  });
  for (let next = 0; next < end; next += 1) {
    const at = queue[next] as number;
    const [x, y] = [at % part.width, Math.floor(at / part.width)];
    for (const [across, down] of STEPS) {
      const [column, row] = [x + across, y + down];
      if (column < 0 || row < 0 || column >= part.width || row >= part.height) {
        continue;
      }
      const there = row * part.width + column;
      const whole = inWhole(part, width, there);
      if (
        !taken[there] &&
        near.cells[there] &&
        allowed[whole] &&
        Math.abs(middleAround(grey, whole, width, height) - median) < alike
      ) {
        taken[there] = 1;
        queue[end] = there;
        end += 1;
      }
    }
  }
  const gaps = holesOf({
    cells: taken,
    width: part.width,
    height: part.height,
  });
  const own = holesOf(part);
  const pixels: number[] = [];
  taken.forEach((on, at) => {
    if (on || (gaps[at] && !own[at])) {
      pixels.push(inWhole(part, width, at));
    }
  });
  return pixels;
}

/** The longer side in mm from which the light of a photo falls off across a piece enough to matter. */
const LIGHT_SPAN = 100;
/** How many pixels of a piece tell how the light falls off across it. */
const LIGHT_SAMPLES = 4000;
/** How often the light is fitted, each time to what lies near it, reaching farther out. */
const LIGHT_ROUNDS = 8;
/** The least and the most light of a place on a piece, as shares of the light of its middle grey. */
const LIGHT_RANGE = [0.15, 2.5] as const;

/** The light on a piece: the grey that its own material has at a pixel of the whole mask. */
export type Light = (at: number) => number;

/**
 * How light a piece of a middle grey is at each place, as the fill light of the X1 falls
 * off across its bed: a smooth surface of the second degree through the logarithm of its
 * greys. What lies off it by more than a burn does, such as a burn, a hole or black print,
 * doesn't bend it: it is fitted first near the middle grey, then to all that it comes near.
 * On a piece of less than LIGHT_SPAN mm, or where nothing fits, the middle grey alone.
 */
export function lightOver(
  pixels: readonly number[],
  median: number,
  grey: Float32Array,
  width: number,
): Light {
  const [left, top, right, bottom] = boxOfPixels(pixels, width);
  const span = Math.max(right - left, bottom - top);
  if (span < LIGHT_SPAN * MATERIAL_SCALE) {
    return () => median;
  }
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  const termsAt = (at: number): number[] => {
    const x = (2 * ((at % width) - cx)) / span;
    const y = (2 * (Math.floor(at / width) - cy)) / span;
    return [1, x, y, x * x, x * y, y * y];
  };
  const every = Math.max(1, Math.floor(pixels.length / LIGHT_SAMPLES));
  const samples = Array.from(
    { length: Math.floor(pixels.length / every) },
    (_, index) => {
      const at = pixels[index * every] as number;
      return {
        terms: termsAt(at),
        value: Math.log(Math.max(1, grey[at] as number) / median),
      };
    },
  );
  const near = Math.abs(Math.log(BURN));
  let fit = [0, 0, 0, 0, 0, 0];
  const lightAt = (terms: readonly number[]) =>
    terms.reduce((sum, term, i) => sum + term * (fit[i] as number), 0);
  for (let round = 0; round < LIGHT_ROUNDS; round += 1) {
    fit = leastSquares(
      samples.filter(
        ({ terms, value }) => Math.abs(value - lightAt(terms)) < near,
      ),
      fit.length,
    );
  }
  const [least, most] = LIGHT_RANGE;
  return (at) =>
    median * Math.min(most, Math.max(least, Math.exp(lightAt(termsAt(at)))));
}

/**
 * The factors of the terms whose sum lies nearest some values, by the normal equations and
 * Gauss's elimination; each held lightly at 0, so that they have an answer for any values.
 */
function leastSquares(
  samples: readonly {
    readonly terms: readonly number[];
    readonly value: number;
  }[],
  size: number,
): number[] {
  // Each row the products of its term with each term, then with the value.
  const rows = Array.from({ length: size }, (_, i) =>
    Array.from({ length: size + 1 }, (_, j): number => (i === j ? 1e-6 : 0)),
  );
  for (const { terms, value } of samples) {
    rows.forEach((row, i) => {
      const term = terms[i] as number;
      for (let j = 0; j < size; j += 1) {
        row[j] = (row[j] as number) + term * (terms[j] as number);
      }
      row[size] = (row[size] as number) + term * value;
    });
  }
  // The equations are symmetric and positive, so no row need change its place.
  for (const [i, row] of rows.entries()) {
    const head = row[i] as number;
    for (const other of rows) {
      const factor = other === row ? 0 : (other[i] as number) / head;
      for (let j = i; j <= size; j += 1) {
        other[j] = (other[j] as number) - factor * (row[j] as number);
      }
    }
  }
  return rows.map((row, i) => (row[size] as number) / (row[i] as number));
}

/**
 * A piece of material found, out to its edges, which the window of the measure took
 * from it: a light one as far as the grey near it is its own, then without its burns,
 * much darker marks; a dark one as far as its edge goes on from it, as long as the
 * honeycomb around it tells its grey apart.
 */
function grownPiece(
  piece: readonly number[],
  median: number,
  ground: number | null,
  grey: Float32Array,
  allowed: Uint8Array,
  width: number,
  height: number,
): number[] {
  if (median <= LIGHT && ground === null) {
    return [...piece].sort((one, two) => one - two);
  }
  // As far as the square window of the measure took from it, which is farther along
  // its corners: from an edge that runs aslant.
  const part = partAround(piece, width, height, REACH + 1);
  const near = squareGrown(part, REACH);
  if (median <= LIGHT) {
    return darkGrown(
      part,
      near,
      median,
      ground as number,
      grey,
      allowed,
      width,
      height,
    );
  }
  const light = lightOver(piece, median, grey, width);
  const pixels: number[] = [];
  near.cells.forEach((on, at) => {
    if (!on) {
      return;
    }
    const whole = inWhole(part, width, at);
    const value = grey[whole] as number;
    const own = light(whole);
    if (
      (part.cells[at] ||
        (allowed[whole] && Math.abs(value - own) < 0.2 * own + 12)) &&
      value >= BURN * own
    ) {
      pixels.push(whole);
    }
  });
  return pixels;
}

/** What tells a gap in a piece apart: the photo, which pixels it shows, and the holders found. */
interface MarkLook {
  readonly photo: Rgba;
  readonly scale: number;
  /** 1 where the photo shows a pixel, 0 where it is clear, as a scan clears the bare mat. */
  readonly seen: Uint8Array;
  /** 1 where a holder lies, which is no material whatever its colour. */
  readonly held: Uint8Array;
  /** 1 where print lies that the holders were told from, whatever its colour. */
  readonly marked: Uint8Array;
}

/**
 * Whether a gap in a piece, by its pixels in the whole mask, is a mark of the material
 * rather than a hole or a burn: the photo shows it all but a little, no holder lies in
 * it, and its mean colour is colourful, as print or a knot is, or print lies in it that
 * the holders were told from.
 */
function isMark(
  gap: readonly number[],
  width: number,
  look: MarkLook,
): boolean {
  const unseen = gap.filter((at) => !look.seen[at]).length;
  if (unseen > MARK_UNSEEN * gap.length || gap.some((at) => look.held[at])) {
    return false;
  }
  if (gap.some((at) => look.marked[at])) {
    return true;
  }
  const colour = colourOf(look.photo, look.scale, gap, width);
  return Math.max(...colour) - Math.min(...colour) >= MARK_CHROMA;
}

/**
 * The pixels of a patch with the specks of its grain filled, the gaps in it smaller
 * than MIN_HOLE, and its marks, the gaps of colour that are print or a knot; in order.
 */
function withoutSpecks(
  pixels: readonly number[],
  width: number,
  height: number,
  look: MarkLook,
): number[] {
  const part = partAround(pixels, width, height, 1);
  const filled = [...pixels];
  const gaps = piecesOf({
    cells: holesOf(part),
    width: part.width,
    height: part.height,
  });
  for (const gap of gaps) {
    const whole = gap.map((at) => inWhole(part, width, at));
    if (
      gap.length < MIN_HOLE * MATERIAL_SCALE * MATERIAL_SCALE ||
      isMark(whole, width, look)
    ) {
      filled.push(...whole);
    }
  }
  return filled.sort((one, two) => one - two);
}

/** The pixels of two lists of a mask of a size, each once. */
function together(
  one: readonly number[],
  two: readonly number[],
  size: number,
): number[] {
  const taken = new Uint8Array(size);
  const all: number[] = [];
  for (const pixels of [one, two]) {
    for (const at of pixels) {
      if (!taken[at]) {
        taken[at] = 1;
        all.push(at);
      }
    }
  }
  return all;
}

/**
 * The material on a straight photo at a scale of pixels per mm, where the photo shows
 * it and, if given, within an area: each piece by itself, two coasters as two, and on
 * a photo of the bed without its frame, and with the holders found apart.
 */
export function materialOf(
  photo: Rgba,
  scale: number,
  inside?: Area,
  options: MaterialOptions = {},
): Found {
  const { grey, seen, width, height } = greyOf(photo, scale);
  const allowed = areaCells(width, height, inside);
  for (let at = 0; at < allowed.length; at += 1) {
    allowed[at] = (allowed[at] as number) & (seen[at] as number);
  }
  const spread = spreadOf(grey, width, height, REACH);
  const even = calmPieces(spread, allowed, width, height, EVEN, EDGE);
  // Where the honeycomb is busy, calmer patches are material too, however coarse, as
  // slate is: one whose middle is coarse counts whole, else its even parts do.
  const limit = calmLimit(spread, allowed);
  const coarse =
    limit > EVEN
      ? calmPieces(
          spread,
          allowed,
          width,
          height,
          limit,
          limit + EDGE - EVEN,
        ).pieces.filter((piece) => middleOf(spread, piece) >= COARSE)
      : [];
  const ground = groundOf(grey, spread, allowed);
  const found: Patch[] = [];
  for (const piece of joined(coarse, even.pieces, grey.length)) {
    const median = middleOf(grey, piece);
    // Too dark to tell, it is none.
    if (median < DARK) {
      continue;
    }
    const pixels = grownPiece(
      piece,
      median,
      ground,
      grey,
      allowed,
      width,
      height,
    );
    // Smaller than a coin out to its edges, it is none either.
    if (pixels.length < MIN_PIECE * MATERIAL_SCALE * MATERIAL_SCALE) {
      continue;
    }
    found.push({
      pixels,
      median,
      colour: colourOf(photo, scale, pixels, width),
      whole: true,
    });
  }
  // A dark patch that a light piece surrounds is a burn of an earlier job, however
  // large, and no material of its own.
  const burns = new Set<Patch>();
  for (const light of found.filter(({ median }) => median > LIGHT)) {
    for (const other of found) {
      if (
        other.median < BURN * light.median &&
        inHole(light, other.pixels[0] as number, width, height)
      ) {
        burns.add(other);
      }
    }
  }
  let kept = found.filter((each) => !burns.has(each));
  let holders: readonly Patch[] = [];
  let marks: Mark[] = [];
  if (options.bed !== false) {
    // On the bed of the X1: its frame, the edges of its honeycomb and the honeycomb in
    // shadow are no material, nor are the clamps, weights and magnets that hold the
    // material down.
    const border = edgeDistance({ cells: allowed, width, height });
    const frame = kept.filter((each) => isFrame(each.pixels, width, border));
    kept = kept.filter((each) => !frame.includes(each));
    // The honeycomb in shadow stays among the pieces until the holders are found, as
    // a clamp on it stands out against it, and goes then, with no holder of its own.
    const shaded = new Set(
      kept.filter((each) => inShade(each, grey, width, height)),
    );
    const free = even.calm;
    for (const each of [...kept, ...frame]) {
      for (const at of each.pixels) {
        free[at] = 0;
      }
    }
    const patches = piecesOf({ cells: free, width, height }).flatMap(
      (pixels): Patch[] => {
        const area = pixels.length / (MATERIAL_SCALE * MATERIAL_SCALE);
        const median = area < MIN_HOLDER ? 0 : middleOf(grey, pixels);
        // A speck, or too dark to tell, is none.
        return median < DARK
          ? []
          : [{ pixels, median, colour: colourOf(photo, scale, pixels, width) }];
      },
    );
    ({
      pieces: kept,
      holders,
      marks,
    } = holdersAmong(kept, patches, width, height, options.light));
    kept = kept.filter((each) => !shaded.has(each));
    holders = withoutRimRows(
      holders.filter((each) => !shaded.has(each)),
      allowed,
      width,
    );
    marks = marks.filter(
      ({ patch, piece }) => !shaded.has(patch) && !shaded.has(piece),
    );
  }
  // The specks of the grain and the marks of colour are the material's, no holes of it.
  const held = new Uint8Array(width * height);
  for (const { pixels } of holders) {
    for (const at of pixels) {
      held[at] = 1;
    }
  }
  // Print is the material's: at its edge, out to the edge of the print, which the
  // window of the measure took from it, so that the piece has its whole outline.
  const marked = new Uint8Array(width * height);
  const more = new Map<Patch, number[]>();
  for (const { patch, piece, edge } of marks) {
    const pixels = patch.whole
      ? patch.pixels
      : solidPixels(patch, width, height).filter((at) => allowed[at]);
    for (const at of pixels) {
      marked[at] = 1;
    }
    if (edge) {
      const print = more.get(piece) ?? [];
      more.set(piece, print);
      for (const at of pixels) {
        print.push(at);
      }
    }
  }
  kept = kept.map((each) => {
    const print = more.get(each);
    return print
      ? { ...each, pixels: together(each.pixels, print, width * height) }
      : each;
  });
  const look = { photo, scale, seen, held, marked };
  kept = kept.map((each) => ({
    ...each,
    pixels: withoutSpecks(each.pixels, width, height, look),
  }));
  const mask = new Uint8Array(width * height);
  for (const { pixels } of kept) {
    for (const at of pixels) {
      mask[at] = 1;
    }
  }
  const largestFirst = (one: Piece, two: Piece) => two.area - one.area;
  return {
    mask: { cells: mask, width, height },
    pieces: kept
      .map((piece) => pieceOf(piece, width, height))
      .sort(largestFirst),
    holders: holders
      .map((holder) => pieceOf(holder, width, height, true))
      .sort(largestFirst),
  };
}

/**
 * The zone where objects belong on material: the mask less a margin in mm, as loops
 * in mm. Within an area, its border is no edge of the material, which may go on
 * beyond it: the zone reaches it.
 */
export function zoneOf(
  mask: Mask,
  margin: number = MATERIAL_MARGIN,
  inside?: Area,
): Point[][] {
  const { width, height } = mask;
  const within = areaCells(width, height, inside);
  const beyond = Uint8Array.from(
    mask.cells,
    (on, at) => on | (1 - (within[at] as number)),
  );
  const kept = shrunk(
    { cells: beyond, width, height },
    margin * MATERIAL_SCALE,
  );
  const cells = Uint8Array.from(
    kept.cells,
    (on, at) => on & (within[at] as number),
  );
  return loopsInMm({ cells, width, height }).filter((loop) => loop.length >= 3);
}

/**
 * The point that lies deepest inside a piece, in mm from the corner of the photo: the
 * middle of the cell of a mm that lies farthest from every edge, hole and burn of it,
 * among the cells whose middle `allowed` lets be; null where it lets none.
 */
export function innermostPoint(
  piece: Pick<Piece, "loops" | "box">,
  allowed: (point: Point) => boolean = () => true,
): Point | null {
  const { box } = piece;
  // A cell more on each side, which lies outside the piece.
  const columns = Math.ceil(box.width) + 2;
  const rows = Math.ceil(box.height) + 2;
  const [left, top] = [box.x - 1, box.y - 1];
  const cells = zoneCells(piece.loops, columns, rows, 1, left, top);
  const distance = insideDistance({ cells, width: columns, height: rows });
  let [best, found]: [number, Point | null] = [0, null];
  cells.forEach((on, at) => {
    const point: Point = [
      left + (at % columns) + 0.5,
      top + Math.floor(at / columns) + 0.5,
    ];
    if (on && (distance[at] as number) > best && allowed(point)) {
      [best, found] = [distance[at] as number, point];
    }
  });
  return found;
}
