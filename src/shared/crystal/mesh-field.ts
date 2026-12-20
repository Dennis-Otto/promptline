/**
 * The field of distance of a closed mesh, so that a model that the user brought, or one
 * that TripoSR or fal.ai made, joins the shapes of a solid: a grid over the mesh's box
 * and a margin round it, whose points near the surface hold their distance to the
 * nearest triangle, and the others their distance to the triangle nearest to the
 * nearest of those, by a transform of the distance. A point is inside, and its distance negative, where a
 * ray along the depth has crossed the mesh an odd number of times before it. Between
 * the points of the grid the field is interpolated; outside the grid it is the
 * distance to the nearest point of the grid together with that point's own. So it is
 * never much more than the distance to the surface, as a field of a solid must be. In mm of the mesh, about its middle.
 * Plain functions, for the thread of the work and the tests.
 */
import { type Mesh, meshBox } from "./mesh.ts";
import type { Box3, Field } from "./solid.ts";

/** The steps of the grid along the longest side of a mesh: finer only costs more time and memory. */
export const MESH_STEPS = 160;

/** The field of a mesh about the middle of its box, and that box. */
export interface MeshField {
  readonly field: Field;
  readonly box: Box3;
}

/** The distance from a point to a triangle (Christer Ericson, Real-Time Collision Detection, 5.1.5). */
export function triangleDistance(
  px: number,
  py: number,
  pz: number,
  t: Float32Array,
  a: number,
  b: number,
  c: number,
): number {
  const ax = t[a] as number;
  const ay = t[a + 1] as number;
  const az = t[a + 2] as number;
  const abx = (t[b] as number) - ax;
  const aby = (t[b + 1] as number) - ay;
  const abz = (t[b + 2] as number) - az;
  const acx = (t[c] as number) - ax;
  const acy = (t[c + 1] as number) - ay;
  const acz = (t[c + 2] as number) - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    return Math.hypot(apx, apy, apz);
  }
  const bpx = px - (t[b] as number);
  const bpy = py - (t[b + 1] as number);
  const bpz = pz - (t[b + 2] as number);
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    return Math.hypot(bpx, bpy, bpz);
  }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return Math.hypot(apx - v * abx, apy - v * aby, apz - v * abz);
  }
  const cpx = px - (t[c] as number);
  const cpy = py - (t[c + 1] as number);
  const cpz = pz - (t[c + 2] as number);
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    return Math.hypot(cpx, cpy, cpz);
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return Math.hypot(apx - w * acx, apy - w * acy, apz - w * acz);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return Math.hypot(
      bpx - w * (acx - abx),
      bpy - w * (acy - aby),
      bpz - w * (acz - abz),
    );
  }
  const denominator = 1 / (va + vb + vc);
  const v = vb * denominator;
  const w = vc * denominator;
  return Math.hypot(
    apx - abx * v - acx * w,
    apy - aby * v - acy * w,
    apz - abz * v - acz * w,
  );
}

/**
 * The squared distance transform of a line of the grid (Felzenszwalb and Huttenlocher),
 * into `d`, and in `site` the place on the line that each point's distance comes from.
 */
function transformLine(
  f: Float64Array,
  n: number,
  d: Float64Array,
  site: Int32Array,
  v: Int32Array,
  z: Float64Array,
): void {
  const cut = (q: number, r: number) =>
    ((f[q] as number) + q * q - ((f[r] as number) + r * r)) / (2 * (q - r));
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    let s = cut(q, v[k] as number);
    while (s <= (z[k] as number)) {
      k -= 1;
      s = cut(q, v[k] as number);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while ((z[k + 1] as number) < q) {
      k += 1;
    }
    const r = v[k] as number;
    d[q] = (q - r) * (q - r) + (f[r] as number);
    site[q] = r;
  }
}

/** The nearest point that `seed` marks to each point of the grid, by its place in the grid. */
function nearestSeeds(
  seed: Uint8Array,
  n: readonly [number, number, number],
): Int32Array {
  const [nx, ny, nz] = n;
  const squared = new Float64Array(nx * ny * nz);
  const nearest = new Int32Array(squared.length);
  for (let at = 0; at < squared.length; at += 1) {
    squared[at] = seed[at] ? 0 : 1e20;
    nearest[at] = at;
  }
  const longest = Math.max(nx, ny, nz);
  const f = new Float64Array(longest);
  const from = new Int32Array(longest);
  const d = new Float64Array(longest);
  const site = new Int32Array(longest);
  const v = new Int32Array(longest);
  const z = new Float64Array(longest + 1);
  // Along each axis in turn, each line of the grid: its starts `outer` by `inner`.
  const pass = (
    count: number,
    stride: number,
    outer: number,
    outerStride: number,
    inner: number,
    innerStride: number,
  ) => {
    for (let o = 0; o < outer; o += 1) {
      for (let i = 0; i < inner; i += 1) {
        const start = o * outerStride + i * innerStride;
        for (let q = 0; q < count; q += 1) {
          f[q] = squared[start + q * stride] as number;
          from[q] = nearest[start + q * stride] as number;
        }
        transformLine(f, count, d, site, v, z);
        for (let q = 0; q < count; q += 1) {
          squared[start + q * stride] = d[q] as number;
          nearest[start + q * stride] = from[site[q] as number] as number;
        }
      }
    }
  };
  pass(nx, 1, nz, nx * ny, ny, nx);
  pass(ny, nx, nz, nx * ny, nx, 1);
  pass(nz, nx * ny, ny, nx, nx, 1);
  return nearest;
}

