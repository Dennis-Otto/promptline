/**
 * DataMatrix codes (ECC 200), the small square codes on parts and labels: a text in
 * the encodation ASCII, two digits to a codeword, its codewords made safe by those of
 * Reed–Solomon and laid into the square of the smallest symbol that holds them, inside
 * its finder pattern, a solid L on the left and the bottom and a dotted line on the top
 * and the right. Plain functions, for the window and the chat alike.
 */

/** A square symbol: its side in modules, the side of each data region, how many codewords of data and of correction it holds, and in how many blocks. */
interface SymbolSize {
  readonly size: number;
  readonly region: number;
  readonly data: number;
  readonly correction: number;
  readonly blocks: number;
}

/** The square symbols, from the smallest; the largest, 144, interleaves blocks of unequal length and is left out. */
const SYMBOLS: readonly SymbolSize[] = [
  [10, 8, 3, 5, 1],
  [12, 10, 5, 7, 1],
  [14, 12, 8, 10, 1],
  [16, 14, 12, 12, 1],
  [18, 16, 18, 14, 1],
  [20, 18, 22, 18, 1],
  [22, 20, 30, 20, 1],
  [24, 22, 36, 24, 1],
  [26, 24, 44, 28, 1],
  [32, 14, 62, 36, 1],
  [36, 16, 86, 42, 1],
  [40, 18, 114, 48, 1],
  [44, 20, 144, 56, 1],
  [48, 22, 174, 68, 1],
  [52, 24, 204, 84, 2],
  [64, 14, 280, 112, 2],
  [72, 16, 368, 144, 4],
  [80, 18, 456, 192, 4],
  [88, 20, 576, 224, 4],
  [96, 22, 696, 272, 4],
  [104, 24, 816, 336, 6],
  [120, 18, 1050, 408, 6],
  [132, 20, 1304, 496, 8],
].map(([size, region, data, correction, blocks]) => ({
  size: size as number,
  region: region as number,
  data: data as number,
  correction: correction as number,
  blocks: blocks as number,
}));

/** The most codewords of data that the largest symbol here holds. */
export const MAX_DATAMATRIX_CODEWORDS = 1304;

/** The codeword that ends the data, and the one that shifts to the upper half of Latin-1. */
const PAD = 129;
const UPPER_SHIFT = 235;

/**
 * The codewords of a text in the encodation ASCII: two digits in one, a character of
 * ASCII as its code and one, one of the upper half of Latin-1, such as an umlaut,
 * shifted. Null for a character beyond Latin-1, such as € or an emoji.
 */
export function dataMatrixCodewords(text: string): number[] | null {
  const codewords: number[] = [];
  const characters = [...text];
  for (let at = 0; at < characters.length; at += 1) {
    const character = characters[at] as string;
    const next = characters[at + 1];
    const code = character.codePointAt(0) as number;
    if (/\d/.test(character) && next !== undefined && /\d/.test(next)) {
      codewords.push(130 + Number(character + next));
      at += 1;
    } else if (code < 128) {
      codewords.push(code + 1);
    } else if (code < 256) {
      codewords.push(UPPER_SHIFT, code - 127);
    } else {
      return null;
    }
  }
  return codewords;
}

/** The field of 256 elements of the codes, by its primitive polynomial 301: its powers and its logarithms. */
const EXP = new Array<number>(255);
const LOG = new Array<number>(256).fill(0);
for (let at = 0, value = 1; at < 255; at += 1) {
  EXP[at] = value;
  LOG[value] = at;
  value <<= 1;
  if (value >= 256) {
    value ^= 301;
  }
}

function times(a: number, b: number): number {
  return a === 0 || b === 0
    ? 0
    : (EXP[((LOG[a] as number) + (LOG[b] as number)) % 255] as number);
}

/** The codewords of correction of a block of data: the remainder by the generator of so many. */
export function correctionOf(data: readonly number[], count: number): number[] {
  // The generator, the product of (x − 2^i) for i from 1 to count, highest power first.
  let generator = [1];
  for (let root = 1; root <= count; root += 1) {
    const factor = EXP[root] as number;
    generator = [...generator, 0].map(
      (coefficient, at) => coefficient ^ times(generator[at - 1] ?? 0, factor),
    );
  }
  const remainder = new Array<number>(count).fill(0);
  for (const codeword of data) {
    const lead = codeword ^ (remainder[0] as number);
    remainder.shift();
    remainder.push(0);
    for (let at = 0; at < count; at += 1) {
      remainder[at] =
        (remainder[at] as number) ^ times(generator[at + 1] as number, lead);
    }
  }
  return remainder;
}

/** The pads after the data to fill a symbol: 129 first, then pseudo-random by the place of each. */
function padded(codewords: readonly number[], capacity: number): number[] {
  const all = [...codewords];
  while (all.length < capacity) {
    const place = all.length + 1;
    const random = PAD + ((149 * place) % 253) + 1;
    all.push(
      all.length === codewords.length
        ? PAD
        : random > 254
          ? random - 254
          : random,
    );
  }
  return all;
}

