/**
 * The 3D model that papercraft unfolds: points and the triangles between them, as a
 * file of STL or OBJ, SolidCraft or a shape of a few numbers gives them, each triangle
 * with its colour or its place on a picture where the model has one. Before it is
 * unfolded, the points that lie on each other become one, the triangles turn the same
 * way round, outward, and the triangles of one flat side become one face. Plain
 * functions, so that the window, the chat and the tests make the same.
 */

import type { Refusal } from "../refusal.ts";
import { earTriangles } from "./plane.ts";

/** Why a model makes no paper: the words for an agent, and what the window says instead. */
export class PaperError extends RangeError {
  readonly refusal: Refusal;

  constructor(message: string, refusal: Refusal) {
    super(message);
    this.refusal = refusal;
  }
}

/** A point or a direction in 3D, in the units of the model. */
export type Vec3 = readonly [number, number, number];

/** A place on a picture, from its left and from its bottom, each from 0 to 1. */
export type Uv = readonly [number, number];

/** A triangle of a model: its corners by their points, and what it shows. */
export interface Triangle {
  readonly corners: readonly [number, number, number];
  /** Its colour as #rrggbb, where the model gives one. */
  readonly color?: string | undefined;
  /** The picture it shows, by its place among the model's pictures. */
  readonly texture?: number | undefined;
  /** Where each corner lies on that picture. */
  readonly uv?: readonly [Uv, Uv, Uv] | undefined;
}

/** A model of triangles. */
export interface Mesh {
  readonly positions: readonly Vec3[];
  readonly triangles: readonly Triangle[];
  /** The names of the pictures that its triangles show, such as the files of an OBJ. */
  readonly textures?: readonly string[] | undefined;
}

/** A flat side of a model: its corners round it, anticlockwise seen from outside. */
export interface Face {
  readonly corners: readonly number[];
  /** Its normal, out of the model, of length 1. */
  readonly normal: Vec3;
  /** The triangles it is made of, by their place in the model. */
  readonly triangles: readonly number[];
  readonly area: number;
  readonly color?: string | undefined;
}

/** A model of flat faces, with the triangles they are made of. */
export interface Solid {
  readonly positions: readonly Vec3[];
  readonly faces: readonly Face[];
  readonly triangles: readonly Triangle[];
  readonly textures?: readonly string[] | undefined;
}

export function minus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function plus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function times(a: Vec3, factor: number): Vec3 {
  return [a[0] * factor, a[1] * factor, a[2] * factor];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/** A direction of length 1; the zero vector stays as it is. */
export function unit(a: Vec3): Vec3 {
  const size = length(a);
  return size === 0 ? a : times(a, 1 / size);
}

/** The box round the points of a model. */
export function boundsOf(positions: readonly Vec3[]): {
  readonly min: Vec3;
  readonly max: Vec3;
} {
  const min = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  ];
  const max = [
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const point of positions) {
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis] as number, point[axis] as number);
      max[axis] = Math.max(max[axis] as number, point[axis] as number);
    }
  }
  return { min: min as unknown as Vec3, max: max as unknown as Vec3 };
}

/** The size of the box round the points of a model, along each axis. */
export function sizeOf(positions: readonly Vec3[]): Vec3 {
  if (positions.length === 0) {
    return [0, 0, 0];
  }
  const { min, max } = boundsOf(positions);
  return minus(max, min);
}

