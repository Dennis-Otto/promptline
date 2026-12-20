/**
 * A picture made a closed model of 3D here on the computer, by TripoSR: its subject cut
 * out and laid on grey, as the model learned it, in a square of 512 pixels; the three
 * planes of features that the model sees in it, sampled at points of space; and where
 * the density that its decoder gives there crosses its threshold, a surface net, turned
 * from the frame of the model into that of Promptline. Plain functions, for the worker
 * of the window and for the tests.
 */
import { clearedBackground } from "../document/background.ts";
import { hasClearBackground, type Pixels } from "../png.ts";
import type { Mesh } from "./mesh.ts";

/** The side of the square picture that TripoSR takes, in pixels. */
export const TRIPOSR_SIZE = 512;

/** The share of the side of that square that the subject fills, as TripoSR's own run does. */
export const SUBJECT_SHARE = 0.85;

/** The planes of features that TripoSR makes of a picture: how many, of how many channels, of how many cells on a side. */
export const PLANES = { count: 3, channels: 40, size: 64 } as const;

/** The features of a point: the channels of the three planes, one after the other. */
export const FEATURES = PLANES.count * PLANES.channels;

/** Half the side of the cube of space that the planes span, in the units of the model. */
export const RADIUS = 0.87;

/** The density at which space is inside the model, as TripoSR draws its surface. */
export const THRESHOLD = 25;

/** The least alpha of a pixel of the subject, in 0 to 255. */
export const SUBJECT_ALPHA = 16;

/** The grey that the subject lies on, as the model learned it: white would grow geometry behind it. */
const GREY = 0.5;

/**
 * The picture as TripoSR takes it: its subject, the pixels of an alpha of at least
 * SUBJECT_ALPHA, in the middle of a square that it fills to SUBJECT_SHARE, laid on
 * grey, made 512 pixels square; RGB in 0 to 1, a plane for each channel. Null where
 * no pixel is of the subject.
 */
export function triposrInput(pixels: Pixels): Float32Array | null {
  const { width, height, rgba } = pixels;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((rgba[(y * width + x) * 4 + 3] as number) >= SUBJECT_ALPHA) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) {
    return null;
  }
  const [w, h] = [right - left + 1, bottom - top + 1];
  // The square round the subject, with grey round it, of a side that it fills to its share.
  const side = Math.max(Math.round(Math.max(w, h) / SUBJECT_SHARE), 1);
  const [dx, dy] = [
    left - Math.floor((side - w) / 2),
    top - Math.floor((side - h) / 2),
  ];
  const square = new Float32Array(side * side * 3).fill(GREY);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const from = ((top + y) * width + left + x) * 4;
      const alpha = (rgba[from + 3] as number) / 255;
      const to = ((top + y - dy) * side + left + x - dx) * 3;
      for (let channel = 0; channel < 3; channel += 1) {
        square[to + channel] =
          ((rgba[from + channel] as number) / 255) * alpha + (1 - alpha) * GREY;
      }
    }
  }
  return resized(square, side, side, TRIPOSR_SIZE, TRIPOSR_SIZE);
}

/**
 * The weights of the pixels of a row that make each of `out` pixels, from `inside`
 * pixels: a triangle as wide as the step where the picture shrinks, so that each pixel
 * of it counts, else one pixel wide; as torch makes a picture smaller with antialias.
 */
function weightsOf(
  inside: number,
  out: number,
): { from: Int32Array; to: Int32Array; weights: Float32Array[] } {
  const scale = inside / out;
  const reach = Math.max(scale, 1);
  const from = new Int32Array(out);
  const to = new Int32Array(out);
  const weights: Float32Array[] = [];
  for (let at = 0; at < out; at += 1) {
    const centre = (at + 0.5) * scale;
    const first = Math.max(Math.floor(centre - reach), 0);
    const last = Math.min(Math.ceil(centre + reach), inside - 1);
    const row = new Float32Array(last - first + 1);
    let sum = 0;
    for (let pixel = first; pixel <= last; pixel += 1) {
      const weight = Math.max(0, 1 - Math.abs(pixel + 0.5 - centre) / reach);
      row[pixel - first] = weight;
      sum += weight;
    }
    for (let index = 0; index < row.length; index += 1) {
      row[index] = (row[index] as number) / sum;
    }
    from[at] = first;
    to[at] = last;
    weights.push(row);
  }
  return { from, to, weights };
}

