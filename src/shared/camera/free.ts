/**
 * What of a sheet used before is still free, on a scan of the C1: the sheet is found
 * as when the scan is fetched, and each of its pixels that isn't of its own colour is
 * used, whether a hole of an earlier cut shows the mat there, a part was cut out and
 * left in, or something is printed. The zone where a new design goes is the free
 * sheet less a margin from its edges and from all of that. A speck smaller than a
 * square mm is dust, which a margin around it would only waste the sheet for. Plain
 * functions on pixels in RGBA, so that the tests run them without a window.
 */
import type { Bed, Point } from "../document/bed.ts";
import type { Rgba } from "./lens.ts";
import {
  type Area,
  holesOf,
  lightOver,
  MATERIAL_SCALE,
  type Mask,
  materialOf,
  piecesOf,
  zoneOf,
} from "./material.ts";
import { matColour, withoutMat } from "./scan.ts";

/** How far in RGB a pixel lies from the colour of its sheet and still is the sheet. */
export const SHEET_LIKE = 40;
/** The largest speck of another colour in mm² that is dust rather than a mark. */
export const DUST = 1;
/**
 * How much lighter than its sheet a pixel of a gap in it is, in grey, to show the bed
 * of the X1 through it, as the walls of the honeycomb do, or a holder on it.
 */
export const BED_LIGHTER = 30;
/** The share of a gap in a sheet that is that much lighter for the gap to show the bed. */
export const BED_SHARE = 0.15;

/**
 * The colour of each pixel of a grid of a width and a height at a scale of pixels per
 * mm, MATERIAL_SCALE unless given, its red, green and blue in turn.
 */
export function coloursOf(
  photo: Rgba,
  scale: number,
  width: number,
  height: number,
  to: number = MATERIAL_SCALE,
): Float32Array {
  const step = scale / to;
  const sums = new Float32Array(width * height * 3);
  const counts = new Uint32Array(width * height);
  // The column of the grid that each column of the photo falls in.
  const columns = new Int32Array(photo.width);
  for (let x = 0; x < photo.width; x += 1) {
    columns[x] = Math.min(width - 1, Math.floor(x / step));
  }
  const { data } = photo;
  for (let y = 0, at = 0; y < photo.height; y += 1) {
    const row = Math.min(height - 1, Math.floor(y / step)) * width;
    for (let x = 0; x < photo.width; x += 1, at += 4) {
      const to = row + (columns[x] as number);
      const into = to * 3;
      sums[into] = (sums[into] as number) + (data[at] as number);
      sums[into + 1] = (sums[into + 1] as number) + (data[at + 1] as number);
      sums[into + 2] = (sums[into + 2] as number) + (data[at + 2] as number);
      counts[to] = (counts[to] as number) + 1;
    }
  }
  for (let to = 0, into = 0; to < counts.length; to += 1, into += 3) {
    const many = Math.max(1, counts[to] as number);
    sums[into] = (sums[into] as number) / many;
    sums[into + 1] = (sums[into + 1] as number) / many;
    sums[into + 2] = (sums[into + 2] as number) / many;
  }
  return sums;
}

/** The middle of a channel of the colours of some pixels. */
function middleOf(
  colours: Float32Array,
  pixels: readonly number[],
  channel: number,
): number {
  const values = new Float32Array(pixels.length);
  for (let index = 0; index < values.length; index += 1) {
    values[index] = colours[(pixels[index] as number) * 3 + channel] as number;
  }
  values.sort();
  return values[Math.floor(values.length / 2)] as number;
}

/** The free sheet on a scan, as a mask at MATERIAL_SCALE, and its colours there. */
export interface FreeSheet {
  readonly mask: Mask;
  /** The sheet with what lies inside its outline, used or not. */
  readonly sheet: Mask;
  readonly colours: Float32Array;
  /** The colour of each sheet: that of most of it. */
  readonly paper: readonly (readonly [number, number, number])[];
  /** For each pixel, the index of its sheet in paper; -1 off every sheet. */
  readonly owner: Int32Array;
  /**
   * On a photo of the bed, how many times lighter each pixel of a sheet would be in the
   * light of the middle of its sheet, as the fill light of the X1 falls off across the
   * bed; none on a scan, which is as light everywhere.
   */
  readonly even?: Float32Array;
  /** The scan with the bare mat clear. */
  readonly seen: Rgba;
}

