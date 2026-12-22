/**
 * A model of 3D in the crystal: a mesh that the user brought, as STL, OBJ, PLY, 3MF,
 * AMF or GLB, a cloud of points of a PLY, or a solid that the chat described, which
 * may join meshes with its shapes. On the
 * artboard it is a picture of its front, whose frame says where it lies and how large
 * it is; its depth follows the frame, as large as the model is deep for its width,
 * unless its look says another depth. In the crystal, a ray along the depth through
 * each cell of the grid finds where it enters and leaves the model, which are the
 * spans of its columns; the points of a cloud come as they are. Plain functions, for
 * the thread of the work and the tests.
 */
import type { CrystalLook, ModelOf, Picture } from "../document/model.ts";
import type { Pixels } from "../png.ts";
import type { Block, Columns } from "./columns.ts";
import { type Mesh, meshBox, readModel } from "./mesh.ts";
import { meshField } from "./mesh-field.ts";
import type { Grid } from "./raster.ts";
import {
  type Box3,
  boxOf,
  type Field,
  fieldOf,
  type ModelField,
  rotation,
} from "./solid.ts";

/** The start of the data URL of a mesh, a GLB. */
export const MESH_URL = "data:model/gltf-binary;base64,";

/** The start of the data URL of a cloud of points, a binary PLY. */
export const CLOUD_URL = "data:application/ply;base64,";

/** A model, turned as it lies: its mesh or its field, and its box. */
export interface Model3d {
  readonly mesh?: Mesh;
  readonly field?: Field;
  readonly box: Box3;
}

/** The bytes of a data URL of base64. */
export function urlBytes(url: string): Uint8Array {
  const text = atob(url.slice(url.indexOf(",") + 1));
  const bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) {
    bytes[at] = text.charCodeAt(at);
  }
  return bytes;
}

/** A data URL of bytes, of a start such as MESH_URL. */
export function bytesUrl(start: string, bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return start + btoa(text);
}

/** The meshes read last, by their data URL, as the same model is read for every view. */
const read = new Map<string, Mesh>();

/** The mesh of a data URL, read once while it is among the last few. */
function meshOfUrl(url: string): Mesh {
  const kept = read.get(url);
  if (kept) {
    return kept;
  }
  const mesh = readModel(
    urlBytes(url),
    url.startsWith(MESH_URL) ? "glb" : "ply",
  );
  read.set(url, mesh);
  if (read.size > 6) {
    read.delete(read.keys().next().value as string);
  }
  return mesh;
}

/** The fields of the meshes that solids join, by their data URL, made last. */
const fields = new Map<string, ModelField>();

/** The field of a mesh of a data URL, made once while it is among the last few. */
function meshFieldOfUrl(url: string): ModelField {
  const kept = fields.get(url);
  if (kept) {
    return kept;
  }
  const made = meshField(meshOfUrl(url));
  fields.set(url, made);
  if (fields.size > 4) {
    fields.delete(fields.keys().next().value as string);
  }
  return made;
}

/** A model as it lies, turned round its middle as it says. */
export function model3dOf(model: ModelOf): Model3d {
  const turn = model.turn ?? [0, 0, 0];
  if (model.solid) {
    const node = turn.some((degrees) => degrees !== 0)
      ? { shape: "union" as const, of: [model.solid], turn }
      : model.solid;
    const meshes = model.meshes ?? [];
    return {
      field: fieldOf(node, (mesh) => meshFieldOfUrl(meshes[mesh] as string)),
      box: model.box ?? boxOf(node),
    };
  }
  const mesh = meshOfUrl(model.src as string);
  const { min, max } = meshBox(mesh);
  const middle = [0, 1, 2].map(
    (axis) => ((min[axis] as number) + (max[axis] as number)) / 2,
  );
  const { forward } = rotation(turn);
  const positions = new Float32Array(mesh.positions.length);
  for (let at = 0; at < positions.length; at += 3) {
    const [x, y, z] = forward(
      (mesh.positions[at] as number) - (middle[0] as number),
      (mesh.positions[at + 1] as number) - (middle[1] as number),
      (mesh.positions[at + 2] as number) - (middle[2] as number),
    );
    positions[at] = x;
    positions[at + 1] = y;
    positions[at + 2] = z;
  }
  const turned = { positions, triangles: mesh.triangles };
  return { mesh: turned, box: meshBox(turned) };
}

