/**
 * Where the blanks lie on a scan of the O1's board, roughly, before blank-edge.ts
 * follows each rim exactly: on a grid of cells of a few pixels, about 0.4 mm, from
 * three cues together. A cell whose colour or texture lies far from the board's is
 * material, as wood, card, slate, metal or the streaky inside of a clear acrylic is;
 * a mild grey darkening is no material, as it is the shadow beside a thick blank. A
 * cell where the grey changes steeply somewhere is an edge, as the rim of a clear
 * acrylic or glass is, which shows the board through it and may be seen by its rim
 * alone. The board is known: its colour and texture from the ring along its edges, the
 * stripes of the scanner by rows and columns, and how much its grey varies, which sets
 * how far a colour and how steep an edge must be. The cells that no edge parts make
 * regions; a region of the board's look that a rim closes round is the inside of a
 * clear blank, and one that a blank closes round is its hole: going in from the bare
 * board, each rim crossed turns inside and outside about. Thin things, as the board's
 * own print and dust are, are no blank; blanks that touch are told apart where the
 * board shows through a thin gap between them. Plain functions on pixels in RGBA, so
 * that the tests run them without a window, and a thread of its own runs them in the
 * app.
 */
import type { Rgba } from "./lens.ts";
import {
  grownMask,
  holesOf,
  insideDistance,
  type Mask,
  partAround,
  piecesOf,
  shrunk,
} from "./material.ts";

/** A point in mm from the corner of the scan. */
export type Point = readonly [number, number];

/** The cells per mm that the blanks are looked for on: 2.5, a cell of 0.4 mm. */
export const FIND_SCALE = 2.5;
/** The smallest blank, in mm²: a tag of 10 × 10 mm. */
export const MIN_BLANK = 100;
/** How thick a blank is at least, in mm: thinner parts of it are no part of it. */
export const MIN_THICK = 2;
/**
 * How thick a blank found by itself is somewhere at least, in mm, so that the board's own
 * print, its ticks and its words, and dust, hairs and scratches are none: a pen is
 * thicker. A thinner blank is found by a click on it.
 */
export const MIN_CORE = 7;
/** The smallest hole that a blank keeps, in mm²: a smaller gap is a speck of its own. */
export const MIN_BLANK_HOLE = 3;

/**
 * What the board looks like where nothing lies on it: its colour and texture, the
 * stripes that the scanner leaves along its rows and columns as offsets of grey, and
 * how much each varies.
 */
export interface BoardLook {
  readonly colour: readonly [number, number, number];
  readonly rows: Float32Array;
  readonly columns: Float32Array;
  /** The spread of the steepness of the board's grey, smoothed over 3 × 3 pixels. */
  readonly steep: number;
  /** How steep an edge is at least, in the same steps: above what the bare board shows. */
  readonly edge: number;
  /** The spread of the mean grey of a cell of the bare board. */
  readonly cellSpread: number;
  /** The texture of the bare board, and its spread: the mean distance of a pixel from its 3 × 3 mean. */
  readonly texture: number;
  readonly textureSpread: number;
}

/** The cells of a scan: their mean colour and texture, their steepest edge, and how they vary. */
export interface Cells {
  readonly width: number;
  readonly height: number;
  /** Pixels of the scan per cell, across. */
  readonly step: number;
  /** The pixels per mm of the scan. */
  readonly scale: number;
  /** The mean red, green and blue of each cell, without the stripes. */
  readonly rgb: Float32Array;
  /** The mean distance of each pixel from the mean of the 3 × 3 round it. */
  readonly texture: Float32Array;
  /** The steepest edge in each cell, in the steps of the grey smoothed over 3 × 3 pixels. */
  readonly edge: Float32Array;
  /** The darkest and the lightest grey in each cell, smoothed over 3 × 3 pixels. */
  readonly low: Float32Array;
  readonly high: Float32Array;
  /** Whether the scan shows the cell: none that it cleared. */
  readonly seen: Uint8Array;
}

/** How near the board's grey a pixel is to count as the bare board. */
const BOARD_NEAR = 18;

/** The middle of the values of a histogram with `total` counts. */
function histogramMiddle(
  counts: Uint32Array,
  from: number,
  bins: number,
  total: number,
): number {
  let [bin, seen] = [0, counts[from] as number];
  while (seen * 2 < total && bin < bins - 1) {
    bin += 1;
    seen += counts[from + bin] as number;
  }
  return bin;
}

/**
 * The middle of a row's or column's values near the board's grey, from their histogram
 * of `bins` from `from`; null where fewer than `least` are near it.
 */
function boardMiddle(
  counts: Uint32Array,
  from: number,
  bins: number,
  least: number,
): number | null {
  let total = 0;
  for (let bin = 0; bin < bins; bin += 1) {
    total += counts[from + bin] as number;
  }
  return total < least ? null : histogramMiddle(counts, from, bins, total);
}

/** The side in mm of the squares that are bare board or not, each longer than many stripes are wide. */
const BARE_SQUARE = 2;
/**
 * How far the mean grey of a square of the bare board lies from the board's at most, in
 * steps: clear acrylic lies some 10 steps from it, slate 15 and more.
 */
const BARE_NEAR = 5;

/**
 * For each square of BARE_SQUARE on a scan of some greys, by rows, 1 where it and those
 * round it are bare board by their mean grey, else 0: a square that takes in the edge of
 * a blank may have the board's grey on average.
 */
function bareSquares(
  grey: Float32Array,
  width: number,
  height: number,
  side: number,
  board: number,
): { readonly bare: Uint8Array; readonly across: number } {
  const across = Math.ceil(width / side);
  const sums = new Float64Array(across * Math.ceil(height / side));
  const counts = new Uint32Array(sums.length);
  for (let y = 0, at = 0; y < height; y += 1) {
    const row = Math.floor(y / side) * across;
    for (let x = 0; x < width; x += 1, at += 1) {
      const square = row + Math.floor(x / side);
      sums[square] = (sums[square] as number) + (grey[at] as number);
      counts[square] = (counts[square] as number) + 1;
    }
  }
  const near = Uint8Array.from(sums, (sum, square) =>
    Number(Math.abs(sum / (counts[square] as number) - board) <= BARE_NEAR),
  );
  const { cells: bare } = shrunk(
    { cells: near, width: across, height: near.length / across },
    // The chamfer counts 1.5 to a square's neighbour across its corner.
    1.5,
  );
  return { bare, across };
}

/** The ring along the edges of the scan where the board is measured, in mm from them. */
const RING = [3, 13] as const;

/** How many cells of the ring are bare board at least to tell how it looks. */
const LEAST_RING = 100;

/** The middle of some values. */
function median(values: Float32Array | number[]): number {
  const sorted = Float32Array.from(values).sort();
  return sorted.length === 0 ? 0 : (sorted[sorted.length >> 1] as number);
}

/** The share of a row or a column that is bare board at least to tell its stripe. */
const LINE_BARE = 0.05;
/** How many rows or columns on either side the running middle of the stripes takes. */
const STRIPE_REACH = 10;