/** The field of a mesh, about the middle of its box, on a grid of `steps` along its longest side. */
export function meshField(mesh: Mesh, steps: number = MESH_STEPS): MeshField {
  const { min, max } = meshBox(mesh);
  const middle = [0, 1, 2].map(
    (axis) => ((min[axis] as number) + (max[axis] as number)) / 2,
  ) as [number, number, number];
  const size = [0, 1, 2].map(
    (axis) => (max[axis] as number) - (min[axis] as number),
  ) as [number, number, number];
  const h = Math.max(...size, 1e-3) / steps;
  // The margin of the grid round the box, and the band near the surface whose points hold their distance.
  const margin = 2 * h;
  const band = 1.5 * h;
  const n = size.map(
    (side) => Math.ceil((side + 2 * margin) / h) + 1,
  ) as unknown as [number, number, number];
  const [nx, ny, nz] = n;
  const origin = n.map((count) => (-(count - 1) * h) / 2) as [
    number,
    number,
    number,
  ];
  const [ox, oy, oz] = origin;
  const p = new Float32Array(mesh.positions.length);
  for (let at = 0; at < p.length; at += 1) {
    p[at] = (mesh.positions[at] as number) - (middle[at % 3] as number);
  }
  const triangles = mesh.triangles;
  const distance = new Float32Array(nx * ny * nz).fill(Infinity);
  // The nearest triangle of each point near the surface, by its first corner's place.
  const nearestFace = new Int32Array(distance.length);
  const index = (value: number, axis: number, up: boolean) => {
    const g = (value - (origin[axis] as number)) / h;
    return Math.max(
      0,
      Math.min((n[axis] as number) - 1, up ? Math.floor(g) : Math.ceil(g)),
    );
  };
  for (let face = 0; face < triangles.length; face += 3) {
    const a = (triangles[face] as number) * 3;
    const b = (triangles[face + 1] as number) * 3;
    const c = (triangles[face + 2] as number) * 3;
    const lo = [0, 1, 2].map(
      (axis) =>
        Math.min(
          p[a + axis] as number,
          p[b + axis] as number,
          p[c + axis] as number,
        ) - band,
    );
    const hi = [0, 1, 2].map(
      (axis) =>
        Math.max(
          p[a + axis] as number,
          p[b + axis] as number,
          p[c + axis] as number,
        ) + band,
    );
    const [i0, j0, k0] = lo.map((value, axis) => index(value, axis, false));
    const [i1, j1, k1] = hi.map((value, axis) => index(value, axis, true));
    for (let k = k0 as number; k <= (k1 as number); k += 1) {
      const z = oz + k * h;
      for (let j = j0 as number; j <= (j1 as number); j += 1) {
        const y = oy + j * h;
        const row = (k * ny + j) * nx;
        for (let i = i0 as number; i <= (i1 as number); i += 1) {
          const d = triangleDistance(ox + i * h, y, z, p, a, b, c);
          if (d < (distance[row + i] as number)) {
            distance[row + i] = d;
            nearestFace[row + i] = face;
          }
        }
      }
    }
  }
  // Each point farther from the surface than the band: its distance to the triangle
  // nearest to the point of the band nearest to it, a hair more than its own at most.
  const near = new Uint8Array(distance.length);
  for (let at = 0; at < near.length; at += 1) {
    near[at] = (distance[at] as number) <= band ? 1 : 0;
  }
  const nearest = nearestSeeds(near, n);
  const plane = nx * ny;
  for (let at = 0; at < distance.length; at += 1) {
    if (!near[at]) {
      const face = nearestFace[nearest[at] as number] as number;
      distance[at] = Math.min(
        distance[at] as number,
        triangleDistance(
          ox + (at % nx) * h,
          oy + (Math.floor(at / nx) % ny) * h,
          oz + Math.floor(at / plane) * h,
          p,
          (triangles[face] as number) * 3,
          (triangles[face + 1] as number) * 3,
          (triangles[face + 2] as number) * 3,
        ),
      );
    }
  }
  inside(p, triangles, distance, n, origin, h);
  const field: Field = (x, y, z) => {
    // Outside the grid, from the nearest point of the grid: as the surface lies inside
    // the grid, it is at least as far as that point's distance and the way to it make.
    const rx = (x - ox) / h;
    const ry = (y - oy) / h;
    const rz = (z - oz) / h;
    const gx = Math.min(Math.max(rx, 0), nx - 1);
    const gy = Math.min(Math.max(ry, 0), ny - 1);
    const gz = Math.min(Math.max(rz, 0), nz - 1);
    const i = Math.min(Math.floor(gx), nx - 2);
    const j = Math.min(Math.floor(gy), ny - 2);
    const k = Math.min(Math.floor(gz), nz - 2);
    const fx = gx - i;
    const fy = gy - j;
    const fz = gz - k;
    const at = (k * ny + j) * nx + i;
    const mix = (lower: number) => {
      const c00 =
        (distance[lower] as number) * (1 - fx) +
        (distance[lower + 1] as number) * fx;
      const c10 =
        (distance[lower + nx] as number) * (1 - fx) +
        (distance[lower + nx + 1] as number) * fx;
      return c00 * (1 - fy) + c10 * fy;
    };
    const value = mix(at) * (1 - fz) + mix(at + plane) * fz;
    return rx === gx && ry === gy && rz === gz
      ? value
      : Math.hypot((rx - gx) * h, (ry - gy) * h, (rz - gz) * h, value);
  };
  return {
    field,
    box: {
      min: size.map((side) => -side / 2) as unknown as Box3["min"],
      max: size.map((side) => side / 2) as unknown as Box3["max"],
    },
  };
}

