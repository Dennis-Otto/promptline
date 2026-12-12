/**
 * The O1's scan of its board, as xTool Studio keeps it: the board seen from above at 10
 * pixels per mm, with 5 mm beyond each of its edges. Cut to the board and its grey left
 * out, what lies on it is found as on a scan of the C1.
 */
import type { Rgba } from "./lens.ts";

/** The margin of xTool Studio's scan beyond each edge of the board, in mm. */
export const BOARD_MARGIN = 5;

/** The width of each board of the O1, in mm. */
export const BOARD_WIDTH = 330;

/** The boards of the O1, by the id of their machine, and how long each is in mm. */
export const BOARD_HEIGHTS = { o1: 420, "o1-small": 122 } as const;
export type O1Board = keyof typeof BOARD_HEIGHTS;

/** The pixels per mm of a scan of a board, as wide as the board and its margins. */
export function boardScale(image: Pick<Rgba, "width">): number {
  return image.width / (BOARD_WIDTH + 2 * BOARD_MARGIN);
}

/** The board that a scan is of: the one nearer its height. */
export function boardOf(image: Pick<Rgba, "width" | "height">): O1Board {
  const height = image.height / boardScale(image) - 2 * BOARD_MARGIN;
  const { o1, "o1-small": small } = BOARD_HEIGHTS;
  return Math.abs(height - o1) < Math.abs(height - small) ? "o1" : "o1-small";
}

/** The scan cut to the board, its margins left out; null where it is no wider than them. */
export function boardCrop(image: Rgba): Rgba | null {
  const margin = Math.round(BOARD_MARGIN * boardScale(image));
  const width = image.width - 2 * margin;
  const height = image.height - 2 * margin;
  if (width <= 0 || height <= 0) {
    return null;
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const from = ((row + margin) * image.width + margin) * 4;
    data.set(image.data.subarray(from, from + width * 4), row * width * 4);
  }
  return { data, width, height };
}

/** The ring along the edges of the board where its grey is measured, in mm from them. */
const RING = [3, 13] as const;

/**
 * The grey of the bare board on a scan cut to it, at `scale` pixels per mm: the middle
 * colour of a ring along its edges, where less material lies than bare board.
 */
export function boardColour(
  image: Rgba,
  scale: number,
): readonly [number, number, number] {
  const counts = [0, 1, 2].map(() => new Uint32Array(256));
  let samples = 0;
  const [near, far] = RING.map((mm) => Math.round(mm * scale)) as [
    number,
    number,
  ];
  for (let y = 0; y < image.height; y += 2) {
    for (let x = 0; x < image.width; x += 2) {
      const edge = Math.min(x, y, image.width - 1 - x, image.height - 1 - y);
      if (edge >= near && edge <= far) {
        const at = (y * image.width + x) * 4;
        for (const channel of [0, 1, 2]) {
          const histogram = counts[channel] as Uint32Array;
          const value = image.data[at + channel] as number;
          histogram[value] = (histogram[value] as number) + 1;
        }
        samples += 1;
      }
    }
  }
  const middle = (histogram: Uint32Array) => {
    let value = 0;
    let seen = histogram[0] as number;
    while (seen * 2 < samples) {
      value += 1;
      seen += histogram[value] as number;
    }
    return value;
  };
  return [
    middle(counts[0] as Uint32Array),
    middle(counts[1] as Uint32Array),
    middle(counts[2] as Uint32Array),
  ];
}