/**
 * The most steps of grey that a stripe of the scanner is off. Beside the edge of a blank
 * nearly as long as the board, all of a row or a column lies in the blank's shadow, whose
 * middle is no stripe: taken for one, it would draw a line of material down the board,
 * which joins the blank to what lies beyond it.
 */
const MOST_STRIPE = 8;

/**
 * Offsets of rows or columns, less the running middle of those round each, in place; none
 * where that is too much for a stripe.
 */
function stripesOnly(offsets: Float32Array): void {
  const slow = Float32Array.from(offsets, (_, at) =>
    median(
      Array.from(
        offsets.subarray(Math.max(0, at - STRIPE_REACH), at + STRIPE_REACH + 1),
      ),
    ),
  );
  for (let at = 0; at < offsets.length; at += 1) {
    const stripe = (offsets[at] as number) - (slow[at] as number);
    offsets[at] = stripe * Number(Math.abs(stripe) <= MOST_STRIPE);
  }
}

/** How steep an edge is at least, in steps of grey per 2 pixels, however even the board is. */
const EDGE_LEAST = 10;
/** How many spreads of the board's steepness an edge is steep at least. */
export const EDGE_STEEP = 8;

/**
 * The cells of a scan at FIND_SCALE, or as near as whole pixels go, with the look of
 * its board, whose colour is given: the stripes taken out, each cell's mean colour, its
 * texture, its steepest edge, and its darkest and lightest smoothed grey.
 */
export function cellsOf(
  photo: Rgba,
  scale: number,
  colour: readonly [number, number, number],
): { readonly cells: Cells; readonly look: BoardLook } {
  const { width, height, data } = photo;
  const count = width * height;
  const board = (colour[0] + colour[1] + colour[2]) / 3;
  const grey = new Float32Array(count);
  for (let at = 0, from = 0; at < count; at += 1, from += 4) {
    grey[at] =
      ((data[from] as number) +
        (data[from + 1] as number) +
        (data[from + 2] as number)) /
      3;
  }
  // How the rows and columns lie where the board is bare: what lies on it has greys near
  // the board's as well, as slate and clear acrylic do, and across three coasters the
  // middle of a row would be theirs in one row and the board's in the next, which taken
  // for stripes draws lines of material over the bare board and makes one blank of all.
  const side = Math.max(1, Math.round(BARE_SQUARE * scale));
  const { bare, across: squares } = bareSquares(
    grey,
    width,
    height,
    side,
    board,
  );
  const bins = 2 * BOARD_NEAR + 1;
  // Each with one more count at its end, which takes those of the pixels far from the
  // board's grey and is read by none.
  const rowCounts = new Uint32Array(height * bins + 1);
  const columnCounts = new Uint32Array(width * bins + 1);
  for (let y = 0, at = 0; y < height; y += 1) {
    const row = Math.floor(y / side) * squares;
    for (let x = 0; x < width; x += 1, at += 1) {
      const bin = Math.round((grey[at] as number) - board) + BOARD_NEAR;
      const near =
        Number(bin >= 0) *
        Number(bin < bins) *
        (bare[row + Math.floor(x / side)] as number);
      const toRow = near * (y * bins + bin) + (1 - near) * height * bins;
      const toColumn = near * (x * bins + bin) + (1 - near) * width * bins;
      rowCounts[toRow] = (rowCounts[toRow] as number) + 1;
      columnCounts[toColumn] = (columnCounts[toColumn] as number) + 1;
    }
  }
  const rows = new Float32Array(height);
  for (let y = 0; y < height; y += 1) {
    const middle = boardMiddle(rowCounts, y * bins, bins, LINE_BARE * width);
    rows[y] = middle === null ? 0 : middle - BOARD_NEAR;
  }
  const columns = new Float32Array(width);
  for (let x = 0; x < width; x += 1) {
    const middle = boardMiddle(
      columnCounts,
      x * bins,
      bins,
      LINE_BARE * height,
    );
    columns[x] = middle === null ? 0 : middle - BOARD_NEAR;
  }
  // A blank across a row shifts its middle too, slowly along the rows and with steps at
  // its ends: what is left over the middle of the rows round each is the stripe alone.
  stripesOnly(rows);
  stripesOnly(columns);
  for (let y = 0, at = 0; y < height; y += 1) {
    const row = rows[y] as number;
    for (let x = 0; x < width; x += 1, at += 1) {
      grey[at] = (grey[at] as number) - row - (columns[x] as number);
    }
  }
  const step = Math.max(1, Math.round(scale / FIND_SCALE));
  const across = Math.ceil(width / step);
  const down = Math.ceil(height / step);
  const cellCount = across * down;
  const sums = new Float64Array(cellCount * 3);
  const offsets = new Float64Array(cellCount);
  const textures = new Float32Array(cellCount);
  const edges = new Float32Array(cellCount);
  const low = new Float32Array(cellCount).fill(Number.POSITIVE_INFINITY);
  const high = new Float32Array(cellCount).fill(Number.NEGATIVE_INFINITY);
  const clear = new Uint32Array(cellCount);
  const pixels = new Uint32Array(cellCount);
  const steepCounts = new Uint32Array(4001);
  let steepTotal = 0;
  // The column of the cells of each column of pixels.
  const cellOf = new Int32Array(width);
  for (let x = 0; x < width; x += 1) {
    cellOf[x] = Math.floor(x / step);
  }
  // The rows of the 3 × 3 means as they come: across sums of three rows, and three smoothed rows.
  const sumsAcross = [0, 1, 2].map(() => new Float32Array(width));
  const smooth = [0, 1, 2].map(() => new Float32Array(width));
  // The pixel before the first and the one after the last are the pixel itself.
  const rowAcross = (y: number, into: Float32Array) => {
    const row = Math.min(height - 1, Math.max(0, y)) * width;
    for (let x = 0, at = row; x < width; x += 1, at += 1) {
      into[x] =
        (grey[at - Number(x > 0)] as number) +
        (grey[at] as number) +
        (grey[at + Number(x < width - 1)] as number);
    }
  };
  const rowSmooth = (y: number, into: Float32Array) => {
    const [above, here, below] = [
      sumsAcross[(y + 2) % 3] as Float32Array,
      sumsAcross[y % 3] as Float32Array,
      sumsAcross[(y + 1) % 3] as Float32Array,
    ];
    for (let x = 0; x < width; x += 1) {
      into[x] =
        ((above[x] as number) + (here[x] as number) + (below[x] as number)) / 9;
    }
  };
  rowAcross(-1, sumsAcross[2] as Float32Array);
  rowAcross(0, sumsAcross[0] as Float32Array);
  rowAcross(1, sumsAcross[1] as Float32Array);
  rowSmooth(0, smooth[0] as Float32Array);
  (smooth[2] as Float32Array).set(smooth[0] as Float32Array);
  for (let y = 0; y < height; y += 1) {
    // The smoothed row below, from the sums across of the rows round it.
    rowAcross(y + 2, sumsAcross[(y + 2) % 3] as Float32Array);
    rowSmooth(y + 1, smooth[(y + 1) % 3] as Float32Array);
    const [above, here, below] = [
      smooth[(y + 2) % 3] as Float32Array,
      smooth[y % 3] as Float32Array,
      smooth[(y + 1) % 3] as Float32Array,
    ];
    if (y === height - 1) {
      below.set(here);
    }
    const cellRow = Math.floor(y / step) * across;
    const row = rows[y] as number;
    const sampled = y % 4 === 1;
    for (let x = 0, at = y * width; x < width; x += 1, at += 1) {
      const cell = cellRow + (cellOf[x] as number);
      const from = at * 4;
      sums[cell * 3] = (sums[cell * 3] as number) + (data[from] as number);
      sums[cell * 3 + 1] =
        (sums[cell * 3 + 1] as number) + (data[from + 1] as number);
      sums[cell * 3 + 2] =
        (sums[cell * 3 + 2] as number) + (data[from + 2] as number);
      offsets[cell] = (offsets[cell] as number) + row + (columns[x] as number);
      pixels[cell] = (pixels[cell] as number) + 1;
      clear[cell] = (clear[cell] as number) + Number(data[from + 3] === 0);
      const value = here[x] as number;
      if (value < (low[cell] as number)) {
        low[cell] = value;
      }
      if (value > (high[cell] as number)) {
        high[cell] = value;
      }
      textures[cell] =
        (textures[cell] as number) + Math.abs((grey[at] as number) - value);
      const gx =
        (here[x + Number(x < width - 1)] as number) -
        (here[x - Number(x > 0)] as number);
      const gy = (below[x] as number) - (above[x] as number);
      const squared = gx * gx + gy * gy;
      if (squared > (edges[cell] as number)) {
        edges[cell] = squared;
      }
      if (sampled && x % 4 === 1 && Math.abs(value - board) <= BOARD_NEAR) {
        const bin = Math.min(4000, Math.round(Math.sqrt(squared) * 20));
        steepCounts[bin] = (steepCounts[bin] as number) + 1;
        steepTotal += 1;
      }
    }
  }
  const rgb = new Float32Array(cellCount * 3);
  const seen = new Uint8Array(cellCount);
  for (let cell = 0; cell < cellCount; cell += 1) {
    const many = pixels[cell] as number;
    const offset = (offsets[cell] as number) / many;
    for (let channel = 0; channel < 3; channel += 1) {
      rgb[cell * 3 + channel] =
        (sums[cell * 3 + channel] as number) / many - offset;
    }
    textures[cell] = (textures[cell] as number) / many;
    edges[cell] = Math.sqrt(edges[cell] as number);
    seen[cell] = (clear[cell] as number) * 2 < many ? 1 : 0;
  }
  // The board's steepness: the middle of its steep pixels, which a Rayleigh spread has at
  // 1.18 times its own spread, and the steepest that it shows by itself.
  const middleBin = histogramMiddle(steepCounts, 0, 4001, steepTotal);
  // A scan as smooth as JPEG leaves the bare board still has some noise of the sensor.
  const steep = Math.max(0.35, middleBin / 20 / 1.1774);
  const edge = Math.max(EDGE_LEAST, EDGE_STEEP * steep);
  // The board's colour and texture as its cells in the ring show them, and their spreads:
  // all, with its print and its dust, or the bare ones alone where blanks lie on most.
  const [near, far] = RING.map((mm) => (mm * scale) / step) as [number, number];
  const inRing: number[] = [];
  for (let y = 0; y < down; y += 1) {
    for (let x = 0; x < across; x += 1) {
      const distance = Math.min(x, y, across - 1 - x, down - 1 - y);
      if (distance >= near && distance <= far && seen[y * across + x]) {
        inRing.push(y * across + x);
      }
    }
  }
  const bareRing = inRing.filter((cell) => {
    const x = Math.floor(((cell % across) * step) / side);
    const y = Math.floor((Math.floor(cell / across) * step) / side);
    return bare[y * squares + x] === 1;
  });
  const ring =
    bareRing.length >= LEAST_RING && bareRing.length * 2 < inRing.length
      ? bareRing
      : inRing;
  const middleOf = (values: number[]) => median(values);
  const spreadOf = (values: number[], centre: number) =>
    1.4826 * median(values.map((value) => Math.abs(value - centre)));
  const ringColour = [0, 1, 2].map((channel) =>
    middleOf(ring.map((cell) => rgb[cell * 3 + channel] as number)),
  ) as [number, number, number];
  const greys = ring.map(
    (cell) =>
      ((rgb[cell * 3] as number) +
        (rgb[cell * 3 + 1] as number) +
        (rgb[cell * 3 + 2] as number)) /
      3,
  );
  const textureValues = ring.map((cell) => textures[cell] as number);
  const texture = middleOf(textureValues);
  const look: BoardLook = {
    colour: ring.length > 0 ? ringColour : colour,
    rows,
    columns,
    steep,
    edge,
    cellSpread: Math.max(0.5, spreadOf(greys, middleOf(greys))),
    texture,
    textureSpread: Math.max(0.15, spreadOf(textureValues, texture)),
  };
  return {
    cells: {
      width: across,
      height: down,
      step,
      scale,
      rgb,
      texture: textures,
      edge: edges,
      low,
      high,
      seen,
    },
    look,
  };
}