/**
 * Makes the distance of each point inside the mesh negative: where a ray along the
 * depth through its column has crossed the mesh an odd number of times below it, its
 * crossings paired from the back, so that a column of a mesh not quite closed leaves
 * out only its last crossing.
 */
function inside(
  p: Float32Array,
  triangles: Uint32Array,
  distance: Float32Array,
  n: readonly [number, number, number],
  origin: readonly [number, number, number],
  h: number,
): void {
  const [nx, ny, nz] = n;
  const [ox, oy, oz] = origin;
  const columns = nx * ny;
  // A column's ray moved by a hair, so that it never runs exactly along an edge of two triangles.
  const jitterX = h * 1.37e-5;
  const jitterY = h * 2.11e-5;
  const visit = (each: (column: number, z: number) => void) => {
    for (let face = 0; face < triangles.length; face += 3) {
      const a = (triangles[face] as number) * 3;
      const b = (triangles[face + 1] as number) * 3;
      const c = (triangles[face + 2] as number) * 3;
      const [x0, y0, z0] = [
        p[a] as number,
        p[a + 1] as number,
        p[a + 2] as number,
      ];
      const [x1, y1, z1] = [
        p[b] as number,
        p[b + 1] as number,
        p[b + 2] as number,
      ];
      const [x2, y2, z2] = [
        p[c] as number,
        p[c + 1] as number,
        p[c + 2] as number,
      ];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area === 0) {
        continue;
      }
      const first = Math.max(0, Math.ceil((Math.min(x0, x1, x2) - ox) / h));
      const last = Math.min(
        nx - 1,
        Math.floor((Math.max(x0, x1, x2) - ox) / h),
      );
      const top = Math.max(0, Math.ceil((Math.min(y0, y1, y2) - oy) / h));
      const bottom = Math.min(
        ny - 1,
        Math.floor((Math.max(y0, y1, y2) - oy) / h),
      );
      for (let j = top; j <= bottom; j += 1) {
        const y = oy + j * h + jitterY;
        for (let i = first; i <= last; i += 1) {
          const x = ox + i * h + jitterX;
          const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
          const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
            each(j * nx + i, w0 * z0 + w1 * z1 + w2 * z2);
          }
        }
      }
    }
  };
  const counts = new Uint32Array(columns + 1);
  visit((column) => {
    counts[column + 1] = (counts[column + 1] as number) + 1;
  });
  for (let column = 1; column <= columns; column += 1) {
    counts[column] =
      (counts[column] as number) + (counts[column - 1] as number);
  }
  const hits = new Float32Array(counts[columns] as number);
  const fill = counts.slice(0, columns);
  visit((column, z) => {
    hits[fill[column] as number] = z;
    fill[column] = (fill[column] as number) + 1;
  });
  const plane = nx * ny;
  for (let column = 0; column < columns; column += 1) {
    const crossings = hits
      .subarray(counts[column] as number, counts[column + 1] as number)
      .sort();
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = Math.max(
        0,
        Math.ceil(((crossings[pair] as number) - oz) / h),
      );
      const to = Math.min(
        nz - 1,
        Math.floor(((crossings[pair + 1] as number) - oz) / h),
      );
      for (let k = from; k <= to; k += 1) {
        const at = k * plane + column;
        distance[at] = -(distance[at] as number);
      }
    }
  }
}
