/**
 * The triangles of a part of the 3D view: its laser side and its back, each its outline
 * with its holes, and the walls round the outline and in each hole, as thick as the
 * material or its own sheet, where the part lies in the world. The laser side and the back each take the
 * marks of their face as a picture, by coordinates that put each mark where the plate
 * shows it, the right side outward; the walls are the dark edge that the laser cuts.
 *
 * The 3D view makes the triangles of each shape once, in the part's own frame (LOCAL),
 * off the page (mesher.ts), and puts them where each part lies by its matrix
 * (placedMatrix), so that a part that moves keeps them; the pictures of a guide take
 * them where the part lies. Each number is worked out as worldPoint does, straight
 * into the arrays, without an array for each point: a wheel of 2,000 points took 15 ms.
 *
 * Plain arrays, which three.js takes as they are and the tests read without a page.
 */
import { ShapeUtils, Vector2 } from "three";
import {
  clean,
  type Flip,
  type Frame,
  frameOf,
  thickOf,
  type Vector,
} from "../../shared/document/assembly.ts";
import type { Point } from "../../shared/document/path-data.ts";
import type { ModelPart } from "../../shared/solid/model.ts";
import { type PackedShape, shapeLines } from "../../shared/solid/packed.ts";

/** The groups of the triangles of a part, each drawn with a material of its own. */
export const FRONT = 0;
export const BACK = 1;
export const WALL = 2;

/** The triangles of a part, as three.js takes them. */
export interface PartMesh {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** The places on the pictures of its faces; empty for a mesh of the batch, which has colours. */
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
  /** The colour of each point, for the batch of plain parts; null for a mesh of its own. */
  readonly colours: Float32Array | null;
  /** The triangles of each group, its laser side, its back and its walls: where they start in indices, how many. */
  readonly groups: readonly {
    readonly start: number;
    readonly count: number;
    readonly material: number;
  }[];
  /** Its box in the world, as it lies. */
  readonly min: Vector;
  readonly max: Vector;
}

/** The colours of a part of the batch, as three.js works with them: of its faces and of its walls. */
export interface MeshColours {
  readonly wood: Vector;
  readonly edge: Vector;
}

/**
 * The part's own frame, in which the view makes its triangles: as it lies face up with
 * the corner of its box at the origin, the plate's x along x and its y along -y.
 */
export const LOCAL: Frame = frameOf({ at: [0, 0, 0], facing: "up", turn: 0 });

/** How nearly two walls side by side run the same way to look round, as a cosine: 30°. */
const SMOOTH = Math.cos(Math.PI / 6);

/** Whether two points lie on each other, within a millionth of a mm. */
function near(a: Point, b: Point): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-6;
}

/** A closed line without the points that repeat the one before it, nor the last that repeats the first. */
export function cleanLoop(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept[kept.length - 1];
    if (!(last && near(point, last))) {
      kept.push(point);
    }
  }
  if (
    kept.length > 1 &&
    near(kept[0] as Point, kept[kept.length - 1] as Point)
  ) {
    kept.pop();
  }
  return kept;
}

/** The signed area of a closed line, positive where it runs anticlockwise with y up. */
export function signedArea(points: readonly Point[]): number {
  let twice = 0;
  points.forEach(([x0, y0], at) => {
    const [x1, y1] = points[(at + 1) % points.length] as Point;
    twice += x0 * y1 - x1 * y0;
  });
  return twice / 2;
}

/** A vector of three numbers made a unit, written at a place of an array. */
function unitInto(
  into: Float64Array,
  at: number,
  x: number,
  y: number,
  z: number,
): void {
  const length = Math.max(Math.hypot(x, y, z), 1e-12);
  into[at] = x / length;
  into[at + 1] = y / length;
  into[at + 2] = z / length;
}

/** What the triangles of a part are made of: its lines, the size of its box and how its back was turned over. */
interface MeshInput {
  /** The outline and then the holes, from the top left corner of the box. */
  readonly lines: readonly (readonly Point[])[];
  readonly width: number;
  readonly height: number;
  readonly flip: Flip;
}

