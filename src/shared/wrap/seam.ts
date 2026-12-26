/**
 * How well the ends of a picture that goes round a cup join: what changes across the
 * place where they meet, against what changes across the columns of the same picture
 * elsewhere, so that a picture is measured by its own measure, a quiet sky as strictly
 * as it shows a step and a dense forest as mildly as it hides one. Near a step of a
 * colour or a tone lies a wide step of the picture's tone; a line that breaks, such as a
 * horizon that jumps, lies in few rows. Plain functions on pixels in RGBA.
 */
import type { Pixels } from "../png.ts";
import { round } from "./pixels.ts";

/** How many blocks of rows a tone is measured in, from the top to the bottom, and how many a line, which may be thin. */
const TONE_BLOCKS = 32;
const LINE_BLOCKS = 128;

/** How many of the blocks tell a line that breaks: those where the join stands out most. */
const WORST = 4;

/** The rows that a picture is measured at, which a hundredth of its height shows on. */
const MEASURED = 512;

/** The widths on both sides of a column that are held against each other, in columns of a picture of MEASURED rows: a line, a detail and a tone. */
const LINE_REACHES = [1, 3] as const;
const TONE_REACH = 12;

/** The least step that anybody sees on a cup, of 255. */
const SEEN = 3;

/** How much higher than the steps right beside it a step is where a shape is cut off: what a brush, a lens or a font draws runs over a few columns. */
const ABRUPT = 1.5;

/** The least that cut-off shapes add to a column, as the mean over its rows, before anybody sees them. */
const CUT_OFF = 0.6;

/** How many times the step of the columns beside it a block counts at most. */
const MOST = 10;

/** How many other columns of the picture tell what is usual in it. */
const OTHERS = 96;

/** How far a join may stand out against the rest of its picture before somebody sees it. */
export const VISIBLE_FROM = 1.25;

/** How the ends of a picture join, each 1 where the join is as any other column of the picture, and more where it stands out. */
export interface Seam {
  /** By its tone and its colour, over a wide strip on both sides. */
  readonly tone: number;
  /** By its lines and its details, right at the join. */
  readonly line: number;
  /** Whether somebody who looks for it sees it. */
  readonly visible: boolean;
}

/** Sums of the columns of each block of rows, up to each column, for quick means of any width; the columns count round. */
interface Sums {
  readonly blocks: number;
  readonly width: number;
  readonly sums: Float64Array;
}

/** How many channels are measured: red, green, blue and alpha. */
const CHANNELS = 4;

/**
 * The picture as blocks of rows by columns, each the sum of what lies left of it, its
 * clear pixels as white; its rows moved so that the line of the join is upright.
 */
function sumsOf(pixels: Pixels, line: Int32Array | null, most: number): Sums {
  const { width, height, rgba } = pixels;
  const count = Math.min(most, height);
  const blocks = new Float64Array(count * width * CHANNELS);
  for (let y = 0; y < height; y += 1) {
    const block = Math.floor((y * count) / height);
    const share = count / height;
    const moved = line ? (line[y] as number) : 0;
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + round(x + moved, width)) * 4;
      const to = (block * width + x) * CHANNELS;
      const alpha = rgba[from + 3] as number;
      for (let channel = 0; channel < 3; channel += 1) {
        const value =
          ((rgba[from + channel] as number) * alpha) / 255 + 255 - alpha;
        blocks[to + channel] = (blocks[to + channel] as number) + value * share;
      }
      blocks[to + 3] = (blocks[to + 3] as number) + alpha * share;
    }
  }
  const sums = new Float64Array(count * (width + 1) * CHANNELS);
  for (let block = 0; block < count; block += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (block * (width + 1) + x) * CHANNELS;
      const from = (block * width + x) * CHANNELS;
      for (let channel = 0; channel < CHANNELS; channel += 1) {
        sums[at + CHANNELS + channel] =
          (sums[at + channel] as number) + (blocks[from + channel] as number);
      }
    }
  }
  return { blocks: count, width, sums };
}

/** The sum of a block over some columns from one on, which count round. */
function sumFrom(
  { width, sums }: Sums,
  block: number,
  channel: number,
  from: number,
  count: number,
): number {
  const row = block * (width + 1);
  const at = (x: number) => sums[(row + x) * CHANNELS + channel] as number;
  const start = round(from, width);
  const end = start + count;
  return end <= width
    ? at(end) - at(start)
    : at(width) - at(start) + at(end - width);
}

/** The step across a column in a block: how far the means of what lies left and right of it are apart, over all channels. */
function stepAt(
  sums: Sums,
  block: number,
  column: number,
  reach: number,
): number {
  let sum = 0;
  for (let channel = 0; channel < CHANNELS; channel += 1) {
    const by =
      sumFrom(sums, block, channel, column, reach) -
      sumFrom(sums, block, channel, column - reach, reach);
    sum += (by / reach) ** 2;
  }
  return Math.sqrt(sum);
}

