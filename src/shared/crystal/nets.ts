/**
 * The bodies of a crystal as a closed mesh, for software that makes its own points of
 * a model, as xTool Studio does of an STL, an OBJ, a 3MF, an AMF or a GLB: the columns
 * of every object filled into a grid of little cubes, a sheet of no depth one cube
 * thick, and the surface between full and empty cubes drawn as a surface net, its
 * corners smoothed a little. In mm, turned as the PLY is: front face up. Plain
 * functions, for the thread of the work.
 */
import type { Block, Piece } from "./columns.ts";
import type { Mesh } from "./mesh.ts";

/** The most cubes along a side of the grid, so that a mesh stays of a size that software opens. */
export const MOST_CUBES = 300;

/** A grid of cubes over a box of the block, each full or empty. */
interface Voxels {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly full: Uint8Array;
}

/** The box of the pieces on the front of the block, in mm. */
function frontBox(
  pieces: readonly Piece[],
): [number, number, number, number] | null {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const piece of pieces) {
    const { grid } = piece.columns;
    if (piece.columns.spans.length > 0) {
      left = Math.min(left, grid.x);
      top = Math.min(top, grid.y);
      right = Math.max(right, grid.x + grid.columns * grid.pitch);
      bottom = Math.max(bottom, grid.y + grid.rows * grid.pitch);
    }
    const cloud = piece.cloud ?? new Float32Array(0);
    for (let at = 0; at < cloud.length; at += 3) {
      left = Math.min(left, cloud[at] as number);
      right = Math.max(right, cloud[at] as number);
      top = Math.min(top, cloud[at + 1] as number);
      bottom = Math.max(bottom, cloud[at + 1] as number);
    }
  }
  return left < right && top < bottom ? [left, top, right, bottom] : null;
}

/** The pieces filled into a grid of cubes `size` mm, with an empty cube round them. */
function voxelsOf(
  block: Block,
  pieces: readonly Piece[],
  size: number,
): Voxels | null {
  const box = frontBox(pieces);
  if (!box) {
    return null;
  }
  const x = box[0] - size;
  const y = box[1] - size;
  const nx = Math.ceil((box[2] - box[0]) / size) + 3;
  const ny = Math.ceil((box[3] - box[1]) / size) + 3;
  const nz = Math.ceil(block.depth / size) + 3;
  const full = new Uint8Array(nx * ny * nz);
  const mark = (i: number, j: number, k: number) => {
    if (i > 0 && j > 0 && k > 0 && i < nx - 1 && j < ny - 1 && k < nz - 1) {
      full[(k * ny + j) * nx + i] = 1;
    }
  };
  for (const piece of pieces) {
    const { grid, start, spans } = piece.columns;
    for (let j = 1; j < ny - 1; j += 1) {
      const row = Math.floor((y + (j + 0.5) * size - grid.y) / grid.pitch);
      if (row < 0 || row >= grid.rows) {
        continue;
      }
      for (let i = 1; i < nx - 1; i += 1) {
        const column = Math.floor((x + (i + 0.5) * size - grid.x) / grid.pitch);
        if (column < 0 || column >= grid.columns) {
          continue;
        }
        const cell = row * grid.columns + column;
        for (
          let at = start[cell] as number;
          at < (start[cell + 1] as number);
          at += 1
        ) {
          // Cube k holds the depths from (k - 1) to k cubes, so that a span ends with the
          // cube that its back reaches; a sheet takes its one.
          const first = Math.floor((spans[at * 2] as number) / size) + 1;
          const last = Math.max(
            first,
            Math.ceil((spans[at * 2 + 1] as number) / size),
          );
          for (let k = first; k <= last; k += 1) {
            mark(i, j, k);
          }
        }
      }
    }
    const cloud = piece.cloud ?? new Float32Array(0);
    for (let at = 0; at < cloud.length; at += 3) {
      mark(
        Math.floor(((cloud[at] as number) - x) / size),
        Math.floor(((cloud[at + 1] as number) - y) / size),
        Math.floor((cloud[at + 2] as number) / size) + 1,
      );
    }
  }
  return { x, y, size, nx, ny, nz, full };
}

/** The size of a cube for the pieces: their pitch, or larger where the grid would have more than MOST_CUBES on a side. */
export function cubeSize(block: Block, pieces: readonly Piece[]): number {
  const box = frontBox(pieces);
  const longest = box
    ? Math.max(box[2] - box[0], box[3] - box[1], block.depth)
    : block.depth;
  return Math.max(block.pitch, longest / MOST_CUBES);
}