/**
 * The codewords of data and correction of a symbol, its blocks interleaved: the
 * codeword i of the data belongs to the block i modulo their number, and so do the
 * codewords of correction after them.
 */
export function symbolCodewords(
  data: readonly number[],
  correction: number,
  blocks: number,
): number[] {
  const all = [...data, ...new Array<number>(correction).fill(0)];
  for (let block = 0; block < blocks; block += 1) {
    const own = data.filter((_, at) => at % blocks === block);
    correctionOf(own, correction / blocks).forEach((codeword, at) => {
      all[data.length + at * blocks + block] = codeword;
    });
  }
  return all;
}

/**
 * The codewords laid into a square of modules, each of eight modules in the shape of
 * the standard, diagonally up and down from the top left, the shapes at the edges and
 * the corners wrapped round to the other side.
 */
export function placement(
  codewords: readonly number[],
  side: number,
): boolean[][] {
  type Row = (boolean | null)[];
  const bits: Row[] = Array.from({ length: side }, () =>
    new Array<boolean | null>(side).fill(null),
  );
  const module = (
    row: number,
    column: number,
    codeword: number,
    bit: number,
  ) => {
    if (row < 0) {
      row += side;
      column += 4 - ((side + 4) % 8);
    }
    if (column < 0) {
      column += side;
      row += 4 - ((side + 4) % 8);
    }
    (bits[row] as Row)[column] =
      ((codewords[codeword] as number) & (1 << (8 - bit))) !== 0;
  };
  const shape = (
    codeword: number,
    places: readonly (readonly [number, number])[],
  ) => {
    places.forEach(([row, column], at) => {
      module(row, column, codeword, at + 1);
    });
  };
  const utah = (r: number, c: number, at: number) => {
    shape(at, [
      [r - 2, c - 2],
      [r - 2, c - 1],
      [r - 1, c - 2],
      [r - 1, c - 1],
      [r - 1, c],
      [r, c - 2],
      [r, c - 1],
      [r, c],
    ]);
  };
  const last = side - 1;
  let codeword = 0;
  let row = 4;
  let column = 0;
  // Of the four shapes at the corners that the standard has, a square reaches the
  // first where its side is a multiple of 8 and 4 more, and the second where it is 2
  // more than a multiple of 4; the other two belong to rectangles, which aren't made here.
  do {
    if (row === side && column === 0) {
      shape(codeword++, [
        [last, 0],
        [last, 1],
        [last, 2],
        [0, last - 1],
        [0, last],
        [1, last],
        [2, last],
        [3, last],
      ]);
    }
    if (row === side - 2 && column === 0 && side % 4 !== 0) {
      shape(codeword++, [
        [last - 2, 0],
        [last - 1, 0],
        [last, 0],
        [0, last - 3],
        [0, last - 2],
        [0, last - 1],
        [0, last],
        [1, last],
      ]);
    }
    // Up and to the right, then down and to the left, each shape where it is free.
    do {
      if (row < side && column >= 0 && (bits[row] as Row)[column] === null) {
        utah(row, column, codeword++);
      }
      row -= 2;
      column += 2;
    } while (row >= 0 && column < side);
    row += 1;
    column += 3;
    do {
      if (row >= 0 && column < side && bits[row]?.[column] === null) {
        utah(row, column, codeword++);
      }
      row += 2;
      column -= 2;
    } while (row < side && column >= 0);
    row += 3;
    column += 1;
  } while (row < side || column < side);
  // The corner at the bottom right that no codeword reached, in a fixed pattern.
  if ((bits[last] as Row)[last] === null) {
    (bits[last] as Row)[last] = true;
    (bits[last - 1] as Row)[last - 1] = true;
  }
  return bits.map((line) => line.map((bit) => bit === true));
}

/**
 * The modules of a text as a DataMatrix, the dark ones true, row by row, in the
 * smallest square symbol that holds it, its finder pattern included; null for an empty
 * text, one with a character beyond Latin-1, or one too long for the largest symbol.
 */
export function dataMatrixModules(text: string): boolean[][] | null {
  const codewords = text === "" ? null : dataMatrixCodewords(text);
  const symbol =
    codewords &&
    SYMBOLS.find((candidate) => candidate.data >= codewords.length);
  if (!(codewords && symbol)) {
    return null;
  }
  const across = symbol.size / (symbol.region + 2);
  const data = placement(
    symbolCodewords(
      padded(codewords, symbol.data),
      symbol.correction,
      symbol.blocks,
    ),
    across * symbol.region,
  );
  const span = symbol.region + 2;
  return Array.from({ length: symbol.size }, (_, y) =>
    Array.from({ length: symbol.size }, (_, x) => {
      const [inX, inY] = [x % span, y % span];
      // The finder of each region: solid on the left and the bottom, dotted on the top and the right.
      if (inX === 0 || inY === span - 1) {
        return true;
      }
      if (inY === 0) {
        return inX % 2 === 0;
      }
      if (inX === span - 1) {
        return inY % 2 === 1;
      }
      return (
        data[Math.floor(y / span) * symbol.region + inY - 1] as boolean[]
      )[Math.floor(x / span) * symbol.region + inX - 1] as boolean;
    }),
  );
}