/**
 * A picture of `channels` channels, a pixel after the other, made `width` by
 * `height` pixels, a plane for each channel.
 */
export function resized(
  pixels: Float32Array,
  inWidth: number,
  inHeight: number,
  width: number,
  height: number,
  channels = 3,
): Float32Array {
  const rows = weightsOf(inWidth, width);
  const columns = weightsOf(inHeight, height);
  // Across first, into rows of the new width, then down.
  const across = new Float32Array(inHeight * width * channels);
  for (let y = 0; y < inHeight; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const row = rows.weights[x] as Float32Array;
      const first = rows.from[x] as number;
      for (let channel = 0; channel < channels; channel += 1) {
        let sum = 0;
        for (let pixel = first; pixel <= (rows.to[x] as number); pixel += 1) {
          sum +=
            (pixels[(y * inWidth + pixel) * channels + channel] as number) *
            (row[pixel - first] as number);
        }
        across[(y * width + x) * channels + channel] = sum;
      }
    }
  }
  const planes = new Float32Array(channels * width * height);
  for (let y = 0; y < height; y += 1) {
    const column = columns.weights[y] as Float32Array;
    const first = columns.from[y] as number;
    for (let x = 0; x < width; x += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        let sum = 0;
        for (
          let pixel = first;
          pixel <= (columns.to[y] as number);
          pixel += 1
        ) {
          sum +=
            (across[(pixel * width + x) * channels + channel] as number) *
            (column[pixel - first] as number);
        }
        planes[(channel * height + y) * width + x] = sum;
      }
    }
  }
  return planes;
}

/**
 * The features of points of space, x, y and z of each in the units of the model, for
 * the decoder: each of the three planes, of x and y, x and z, y and z, sampled between
 * its four nearest cells, nothing beyond its edge, as grid_sample does without aligned
 * corners; its channels one after the other, the planes in that order.
 */
export function triplaneFeatures(
  planes: Float32Array,
  points: Float32Array,
): Float32Array {
  const { channels, size } = PLANES;
  const count = points.length / 3;
  const features = new Float32Array(count * FEATURES);
  const cells = size * size;
  for (let point = 0; point < count; point += 1) {
    const at = [0, 1, 2].map(
      (axis) => (points[point * 3 + axis] as number) / RADIUS,
    ) as [number, number, number];
    for (let plane = 0; plane < 3; plane += 1) {
      const [u, v] =
        plane === 0
          ? [at[0], at[1]]
          : plane === 1
            ? [at[0], at[2]]
            : [at[1], at[2]];
      const x = ((u + 1) * size - 1) / 2;
      const y = ((v + 1) * size - 1) / 2;
      const [x0, y0] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - x0, y - y0];
      const base = plane * channels * cells;
      const out = point * FEATURES + plane * channels;
      for (const [cx, cy, weight] of [
        [x0, y0, (1 - fx) * (1 - fy)],
        [x0 + 1, y0, fx * (1 - fy)],
        [x0, y0 + 1, (1 - fx) * fy],
        [x0 + 1, y0 + 1, fx * fy],
      ] as const) {
        if (weight === 0 || cx < 0 || cy < 0 || cx >= size || cy >= size) {
          continue;
        }
        const cell = base + cy * size + cx;
        for (let channel = 0; channel < channels; channel += 1) {
          features[out + channel] =
            (features[out + channel] as number) +
            (planes[cell + channel * cells] as number) * weight;
        }
      }
    }
  }
  return features;
}