/** A mild darkening of grey, in steps, that is the board's own bands rather than material. */
const SHADOW = 8;
/** A colour less colourful than this, as the largest less the smallest of red, green and blue, is grey. */
const GREYISH = 8;

/**
 * How far each cell's look lies from the board's, in spreads: by its colour, a mild grey
 * darkening left out as a shadow, or by its texture, whichever is farther.
 */
export function lookDistance(cells: Cells, look: BoardLook): Float32Array {
  const distances = new Float32Array(cells.width * cells.height);
  const [br, bg, bb] = look.colour;
  for (let cell = 0; cell < distances.length; cell += 1) {
    const [r, g, b] = [
      (cells.rgb[cell * 3] as number) - br,
      (cells.rgb[cell * 3 + 1] as number) - bg,
      (cells.rgb[cell * 3 + 2] as number) - bb,
    ];
    const greyStep = (r + g + b) / 3;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    let colourFar = Math.sqrt((r * r + g * g + b * b) / 3);
    if (greyStep < 0 && chroma < GREYISH) {
      colourFar = Math.max(0, -greyStep - SHADOW);
    }
    const textureFar =
      Math.abs((cells.texture[cell] as number) - look.texture) /
      look.textureSpread;
    distances[cell] = cells.seen[cell]
      ? Math.max(colourFar / look.cellSpread, textureFar)
      : 0;
  }
  return distances;
}