/** The mean of the red, green and blue of a colour, at its place in a list of them. */
const greyAt = (colours: ArrayLike<number>, at = 0): number =>
  ((colours[at] as number) +
    (colours[at + 1] as number) +
    (colours[at + 2] as number)) /
  3;

/**
 * The colours of the pixels of some sheets, each an outline with all inside it and its
 * own pixels alone, evened out in place: as light as they were in the light of the middle
 * of their sheet, so that its far side in less light isn't told from it as print is; and
 * how many times lighter that made each pixel.
 */
function evened(
  colours: Float32Array,
  sheets: readonly {
    readonly outline: readonly number[];
    readonly own: readonly number[];
  }[],
  width: number,
): Float32Array {
  const count = colours.length / 3;
  const grey = Float32Array.from({ length: count }, (_, at) =>
    greyAt(colours, at * 3),
  );
  const even = new Float32Array(count).fill(1);
  for (const { outline, own } of sheets) {
    const middle = Float32Array.from(own, (at) => grey[at] as number).sort()[
      own.length >> 1
    ] as number;
    const light = lightOver(own, middle, grey, width);
    for (const at of outline) {
      const times = middle / light(at);
      even[at] = times;
      for (const channel of [0, 1, 2]) {
        colours[at * 3 + channel] =
          (colours[at * 3 + channel] as number) * times;
      }
    }
  }
  return even;
}

/**
 * How the sheets are told from what they lie on: by a colour that the photo is cleared
 * of, the mat of the C1 unless given, as the grey of the O1's board is given, or none
 * where null; or on the bed of the X1, within an area of the photo in mm, where the
 * material is found as its camera finds it.
 */
export interface SheetLook {
  readonly ground?: readonly [number, number, number] | null;
  readonly bed?: Area;
  /**
   * On the bed, whether a calm patch on a sheet lighter than it, as white ink is, is
   * print rather than a holder, as a white magnet is.
   */
  readonly light?: boolean;
}

/**
 * The photo with what lies off the sheets clear, from a mask of them at MATERIAL_SCALE:
 * a photo of the bed shows the bed there, which a scan clears.
 */
function onSheets(photo: Rgba, scale: number, sheet: Mask): Rgba {
  const data = Uint8ClampedArray.from(photo.data);
  const step = scale / MATERIAL_SCALE;
  const columns = new Int32Array(photo.width);
  for (let x = 0; x < photo.width; x += 1) {
    columns[x] = Math.min(sheet.width - 1, Math.floor(x / step));
  }
  for (let y = 0, at = 3; y < photo.height; y += 1) {
    const row = Math.min(sheet.height - 1, Math.floor(y / step)) * sheet.width;
    for (let x = 0; x < photo.width; x += 1, at += 4) {
      // Clear off the sheets, as it was on them.
      data[at] =
        (data[at] as number) *
        (1 - Number(!sheet.cells[row + (columns[x] as number)]));
    }
  }
  return { data, width: photo.width, height: photo.height };
}

/**
 * The pixels of a scan at a scale of pixels per mm that are free sheet; of a scan of
 * the O1's board or a photo of the X1's bed, as the look says.
 */