/** The density of the model at points of space, x, y and z of each: the decoder over their features. */
export type DensityAt = (points: Float32Array) => Promise<Float32Array>;

/** A grid of points over the cube of the model, `side` on each axis, and how far inside each is: its density less the threshold. */
export interface Field3 {
  readonly side: number;
  readonly level: Float32Array;
}

/** The points of the grid that `indices` name, x, y and z of each in the units of the model. */
function gridPoints(
  side: number,
  indices: Uint32Array | number[],
): Float32Array {
  const points = new Float32Array(indices.length * 3);
  const step = (2 * RADIUS) / (side - 1);
  indices.forEach((index, at) => {
    points[at * 3] = -RADIUS + (index % side) * step;
    points[at * 3 + 1] = -RADIUS + (Math.floor(index / side) % side) * step;
    points[at * 3 + 2] = -RADIUS + Math.floor(index / side / side) * step;
  });
  return points;
}

/** The densities of the points of a grid that `indices` name, asked in pieces of `chunk`, less the threshold. */
async function levelsOf(
  densityAt: DensityAt,
  side: number,
  indices: Uint32Array,
  chunk: number,
  done: (count: number) => void,
): Promise<Float32Array> {
  const levels = new Float32Array(indices.length);
  for (let start = 0; start < indices.length; start += chunk) {
    const part = indices.subarray(
      start,
      Math.min(start + chunk, indices.length),
    );
    const densities = await densityAt(gridPoints(side, part));
    for (let at = 0; at < part.length; at += 1) {
      levels[start + at] = (densities[at] as number) - THRESHOLD;
    }
    done(part.length);
  }
  return levels;
}

/** How a field is sampled: cells of the coarse grid on a side, how many fine cells each holds on a side, and the points asked at once. */
export interface FieldSteps {
  readonly coarse: number;
  readonly fine: number;
  readonly chunk: number;
}

/** The share of the work of a field that its coarse grid is, as the bar shows it. */
const COARSE_SHARE = 0.25;

/** The steps of TripoSR's own surface, 256 cells on a side, near the surface only. */
export const FIELD_STEPS: FieldSteps = { coarse: 64, fine: 4, chunk: 65_536 };

/**
 * The field of the model on a fine grid: the density on a coarse grid first, then on
 * the fine one only in the coarse cells through which the surface passes and in those
 * round them, elsewhere as the coarse one gives it, which is all inside or all outside
 * there; the points on the faces of the cube outside, so that the surface closes.
 * `progress` hears the share of the points done.
 */