/** A map of cells smoothed by the mean of the 3 × 3 cells round each. */
function smoothedCells(
  values: Float32Array,
  width: number,
  height: number,
): Float32Array {
  const across = new Float32Array(values.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      across[at] =
        ((values[x > 0 ? at - 1 : at] as number) +
          (values[at] as number) +
          (values[x < width - 1 ? at + 1 : at] as number)) /
        3;
    }
  }
  const out = new Float32Array(values.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      out[at] =
        ((across[y > 0 ? at - width : at] as number) +
          (across[at] as number) +
          (across[y < height - 1 ? at + width : at] as number)) /
        3;
    }
  }
  return out;
}

/** A look this many spreads from the board's starts material… */
const MATERIAL_SEED = 8;
/** …and material goes on from it as far as the look stays this many spreads from it. */
const MATERIAL_GROW = 4;
/** …and as many steps of grey from it at least, however even the board is. */
const MATERIAL_LEAST = 5;

/** The cells of material by their look: those far from the board's, grown from the farthest. */
export function lookCells(cells: Cells, look: BoardLook): Uint8Array {
  const { width, height } = cells;
  const distances = smoothedCells(lookDistance(cells, look), width, height);
  const least = MATERIAL_LEAST / look.cellSpread;
  const seed = Math.max(MATERIAL_SEED, least);
  const grow = Math.max(MATERIAL_GROW, least * 0.6);
  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let end = 0;
  for (let at = 0; at < mask.length; at += 1) {
    if ((distances[at] as number) >= seed) {
      mask[at] = 1;
      queue[end] = at;
      end += 1;
    }
  }
  for (let head = 0; head < end; head += 1) {
    const at = queue[head] as number;
    const x = at % width;
    for (let side = 0; side < 4; side += 1) {
      const there =
        side === 0
          ? x > 0
            ? at - 1
            : -1
          : side === 1
            ? x < width - 1
              ? at + 1
              : -1
            : side === 2
              ? at - width
              : at + width;
      if (
        there >= 0 &&
        there < mask.length &&
        !mask[there] &&
        (distances[there] as number) >= grow
      ) {
        mask[there] = 1;
        queue[end] = there;
        end += 1;
      }
    }
  }
  return mask;
}

/** The cells of the edges, steeper than `steep`, grown by a square of `grow` cells so that small gaps of a rim close. */
export function edgeCells(cells: Cells, steep: number, grow = 1): Uint8Array {
  const { width, height } = cells;
  const grown = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((cells.edge[y * width + x] as number) < steep) {
        continue;
      }
      for (
        let row = Math.max(0, y - grow);
        row <= Math.min(height - 1, y + grow);
        row += 1
      ) {
        grown.fill(
          1,
          row * width + Math.max(0, x - grow),
          row * width + Math.min(width - 1, x + grow) + 1,
        );
      }
    }
  }
  return grown;
}

/** The regions of cells that nothing blocks: a number for each cell, -1 where it is blocked. */
export function regionsOf(
  blocked: Uint8Array,
  width: number,
): { readonly labels: Int32Array; readonly count: number } {
  const labels = new Int32Array(blocked.length).fill(-1);
  const stack = new Int32Array(blocked.length);
  // 1 where a cell is still to be given a region: not blocked and not given one yet.
  const open = new Uint8Array(blocked.length);
  for (let at = 0; at < blocked.length; at += 1) {
    open[at] = Number(!blocked[at]);
  }
  let count = 0;
  for (let start = 0; start < blocked.length; start += 1) {
    if (!open[start]) {
      continue;
    }
    labels[start] = count;
    open[start] = 0;
    stack[0] = start;
    let top = 1;
    while (top > 0) {
      top -= 1;
      const at = stack[top] as number;
      const x = at % width;
      // The cells left, right, above and below go onto the stack in turn, each where it
      // is open, with the region's number; one beyond the rows and columns is the cell
      // itself, which is no longer open.
      const left = at - Number(x > 0);
      const takeLeft = open[left] as number;
      labels[left] = (labels[left] as number) + takeLeft * (count + 1);
      stack[top] = left;
      top += takeLeft;
      open[left] = 0;
      const right = at + Number(x < width - 1);
      const takeRight = open[right] as number;
      labels[right] = (labels[right] as number) + takeRight * (count + 1);
      stack[top] = right;
      top += takeRight;
      open[right] = 0;
      const above = at - width * Number(at >= width);
      const takeAbove = open[above] as number;
      labels[above] = (labels[above] as number) + takeAbove * (count + 1);
      stack[top] = above;
      top += takeAbove;
      open[above] = 0;
      const below = at + width * Number(at + width < blocked.length);
      const takeBelow = open[below] as number;
      labels[below] = (labels[below] as number) + takeBelow * (count + 1);
      stack[top] = below;
      top += takeBelow;
      open[below] = 0;
    }
    count += 1;
  }
  return { labels, count };
}

/**
 * The blocked cells given to the regions beside them, each to the nearest, and which
 * regions meet there: the pairs as "a b", the smaller first.
 */
export function edgesShared(
  labels: Int32Array,
  width: number,
): { readonly owner: Int32Array; readonly meets: Set<string> } {
  const owner = Int32Array.from(labels);
  const queue = new Int32Array(labels.length);
  let end = 0;
  for (let at = 0; at < labels.length; at += 1) {
    if ((labels[at] as number) >= 0) {
      queue[end] = at;
      end += 1;
    }
  }
  const meets = new Set<string>();
  // The cells left, right, above and below of each in turn; one beyond the rows and
  // columns is the cell itself, which is its own.
  const sides = new Int32Array(4);
  for (let head = 0; head < end; head += 1) {
    const at = queue[head] as number;
    const own = owner[at] as number;
    const x = at % width;
    sides[0] = at - Number(x > 0);
    sides[1] = at + Number(x < width - 1);
    sides[2] = at - width * Number(at >= width);
    sides[3] = at + width * Number(at + width < labels.length);
    for (let side = 0; side < 4; side += 1) {
      const there = sides[side] as number;
      const other = owner[there] as number;
      // Given to the region where it is given to none yet, and queued.
      const free = Number(other < 0);
      owner[there] = other + free * (own - other);
      queue[end] = there;
      end += free;
      if (other !== own && other >= 0) {
        meets.add(own < other ? `${own} ${other}` : `${other} ${own}`);
      }
    }
  }
  return { owner, meets };
}

/** What the cells tell of one region: its size, its share of material by look, whether it comes near the scan's edges, and how much of its rim is edge. */
export interface Region {
  readonly cells: number;
  readonly material: number;
  readonly border: boolean;
  /** The share of its cells near the scan's edges that are material by their look; 0 for none there. */
  readonly borderMaterial: number;
  /** The share of the cells along its rim that are edges themselves, not edges grown over a gap. */
  readonly support: number;
}

/**
 * The regions' sizes, shares of material, whether each comes near the scan's edges, and
 * how much of each one's rim, with its share of the edges round it, lies on edges.
 */
