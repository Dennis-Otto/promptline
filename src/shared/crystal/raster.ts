/**
 * The cells of a grid on the front of a crystal that an object covers: the area inside
 * its closed outlines, by the rule of non-zero winding as a font fills its letters, and
 * the band along its lines as wide as their stroke. Plain functions of the outlines in
 * mm, so that the thread of the work, the page and the tests fill alike.
 */
import type { Point } from "../document/region.ts";

/** A grid of square cells in mm, from its top left corner, row after row. */
export interface Grid {
  readonly x: number;
  readonly y: number;
  readonly columns: number;
  readonly rows: number;
  /** The side of a cell. */
  readonly pitch: number;
}

/** The grid of a box, its cells of the pitch, aligned to the corner (0, 0) of the front. */
export function gridOver(
  box: { x: number; y: number; width: number; height: number },
  pitch: number,
): Grid {
  const left = Math.floor(box.x / pitch);
  const top = Math.floor(box.y / pitch);
  const right = Math.ceil((box.x + box.width) / pitch);
  const bottom = Math.ceil((box.y + box.height) / pitch);
  return {
    x: left * pitch,
    y: top * pitch,
    columns: Math.max(1, right - left),
    rows: Math.max(1, bottom - top),
    pitch,
  };
}

/** The crossings of the edges of loops with the middle of each row: x and the turn of the edge. */
function crossings(
  grid: Grid,
  loops: readonly (readonly Point[])[],
): (readonly [number, number])[][] {
  const rows: (readonly [number, number])[][] = Array.from(
    { length: grid.rows },
    () => [],
  );
  for (const loop of loops) {
    for (let at = 0; at < loop.length; at += 1) {
      const [x0, y0] = loop[at] as Point;
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      if (y0 === y1) {
        continue;
      }
      const turn = y1 > y0 ? 1 : -1;
      const low = Math.min(y0, y1);
      const high = Math.max(y0, y1);
      // The rows whose middle lies in [low, high).
      const first = Math.max(0, Math.ceil((low - grid.y) / grid.pitch - 0.5));
      const last = Math.min(
        grid.rows - 1,
        Math.ceil((high - grid.y) / grid.pitch - 0.5) - 1,
      );
      for (let row = first; row <= last; row += 1) {
        const y = grid.y + (row + 0.5) * grid.pitch;
        const x = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
        (rows[row] as (readonly [number, number])[]).push([x, turn]);
      }
    }
  }
  return rows;
}

/**
 * The cells whose middles lie inside the loops, 1 each, by non-zero winding: the holes
 * of letters, which turn the other way, stay clear, and shapes that overlap fill once.
 */
export function filled(
  grid: Grid,
  loops: readonly (readonly Point[])[],
  into: Uint8Array = new Uint8Array(grid.columns * grid.rows),
): Uint8Array {
  crossings(grid, loops).forEach((row, at) => {
    row.sort((a, b) => a[0] - b[0]);
    let winding = 0;
    for (let index = 0; index < row.length - 1; index += 1) {
      winding += (row[index] as readonly [number, number])[1];
      if (winding === 0) {
        continue;
      }
      const from = (row[index] as readonly [number, number])[0];
      const to = (row[index + 1] as readonly [number, number])[0];
      // The cells whose middle lies in [from, to).
      const first = Math.max(0, Math.ceil((from - grid.x) / grid.pitch - 0.5));
      const last = Math.min(
        grid.columns - 1,
        Math.ceil((to - grid.x) / grid.pitch - 0.5) - 1,
      );
      into.fill(1, at * grid.columns + first, at * grid.columns + last + 1);
    }
  });
  return into;
}

/**
 * The cells whose middles lie within half the width of the lines, 1 each; at least
 * half a cell, so that a hairline still takes a row of cells.
 */
export function stroked(
  grid: Grid,
  lines: readonly (readonly Point[])[],
  width: number,
  into: Uint8Array = new Uint8Array(grid.columns * grid.rows),
): Uint8Array {
  const half = Math.max(width, grid.pitch) / 2;
  for (const line of lines) {
    for (let at = 0; at + 1 < line.length; at += 1) {
      const [x0, y0] = line[at] as Point;
      const [x1, y1] = line[at + 1] as Point;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const length = dx * dx + dy * dy;
      const first = Math.max(
        0,
        Math.floor((Math.min(x0, x1) - half - grid.x) / grid.pitch),
      );
      const last = Math.min(
        grid.columns - 1,
        Math.floor((Math.max(x0, x1) + half - grid.x) / grid.pitch),
      );
      const top = Math.max(
        0,
        Math.floor((Math.min(y0, y1) - half - grid.y) / grid.pitch),
      );
      const bottom = Math.min(
        grid.rows - 1,
        Math.floor((Math.max(y0, y1) + half - grid.y) / grid.pitch),
      );
      for (let row = top; row <= bottom; row += 1) {
        const y = grid.y + (row + 0.5) * grid.pitch;
        for (let column = first; column <= last; column += 1) {
          const x = grid.x + (column + 0.5) * grid.pitch;
          const along =
            length === 0
              ? 0
              : Math.min(
                  1,
                  Math.max(0, ((x - x0) * dx + (y - y0) * dy) / length),
                );
          if (Math.hypot(x - x0 - along * dx, y - y0 - along * dy) <= half) {
            into[row * grid.columns + column] = 1;
          }
        }
      }
    }
  }
  return into;
}

/**
 * How far each covered cell lies from the nearest cell that isn't, in cells, by two
 * passes of the chamfer distance (3 straight, 4 across, divided by 3): 0 outside.
 */
export function distanceInside(grid: Grid, cover: Uint8Array): Float32Array {
  const { columns, rows } = grid;
  const far = 1e9;
  const distance = new Float32Array(columns * rows);
  for (let at = 0; at < distance.length; at += 1) {
    distance[at] = cover[at] ? far : 0;
  }
  const at = (column: number, row: number) =>
    column < 0 || row < 0 || column >= columns || row >= rows
      ? 0
      : (distance[row * columns + column] as number);
  const relax = (column: number, row: number, steps: readonly number[][]) => {
    const index = row * columns + column;
    let best = distance[index] as number;
    for (const [dc, dr, cost] of steps) {
      best = Math.min(
        best,
        at(column + (dc as number), row + (dr as number)) + (cost as number),
      );
    }
    distance[index] = best;
  };
  const before = [
    [-1, 0, 3],
    [0, -1, 3],
    [-1, -1, 4],
    [1, -1, 4],
  ];
  const after = [
    [1, 0, 3],
    [0, 1, 3],
    [1, 1, 4],
    [-1, 1, 4],
  ];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      relax(column, row, before);
    }
  }
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = columns - 1; column >= 0; column -= 1) {
      relax(column, row, after);
    }
  }
  for (let index = 0; index < distance.length; index += 1) {
    distance[index] = (distance[index] as number) / 3;
  }
  return distance;
}