export async function sampleField(
  densityAt: DensityAt,
  steps: FieldSteps = FIELD_STEPS,
  progress: (share: number) => void = () => {},
): Promise<Field3> {
  const { coarse, fine, chunk } = steps;
  const n = coarse + 1;
  const all = Uint32Array.from({ length: n * n * n }, (_, index) => index);
  // The coarse grid is the first quarter of the work, the fine one the rest.
  let asked = 0;
  const rough = await levelsOf(densityAt, n, all, chunk, (count) => {
    asked += count;
    progress((COARSE_SHARE * asked) / all.length);
  });
  const roughAt = (i: number, j: number, k: number) =>
    rough[(k * n + j) * n + i] as number;
  // The coarse cells through which the surface passes, and those round them.
  const through = new Uint8Array(coarse * coarse * coarse);
  for (let k = 0; k < coarse; k += 1) {
    for (let j = 0; j < coarse; j += 1) {
      for (let i = 0; i < coarse; i += 1) {
        let inside = 0;
        for (let corner = 0; corner < 8; corner += 1) {
          if (
            roughAt(
              i + (corner & 1),
              j + ((corner >> 1) & 1),
              k + (corner >> 2),
            ) > 0
          ) {
            inside += 1;
          }
        }
        if (inside === 0 || inside === 8) {
          continue;
        }
        for (
          let c = Math.max(k - 1, 0);
          c <= Math.min(k + 1, coarse - 1);
          c += 1
        ) {
          for (
            let b = Math.max(j - 1, 0);
            b <= Math.min(j + 1, coarse - 1);
            b += 1
          ) {
            for (
              let a = Math.max(i - 1, 0);
              a <= Math.min(i + 1, coarse - 1);
              a += 1
            ) {
              through[(c * coarse + b) * coarse + a] = 1;
            }
          }
        }
      }
    }
  }
  // The fine grid, as the coarse one gives it between its points.
  const side = coarse * fine + 1;
  const level = new Float32Array(side * side * side);
  const asking = new Uint8Array(level.length);
  for (let k = 0; k < side; k += 1) {
    const [ck, fk] = cellOf(k, fine, coarse);
    for (let j = 0; j < side; j += 1) {
      const [cj, fj] = cellOf(j, fine, coarse);
      for (let i = 0; i < side; i += 1) {
        const [ci, fi] = cellOf(i, fine, coarse);
        const index = (k * side + j) * side + i;
        let value = 0;
        for (let corner = 0; corner < 8; corner += 1) {
          const [a, b, c] = [corner & 1, (corner >> 1) & 1, corner >> 2];
          value +=
            roughAt(ci + a, cj + b, ck + c) *
            (a ? fi : 1 - fi) *
            (b ? fj : 1 - fj) *
            (c ? fk : 1 - fk);
        }
        level[index] = value;
      }
    }
  }
  // Every point of the fine grid in a coarse cell through which the surface passes, its faces too.
  for (let ck = 0; ck < coarse; ck += 1) {
    for (let cj = 0; cj < coarse; cj += 1) {
      for (let ci = 0; ci < coarse; ci += 1) {
        if (!through[(ck * coarse + cj) * coarse + ci]) {
          continue;
        }
        for (let fk = 0; fk <= fine; fk += 1) {
          for (let fj = 0; fj <= fine; fj += 1) {
            for (let fi = 0; fi <= fine; fi += 1) {
              asking[
                ((ck * fine + fk) * side + cj * fine + fj) * side +
                  ci * fine +
                  fi
              ] = 1;
            }
          }
        }
      }
    }
  }
  let count = 0;
  for (const ask of asking) {
    count += ask;
  }
  const finer = new Uint32Array(count);
  let at = 0;
  asking.forEach((ask, index) => {
    if (ask) {
      finer[at] = index;
      at += 1;
    }
  });
  asked = 0;
  const levels = await levelsOf(densityAt, side, finer, chunk, (count) => {
    asked += count;
    progress(COARSE_SHARE + ((1 - COARSE_SHARE) * asked) / finer.length);
  });
  if (finer.length === 0) {
    progress(1);
  }
  finer.forEach((index, from) => {
    level[index] = levels[from] as number;
  });
  // The faces of the cube outside.
  for (let k = 0; k < side; k += 1) {
    for (let j = 0; j < side; j += 1) {
      for (let i = 0; i < side; i += 1) {
        if (
          i === 0 ||
          j === 0 ||
          k === 0 ||
          i === side - 1 ||
          j === side - 1 ||
          k === side - 1
        ) {
          level[(k * side + j) * side + i] = Math.min(
            level[(k * side + j) * side + i] as number,
            -1,
          );
        }
      }
    }
  }
  return { side, level };
}

/** The coarse cell of a point of the fine grid on an axis, and how far into it, 0 to 1; the last point lies at the end of the last cell. */
function cellOf(index: number, fine: number, coarse: number): [number, number] {
  const cell = Math.min(Math.floor(index / fine), coarse - 1);
  return [cell, (index - cell * fine) / fine];
}