function regionFacts(
  cells: Cells,
  labels: Int32Array,
  owner: Int32Array,
  count: number,
  material: Uint8Array,
  edges: Uint8Array,
): Region[] {
  const sizes = new Float64Array(count);
  const shares = new Float64Array(count);
  const rims = new Float64Array(count);
  const supported = new Float64Array(count);
  const border = new Uint32Array(count);
  const borderMaterial = new Uint32Array(count);
  const { width, height } = cells;
  const near = Math.ceil(5 * FIND_SCALE);
  // The edge of the picture, where a scan shows nothing, is as far as the board goes.
  const offPicture = cells.seen.includes(0)
    ? grownMask({ cells: cells.seen.map((on) => 1 - on), width, height }, near)
        .cells
    : cells.seen.map(() => 0);
  for (let at = 0; at < labels.length; at += 1) {
    const [x, y] = [at % width, Math.floor(at / width)];
    const own = owner[at] as number;
    if (
      own >= 0 &&
      ((x > 0 && owner[at - 1] !== own) ||
        (x < width - 1 && owner[at + 1] !== own) ||
        (y > 0 && owner[at - width] !== own) ||
        (y < height - 1 && owner[at + width] !== own))
    ) {
      rims[own] = (rims[own] as number) + 1;
      supported[own] = (supported[own] as number) + (edges[at] as number);
    }
    const label = labels[at] as number;
    if (label < 0) {
      continue;
    }
    sizes[label] = (sizes[label] as number) + 1;
    shares[label] = (shares[label] as number) + (material[at] as number);
    if (
      x < near ||
      y < near ||
      x >= width - near ||
      y >= height - near ||
      offPicture[at] === 1
    ) {
      border[label] = (border[label] as number) + 1;
      borderMaterial[label] =
        (borderMaterial[label] as number) + (material[at] as number);
    }
  }
  return Array.from({ length: count }, (_, label) => ({
    cells: sizes[label] as number,
    material: (shares[label] as number) / Math.max(1, sizes[label] as number),
    border: (border[label] as number) > 0,
    borderMaterial:
      (borderMaterial[label] as number) / Math.max(1, border[label] as number),
    support: (supported[label] as number) / Math.max(1, rims[label] as number),
  }));
}

/** A region with this share of material by its look is material wherever it lies. */
const MATERIAL_SHARE = 0.5;
/**
 * …unless it comes near the scan's edges and less than this share of it there is material:
 * then it is the board with all that no edge parts from it, as coasters of slate that
 * cover more than half of the board and whose rims have gaps.
 */
const BORDER_SHARE = 0.75;
/** A clear blank covers this share of the scan at most; a larger region of the board's look is the board. */
const LARGEST_CLEAR = 0.4;
/** A clear blank's rim lies on edges along this share of it at least; the rest are gaps closed. */
const CLEAR_SUPPORT = 0.6;

/**
 * Which regions lie inside a blank: going in from the bare board, the regions of its
 * look that come near the scan's edges or are larger than any clear blank, each rim
 * crossed turns inside and outside about for a region of the board's look, as the inside
 * of a clear blank or a hole in a blank is; a region of material by its look is material
 * wherever it lies. A region of the board's look that this would put inside stays
 * outside where it is too small or too large for a blank or its rim lies on edges too
 * little, as one that dust, print and grown edges close round does.
 */
export function insideRegions(
  regions: readonly Region[],
  meets: ReadonlySet<string>,
  smallest = 0,
): Uint8Array {
  const count = regions.length;
  const total = regions.reduce((sum, region) => sum + region.cells, 0);
  const neighbours: number[][] = regions.map(() => []);
  for (const pair of meets) {
    const [one, two] = pair.split(" ").map(Number) as [number, number];
    (neighbours[one] as number[]).push(two);
    (neighbours[two] as number[]).push(one);
  }
  const material = regions.map(
    (region) =>
      region.material >= MATERIAL_SHARE &&
      !(region.border && region.borderMaterial < BORDER_SHARE),
  );
  const inside = new Uint8Array(count);
  const reached = new Uint8Array(count);
  const queue: number[] = [];
  regions.forEach((region, label) => {
    if (
      !material[label] &&
      (region.border || region.cells > LARGEST_CLEAR * total)
    ) {
      reached[label] = 1;
      queue.push(label);
    }
  });
  for (let head = 0; head < queue.length; head += 1) {
    const label = queue[head] as number;
    for (const next of neighbours[label] as number[]) {
      if (reached[next]) {
        continue;
      }
      reached[next] = 1;
      const region = regions[next] as Region;
      inside[next] = material[next]
        ? 1
        : inside[label] === 0 &&
            region.cells >= smallest &&
            region.support >= CLEAR_SUPPORT
          ? 1
          : 0;
      queue.push(next);
    }
  }
  regions.forEach((_, label) => {
    if (!reached[label] && material[label]) {
      inside[label] = 1;
    }
  });
  return inside;
}

/** A blank found roughly: its cells, and whether it was seen by its rim alone. */
export interface RoughBlank {
  /** The cells of the blank, in the grid of the cells, its holes left out. */
  readonly cells: number[];
  /** Whether its look lies near the board's, as a clear acrylic's does. */
  readonly clear: boolean;
}

/** A hole's rim lies on edges along this share of it at least, as a hole cut through a blank's does all round. */
const HOLE_SUPPORT = 0.6;
/** How steep a faint edge is at least, as a share of an edge. */
const FAINT_EDGE = 0.5;

/**
 * The mask opened by a distance in cells, so that what is thinner goes, and its holes
 * closed but those that a rim runs round: a hole smaller than MIN_BLANK_HOLE or whose
 * rim lies on edges too little is a patch inside the blank that only looks like the
 * board, as a band of the board seen through a clear acrylic does.
 */
function cleaned(
  mask: Mask,
  by: number,
  edges: Uint8Array,
  faint: Uint8Array,
  showsBoard: (hole: readonly number[], faintly: boolean) => boolean,
): Mask {
  const opened = grownMask(shrunk(mask, by), by);
  const cells = Uint8Array.from(
    opened.cells,
    (on, at) => on & (mask.cells[at] as number),
  );
  const holes = holesOf({ ...mask, cells });
  const smallest = MIN_BLANK_HOLE * FIND_SCALE * FIND_SCALE;
  const { width, height } = mask;
  for (const hole of piecesOf({ ...mask, cells: holes })) {
    let [rim, supported, faintly] = [0, 0, 0];
    for (const at of hole) {
      // The cells of the blank beside the hole, and the hole's own along its rim.
      for (const there of besideOf(at, width, height)) {
        if (cells[there]) {
          rim += 1;
          supported += (edges[there] as number) | (edges[at] as number);
          faintly += (faint[there] as number) | (faint[at] as number);
        }
      }
    }
    if (
      hole.length < smallest ||
      (supported < HOLE_SUPPORT * rim &&
        !showsBoard(hole, faintly >= HOLE_SUPPORT * rim))
    ) {
      for (const at of hole) {
        cells[at] = 1;
      }
    }
  }
  return { ...mask, cells };
}

