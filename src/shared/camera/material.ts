/**
 * Where material lies on the bed, from a straight photo of it: the honeycomb is busy,
 * dark cells behind bright walls, while a sheet of wood, card or acrylic is even. Each
 * patch of the photo whose grey varies little around it is material, grown back to
 * the edge that the window of the measure takes from it; patches smaller than a coin
 * are none, as the pins of the bed are. Where a light material has a mark much darker
 * than itself, a burn of an earlier job, that is no material either; a hole shows the
 * honeycomb through it, which is no material by itself. The zone where objects belong
 * is the material less a margin from each edge, each hole and each burn. A clear
 * acrylic shows the honeycomb through it and isn't found: the user or the assistant
 * names it then. What the photo doesn't show, clear where a straight photo ends, and
 * what lies outside the area asked for, the laser's reach, is no material either.
 * Plain functions on pixels in RGBA, so that the tests run them without a window.
 */
import { zoneCells } from "../document/bed.ts";
import { loopsOf, simplified } from "../document/trace.ts";
import type { Point, Rgba } from "./lens.ts";

/** The pixels per mm that material is looked for on. */
export const MATERIAL_SCALE = 2;
/** The margin in mm that objects keep from the edges of the material, its holes and burns. */
export const MATERIAL_MARGIN = 3;
/** The smallest piece of material, in mm², below which a patch is a pin or a speck. */
export const MIN_PIECE = 400;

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
/** How much darker than its material a burn is. */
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
  for (let y = 0; y < photo.height; y += 1) {
    const row = Math.min(height - 1, Math.floor(y / step));
    for (let x = 0; x < photo.width; x += 1) {
      const column = Math.min(width - 1, Math.floor(x / step));
      const at = (y * photo.width + x) * 4;
      const to = row * width + column;
      grey[to] =
        (grey[to] as number) +
        ((photo.data[at] as number) +
          (photo.data[at + 1] as number) +
          (photo.data[at + 2] as number)) /
          3;
      counts[to] = (counts[to] as number) + 1;
      if (photo.data[at + 3] === 0) {
        seen[to] = 0;
      }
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
  for (let y = 0; y < height; y += 1) {
    const [top, bottom] = [
      Math.max(0, y - reach),
      Math.min(height, y + reach + 1),
    ];
    for (let x = 0; x < width; x += 1) {
      const [left, right] = [
        Math.max(0, x - reach),
        Math.min(width, x + reach + 1),
      ];
      const box = (table: Float64Array) =>
        (table[bottom * stride + right] as number) -
        (table[top * stride + right] as number) -
        (table[bottom * stride + left] as number) +
        (table[top * stride + left] as number);
      const count = (bottom - top) * (right - left);
      const mean = box(sums) / count;
      spread[y * width + x] = Math.sqrt(
        Math.max(0, box(squares) / count - mean * mean),
      );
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
  const distance = new Float32Array(width * height);
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? far
      : (distance[y * width + x] as number);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      distance[y * width + x] = cells[y * width + x]
        ? Math.min(
            far,
            at(x - 1, y) + 2,
            at(x, y - 1) + 2,
            at(x - 1, y - 1) + 3,
            at(x + 1, y - 1) + 3,
          )
        : 0;
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      if (cells[y * width + x]) {
        distance[y * width + x] = Math.min(
          distance[y * width + x] as number,
          at(x + 1, y) + 2,
          at(x, y + 1) + 2,
          at(x + 1, y + 1) + 3,
          at(x - 1, y + 1) + 3,
        );
      }
    }
  }
  for (let index = 0; index < distance.length; index += 1) {
    distance[index] = (distance[index] as number) / 2;
  }
  return distance;
}

/** The mask shrunk by a distance in pixels. */
export function shrunk(mask: Mask, by: number): Mask {
  const distance = insideDistance(mask);
  return {
    ...mask,
    cells: Uint8Array.from(distance, (inside) => (inside > by ? 1 : 0)),
  };
}

/** The mask grown by a distance in pixels. */
export function grownMask(mask: Mask, by: number): Mask {
  const outside = insideDistance({
    ...mask,
    cells: Uint8Array.from(mask.cells, (on) => 1 - on),
  });
  return {
    ...mask,
    cells: Uint8Array.from(outside, (away) => (away <= by ? 1 : 0)),
  };
}

/** The pieces of a mask that touch along a side, each as the list of its pixels. */
export function piecesOf(mask: Mask): number[][] {
  const { cells, width, height } = mask;
  const seen = new Uint8Array(cells.length);
  const pieces: number[][] = [];
  for (let start = 0; start < cells.length; start += 1) {
    if (!cells[start] || seen[start]) {
      continue;
    }
    const piece: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const at = stack.pop() as number;
      piece.push(at);
      const [x, y] = [at % width, Math.floor(at / width)];
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const next = ny * width + nx;
        if (
          nx >= 0 &&
          ny >= 0 &&
          nx < width &&
          ny < height &&
          cells[next] &&
          !seen[next]
        ) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    pieces.push(piece);
  }
  return pieces;
}

/** The pixels outside a mask that no way along the sides of pixels links to the border: its holes. */
export function holesOf(mask: Mask): Uint8Array {
  const { cells, width, height } = mask;
  const outside = new Uint8Array(cells.length);
  const stack: number[] = [];
  const reach = (x: number, y: number) => {
    const at = y * width + x;
    if (
      x >= 0 &&
      y >= 0 &&
      x < width &&
      y < height &&
      !cells[at] &&
      !outside[at]
    ) {
      outside[at] = 1;
      stack.push(at);
    }
  };
  for (let x = 0; x < width; x += 1) {
    reach(x, 0);
    reach(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    reach(0, y);
    reach(width - 1, y);
  }
  while (stack.length > 0) {
    const at = stack.pop() as number;
    const [x, y] = [at % width, Math.floor(at / width)];
    reach(x - 1, y);
    reach(x + 1, y);
    reach(x, y - 1);
    reach(x, y + 1);
  }
  return Uint8Array.from(cells, (on, at) => (on || outside[at] ? 0 : 1));
}

/** The loops of a mask in mm from its corner, made straight within a quarter mm. */
export function loopsInMm(mask: Mask): Point[][] {
  return loopsOf(mask.cells, mask.width, mask.height).map((loop) => {
    const closed = [...loop, loop[0] as Point];
    return simplified(closed, MATERIAL_SCALE / 4)
      .slice(0, -1)
      .map(([x, y]): Point => [x / MATERIAL_SCALE, y / MATERIAL_SCALE]);
  });
}

/** What was found on the bed: the material as a mask at MATERIAL_SCALE, and its pieces. */
export interface Found {
  readonly mask: Mask;
  readonly pieces: readonly Piece[];
}

/** The pixels at MATERIAL_SCALE whose middles lie in an area, or all without one. */
function areaCells(width: number, height: number, inside?: Area): Uint8Array {
  return Uint8Array.from({ length: width * height }, (_, at) => {
    if (!inside) {
      return 1;
    }
    const x = ((at % width) + 0.5) / MATERIAL_SCALE;
    const y = (Math.floor(at / width) + 0.5) / MATERIAL_SCALE;
    return x >= inside.x &&
      y >= inside.y &&
      x <= inside.x + inside.width &&
      y <= inside.y + inside.height
      ? 1
      : 0;
  });
}

/**
 * The material on a straight photo of the bed at a scale of pixels per mm, where the
 * photo shows it and, if given, within an area.
 */
export function materialOf(photo: Rgba, scale: number, inside?: Area): Found {
  const { grey, seen, width, height } = greyOf(photo, scale);
  const within = areaCells(width, height, inside);
  const allowed = Uint8Array.from(
    seen,
    (on, at) => on & (within[at] as number),
  );
  const spread = spreadOf(grey, width, height, REACH);
  const even: Mask = {
    cells: Uint8Array.from(spread, (value, at) =>
      value < EVEN && allowed[at] ? 1 : 0,
    ),
    width,
    height,
  };
  // The even patches without what is thinner than the margin, grown back as far,
  // where the grey is calm.
  const core = shrunk(even, MATERIAL_MARGIN * MATERIAL_SCALE);
  const back = grownMask(core, MATERIAL_MARGIN * MATERIAL_SCALE);
  const cells = Uint8Array.from(back.cells, (on, at) =>
    on && allowed[at] && (spread[at] as number) < EDGE ? 1 : 0,
  );
  const found: { own: Uint8Array; median: number }[] = [];
  for (const piece of piecesOf({ cells, width, height })) {
    const area = piece.length / (MATERIAL_SCALE * MATERIAL_SCALE);
    if (area < MIN_PIECE) {
      continue;
    }
    const greys = piece
      .map((at) => grey[at] as number)
      .sort((one, two) => one - two);
    const median = greys[Math.floor(greys.length / 2)] as number;
    if (median < DARK) {
      continue;
    }
    const own = new Uint8Array(width * height);
    for (const at of piece) {
      own[at] = 1;
    }
    if (median > LIGHT) {
      // A light material out to its edges, which the window of the measure took from
      // it, as far as the grey is its own; a dark one would run into the dark cells
      // of the honeycomb. Then without its burns, much darker marks.
      const near = grownMask({ cells: own, width, height }, REACH);
      const alike = 0.2 * median + 12;
      near.cells.forEach((on, at) => {
        if (
          on &&
          allowed[at] &&
          Math.abs((grey[at] as number) - median) < alike
        ) {
          own[at] = 1;
        }
      });
      own.forEach((on, at) => {
        if (on && (grey[at] as number) < BURN * median) {
          own[at] = 0;
        }
      });
    }
    found.push({ own, median });
  }
  // A dark patch that a light piece surrounds is a burn of an earlier job, however
  // large, and no material of its own.
  const burns = new Set<(typeof found)[number]>();
  for (const light of found.filter(({ median }) => median > LIGHT)) {
    const holes = holesOf({ cells: light.own, width, height });
    for (const other of found) {
      const first = other.own.indexOf(1);
      if (other.median < BURN * light.median && holes[first]) {
        burns.add(other);
      }
    }
  }
  const pieces: Piece[] = [];
  const mask = new Uint8Array(width * height);
  for (const { own, median } of found.filter((each) => !burns.has(each))) {
    const kept: number[] = [];
    own.forEach((on, at) => {
      if (on) {
        kept.push(at);
        mask[at] = 1;
      }
    });
    const loops = loopsInMm({ cells: own, width, height });
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (const at of kept) {
      const [x, y] = [at % width, Math.floor(at / width)];
      [left, top] = [Math.min(left, x), Math.min(top, y)];
      [right, bottom] = [Math.max(right, x + 1), Math.max(bottom, y + 1)];
    }
    pieces.push({
      loops,
      area: kept.length / (MATERIAL_SCALE * MATERIAL_SCALE),
      box: {
        x: left / MATERIAL_SCALE,
        y: top / MATERIAL_SCALE,
        width: (right - left) / MATERIAL_SCALE,
        height: (bottom - top) / MATERIAL_SCALE,
      },
      grey: Math.round(median),
    });
  }
  return {
    mask: { cells: mask, width, height },
    pieces: pieces.sort((one, two) => two.area - one.area),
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