/** The normal of a polygon by Newell's way, which takes a bent one too; its length is twice its area. */
export function newell(points: readonly Vec3[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  points.forEach((a, at) => {
    const b = points[(at + 1) % points.length] as Vec3;
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  });
  return [x, y, z];
}

/**
 * The triangles of a flat polygon, as triples of its corners, each turning as it does: a
 * fan from its first corner, or cut off ear by ear where the polygon has a dent, as the
 * side of a letter that Blender writes as one face, whose fan would reach outside it.
 */
export function polygonTriangles(
  points: readonly Vec3[],
): [number, number, number][] {
  const normal: Vec3 = points.length > 3 ? newell(points) : [0, 0, 0];
  const dented =
    points.length > 3 &&
    points.some((b, at) => {
      const a = points[(at + points.length - 1) % points.length] as Vec3;
      const c = points[(at + 1) % points.length] as Vec3;
      return dot(cross(minus(b, a), minus(c, b)), normal) < 0;
    });
  if (!dented) {
    return points
      .slice(2)
      .map((_, at): [number, number, number] => [0, at + 1, at + 2]);
  }
  // Its corners on its own plane, anticlockwise about its normal.
  const u = unit(
    cross(
      normal,
      Math.abs(normal[2]) < 0.9 * length(normal) ? [0, 0, 1] : [1, 0, 0],
    ),
  );
  const v = unit(cross(normal, u));
  return earTriangles(points.map((point) => [dot(point, u), dot(point, v)]));
}

/** The model moved and scaled: each point times the factor. */
export function scaled(mesh: Mesh, factor: number): Mesh {
  return {
    ...mesh,
    positions: mesh.positions.map((point) => times(point, factor)),
  };
}

/**
 * The model with the points that lie within a tolerance of each other made one, and
 * without the triangles that have no area then, nor those that repeat another.
 */
export function cleanMesh(mesh: Mesh, tolerance: number): Mesh {
  const cell = tolerance * 2;
  // The points of each cell of the grid, by its column, row and layer: numbers, not the
  // text of 27 keys for each point, which took seconds for a model of 20,000 triangles.
  const cells = new Map<number, Map<number, Map<number, number[]>>>();
  const positions: Vec3[] = [];
  const index = mesh.positions.map((point) => {
    const [x, y, z] = point.map((value) => Math.floor(value / cell)) as [
      number,
      number,
      number,
    ];
    for (let dx = -1; dx <= 1; dx += 1) {
      const column = cells.get(x + dx);
      for (let dy = -1; dy <= 1 && column; dy += 1) {
        const row = column.get(y + dy);
        for (let dz = -1; dz <= 1 && row; dz += 1) {
          const near = row.get(z + dz);
          const found = near?.find(
            (at) => length(minus(positions[at] as Vec3, point)) <= tolerance,
          );
          if (found !== undefined) {
            return found;
          }
        }
      }
    }
    const at = positions.length;
    positions.push(point);
    let column = cells.get(x);
    if (!column) {
      column = new Map();
      cells.set(x, column);
    }
    let row = column.get(y);
    if (!row) {
      row = new Map();
      column.set(y, row);
    }
    const own = row.get(z);
    if (own) {
      own.push(at);
    } else {
      row.set(z, [at]);
    }
    return at;
  });
  const seen = new Set<string>();
  const least = tolerance * tolerance;
  const triangles = mesh.triangles.flatMap((triangle) => {
    const corners = triangle.corners.map((corner) => {
      // A whole number of a point alone: a corner such as "__proto__" would read the
      // prototype of the list as a point.
      const at = Number.isInteger(corner) ? index[corner] : undefined;
      if (at === undefined) {
        throw new PaperError("A face of the model names a point it lacks.", {
          key: "papercraft.why.broken",
        });
      }
      return at;
    }) as [number, number, number];
    const key = [...corners].sort((a, b) => a - b).join(",");
    const [a, b, c] = corners.map((corner) => positions[corner] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    if (
      new Set(corners).size < 3 ||
      seen.has(key) ||
      length(cross(minus(b, a), minus(c, a))) <= least
    ) {
      return [];
    }
    seen.add(key);
    return [{ ...triangle, corners }];
  });
  // Only the points that a triangle keeps.
  const used = new Map<number, number>();
  const kept: Vec3[] = [];
  const renumbered = triangles.map((triangle) => ({
    ...triangle,
    corners: triangle.corners.map((corner) => {
      let at = used.get(corner);
      if (at === undefined) {
        at = kept.length;
        used.set(corner, at);
        kept.push(positions[corner] as Vec3);
      }
      return at;
    }) as unknown as readonly [number, number, number],
  }));
  return { ...mesh, positions: kept, triangles: renumbered };
}

/** The key of an edge from one point to another, either way round. */
export function edgeKey(a: number, b: number): string {
  return a < b ? `${a},${b}` : `${b},${a}`;
}

/** Each edge by its key, with the triangles or faces that have it and where. */
export function edgesOf(
  polygons: readonly (readonly number[])[],
): Map<string, { readonly polygon: number; readonly at: number }[]> {
  const edges = new Map<string, { polygon: number; at: number }[]>();
  polygons.forEach((corners, polygon) => {
    corners.forEach((a, at) => {
      const key = edgeKey(a, corners[(at + 1) % corners.length] as number);
      const list = edges.get(key);
      if (list) {
        list.push({ polygon, at });
      } else {
        edges.set(key, [{ polygon, at }]);
      }
    });
  });
  return edges;
}

/** A triangle the other way round, its picture with it. */
function flipped(triangle: Triangle): Triangle {
  const [a, b, c] = triangle.corners;
  return {
    ...triangle,
    corners: [a, c, b],
    ...(triangle.uv
      ? { uv: [triangle.uv[0], triangle.uv[2], triangle.uv[1]] as const }
      : {}),
  };
}

/**
 * The model with each triangle turned as its neighbours are, across each edge that two
 * triangles share, and each part that hangs together turned outward, as its volume
 * says. An edge of three triangles or more joins none.
 */
export function orientMesh(mesh: Mesh): Mesh {
  const triangles = [...mesh.triangles];
  const edges = edgesOf(triangles.map((triangle) => triangle.corners));
  const done = new Array<boolean>(triangles.length).fill(false);
  for (let start = 0; start < triangles.length; start += 1) {
    if (done[start]) {
      continue;
    }
    done[start] = true;
    const part = [start];
    for (let next = 0; next < part.length; next += 1) {
      const at = part[next] as number;
      const corners = (triangles[at] as Triangle).corners;
      corners.forEach((a, side) => {
        const b = corners[(side + 1) % 3] as number;
        const shared = edges.get(edgeKey(a, b)) as { polygon: number }[];
        if (shared.length !== 2) {
          return;
        }
        const other = (
          (shared[0] as { polygon: number }).polygon === at
            ? shared[1]
            : shared[0]
        ) as { polygon: number };
        if (done[other.polygon]) {
          return;
        }
        const theirs = (triangles[other.polygon] as Triangle).corners;
        const from = theirs.indexOf(a);
        // A neighbour that runs along the edge the same way is turned round.
        if (theirs[(from + 1) % 3] === b) {
          triangles[other.polygon] = flipped(
            triangles[other.polygon] as Triangle,
          );
        }
        done[other.polygon] = true;
        part.push(other.polygon);
      });
    }
    // Turned outward: the volume of a part seen from its middle is positive.
    const points = part.flatMap(
      (at) => (triangles[at] as Triangle).corners as readonly number[],
    );
    const middle = times(
      points.reduce<Vec3>(
        (sum, point) => plus(sum, mesh.positions[point] as Vec3),
        [0, 0, 0],
      ),
      1 / points.length,
    );
    const volume = part.reduce((sum, at) => {
      const [a, b, c] = (triangles[at] as Triangle).corners.map((corner) =>
        minus(mesh.positions[corner] as Vec3, middle),
      ) as [Vec3, Vec3, Vec3];
      return sum + dot(a, cross(b, c));
    }, 0);
    if (volume < 0) {
      for (const at of part) {
        triangles[at] = flipped(triangles[at] as Triangle);
      }
    }
  }
  return { ...mesh, triangles };
}

/** How close two directions are to count as one plane: within about a twentieth of a degree. */
export const FLAT = Math.cos((0.05 * Math.PI) / 180);

/**
 * The faces of a model: the triangles side by side that lie in one plane, show the same
 * colour or picture and turn the same way, each face growing only while it stays one
 * piece without a hole, as a face of paper must. The largest triangles start a face
 * first. `plane` is how far from the plane a point may lie, in the model's units.
 */
export function facesOf(mesh: Mesh, plane: number): Solid {
  const { positions, triangles } = mesh;
  const normals = triangles.map((triangle) =>
    newell(triangle.corners.map((corner) => positions[corner] as Vec3)),
  );
  const edges = edgesOf(triangles.map((triangle) => triangle.corners));
  const order = triangles
    .map((_, at) => at)
    .sort(
      (a, b) =>
        length(normals[b] as Vec3) - length(normals[a] as Vec3) || a - b,
    );
  const taken = new Array<boolean>(triangles.length).fill(false);
  const faces: Face[] = [];
  for (const seed of order) {
    if (taken[seed]) {
      continue;
    }
    taken[seed] = true;
    const first = triangles[seed] as Triangle;
    const normal = unit(normals[seed] as Vec3);
    const offset = dot(normal, positions[first.corners[0]] as Vec3);
    // The edges of the face's border, from each point to the next, and how many start at each point.
    const border = new Map<number, number>();
    const starts = new Map<number, number>();
    const addEdge = (a: number, b: number) => {
      border.set(a * positions.length + b, a);
      starts.set(a, (starts.get(a) ?? 0) + 1);
    };
    const dropEdge = (a: number, b: number) => {
      border.delete(a * positions.length + b);
      starts.set(a, (starts.get(a) as number) - 1);
    };
    const corners = first.corners;
    corners.forEach((a, side) => {
      addEdge(a, corners[(side + 1) % 3] as number);
    });
    const members = [seed];
    for (let next = 0; next < members.length; next += 1) {
      const own = (triangles[members[next] as number] as Triangle).corners;
      own.forEach((a, side) => {
        const b = own[(side + 1) % 3] as number;
        const shared = edges.get(edgeKey(a, b)) as { polygon: number }[];
        if (shared.length !== 2) {
          return;
        }
        const other = (
          (shared[0] as { polygon: number }).polygon === members[next]
            ? shared[1]
            : shared[0]
        ) as { polygon: number };
        const candidate = triangles[other.polygon] as Triangle;
        if (
          taken[other.polygon] ||
          candidate.color !== first.color ||
          candidate.texture !== first.texture ||
          dot(unit(normals[other.polygon] as Vec3), normal) < FLAT ||
          candidate.corners.some(
            (corner) =>
              Math.abs(dot(normal, positions[corner] as Vec3) - offset) > plane,
          )
        ) {
          return;
        }
        // Which of its edges run along the border, the other way round.
        const theirs = candidate.corners;
        const along = theirs.filter((c, at) =>
          border.has((theirs[(at + 1) % 3] as number) * positions.length + c),
        ).length;
        const apex = theirs.find(
          (c, at) =>
            !border.has(
              (theirs[(at + 1) % 3] as number) * positions.length + c,
            ) &&
            !border.has(
              c * positions.length + (theirs[(at + 2) % 3] as number),
            ),
        );
        // One edge along the border and its third point on the border would close a
        // ring round a hole; the edge of a triangle turned the wrong way is along none.
        if (
          along === 0 ||
          (along === 1 && (starts.get(apex as number) ?? 0) > 0)
        ) {
          return;
        }
        theirs.forEach((c, at) => {
          const d = theirs[(at + 1) % 3] as number;
          if (border.has(d * positions.length + c)) {
            dropEdge(d, c);
          } else {
            addEdge(c, d);
          }
        });
        taken[other.polygon] = true;
        members.push(other.polygon);
      });
    }
    // The border once round, from its first point.
    const next = new Map<number, number>();
    for (const [key, a] of border) {
      next.set(a, key - a * positions.length);
    }
    const start = border.values().next().value as number;
    const loop = [start];
    for (let at = next.get(start) as number; at !== start; ) {
      loop.push(at);
      at = next.get(at) as number;
    }
    const twice = newell(loop.map((corner) => positions[corner] as Vec3));
    faces.push({
      corners: loop,
      normal,
      triangles: members,
      area: length(twice) / 2,
      ...(first.color === undefined ? {} : { color: first.color }),
    });
  }
  return {
    positions,
    faces,
    triangles,
    ...(mesh.textures ? { textures: mesh.textures } : {}),
  };
}

/** How many triangles, points and edges of the model are open or shared by more than two. */
export function meshReport(mesh: Mesh): {
  readonly triangles: number;
  readonly points: number;
  /** Edges of one triangle only, where the model is open. */
  readonly open: number;
  /** Edges of three triangles or more, which no paper can make. */
  readonly crowded: number;
} {
  const edges = edgesOf(mesh.triangles.map((triangle) => triangle.corners));
  let open = 0;
  let crowded = 0;
  for (const list of edges.values()) {
    if (list.length === 1) {
      open += 1;
    } else if (list.length > 2) {
      crowded += 1;
    }
  }
  return {
    triangles: mesh.triangles.length,
    points: mesh.positions.length,
    open,
    crowded,
  };
}
