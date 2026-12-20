/**
 * The boxes of the parts of a model near a place, from a grid of their cells, so that a
 * part looks only at the few parts round it, not at every part of a large model: the
 * test of each part against all the others took seconds for thousands of parts.
 *
 * Plain functions, which apart.ts and fit.ts take.
 */
import type { WorldBox } from "./aim.ts";

/** The most cells of the grid of nearBoxes that one box takes; a larger one is near every place. */
const WIDE_CELLS = 64;

/** How many cells the grid of nearBoxes reaches on each side of 0 on each axis, which its keys hold. */
const CELL_SPAN = 2 ** 16;

/** How many boxes nearBoxes looks through one by one, without a grid. */
const FEW_BOXES = 16;

/** The boxes near a place, from a grid of them: each that reaches into it, and maybe a few more. */
export interface NearBoxes {
  /** Their places in the list, in order. */
  within(min: readonly number[], max: readonly number[]): readonly number[];
  /** Whether one of them, by its place in the list, passes a test. */
  some(
    min: readonly number[],
    max: readonly number[],
    test: (at: number) => boolean,
  ): boolean;
}

/**
 * The boxes that may lie in a place: those whose cells of a grid of the boxes meet the
 * cells of the place, with a box over many cells or at no place everywhere. Any box
 * that reaches into the place is among them; the caller tests each closely. Cells as
 * large as the longest side of the middle box; a few boxes are all looked at.
 */
export function nearBoxes(boxes: readonly WorldBox[]): NearBoxes {
  const all = boxes.map((_, at) => at);
  if (boxes.length <= FEW_BOXES) {
    return { within: () => all, some: (_min, _max, test) => all.some(test) };
  }
  const sides = boxes
    .map((box) =>
      Math.max(
        box.max[0] - box.min[0],
        box.max[1] - box.min[1],
        box.max[2] - box.min[2],
      ),
    )
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const cell = Math.max(1, sides[Math.floor(sides.length / 2)] ?? 1);
  const cellOf = (value: number) => Math.floor(value / cell);
  const keyOf = (i: number, j: number, k: number) =>
    ((i + CELL_SPAN) * 2 * CELL_SPAN + (j + CELL_SPAN)) * 2 * CELL_SPAN +
    (k + CELL_SPAN);
  const cells = new Map<number, number[]>();
  const wide: number[] = [];
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  boxes.forEach((box, at) => {
    const from = box.min.map(cellOf);
    const to = box.max.map(cellOf);
    const count =
      ((to[0] as number) - (from[0] as number) + 1) *
      ((to[1] as number) - (from[1] as number) + 1) *
      ((to[2] as number) - (from[2] as number) + 1);
    // A box at no place, beyond the keys or over many cells is near every place.
    if (
      !(count <= WIDE_CELLS) ||
      [...from, ...to].some((value) => !(Math.abs(value) < CELL_SPAN))
    ) {
      wide.push(at);
      return;
    }
    for (const axis of [0, 1, 2]) {
      low[axis] = Math.min(low[axis] as number, from[axis] as number);
      high[axis] = Math.max(high[axis] as number, to[axis] as number);
    }
    for (let i = from[0] as number; i <= (to[0] as number); i += 1) {
      for (let j = from[1] as number; j <= (to[1] as number); j += 1) {
        for (let k = from[2] as number; k <= (to[2] as number); k += 1) {
          const key = keyOf(i, j, k);
          const list = cells.get(key);
          if (list) {
            list.push(at);
          } else {
            cells.set(key, [at]);
          }
        }
      }
    }
  });
  /**
   * Goes through the boxes of the cells of a place, a box as often as it has cells
   * there, until one passes; true for all boxes where the place has more cells than
   * the grid.
   */
  const through = (
    min: readonly number[],
    max: readonly number[],
    test: (at: number) => boolean,
  ): boolean | null => {
    const from = [0, 1, 2].map((axis) =>
      Math.max(low[axis] as number, cellOf(min[axis] as number)),
    );
    const to = [0, 1, 2].map((axis) =>
      Math.min(high[axis] as number, cellOf(max[axis] as number)),
    );
    const count = [0, 1, 2].reduce(
      (product, axis) =>
        product *
        Math.max(0, (to[axis] as number) - (from[axis] as number) + 1),
      1,
    );
    if (count > cells.size) {
      return null;
    }
    for (let i = from[0] as number; i <= (to[0] as number); i += 1) {
      for (let j = from[1] as number; j <= (to[1] as number); j += 1) {
        for (let k = from[2] as number; k <= (to[2] as number); k += 1) {
          for (const at of cells.get(keyOf(i, j, k)) ?? []) {
            if (test(at)) {
              return true;
            }
          }
        }
      }
    }
    return wide.some(test);
  };
  const seen = new Int32Array(boxes.length);
  let asked = 0;
  return {
    within(min, max) {
      asked += 1;
      const found: number[] = [];
      const whole = through(min, max, (at) => {
        if (seen[at] !== asked) {
          seen[at] = asked;
          found.push(at);
        }
        return false;
      });
      return whole === null ? all : found.sort((a, b) => a - b);
    },
    some: (min, max, test) => through(min, max, test) ?? all.some(test),
  };
}