/** The size of a model's box: its width, height and depth, at least a hundredth of a mm. */
export function modelSize(model: Model3d): [number, number, number] {
  return [0, 1, 2].map((axis) =>
    Math.max(
      0.01,
      (model.box.max[axis] as number) - (model.box.min[axis] as number),
    ),
  ) as [number, number, number];
}

/**
 * How a model lies on the plate: from a point of it to where it lands on the front of
 * the block, in mm of the block, and to how deep behind the front; and back from the
 * front to the model.
 */
export interface ModelPlace {
  readonly front: (x: number, y: number) => readonly [number, number];
  readonly depth: (z: number) => number;
  readonly back: (x: number, y: number) => readonly [number, number];
}

/** How deep a model reaches where its look gives no depth, in mm: in proportion to the width and the height of its picture. */
export function modelDepth(model: Model3d, picture: Picture): number {
  const [width, height, deep] = modelSize(model);
  return deep * Math.sqrt((picture.width / width) * (picture.height / height));
}

/** How a model lies in the frame of its picture, at the depth of its look. */
export function placeModel(
  model: Model3d,
  picture: Picture,
  look: CrystalLook,
  block: Block,
  origin: readonly [number, number],
): ModelPlace {
  const [width, height, deep] = modelSize(model);
  const kx = picture.width / width;
  const ky = picture.height / height;
  const kz = (look.depth ?? modelDepth(model, picture)) / deep;
  const middle = look.z ?? block.depth / 2;
  const zMiddle =
    ((model.box.min[2] as number) + (model.box.max[2] as number)) / 2;
  const [a, b, c, d, e, f] = picture.transform;
  const det = a * d - b * c;
  return {
    front: (x, y) => {
      const u = (x - (model.box.min[0] as number)) * kx;
      const v = ((model.box.max[1] as number) - y) * ky;
      return [
        a * u + c * v + e - (origin[0] as number),
        b * u + d * v + f - (origin[1] as number),
      ];
    },
    depth: (z) => middle - (z - zMiddle) * kz,
    back: (x, y) => {
      const px = x + (origin[0] as number) - e;
      const py = y + (origin[1] as number) - f;
      const u = (d * px - c * py) / det;
      const v = (-b * px + a * py) / det;
      return [
        (model.box.min[0] as number) + u / kx,
        (model.box.max[1] as number) - v / ky,
      ];
    },
  };
}

/**
 * The columns of a mesh: where a ray along the depth through each cell meets its
 * triangles, paired into spans; the one hit of an open mesh as a span of no depth.
 */