/**
 * The closed mesh of the pieces of a crystal, front face up as the PLY: a surface net
 * of the grid of cubes, its corners smoothed twice; null where nothing is in it.
 */
export function crystalMesh(
  block: Block,
  pieces: readonly Piece[],
  size = cubeSize(block, pieces),
): Mesh | null {
  const voxels = voxelsOf(block, pieces, size);
  if (!voxels) {
    return null;
  }
  const { nx, ny, nz, full } = voxels;
  const at = (i: number, j: number, k: number) =>
    full[(k * ny + j) * nx + i] as number;
  // A corner of the net in each cell of 2 × 2 × 2 cubes whose cubes differ, in the middle of where they change.
  const corner = new Map<number, number>();
  const positions: number[] = [];
  for (let k = 0; k < nz - 1; k += 1) {
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        let sum = 0;
        for (let n = 0; n < 8; n += 1) {
          sum += at(i + (n & 1), j + ((n >> 1) & 1), k + ((n >> 2) & 1));
        }
        if (sum === 0 || sum === 8) {
          continue;
        }
        corner.set((k * ny + j) * nx + i, positions.length / 3);
        positions.push(i + 1, j + 1, k + 1);
      }
    }
  }
  // A face of four corners round each edge between a full cube and an empty one, the
  // edges from the empty cubes round the grid too; two cubes of that round are both empty.
  const triangles: number[] = [];
  const cellOf = (i: number, j: number, k: number) =>
    corner.get((k * ny + j) * nx + i) as number;
  for (let k = 0; k < nz - 1; k += 1) {
    for (let j = 0; j < ny - 1; j += 1) {
      for (let i = 0; i < nx - 1; i += 1) {
        const here = at(i, j, k);
        for (const axis of [0, 1, 2]) {
          const [di, dj, dk] = [
            axis === 0 ? 1 : 0,
            axis === 1 ? 1 : 0,
            axis === 2 ? 1 : 0,
          ];
          const there = at(i + di, j + dj, k + dk);
          if (here === there) {
            continue;
          }
          // The four cells round the edge between the two cubes.
          const quad =
            axis === 0
              ? [
                  cellOf(i, j - 1, k - 1),
                  cellOf(i, j, k - 1),
                  cellOf(i, j, k),
                  cellOf(i, j - 1, k),
                ]
              : axis === 1
                ? [
                    cellOf(i - 1, j, k - 1),
                    cellOf(i - 1, j, k),
                    cellOf(i, j, k),
                    cellOf(i, j, k - 1),
                  ]
                : [
                    cellOf(i - 1, j - 1, k),
                    cellOf(i, j - 1, k),
                    cellOf(i, j, k),
                    cellOf(i - 1, j, k),
                  ];
          const [a, b, c, d] = (here ? quad : [...quad].reverse()) as [
            number,
            number,
            number,
            number,
          ];
          triangles.push(a, b, c, a, c, d);
        }
      }
    }
  }
  // Each corner twice to the middle of its neighbours, so that the steps of the cubes soften.
  const neighbours: number[][] = Array.from(
    { length: positions.length / 3 },
    () => [],
  );
  for (let face = 0; face < triangles.length; face += 3) {
    for (let side = 0; side < 3; side += 1) {
      const from = triangles[face + side] as number;
      const to = triangles[face + ((side + 1) % 3)] as number;
      (neighbours[from] as number[]).push(to);
      (neighbours[to] as number[]).push(from);
    }
  }
  let smooth = Float64Array.from(positions);
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float64Array(smooth.length);
    neighbours.forEach((list, vertex) => {
      for (let axis = 0; axis < 3; axis += 1) {
        const mean =
          list.reduce(
            (sum, other) => sum + (smooth[other * 3 + axis] as number),
            0,
          ) / list.length;
        const own = positions[vertex * 3 + axis] as number;
        // Never out of its own cell, so that the net stays where the cubes are.
        next[vertex * 3 + axis] = Math.min(
          own + 0.5,
          Math.max(own - 0.5, mean),
        );
      }
    });
    smooth = next;
  }
  const out = new Float32Array(smooth.length);
  for (let vertex = 0; vertex < smooth.length; vertex += 3) {
    // The middle of a cube i lies at x + (i + 0.5) size; a corner of the net at a cube's middle + 0.5.
    const x = voxels.x + (smooth[vertex] as number) * size;
    const y = voxels.y + (smooth[vertex + 1] as number) * size;
    const z = ((smooth[vertex + 2] as number) - 1) * size;
    out[vertex] = x;
    out[vertex + 1] = block.height - y;
    out[vertex + 2] = block.depth - z;
  }
  return { positions: out, triangles: Uint32Array.from(triangles) };
}