/** The arrays of a mesh as it grows, point by point and triangle by triangle. */
class Arrays {
  readonly positions: Float64Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
  vertex = 0;
  index = 0;

  constructor(vertices: number, indices: number, uvs: boolean) {
    this.positions = new Float64Array(vertices * 3);
    this.normals = new Float32Array(vertices * 3);
    this.uvs = new Float32Array(uvs ? vertices * 2 : 0);
    this.indices = new Uint32Array(indices);
  }

  /** A point, from a place of an array of points, with its normal and its place on its picture; its number. */
  put(
    from: Float64Array,
    at: number,
    normal: ArrayLike<number>,
    u: number,
    v: number,
  ): number {
    const vertex = this.vertex;
    this.positions[vertex * 3] = from[at * 3] as number;
    this.positions[vertex * 3 + 1] = from[at * 3 + 1] as number;
    this.positions[vertex * 3 + 2] = from[at * 3 + 2] as number;
    this.normals[vertex * 3] = normal[0] as number;
    this.normals[vertex * 3 + 1] = normal[1] as number;
    this.normals[vertex * 3 + 2] = normal[2] as number;
    if (this.uvs.length > 0) {
      this.uvs[vertex * 2] = u;
      this.uvs[vertex * 2 + 1] = v;
    }
    this.vertex = vertex + 1;
    return vertex;
  }

  /** A triangle of three points, turned so that it faces the way of a normal at a place of an array. */
  triangle(
    a: number,
    b: number,
    c: number,
    normal: ArrayLike<number>,
    at: number,
  ): void {
    const p = this.positions;
    const a0 = p[a * 3] as number;
    const a1 = p[a * 3 + 1] as number;
    const a2 = p[a * 3 + 2] as number;
    const u0 = (p[b * 3] as number) - a0;
    const u1 = (p[b * 3 + 1] as number) - a1;
    const u2 = (p[b * 3 + 2] as number) - a2;
    const v0 = (p[c * 3] as number) - a0;
    const v1 = (p[c * 3 + 1] as number) - a1;
    const v2 = (p[c * 3 + 2] as number) - a2;
    const facing =
      (u1 * v2 - u2 * v1) * (normal[at] as number) +
      (u2 * v0 - u0 * v2) * (normal[at + 1] as number) +
      (u0 * v1 - u1 * v0) * (normal[at + 2] as number);
    const index = this.index;
    this.indices[index] = a;
    this.indices[index + 1] = facing >= 0 ? b : c;
    this.indices[index + 2] = facing >= 0 ? c : b;
    this.index = index + 3;
  }
}

/**
 * The normal of a wall where it meets the next, written into an array: round where they
 * meet at a small angle, as on a curve, else its own.
 */
function blendInto(
  into: Float64Array,
  own: Float64Array,
  mine: number,
  other: number,
): void {
  const a0 = own[mine] as number;
  const a1 = own[mine + 1] as number;
  const a2 = own[mine + 2] as number;
  const b0 = own[other] as number;
  const b1 = own[other + 1] as number;
  const b2 = own[other + 2] as number;
  if (a0 * b0 + a1 * b1 + a2 * b2 >= SMOOTH) {
    unitInto(into, 0, a0 + b0, a1 + b1, a2 + b2);
  } else {
    into[0] = a0;
    into[1] = a1;
    into[2] = a2;
  }
}

/**
 * The triangles of a part in a frame, as thick as the material; with colours, the
 * colour of each point in place of the places on the pictures, for the batch. The
 * same numbers in the same order as the arrays of points that made them before.
 */