export function meshColumns(
  mesh: Mesh,
  place: Pick<ModelPlace, "front" | "depth">,
  grid: Grid,
  tone: number,
): Columns {
  const cells = grid.columns * grid.rows;
  const counts = new Uint32Array(cells + 1);
  const p = mesh.positions;
  // A cell's middle moved by a hair, so that it never lies exactly on an edge of two triangles.
  const jitterX = grid.pitch * 1.37e-5;
  const jitterY = grid.pitch * 2.11e-5;
  const visit = (each: (cell: number, depth: number) => void) => {
    for (let face = 0; face < mesh.triangles.length; face += 3) {
      const corners = [0, 1, 2].map((corner) => {
        const at = (mesh.triangles[face + corner] as number) * 3;
        const [x, y] = place.front(p[at] as number, p[at + 1] as number);
        return [x, y, place.depth(p[at + 2] as number)] as const;
      });
      const [[x0, y0, d0], [x1, y1, d1], [x2, y2, d2]] = corners as unknown as [
        readonly [number, number, number],
        readonly [number, number, number],
        readonly [number, number, number],
      ];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area === 0) {
        continue;
      }
      const first = Math.max(
        0,
        Math.ceil((Math.min(x0, x1, x2) - grid.x) / grid.pitch - 0.5),
      );
      const last = Math.min(
        grid.columns - 1,
        Math.floor((Math.max(x0, x1, x2) - grid.x) / grid.pitch - 0.5),
      );
      const top = Math.max(
        0,
        Math.ceil((Math.min(y0, y1, y2) - grid.y) / grid.pitch - 0.5),
      );
      const bottom = Math.min(
        grid.rows - 1,
        Math.floor((Math.max(y0, y1, y2) - grid.y) / grid.pitch - 0.5),
      );
      for (let row = top; row <= bottom; row += 1) {
        const y = grid.y + (row + 0.5) * grid.pitch + jitterY;
        for (let column = first; column <= last; column += 1) {
          const x = grid.x + (column + 0.5) * grid.pitch + jitterX;
          const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
          const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
            each(row * grid.columns + column, w0 * d0 + w1 * d1 + w2 * d2);
          }
        }
      }
    }
  };
  visit((cell) => {
    counts[cell + 1] = (counts[cell + 1] as number) + 1;
  });
  for (let cell = 1; cell <= cells; cell += 1) {
    counts[cell] = (counts[cell] as number) + (counts[cell - 1] as number);
  }
  const hits = new Float32Array(counts[cells] as number);
  const fill = counts.slice(0, cells);
  visit((cell, depth) => {
    hits[fill[cell] as number] = depth;
    fill[cell] = (fill[cell] as number) + 1;
  });
  const start = new Uint32Array(cells + 1);
  const spans: number[] = [];
  for (let cell = 0; cell < cells; cell += 1) {
    start[cell] = spans.length / 2;
    const list = Array.from(
      hits.subarray(counts[cell] as number, counts[cell + 1] as number),
    ).sort((one, other) => one - other);
    // One hit alone is the surface of an open mesh, as of a relief or a scan without a
    // back: a span of no depth, so that the crystal shows it as it is.
    if (list.length === 1) {
      spans.push(list[0] as number, list[0] as number);
    }
    for (let at = 0; at + 1 < list.length; at += 2) {
      spans.push(list[at] as number, list[at + 1] as number);
    }
  }
  start[cells] = spans.length / 2;
  return {
    grid,
    start,
    spans: Float32Array.from(spans),
    tone: new Float32Array(cells).fill(tone),
  };
}

/** Through how many cells along the longer side of a model openShare looks. */
const OPEN_CELLS = 120;

/**
 * Which share of a mesh, seen from its front, has one surface alone, as a relief or the
 * scan of a face without a back, 0 to 1: the crystal shows a layer there, not a body.
 */
export function openShare(mesh: Mesh): number {
  const { min, max } = meshBox(mesh);
  const [width, height] = modelSize({ mesh, box: { min, max } });
  const pitch = Math.max(width, height) / OPEN_CELLS;
  const { start, spans } = meshColumns(
    mesh,
    {
      front: (x, y) => [x - (min[0] as number), (max[1] as number) - y],
      depth: (z) => -z,
    },
    {
      x: 0,
      y: 0,
      columns: Math.ceil(width / pitch),
      rows: Math.ceil(height / pitch),
      pitch,
    },
    1,
  );
  let filled = 0;
  let open = 0;
  for (let cell = 0; cell + 1 < start.length; cell += 1) {
    const from = start[cell] as number;
    if (start[cell + 1] !== from) {
      filled += 1;
      open += spans[2 * from] === spans[2 * from + 1] ? 1 : 0;
    }
  }
  return open / Math.max(1, filled);
}