/** The cells beside a cell of a grid, left, right, above and below, as far as the grid goes. */
export function besideOf(at: number, width: number, height: number): number[] {
  const [x, y] = [at % width, Math.floor(at / width)];
  const beside: number[] = [];
  if (x > 0) {
    beside.push(at - 1);
  }
  if (x < width - 1) {
    beside.push(at + 1);
  }
  if (y > 0) {
    beside.push(at - width);
  }
  if (y < height - 1) {
    beside.push(at + width);
  }
  return beside;
}

/** The cells of a mask each given to the nearest of some parts of it, along the mask. */
function grownParts(
  mask: Mask,
  parts: readonly (readonly number[])[],
): number[][] {
  const owner = new Int32Array(mask.cells.length).fill(-1);
  const queue = new Int32Array(mask.cells.length);
  let end = 0;
  parts.forEach((part, index) => {
    for (const at of part) {
      owner[at] = index;
      queue[end] = at;
      end += 1;
    }
  });
  const { width, height } = mask;
  for (let head = 0; head < end; head += 1) {
    const at = queue[head] as number;
    for (const there of besideOf(at, width, height)) {
      if (mask.cells[there] && (owner[there] as number) < 0) {
        owner[there] = owner[at] as number;
        queue[end] = there;
        end += 1;
      }
    }
  }
  const grown = parts.map((): number[] => []);
  owner.forEach((own, at) => {
    if (own >= 0) {
      (grown[own] as number[]).push(at);
    }
  });
  return grown;
}

/** The least contrast in grey between a material and the board for a gap between two blanks to show. */
const GAP_CONTRAST = 30;
/** How near the board's grey a gap comes, as a share of the material's contrast. */
const GAP_NEAR = 0.3;
/** How many cells wide a gap between two blanks is at most, the blank on both sides. */
const GAP_WIDEST = 4;
/** How near a mask's outline, in mm, a part of it that a gap leaves comes to be a blank of its own. */
const OUTLINE_NEAR = 1;

/**
 * The pieces of a mask of blanks, those that touch told apart where the board shows
 * through a thin gap between them: cells inside the mask whose darkest or lightest
 * grey comes as near the board's as the material's is far from it. Each part that the
 * gaps leave and that comes within OUTLINE_NEAR of the mask's outline along 3 mm at
 * least is a blank, the cells on a blank's rim taking in some board and so looking
 * like the gap; what lies inside, as print enclosed by itself, goes back to the blank
 * around it.
 */
function apart(mask: Mask, cells: Cells, look: BoardLook): number[][] {
  const board = (look.colour[0] + look.colour[1] + look.colour[2]) / 3;
  const { width, height } = mask;
  const outline = new Uint8Array(mask.cells.length);
  for (let at = 0; at < outline.length; at += 1) {
    if (!mask.cells[at]) {
      continue;
    }
    const x = at % width;
    const out = (there: number) =>
      there < 0 || there >= outline.length || !mask.cells[there];
    outline[at] =
      x === 0 ||
      x === width - 1 ||
      out(at - 1) ||
      out(at + 1) ||
      out(at - width) ||
      out(at + width)
        ? 1
        : 0;
  }
  const near = grownMask(
    { ...mask, cells: outline },
    OUTLINE_NEAR * FIND_SCALE,
  ).cells;
  const result: number[][] = [];
  for (const piece of piecesOf(mask)) {
    const level = median(
      piece.map(
        (at) =>
          ((cells.rgb[at * 3] as number) +
            (cells.rgb[at * 3 + 1] as number) +
            (cells.rgb[at * 3 + 2] as number)) /
          3,
      ),
    );
    const contrast = Math.abs(level - board);
    if (contrast < GAP_CONTRAST) {
      result.push(piece);
      continue;
    }
    // How far a cell's grey goes toward the board and past it: print darker than the
    // board on light card, whose edges come as near the board's grey, is no gap.
    const toward = (at: number) =>
      level > board ? (cells.low[at] as number) : (cells.high[at] as number);
    const past = (at: number) =>
      level > board ? board - toward(at) : toward(at) - board;
    const beyond = Math.max(GAP_CONTRAST, GAP_NEAR * contrast);
    const inPiece = new Uint8Array(mask.cells.length);
    for (const at of piece) {
      inPiece[at] = 1;
    }
    const gap = new Uint8Array(mask.cells.length);
    for (const at of piece) {
      const printed = [at, ...besideOf(at, width, height)].some(
        (there) => inPiece[there] === 1 && past(there) > beyond,
      );
      gap[at] =
        !printed && Math.abs(toward(at) - board) <= GAP_NEAR * contrast ? 1 : 0;
    }
    // A gap is thin, the blank on both sides of it, across or down, or near the mask's
    // outline, where it meets the board: a wide band of a colour as grey as the board,
    // such as red print, is none.
    const solid = (at: number) => inPiece[at] === 1 && gap[at] === 0;
    // Solid within GAP_WIDEST cells in steps of `step`, as far as `room` cells go.
    const solidWithin = (at: number, step: number, room: number) => {
      for (let reach = 1; reach <= Math.min(GAP_WIDEST, room); reach += 1) {
        if (solid(at + reach * step)) {
          return true;
        }
      }
      return false;
    };
    const thin = (at: number) => {
      const [x, y] = [at % width, Math.floor(at / width)];
      return (
        (solidWithin(at, -1, x) && solidWithin(at, 1, width - 1 - x)) ||
        (solidWithin(at, -width, y) && solidWithin(at, width, height - 1 - y))
      );
    };
    const inner = new Uint8Array(mask.cells.length);
    for (const at of piece) {
      inner[at] = gap[at] === 1 && (near[at] === 1 || thin(at)) ? 0 : 1;
    }
    const reaching = piecesOf({ ...mask, cells: inner }).filter(
      (part) =>
        part.length >= MIN_BLANK * FIND_SCALE * FIND_SCALE &&
        part.filter((at) => near[at] === 1).length >= 3 * FIND_SCALE,
    );
    if (reaching.length < 2) {
      result.push(piece);
      continue;
    }
    result.push(...grownParts({ ...mask, cells: inPiece }, reaching));
  }
  return result;
}

/** Whether a piece of cells is a blank: large enough, and as thick as `core` mm somewhere. */
function isBlank(
  piece: readonly number[],
  width: number,
  height: number,
  core: number,
): boolean {
  if (piece.length < MIN_BLANK * FIND_SCALE * FIND_SCALE) {
    return false;
  }
  // The piece alone, not all of the board for each of many blanks.
  const part = partAround(piece, width, height, 1);
  return shrunk(part, (core / 2) * FIND_SCALE).cells.includes(1);
}

/**
 * The rim of a blank whose colour lies near the board's is on faint edges along this
 * share of it at least, as nine tenths of a clear blank's are: a patch with less is a part
 * of a blank that shows hardly at all, whose outline would run through its middle; a
 * click finds it whole.
 */
const RIM_SHOWN = 0.45;

/** The share of the rim of a piece of cells that lies on edges. */
function rimShown(
  piece: readonly number[],
  edges: Uint8Array,
  width: number,
  height: number,
): number {
  const own = new Uint8Array(width * height);
  for (const at of piece) {
    own[at] = 1;
  }
  let [rim, shown] = [0, 0];
  for (const at of piece) {
    for (const there of besideOf(at, width, height)) {
      if (own[there] === 0) {
        rim += 1;
        shown += (edges[at] as number) | (edges[there] as number);
      }
    }
  }
  return shown / Math.max(1, rim);
}

