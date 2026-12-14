/**
 * The triangles of a part of the 3D view: its laser side and its back, each its outline
 * with its holes, and the walls round the outline and in each hole, as thick as the
 * material, where the part lies in the world. The laser side and the back each take the
 * marks of their face as a picture, by coordinates that put each mark where the plate
 * shows it, the right side outward; the walls are the dark edge that the laser cuts.
 *
 * Plain arrays, which three.js takes as they are and the tests read without a page.
 */
import { ShapeUtils, Vector2 } from "three";
import { type Vector, worldPoint } from "../../shared/document/assembly.ts";
import type { Point } from "../../shared/document/path-data.ts";
import { backPoint } from "../../shared/solid/marks.ts";
import type { ModelPart } from "../../shared/solid/model.ts";
import type { SolidPart } from "../../shared/solid/parts.ts";

/** The groups of the triangles of a part, each drawn with a material of its own. */
export const FRONT = 0;
export const BACK = 1;
export const WALL = 2;

/** The triangles of a part, as three.js takes them. */
export interface PartMesh {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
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

function minus(a: Vector, b: Vector): Vector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vector, b: Vector): Vector {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function unit(vector: Vector): Vector {
  const length = Math.max(Math.hypot(...vector), 1e-12);
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

/** The triangles of a part as they grow, group by group. */
class Builder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly indices: number[] = [];
  readonly groups: { start: number; count: number; material: number }[] = [];

  /** A point with its normal and its place on its picture; its number. */
  vertex(at: Vector, normal: Vector, uv: Point): number {
    this.positions.push(...at);
    this.normals.push(...normal);
    this.uvs.push(...uv);
    return this.positions.length / 3 - 1;
  }

  /** A triangle of three points, turned so that it faces the way of the normal. */
  triangle(a: number, b: number, c: number, normal: Vector): void {
    const at = (index: number): Vector => [
      this.positions[index * 3] as number,
      this.positions[index * 3 + 1] as number,
      this.positions[index * 3 + 2] as number,
    ];
    const facing = dot(cross(minus(at(b), at(a)), minus(at(c), at(a))), normal);
    this.indices.push(...(facing >= 0 ? [a, b, c] : [a, c, b]));
  }

  /** Starts a group of a material, which takes the triangles that follow. */
  group(material: number): void {
    this.groups.push({ start: this.indices.length, count: 0, material });
  }

  /** Ends the last group. */
  close(): void {
    const last = this.groups[this.groups.length - 1] as {
      start: number;
      count: number;
    };
    last.count = this.indices.length - last.start;
  }
}

/** The triangles of a part where it lies, as thick as the material. */
export function partMesh(part: ModelPart, thickness: number): PartMesh {
  const outline = cleanLoop(part.outline);
  const holes = part.holes.map(cleanLoop).filter((hole) => hole.length > 2);
  const loops = [outline, ...holes];
  const flat = loops.flat();
  const triangles = ShapeUtils.triangulateShape(
    outline.map(([x, y]) => new Vector2(x, y)),
    holes.map((hole) => hole.map(([x, y]) => new Vector2(x, y))),
  );
  const { frame } = part;
  const builder = new Builder();
  const width = part.width;
  const height = part.height;
  // The box of the part from its own corner, as backPoint takes it.
  const whole = {
    box: { x: 0, y: 0, width: part.width, height: part.height },
  } as SolidPart;
  const backFlip = part.back?.flip ?? "sideways";
  const sides = [
    {
      material: FRONT,
      depth: 0,
      normal: frame.normal,
      uv: ([x, y]: Point): Point => [x / width, 1 - y / height],
    },
    {
      material: BACK,
      depth: thickness,
      normal: minus([0, 0, 0], frame.normal),
      uv: (point: Point): Point => {
        const [x, y] = backPoint(whole, backFlip, point);
        return [x / width, 1 - y / height];
      },
    },
  ];
  for (const side of sides) {
    builder.group(side.material);
    const numbers = flat.map((point) =>
      builder.vertex(
        worldPoint(frame, point, side.depth),
        side.normal,
        side.uv(point),
      ),
    );
    for (const [a, b, c] of triangles) {
      builder.triangle(
        numbers[a as number] as number,
        numbers[b as number] as number,
        numbers[c as number] as number,
        side.normal,
      );
    }
    builder.close();
  }
  builder.group(WALL);
  loops.forEach((loop, at) => {
    // Out of the material: away from the outline's inside, and into a hole.
    const outward = (signedArea(loop) > 0 ? 1 : -1) * (at === 0 ? 1 : -1);
    const normals = loop.map((point, index) => {
      const [x1, y1] = loop[(index + 1) % loop.length] as Point;
      const [dx, dy] = [x1 - point[0], y1 - point[1]];
      const [nx, ny] = [dy * outward, -dx * outward];
      return unit([
        frame.x[0] * nx + frame.down[0] * ny,
        frame.x[1] * nx + frame.down[1] * ny,
        frame.x[2] * nx + frame.down[2] * ny,
      ]);
    });
    loop.forEach((point, index) => {
      const next = loop[(index + 1) % loop.length] as Point;
      const own = normals[index] as Vector;
      const before = normals[(index + loop.length - 1) % loop.length] as Vector;
      const after = normals[(index + 1) % loop.length] as Vector;
      // A wall looks round where it meets the next at a small angle, as on a curve.
      const blend = (other: Vector) =>
        dot(own, other) >= SMOOTH
          ? unit([own[0] + other[0], own[1] + other[1], own[2] + other[2]])
          : own;
      const [start, end] = [blend(before), blend(after)];
      const corners = [
        builder.vertex(worldPoint(frame, point, 0), start, [0, 0]),
        builder.vertex(worldPoint(frame, next, 0), end, [0, 0]),
        builder.vertex(worldPoint(frame, next, thickness), end, [0, 0]),
        builder.vertex(worldPoint(frame, point, thickness), start, [0, 0]),
      ] as const;
      builder.triangle(corners[0], corners[1], corners[2], own);
      builder.triangle(corners[0], corners[2], corners[3], own);
    });
  });
  builder.close();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  builder.positions.forEach((value, index) => {
    const axis = index % 3;
    min[axis] = Math.min(min[axis] as number, value);
    max[axis] = Math.max(max[axis] as number, value);
  });
  return {
    positions: new Float32Array(builder.positions),
    normals: new Float32Array(builder.normals),
    uvs: new Float32Array(builder.uvs),
    indices: new Uint32Array(builder.indices),
    groups: builder.groups,
    min: min as unknown as Vector,
    max: max as unknown as Vector,
  };
}