/** The columns of a field: where a ray along the depth through each cell enters and leaves it. */
export function fieldColumns(
  model: Model3d,
  place: ModelPlace,
  grid: Grid,
  tone: number,
): Columns {
  const field = model.field as Field;
  const { min, max } = model.box;
  const cells = grid.columns * grid.rows;
  const start = new Uint32Array(cells + 1);
  const spans: number[] = [];
  const deep = (max[2] as number) - (min[2] as number);
  const least = Math.max(deep / 2000, 1e-4);
  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      const cell = row * grid.columns + column;
      start[cell] = spans.length / 2;
      const [x, y] = place.back(
        grid.x + (column + 0.5) * grid.pitch,
        grid.y + (row + 0.5) * grid.pitch,
      );
      if (
        x < (min[0] as number) ||
        x > (max[0] as number) ||
        y < (min[1] as number) ||
        y > (max[1] as number)
      ) {
        continue;
      }
      // From the front of the box to its back, stepping by the distance to the surface.
      let z = (max[2] as number) + least;
      let before = field(x, y, z);
      let entered: number | null = before < 0 ? z : null;
      while (z > (min[2] as number) - least) {
        const step = Math.max(Math.abs(before) * 0.9, least);
        const next = z - step;
        const now = field(x, y, next);
        if (now < 0 !== before < 0) {
          // Halve the step until the surface is found to a hair.
          let [outer, inner] = [z, next];
          for (
            let halving = 0;
            halving < 24 && outer - inner > least / 8;
            halving += 1
          ) {
            const middle = (outer + inner) / 2;
            if (field(x, y, middle) < 0 === now < 0) {
              inner = middle;
            } else {
              outer = middle;
            }
          }
          const surface = (outer + inner) / 2;
          if (now < 0) {
            entered = surface;
          } else if (entered !== null) {
            spans.push(place.depth(entered), place.depth(surface));
            entered = null;
          }
        }
        z = next;
        before = now;
      }
      if (entered !== null) {
        spans.push(place.depth(entered), place.depth(min[2] as number));
      }
    }
  }
  start[cells] = spans.length / 2;
  return {
    grid,
    start,
    spans: Float32Array.from(spans),
    tone: new Float32Array(cells).fill(tone),
  };
}

/** The points of a cloud in the block, in mm from its left, top and front. */
export function cloudPoints(mesh: Mesh, place: ModelPlace): Float32Array {
  const points = new Float32Array(mesh.positions.length);
  for (let at = 0; at < points.length; at += 3) {
    const [x, y] = place.front(
      mesh.positions[at] as number,
      mesh.positions[at + 1] as number,
    );
    points[at] = x;
    points[at + 1] = y;
    points[at + 2] = place.depth(mesh.positions[at + 2] as number);
  }
  return points;
}

/**
 * The picture of a model seen from the front, `longest` pixels on its longer side, as
 * the canvas shows it: its surface in light grey, shaded by a light from the upper
 * left, clear where it isn't.
 */