function meshOf(
  input: MeshInput,
  frame: Frame,
  thickness: number,
  colours: MeshColours | null,
): PartMesh {
  const [first = [], ...rest] = input.lines;
  const outline = cleanLoop(first);
  const holes = rest.map(cleanLoop).filter((hole) => hole.length > 2);
  const loops = [outline, ...holes];
  const flat = loops.flat();
  const triangles = ShapeUtils.triangulateShape(
    outline.map(([x, y]) => new Vector2(x, y)),
    holes.map((hole) => hole.map(([x, y]) => new Vector2(x, y))),
  );
  const count = flat.length;
  // Each point where it lies on the laser side and on the back, as worldPoint puts it.
  const [ox, oy, oz] = frame.origin;
  const [xx, xy, xz] = frame.x;
  const [dx, dy, dz] = frame.down;
  const [nx, ny, nz] = frame.normal;
  const top = new Float64Array(count * 3);
  const bottom = new Float64Array(count * 3);
  const deep = -thickness;
  for (let at = 0; at < count; at += 1) {
    const [x, y] = flat[at] as Point;
    const across = 0 + ox + xx * x + dx * y;
    const along = 0 + oy + xy * x + dy * y;
    const up = 0 + oz + xz * x + dz * y;
    top[at * 3] = clean(across + nx * -0);
    top[at * 3 + 1] = clean(along + ny * -0);
    top[at * 3 + 2] = clean(up + nz * -0);
    bottom[at * 3] = clean(across + nx * deep);
    bottom[at * 3 + 1] = clean(along + ny * deep);
    bottom[at * 3 + 2] = clean(up + nz * deep);
  }
  const vertices = count * 6;
  const arrays = new Arrays(
    vertices,
    triangles.length * 6 + count * 6,
    !colours,
  );
  const { width, height, flip } = input;
  const groups: { start: number; count: number; material: number }[] = [];
  // The laser side, then the back, turned over as backPoint turns it.
  const sides = [
    { from: top, normal: [nx, ny, nz], back: false },
    { from: bottom, normal: [0 - nx, 0 - ny, 0 - nz], back: true },
  ];
  sides.forEach((side, material) => {
    const start = arrays.vertex;
    const sideways = side.back && flip === "sideways";
    const upsideDown = side.back && flip !== "sideways";
    for (let at = 0; at < count; at += 1) {
      const [x, y] = flat[at] as Point;
      const u = sideways ? width - x : x;
      const v = upsideDown ? height - y : y;
      arrays.put(side.from, at, side.normal, u / width, 1 - v / height);
    }
    const begun = arrays.index;
    for (const [a, b, c] of triangles) {
      arrays.triangle(
        start + (a as number),
        start + (b as number),
        start + (c as number),
        side.normal,
        0,
      );
    }
    groups.push({ start: begun, count: arrays.index - begun, material });
  });
  const walls = arrays.index;
  const wallStart = arrays.vertex;
  const start = new Float64Array(3);
  const end = new Float64Array(3);
  let offset = 0;
  loops.forEach((loop, at) => {
    // Out of the material: away from the outline's inside, and into a hole.
    const outward = (signedArea(loop) > 0 ? 1 : -1) * (at === 0 ? 1 : -1);
    const size = loop.length;
    const own = new Float64Array(size * 3);
    for (let step = 0; step < size; step += 1) {
      const [x0, y0] = loop[step] as Point;
      const [x1, y1] = loop[(step + 1) % size] as Point;
      const ex = x1 - x0;
      const ey = y1 - y0;
      const px = ey * outward;
      const py = -ex * outward;
      unitInto(
        own,
        step * 3,
        xx * px + dx * py,
        xy * px + dy * py,
        xz * px + dz * py,
      );
    }
    for (let step = 0; step < size; step += 1) {
      const point = offset + step;
      const next = offset + ((step + 1) % size);
      blendInto(start, own, step * 3, ((step + size - 1) % size) * 3);
      blendInto(end, own, step * 3, ((step + 1) % size) * 3);
      const a = arrays.put(top, point, start, 0, 0);
      const b = arrays.put(top, next, end, 0, 0);
      const c = arrays.put(bottom, next, end, 0, 0);
      const d = arrays.put(bottom, point, start, 0, 0);
      arrays.triangle(a, b, c, own, step * 3);
      arrays.triangle(a, c, d, own, step * 3);
    }
    offset += size;
  });
  groups.push({ start: walls, count: arrays.index - walls, material: WALL });
  const { positions } = arrays;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < positions.length; at += 1) {
    const axis = at % 3;
    const value = positions[at] as number;
    min[axis] = Math.min(min[axis] as number, value);
    max[axis] = Math.max(max[axis] as number, value);
  }
  let painted: Float32Array | null = null;
  if (colours) {
    // Wood on the laser side and the back, the edge on the walls.
    painted = new Float32Array(vertices * 3);
    for (let at = 0; at < vertices; at += 1) {
      painted.set(at < wallStart ? colours.wood : colours.edge, at * 3);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: arrays.normals,
    uvs: arrays.uvs,
    indices: arrays.indices,
    colours: painted,
    groups,
    min: min as unknown as Vector,
    max: max as unknown as Vector,
  };
}