/** The value below which a share of some values lie. */
function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * share)] as number;
}

/**
 * How much a column stands out: in each block its step against those of the columns
 * near it, as the mean over all blocks, for a step that runs from the top to the bottom,
 * and as that of the worst few of them, for a line that breaks.
 */
function standsOut(
  sums: Sums,
  column: number,
  reach: number,
): { mean: number; worst: number } {
  const blocks: number[] = [];
  for (let block = 0; block < sums.blocks; block += 1) {
    const near: number[] = [];
    for (let away = 2; away <= 9; away += 1) {
      near.push(
        stepAt(sums, block, column - away * (reach + 1), reach),
        stepAt(sums, block, column + away * (reach + 1), reach),
      );
    }
    blocks.push(
      Math.min(
        MOST,
        stepAt(sums, block, column, reach) / (SEEN + quantile(near, 0.75)),
      ),
    );
  }
  blocks.sort((a, b) => b - a);
  const mean = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  return { mean: mean(blocks), worst: mean(blocks.slice(0, WORST)) };
}

/** How much of what a column of a picture shows ends right at it, as a leaf that is cut off does, as the mean over its rows, along the line of the join. */
function cutOff(
  { width, height, rgba }: Pixels,
  column: number,
  line: Int32Array | null,
): number {
  let sum = 0;
  for (let y = 0; y < height; y += 1) {
    const at = column + (line ? (line[y] as number) : 0);
    const step = (x: number) => {
      const left = (y * width + round(x - 1, width)) * 4;
      const right = (y * width + round(x, width)) * 4;
      let square = 0;
      for (let channel = 0; channel < 4; channel += 1) {
        square +=
          ((rgba[left + channel] as number) -
            (rgba[right + channel] as number)) **
          2;
      }
      return Math.sqrt(square);
    };
    sum += Math.max(
      0,
      step(at) - ABRUPT * Math.max(step(at - 1), step(at + 1)) - 2 * SEEN,
    );
  }
  return sum / height;
}

/** Pixels with a whole number of them made one, their mean, where a picture has more rows than are measured. */
function measured(pixels: Pixels): { pixels: Pixels; by: number } {
  const by = Math.max(1, Math.floor(pixels.height / MEASURED));
  if (by === 1) {
    return { pixels, by };
  }
  const width = Math.floor(pixels.width / by);
  const height = Math.floor(pixels.height / by);
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        let sum = 0;
        for (let dy = 0; dy < by; dy += 1) {
          for (let dx = 0; dx < by; dx += 1) {
            sum += pixels.rgba[
              ((y * by + dy) * pixels.width + x * by + dx) * 4 + channel
            ] as number;
          }
        }
        rgba[(y * width + x) * 4 + channel] = Math.round(sum / (by * by));
      }
    }
  }
  return { pixels: { width, height, rgba }, by };
}

/**
 * How a picture that goes round joins at a column, its ends unless told, or along a line
 * that is so many columns to the right of it in each row: measured at the join and, the
 * same way, at columns all round the picture.
 */
export function seamAt(
  picture: Pixels,
  column = 0,
  line: Int32Array | null = null,
): Seam {
  const { pixels, by } = measured(picture);
  const moved =
    line === null
      ? null
      : Int32Array.from({ length: pixels.height }, (_, y) =>
          Math.round((line[y * by] as number) / by),
        );
  const at = Math.round(column / by);
  const others = Array.from({ length: OTHERS }, (_, step) =>
    Math.round(at + ((step + 1) * pixels.width) / (OTHERS + 1)),
  );
  const against = (sums: Sums, reach: number) => {
    const here = standsOut(sums, at, reach);
    const there = others.map((column) => standsOut(sums, column, reach));
    // What nearly every other column stays under is what the picture hides.
    const usual = (least: number, values: readonly number[]) =>
      Math.max(least, quantile(values, 0.95));
    return Math.max(
      here.mean /
        usual(
          0.5,
          there.map(({ mean }) => mean),
        ),
      here.worst /
        usual(
          1,
          there.map(({ worst }) => worst),
        ),
    );
  };
  const tidy = (value: number) => Math.round(value * 100) / 100;
  const lines = sumsOf(pixels, moved, LINE_BLOCKS);
  // At the picture's own pixels, as a mean of a few blurs what is cut off.
  const cut =
    cutOff(picture, column, line) /
    Math.max(
      CUT_OFF,
      quantile(
        others.map((other) => cutOff(picture, other * by, line)),
        0.95,
      ),
    );
  const broken = tidy(
    Math.max(cut, ...LINE_REACHES.map((reach) => against(lines, reach))),
  );
  const tone = tidy(against(sumsOf(pixels, moved, TONE_BLOCKS), TONE_REACH));
  return {
    tone,
    line: broken,
    visible: Math.max(tone, broken) > VISIBLE_FROM,
  };
}