export function modelPicture(model: Model3d, longest: number): Pixels {
  const [width, height] = modelSize(model);
  const scale = longest / Math.max(width, height);
  const columns = Math.max(1, Math.round(width * scale));
  const rows = Math.max(1, Math.round(height * scale));
  const near = new Float32Array(columns * rows).fill(-Infinity);
  const shade = new Float32Array(columns * rows);
  const light = [-0.42, 0.52, 0.74];
  const { min, max } = model.box;
  const toPixel = (x: number, y: number) =>
    [
      (x - (min[0] as number)) * scale,
      ((max[1] as number) - y) * scale,
    ] as const;
  if (model.mesh && model.mesh.triangles.length > 0) {
    const { positions: p, triangles } = model.mesh;
    for (let face = 0; face < triangles.length; face += 3) {
      const corner = (index: number) => (triangles[face + index] as number) * 3;
      const [a, b, c] = [corner(0), corner(1), corner(2)];
      const u = [0, 1, 2].map(
        (axis) => (p[b + axis] as number) - (p[a + axis] as number),
      );
      const v = [0, 1, 2].map(
        (axis) => (p[c + axis] as number) - (p[a + axis] as number),
      );
      const n = [
        (u[1] as number) * (v[2] as number) -
          (u[2] as number) * (v[1] as number),
        (u[2] as number) * (v[0] as number) -
          (u[0] as number) * (v[2] as number),
        (u[0] as number) * (v[1] as number) -
          (u[1] as number) * (v[0] as number),
      ];
      const length = Math.hypot(...n) || 1;
      const lit = Math.abs(
        n.reduce(
          (sum, value, axis) =>
            sum + (value / length) * (light[axis] as number),
          0,
        ),
      );
      const [x0, y0] = toPixel(p[a] as number, p[a + 1] as number);
      const [x1, y1] = toPixel(p[b] as number, p[b + 1] as number);
      const [x2, y2] = toPixel(p[c] as number, p[c + 1] as number);
      const [z0, z1, z2] = [
        p[a + 2] as number,
        p[b + 2] as number,
        p[c + 2] as number,
      ];
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (area === 0) {
        continue;
      }
      for (
        let row = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
        row <= Math.min(rows - 1, Math.ceil(Math.max(y0, y1, y2)));
        row += 1
      ) {
        for (
          let column = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
          column <= Math.min(columns - 1, Math.ceil(Math.max(x0, x1, x2)));
          column += 1
        ) {
          const x = column + 0.5;
          const y = row + 0.5;
          const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / area;
          const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
            const z = w0 * z0 + w1 * z1 + w2 * z2;
            const cell = row * columns + column;
            if (z > (near[cell] as number)) {
              near[cell] = z;
              shade[cell] = lit;
            }
          }
        }
      }
    }
  } else if (model.mesh) {
    // A cloud: each point, nearer ones lighter.
    const { positions: p } = model.mesh;
    const deep = Math.max((max[2] as number) - (min[2] as number), 1e-6);
    for (let at = 0; at < p.length; at += 3) {
      const [x, y] = toPixel(p[at] as number, p[at + 1] as number);
      const column = Math.min(columns - 1, Math.floor(x));
      const row = Math.min(rows - 1, Math.floor(y));
      const cell = row * columns + column;
      const z = p[at + 2] as number;
      if (z > (near[cell] as number)) {
        near[cell] = z;
        shade[cell] = 0.35 + 0.65 * ((z - (min[2] as number)) / deep);
      }
    }
  } else {
    const field = model.field as Field;
    const deep = (max[2] as number) - (min[2] as number);
    const least = Math.max(deep / 1000, 1e-4);
    const e = Math.max(deep, width, height) / 2000;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = (min[0] as number) + (column + 0.5) / scale;
        const y = (max[1] as number) - (row + 0.5) / scale;
        let z = (max[2] as number) + least;
        for (
          let step = 0;
          step < 256 && z > (min[2] as number) - least;
          step += 1
        ) {
          const d = field(x, y, z);
          if (d < least) {
            const n = [
              field(x + e, y, z) - field(x - e, y, z),
              field(x, y + e, z) - field(x, y - e, z),
              field(x, y, z + e) - field(x, y, z - e),
            ];
            const length = Math.hypot(...n) || 1;
            const cell = row * columns + column;
            near[cell] = z;
            shade[cell] = Math.max(
              0,
              n.reduce(
                (sum, value, axis) =>
                  sum + (value / length) * (light[axis] as number),
                0,
              ),
            );
            break;
          }
          z -= Math.max(d * 0.9, least);
        }
      }
    }
  }
  const rgba = new Uint8Array(columns * rows * 4);
  for (let cell = 0; cell < columns * rows; cell += 1) {
    if (near[cell] === -Infinity) {
      continue;
    }
    const value = 0.28 + 0.72 * (shade[cell] as number);
    rgba[cell * 4] = Math.round(232 * value);
    rgba[cell * 4 + 1] = Math.round(236 * value);
    rgba[cell * 4 + 2] = Math.round(242 * value);
    rgba[cell * 4 + 3] = 255;
  }
  return { width: columns, height: rows, rgba };
}