/**
 * The surface of a field, where its level crosses 0, as a closed surface net: a
 * corner in each cell of the grid through which it passes, where its edges cross it
 * on average, and a face of four corners round each edge of the grid that it crosses,
 * its normal outward. In the units of the model, in its frame.
 */
export function fieldSurface(field: Field3): Mesh {
  const { side, level } = field;
  const step = (2 * RADIUS) / (side - 1);
  const at = (i: number, j: number, k: number) =>
    level[(k * side + j) * side + i] as number;
  const cells = side - 1;
  const corner = new Int32Array(cells * cells * cells).fill(-1);
  const positions: number[] = [];
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ] as const;
  const values = new Float64Array(8);
  for (let k = 0; k < cells; k += 1) {
    for (let j = 0; j < cells; j += 1) {
      for (let i = 0; i < cells; i += 1) {
        let inside = 0;
        for (let n = 0; n < 8; n += 1) {
          values[n] = at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2));
          if ((values[n] as number) > 0) {
            inside += 1;
          }
        }
        if (inside === 0 || inside === 8) {
          continue;
        }
        let [sx, sy, sz, count] = [0, 0, 0, 0];
        for (const [a, b] of edges) {
          const [va, vb] = [values[a] as number, values[b] as number];
          if (va > 0 === vb > 0) {
            continue;
          }
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          count += 1;
        }
        corner[(k * cells + j) * cells + i] = positions.length / 3;
        positions.push(
          -RADIUS + (i + sx / count) * step,
          -RADIUS + (j + sy / count) * step,
          -RADIUS + (k + sz / count) * step,
        );
      }
    }
  }
  const triangles: number[] = [];
  const cellAt = (i: number, j: number, k: number) =>
    corner[(k * cells + j) * cells + i] as number;
  // Points on a face of the grid lie outside, so each edge that crosses has a point
  // inside, off the faces, and lies between four cells.
  for (let k = 0; k < cells; k += 1) {
    for (let j = 0; j < cells; j += 1) {
      for (let i = 0; i < cells; i += 1) {
        const here = at(i, j, k) > 0;
        for (const axis of [0, 1, 2] as const) {
          const there =
            axis === 0
              ? at(i + 1, j, k)
              : axis === 1
                ? at(i, j + 1, k)
                : at(i, j, k + 1);
          if (here === there > 0) {
            continue;
          }
          // The four cells round the edge, turning round its axis by the right hand.
          const quad =
            axis === 0
              ? [
                  cellAt(i, j - 1, k - 1),
                  cellAt(i, j, k - 1),
                  cellAt(i, j, k),
                  cellAt(i, j - 1, k),
                ]
              : axis === 1
                ? [
                    cellAt(i - 1, j, k - 1),
                    cellAt(i - 1, j, k),
                    cellAt(i, j, k),
                    cellAt(i, j, k - 1),
                  ]
                : [
                    cellAt(i - 1, j - 1, k),
                    cellAt(i, j - 1, k),
                    cellAt(i, j, k),
                    cellAt(i - 1, j, k),
                  ];
          const [a, b, c, d] = (here ? quad : quad.reverse()) as [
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
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(triangles),
  };
}

/** The background of a picture: clear already, of one colour, or neither, as in a photo. */
export type Background = "clear" | "plain" | "busy";

/** What the background of a picture is. */
export function backgroundOf(pixels: Pixels): Background {
  if (hasClearBackground(pixels)) {
    return "clear";
  }
  return subjectOf(pixels) ? "plain" : "busy";
}

/**
 * The picture with its subject alone: as it is where its background is clear already,
 * else with its plain background made clear, as remove_background makes it; null
 * where it has neither, as a photo, whose subject ISNet cuts out instead.
 */
export function subjectOf(pixels: Pixels): Pixels | null {
  if (hasClearBackground(pixels)) {
    return pixels;
  }
  const cleared = clearedBackground(pixels.rgba, pixels.width, pixels.height);
  return cleared
    ? { width: pixels.width, height: pixels.height, rgba: cleared.rgba }
    : null;
}

/** The mm of a unit of the model, so that a model is about as large as a small crystal before it is placed. */
export const MODEL_MM = 50;

/** The least share of the triangles of the largest part that a part of the surface has to keep, so that specks round the model go. */
const PART_SHARE = 0.02;

/**
 * The surface of TripoSR in the frame of Promptline, in mm: its y to the right, its z
 * up and its x towards the eye, as the camera of the picture sees it, a turn that
 * keeps the faces outward; without the parts much smaller than the largest, which are
 * specks of the field round the model.
 */
export function promptlineMesh(surface: Mesh): Mesh {
  const vertices = surface.positions.length / 3;
  const parent = Int32Array.from({ length: vertices }, (_, index) => index);
  const root = (vertex: number): number => {
    let at = vertex;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at] as number] as number;
      at = parent[at] as number;
    }
    return at;
  };
  const { triangles } = surface;
  for (let at = 0; at < triangles.length; at += 3) {
    const a = root(triangles[at] as number);
    for (const other of [triangles[at + 1], triangles[at + 2]]) {
      const b = root(other as number);
      if (a !== b) {
        parent[b] = a;
      }
    }
  }
  const count = new Map<number, number>();
  for (let at = 0; at < triangles.length; at += 3) {
    const part = root(triangles[at] as number);
    count.set(part, (count.get(part) ?? 0) + 1);
  }
  const largest = Math.max(0, ...count.values());
  const index = new Int32Array(vertices).fill(-1);
  const positions: number[] = [];
  const kept: number[] = [];
  for (let at = 0; at < triangles.length; at += 3) {
    if (
      (count.get(root(triangles[at] as number)) as number) <
      largest * PART_SHARE
    ) {
      continue;
    }
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = triangles[at + corner] as number;
      if (index[vertex] === -1) {
        index[vertex] = positions.length / 3;
        const [x, y, z] = [0, 1, 2].map(
          (axis) => surface.positions[vertex * 3 + axis] as number,
        ) as [number, number, number];
        positions.push(y * MODEL_MM, z * MODEL_MM, x * MODEL_MM);
      }
      kept.push(index[vertex] as number);
    }
  }
  return {
    positions: Float32Array.from(positions),
    triangles: Uint32Array.from(kept),
  };
}