/**
 * How wide the gaps of a rim are closed, in cells, one after the other: a clear blank's
 * rim fades where the light falls on it at a slant, so that its bright band inside turns
 * into its dark one, and the gap there is closed by edges grown wider.
 */
export const CLOSE_GROWS: readonly number[] = [1, 2, 4];

/** The mean colour of some cells. */
export function meanOf(
  cells: Cells,
  list: readonly number[],
): [number, number, number] {
  const sums = [0, 0, 0];
  for (const at of list) {
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] =
        (sums[channel] as number) + (cells.rgb[at * 3 + channel] as number);
    }
  }
  return sums.map((sum) => sum / Math.max(1, list.length)) as [
    number,
    number,
    number,
  ];
}

/** How far apart two colours lie, as the root of the mean square of their channels. */
function colourDistance(
  one: readonly number[],
  two: readonly number[],
): number {
  return Math.sqrt(
    (((one[0] as number) - (two[0] as number)) ** 2 +
      ((one[1] as number) - (two[1] as number)) ** 2 +
      ((one[2] as number) - (two[2] as number)) ** 2) /
      3,
  );
}

/** The cells of a mask round a hole in it, from two cells to six deep, past where the look of the two mixes. */
function ringRound(
  hole: readonly number[],
  mask: Uint8Array,
  width: number,
  height: number,
): number[] {
  const seen = new Set<number>(hole);
  const ring: number[] = [];
  let edge = [...hole];
  for (let depth = 0; depth < 6; depth += 1) {
    const next: number[] = [];
    for (const at of edge) {
      for (const there of besideOf(at, width, height)) {
        if (!seen.has(there) && mask[there]) {
          seen.add(there);
          if (depth >= 2) {
            ring.push(there);
          }
          next.push(there);
        }
      }
    }
    edge = next;
  }
  return ring;
}

/**
 * How far beyond its rim a hole shows material on every side, in cells: past the rim's
 * own lines and its shadow.
 */
const ROUND_HOLE = [4, 8] as const;
/** The share of what lies there that is material by its look, for a closed patch of the board's look to be a hole in it. */
const ROUND_SHARE = 0.75;

/**
 * The share of the cells round some cells that a mask holds, as far beyond a rim as
 * ROUND_HOLE says, whose middle lies a number of cells from them.
 */
function shareRound(
  piece: readonly number[],
  mask: Uint8Array,
  width: number,
  height: number,
  rim: number,
): number {
  const [near, far] = ROUND_HOLE.map((cells) => rim + cells) as [
    number,
    number,
  ];
  const part = partAround(piece, width, height, far + 1);
  const away = insideDistance({
    ...part,
    cells: part.cells.map((on) => 1 - on),
  });
  let [round, held] = [0, 0];
  for (let at = 0; at < away.length; at += 1) {
    const distance = away[at] as number;
    if (distance >= near && distance <= far) {
      round += 1;
      held += mask[
        (Math.floor(at / part.width) + part.top) * width +
          (at % part.width) +
          part.left
      ] as number;
    }
  }
  return held / Math.max(1, round);
}

/** What rims close round: the cells inside blanks, and those of the holes in them, each to the middle of its rim. */
interface Enclosed {
  readonly inside: Uint8Array;
  readonly holes: Uint8Array;
}

/**
 * The cells that rims close round, with their edges grown by a number of cells: each
 * region of the board's look that the parity of the rims crossed from the bare board
 * puts inside, with its share of the edges round it; and the holes, the regions of the
 * board's look closed by a rim that the parity puts outside again, or that material
 * lies round on every side: brushed metal is all edges, so that a hole in it meets the
 * board outside as if one rim alone lay between them.
 */
function enclosedCells(
  cells: Cells,
  look: BoardLook,
  material: Uint8Array,
  edges: Uint8Array,
  grow: number,
): Enclosed {
  const { width, height } = cells;
  const blocked = edgeCells(cells, look.edge, grow);
  for (let at = 0; at < blocked.length; at += 1) {
    blocked[at] = (blocked[at] as number) | (1 - (cells.seen[at] as number));
  }
  const { labels, count } = regionsOf(blocked, width);
  const { owner, meets } = edgesShared(labels, width);
  const regions = regionFacts(cells, labels, owner, count, material, edges);
  const inside = insideRegions(
    regions,
    meets,
    MIN_BLANK * FIND_SCALE * FIND_SCALE,
  );
  const pieces: number[][] = regions.map(() => []);
  labels.forEach((label, at) => {
    if (label >= 0) {
      (pieces[label] as number[]).push(at);
    }
  });
  const closed = regions.map(
    (region) =>
      region.material < MATERIAL_SHARE &&
      !region.border &&
      region.cells >= MIN_BLANK_HOLE * FIND_SCALE * FIND_SCALE &&
      region.support >= CLEAR_SUPPORT,
  );
  const holes = new Uint8Array(count);
  regions.forEach((_, label) => {
    if (
      closed[label] &&
      shareRound(pieces[label] as number[], material, width, height, grow) >=
        ROUND_SHARE
    ) {
      inside[label] = 0;
      holes[label] = 1;
    }
  });
  for (const pair of meets) {
    const [one, two] = pair.split(" ").map(Number) as [number, number];
    for (const [hole, round] of [
      [one, two],
      [two, one],
    ] as const) {
      if (closed[hole] && inside[hole] === 0 && inside[round] === 1) {
        holes[hole] = 1;
      }
    }
  }
  // The open cells of the regions, then as far into their rims as the rims grew: of
  // those inside one cell more, so that a speck of edge beside a rim stays out.
  const cellsOfRegions = (taken: Uint8Array, rounds: number) => {
    const mask = new Uint8Array(blocked.length);
    let front: number[] = [];
    pieces.forEach((piece, label) => {
      if (taken[label] === 1) {
        for (const at of piece) {
          mask[at] = 1;
          front.push(at);
        }
      }
    });
    for (let round = 0; round < rounds; round += 1) {
      const next: number[] = [];
      for (const at of front) {
        const [x, y] = [at % width, Math.floor(at / width)];
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            const [nx, ny] = [x + dx, y + dy];
            const near = ny * width + nx;
            if (
              nx >= 0 &&
              ny >= 0 &&
              nx < width &&
              ny < height &&
              mask[near] === 0 &&
              taken[owner[near] as number] === 1
            ) {
              mask[near] = 1;
              next.push(near);
            }
          }
        }
      }
      front = next;
    }
    for (let at = 0; at < mask.length; at += 1) {
      mask[at] = (mask[at] as number) & (cells.seen[at] as number);
    }
    return mask;
  };
  return {
    inside: cellsOfRegions(inside, grow + 1),
    holes: cellsOfRegions(holes, grow),
  };
}