export function freeSheet(
  photo: Rgba,
  scale: number,
  look: SheetLook = {},
): FreeSheet {
  const { bed } = look;
  const mat = bed
    ? null
    : look.ground === undefined
      ? matColour(photo, scale)
      : look.ground;
  let seen = mat ? withoutMat(photo, mat) : photo;
  // A scan shows no frame of a bed, and nothing holds the sheets down on the mat.
  const found = materialOf(seen, scale, bed, {
    bed: bed !== undefined,
    light: look.light === true,
  });
  const { width, height } = found.mask;
  const colours = coloursOf(seen, scale, width, height);
  // Each sheet with what lies inside its outline, used or not: its own colour is
  // that of most of it, and its free pixels are of that colour.
  const holes = holesOf(found.mask);
  const sheet = Uint8Array.from(
    found.mask.cells,
    (on, at) => on | (holes[at] as number),
  );
  const free = new Uint8Array(width * height);
  const paper: (readonly [number, number, number])[] = [];
  const owner = new Int32Array(width * height).fill(-1);
  const sheets = piecesOf({ cells: sheet, width, height }).map((outline) => ({
    outline,
    own: outline.filter((at) => found.mask.cells[at]),
  }));
  const even = bed ? evened(colours, sheets, width) : undefined;
  for (const { outline, own } of sheets) {
    for (const at of outline) {
      owner[at] = paper.length;
    }
    const [red, green, blue] = [0, 1, 2].map((channel) =>
      middleOf(colours, own, channel),
    ) as [number, number, number];
    paper.push([red, green, blue]);
    for (const at of own) {
      const distance =
        ((colours[at * 3] as number) - red) ** 2 +
        ((colours[at * 3 + 1] as number) - green) ** 2 +
        ((colours[at * 3 + 2] as number) - blue) ** 2;
      if (distance < SHEET_LIKE * SHEET_LIKE) {
        free[at] = 1;
      }
    }
  }
  if (bed) {
    // On the bed, a gap in a sheet that shows something lighter than it, as the walls
    // of the honeycomb through a hole or a holder on it, is none of the sheet, which
    // is all else, print, knots and burns alike; the bed beside it is clear, as on a scan.
    for (const gap of piecesOf({ cells: holes, width, height })) {
      const own = greyAt(
        paper[owner[gap[0] as number] as number] as readonly number[],
      );
      const lighter = gap.filter(
        (at) => greyAt(colours, at * 3) > own + BED_LIGHTER,
      ).length;
      if (lighter > BED_SHARE * gap.length) {
        for (const at of gap) {
          sheet[at] = 0;
        }
      }
    }
    seen = onSheets(photo, scale, { cells: sheet, width, height });
  }
  // A speck of another colour is dust, which stays free.
  const marks = Uint8Array.from(
    sheet,
    (on, at) => on & (1 - (free[at] as number)),
  );
  for (const speck of piecesOf({ cells: marks, width, height })) {
    if (speck.length <= DUST * MATERIAL_SCALE * MATERIAL_SCALE) {
      for (const at of speck) {
        free[at] = 1;
      }
    }
  }
  return {
    mask: { cells: free, width, height },
    sheet: { cells: sheet, width, height },
    colours,
    paper,
    owner,
    ...(even ? { even } : {}),
    seen,
  };
}

/**
 * The zone of the free sheet on a scan, less a margin in mm from its edges and from
 * everything used, as loops in mm from the corner of the scan, rounded to a hundredth.
 */
export function freeZone(
  photo: Rgba,
  scale: number,
  margin: number,
): Point[][] {
  return zoneOf(freeSheet(photo, scale).mask, margin).map((loop) =>
    loop.map(
      ([x, y]): Point => [Math.round(x * 100) / 100, Math.round(y * 100) / 100],
    ),
  );
}

/**
 * The zone of the free sheet on the scan of the C1 under the drawing, where the scan
 * lies, from its pixels; null where the drawing has no scan, or its pixels can't be
 * read.
 */
export function scanFreeZone(
  bed: Bed | undefined,
  pixels: (src: string) => Rgba | null,
  margin: number,
): Point[][] | null {
  const photo = bed?.photo;
  const image = photo?.camera === "scan" ? pixels(photo.src) : null;
  if (!(photo && image)) {
    return null;
  }
  return freeZone(image, image.width / photo.width, margin).map((loop) =>
    loop.map(
      ([x, y]): Point => [
        Math.round((x + photo.x) * 100) / 100,
        Math.round((y + photo.y) * 100) / 100,
      ],
    ),
  );
}