/** The triangles of a part where it lies, as thick as the material or its own sheet. */
export function partMesh(part: ModelPart, thickness: number): PartMesh {
  return meshOf(
    {
      lines: [part.outline, ...part.holes],
      width: part.width,
      height: part.height,
      flip: part.back?.flip ?? "sideways",
    },
    part.frame,
    thickOf(part, thickness),
    null,
  );
}

/** What the view makes the triangles of a part of: its packed lines, the size of its box and how its back was turned over. */
export interface ShapeInput {
  readonly shape: PackedShape;
  readonly width: number;
  readonly height: number;
  readonly flip: Flip;
}

/**
 * The triangles of a part in its own frame, LOCAL, as thick as the material, which
 * placedMatrix puts where the part lies; with colours, for the batch of plain parts.
 */
export function shapeMesh(
  input: ShapeInput,
  thickness: number,
  colours: MeshColours | null,
): PartMesh {
  return meshOf(
    {
      lines: shapeLines(input.shape),
      width: input.width,
      height: input.height,
      flip: input.flip,
    },
    LOCAL,
    thickness,
    colours,
  );
}

/**
 * The matrix that puts a point of LOCAL where a part of a frame lies, as three.js's
 * Matrix4 takes its elements, column by column: the plate's x, its y and the normal of
 * the laser side, which LOCAL has as x, -y and z, and the corner. Every frame turns
 * the same way round as LOCAL, so that the matrix never mirrors a face.
 */
export function placedMatrix(frame: Frame): number[] {
  const { origin, x, down, normal } = frame;
  return [
    x[0],
    x[1],
    x[2],
    0,
    -down[0],
    -down[1],
    -down[2],
    0,
    normal[0],
    normal[1],
    normal[2],
    0,
    origin[0],
    origin[1],
    origin[2],
    1,
  ];
}

/**
 * The box in the world of a part of a shape where a frame puts it, as thick as the
 * material: the same as the box of its triangles where they lie, from its outline
 * alone, as its holes lie inside it.
 */
export function worldBounds(
  shape: PackedShape,
  frame: Frame,
  thickness: number,
): { readonly min: Vector; readonly max: Vector } {
  const [ox, oy, oz] = frame.origin;
  const [xx, xy, xz] = frame.x;
  const [dx, dy, dz] = frame.down;
  const [nx, ny, nz] = frame.normal;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const outline = (shape.sizes[0] ?? 0) * 2;
  for (const deep of [-0, -thickness]) {
    for (let at = 0; at < outline; at += 2) {
      const x = shape.points[at] as number;
      const y = shape.points[at + 1] as number;
      const world = [
        clean(0 + ox + xx * x + dx * y + nx * deep),
        clean(0 + oy + xy * x + dy * y + ny * deep),
        clean(0 + oz + xz * x + dz * y + nz * deep),
      ];
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis] as number, world[axis] as number);
        max[axis] = Math.max(max[axis] as number, world[axis] as number);
      }
    }
  }
  return { min: min as unknown as Vector, max: max as unknown as Vector };
}