/**
 * The blanks that the cells show: material by its look, and clear blanks by their rims
 * closed round them, their gaps closed ever wider.
 */
export function roughBlanks(cells: Cells, look: BoardLook): RoughBlank[] {
  const { width, height } = cells;
  const material = lookCells(cells, look);
  const all = Uint8Array.from(
    material,
    (on, at) => on & (cells.seen[at] as number),
  );
  const edges = edgeCells(cells, look.edge, 1);
  // A hole whose rim closes only once its gaps are closed wider was inside before.
  const holes = new Uint8Array(all.length);
  for (const grow of CLOSE_GROWS) {
    const enclosed = enclosedCells(cells, look, material, edges, grow);
    for (let at = 0; at < all.length; at += 1) {
      all[at] = (all[at] as number) | (enclosed.inside[at] as number);
      holes[at] = (holes[at] as number) | (enclosed.holes[at] as number);
    }
  }
  for (let at = 0; at < all.length; at += 1) {
    all[at] = (all[at] as number) & (1 - (holes[at] as number));
  }
  // A hole shows the board where a rim closes round it, or where it looks like the board
  // and the blank round it doesn't, even where its rim is no edge of grey, as in red card.
  const board = look.colour;
  const showsBoard = (hole: readonly number[], faintly: boolean) => {
    if (hole.filter((at) => holes[at] === 1).length * 2 > hole.length) {
      return true;
    }
    const [inside, around] = [
      meanOf(cells, hole),
      meanOf(cells, ringRound(hole, all, width, height)),
    ];
    const contrast = colourDistance(around, board);
    // Clear acrylic is only some 10 steps from the board, and the light leaves half of
    // a round hole's rim faint: with edges round it all the same, that is enough.
    const least = faintly ? MATERIAL_SEED * look.cellSpread : GAP_CONTRAST;
    return (
      contrast >= least && colourDistance(inside, board) <= GAP_NEAR * contrast
    );
  };
  const faint = edgeCells(cells, look.edge * FAINT_EDGE, 1);
  const mask = cleaned(
    { cells: all, width, height },
    (MIN_THICK / 2) * FIND_SCALE,
    edges,
    faint,
    showsBoard,
  );
  return apart(mask, cells, look)
    .filter(
      (piece) =>
        isBlank(piece, width, height, MIN_CORE) &&
        (colourDistance(meanOf(cells, piece), board) >= GAP_CONTRAST ||
          rimShown(piece, faint, width, height) >= RIM_SHOWN),
    )
    .map((piece) => {
      const share =
        piece.filter((at) => material[at] === 1).length / piece.length;
      return {
        cells: piece.sort((one, two) => one - two),
        clear: share < MATERIAL_SHARE,
      };
    });
}

/** How the rim of a blank clicked on is looked for, ever finer and its gaps closed ever wider, until it closes round the click. */
const CLICK_TRIES: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 2],
  [0.7, 2],
  [0.5, 2],
  [0.5, 3],
  [0.35, 4],
];

/** How far round a click, in mm, the blank under it is looked for: a click on its rim finds it too. */
const CLICK_NEAR = 1.5;

/** The cell of a point in mm and those within CLICK_NEAR of it, nearest first; null off the scan. */
function cellsNear(cells: Cells, point: Point): number[] | null {
  const { width, height, scale, step } = cells;
  const [x, y] = [
    Math.floor((point[0] * scale) / step),
    Math.floor((point[1] * scale) / step),
  ];
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return null;
  }
  const reach = Math.ceil(CLICK_NEAR * FIND_SCALE);
  const near: { at: number; distance: number }[] = [];
  for (
    let dy = Math.max(-reach, -y);
    dy <= Math.min(reach, height - 1 - y);
    dy += 1
  ) {
    for (
      let dx = Math.max(-reach, -x);
      dx <= Math.min(reach, width - 1 - x);
      dx += 1
    ) {
      near.push({
        at: (y + dy) * width + x + dx,
        distance: Math.hypot(dx, dy),
      });
    }
  }
  return near
    .filter(({ distance }) => distance <= reach)
    .sort((one, two) => one.distance - two.distance)
    .map(({ at }) => at);
}

/**
 * The blank under a point in mm, or within CLICK_NEAR of it: the one that the search
 * of the whole scan finds there, else the one that its rim closes round. Null where
 * the point lies off the scan or none is there.
 */
export function blankAt(
  cells: Cells,
  look: BoardLook,
  point: Point,
): RoughBlank | null {
  const starts = cellsNear(cells, point);
  if (!starts) {
    return null;
  }
  const all = roughBlanks(cells, look);
  const owner = new Int32Array(cells.width * cells.height).fill(-1);
  all.forEach((blank, index) => {
    for (const at of blank.cells) {
      owner[at] = index;
    }
  });
  const hit = starts.find((at) => (owner[at] as number) >= 0);
  return hit === undefined
    ? blankAround(cells, look, starts)
    : (all[owner[hit] as number] as RoughBlank);
}

/**
 * The blank that its rim closes round some cells, the first of them nearest the
 * point: the region of cells that no edge parts from them, the edges looked for ever
 * finer and their gaps closed ever wider until the region no longer comes near the
 * scan's edges nor covers most of it, grown back to the middle of the rim, its small
 * holes, specks that the fine edges left, filled. Null where none closes round them.
 */
export function blankAround(
  cells: Cells,
  look: BoardLook,
  starts: readonly number[],
): RoughBlank | null {
  const { width, height } = cells;
  const near = Math.ceil(2 * FIND_SCALE);
  const smallest = MIN_BLANK_HOLE * FIND_SCALE * FIND_SCALE;
  for (const [share, grow] of CLICK_TRIES) {
    const blocked = edgeCells(cells, look.edge * share, grow);
    const { labels } = regionsOf(blocked, width);
    const tried = new Set<number>([-1]);
    for (const start of starts) {
      const label = labels[start] as number;
      if (tried.has(label)) {
        continue;
      }
      tried.add(label);
      const mask = new Uint8Array(width * height);
      let [size, border] = [0, false];
      for (let at = 0; at < labels.length; at += 1) {
        if (labels[at] === label) {
          mask[at] = 1;
          size += 1;
          const [cx, cy] = [at % width, Math.floor(at / width)];
          border ||=
            cx < near || cy < near || cx >= width - near || cy >= height - near;
        }
      }
      if (border || size * 2 > width * height) {
        continue;
      }
      // Back out to the middle of the rim, which the grown edges took from it.
      const grown = grownMask({ cells: mask, width, height }, grow);
      const holes = holesOf(grown);
      for (const hole of piecesOf({ ...grown, cells: holes })) {
        for (const at of hole.length < smallest ? hole : []) {
          grown.cells[at] = 1;
        }
      }
      const piece: number[] = [];
      grown.cells.forEach((on, at) => {
        if (on) {
          piece.push(at);
        }
      });
      if (isBlank(piece, width, height, MIN_THICK)) {
        return { cells: piece, clear: true };
      }
    }
  }
  return null;
}