/** What makes a model of a picture: TripoSR's model of the picture, which gives its planes, and its decoder, which gives the density at features of points. */
export interface Triposr {
  readonly see: (input: Float32Array) => Promise<Float32Array>;
  readonly decode: (features: Float32Array) => Promise<Float32Array>;
}

/** How far a model of a picture has come: the model sees the picture, then the surface is sampled, a share of it done. */
export type Image3dStage =
  | { readonly stage: "loading" }
  | { readonly stage: "cutting" }
  | { readonly stage: "seeing" }
  | { readonly stage: "shaping"; readonly share: number };

/**
 * The closed model of the subject of a picture, in the frame of Promptline and in mm:
 * TripoSR sees it, the decoder gives the density of its field, the surface net of the
 * field is its surface. Null where the picture shows no subject or the model finds
 * nothing in it.
 */
export async function pictureMesh(
  pixels: Pixels,
  triposr: Triposr,
  progress: (stage: Image3dStage) => void = () => {},
  steps: FieldSteps = FIELD_STEPS,
): Promise<Mesh | null> {
  const input = triposrInput(pixels);
  if (!input) {
    return null;
  }
  progress({ stage: "seeing" });
  const planes = await triposr.see(input);
  const field = await sampleField(
    (points) => triposr.decode(triplaneFeatures(planes, points)),
    steps,
    (share) => progress({ stage: "shaping", share }),
  );
  const mesh = promptlineMesh(fieldSurface(field));
  return mesh.triangles.length > 0 ? mesh : null;
}
