/**
 * The bodies of a model of 3D, such as the boards of a shelf that a file holds as one
 * mesh: the triangles that hang together, each body closed on its own and turned outward,
 * though the boards touch each other in the file. Points that lie on each other become
 * one first, as an STL writes each corner of each triangle anew. Plain functions, for the
 * thread of the work and the tests alike.
 */
import type { Mesh } from "../crystal/mesh.ts";
import {
  cross,
  dot,
  length,
  minus,
  plus,
  times,
  unit,
  type Vec3,
} from "../papercraft/mesh.ts";

/** A body of a model. */
export interface Body {
  /** Its name in the file; empty where it has none. */
  readonly name: string;
  /** Its points, in mm. */
  readonly points: readonly Vec3[];
  /** Three points of each triangle, anticlockwise seen from outside. */
  readonly triangles: readonly (readonly [number, number, number])[];
  /** The normal of each triangle, out of the body, of length 1. */
  readonly normals: readonly Vec3[];
  /** The area of each triangle, in mm². */
  readonly areas: readonly number[];
  /** Its volume, in mm³. */
  readonly volume: number;
  /** The area of the faces that it lacks where it is open, in mm²; none for edges that only don't meet at their ends. */
  readonly open: number;
}

/** How far apart two corners of a file may lie and still be one point, of the size of the model. */
const WELD = 2e-6;

/** The least that this is, in mm: far finer than a laser cuts. */
const LEAST_WELD = 1e-4;

/** How many times as wide as the tolerance a cell of the grid of the points is, so that few points lie near its edge. */
const CELL = 64;

/** The points of a mesh, those that lie on each other as one, and which one each corner is. */
function welded(
  mesh: Mesh,
  tolerance: number,
): { points: Vec3[]; of: Uint32Array } {
  const count = mesh.positions.length / 3;
  const points: Vec3[] = [];
  const of = new Uint32Array(count);
  // A table of the points by the cell of a grid that each lies in, in plain numbers: a
  // file has three corners for each of its triangles, up to some millions.
  let size = 16;
  while (size < count * 2) {
    size *= 2;
  }
  const first = new Int32Array(size).fill(-1);
  const next = new Int32Array(count);
  const cell = tolerance * CELL;
  const slot = (x: number, y: number, z: number) =>
    (Math.imul(x, 73_856_093) ^
      Math.imul(y, 19_349_663) ^
      Math.imul(z, 83_492_791)) &
    (size - 1);
  const find = (at: number, x: number, y: number, z: number) => {
    for (let other = first[at] as number; other >= 0; ) {
      const [a, b, c] = points[other] as Vec3;
      if (
        Math.abs(a - x) <= tolerance &&
        Math.abs(b - y) <= tolerance &&
        Math.abs(c - z) <= tolerance
      ) {
        return other;
      }
      other = next[other] as number;
    }
    return -1;
  };
  /** The cells along an axis that a point within the tolerance can lie in: mostly one. */
  const cells = (value: number) => {
    const low = Math.floor((value - tolerance) / cell);
    const high = Math.floor((value + tolerance) / cell);
    return low === high ? [low] : [low, high];
  };
  for (let at = 0; at < count; at += 1) {
    const x = mesh.positions[at * 3] as number;
    const y = mesh.positions[at * 3 + 1] as number;
    const z = mesh.positions[at * 3 + 2] as number;
    let found = -1;
    for (const i of cells(x)) {
      for (const j of cells(y)) {
        for (const k of cells(z)) {
          found = found < 0 ? find(slot(i, j, k), x, y, z) : found;
        }
      }
    }
    if (found < 0) {
      found = points.length;
      points.push([x, y, z]);
      const own = slot(
        Math.floor(x / cell),
        Math.floor(y / cell),
        Math.floor(z / cell),
      );
      next[found] = first[own] as number;
      first[own] = found;
    }
    of[at] = found;
  }
  return { points, of };
}

/** How near two faces round an edge must lie to lie on each other, in radians. */
const SAME = 1e-4;

/** A side of a triangle: the triangle, and whether it runs from the lower point to the higher. */
interface Side {
  readonly triangle: number;
  readonly up: boolean;
}

/**
 * The sides that go together along an edge that more than two triangles share, as where
 * two boards touch along it: each with the one that bounds the same material, the next
 * one round the edge from its inner face on. None where the triangles don't turn the same
 * way round, as a file that is broken there has them.
 */
function pairsRound(
  sides: readonly Side[],
  from: Vec3,
  to: Vec3,
  normals: readonly Vec3[],
): [number, number][] {
  const ups = sides.filter((side) => side.up);
  if (ups.length * 2 !== sides.length) {
    return [];
  }
  const axis = unit(minus(to, from));
  // The way from the edge into each triangle, crosswise to the edge, as an angle round it.
  const inward = (side: Side) =>
    cross(normals[side.triangle] as Vec3, side.up ? axis : times(axis, -1));
  const right = inward(sides[0] as Side);
  const ahead = cross(axis, right);
  const angle = (side: Side) => {
    const way = inward(side);
    return Math.atan2(dot(way, ahead), dot(way, right));
  };
  const turn = 2 * Math.PI;
  const taken = new Set<number>();
  return ups.map((up): [number, number] => {
    // The material of a triangle that runs up the edge lies clockwise of it, seen along
    // the edge: the next side that way bounds it on its other face. One that lies on it,
    // as the face of a board that touches this one, bounds the other's material.
    const own = angle(up);
    const [next] = sides
      .filter((side) => !side.up && !taken.has(side.triangle))
      .map((side) => {
        const by = (((own - angle(side)) % turn) + turn) % turn;
        return { side, by: by < SAME || by > turn - SAME ? turn : by };
      })
      .sort((one, other) => one.by - other.by) as [
      { readonly side: Side; readonly by: number },
    ];
    taken.add(next.side.triangle);
    return [up.triangle, next.side.triangle];
  });
}

/** The bodies of an object of a file: its triangles that hang together, by its name. */
function bodiesOfObject(
  name: string,
  points: readonly Vec3[],
  corners: readonly (readonly [number, number, number])[],
): Body[] {
  const sides = new Map<number, Side[]>();
  const count = points.length;
  corners.forEach((triangle, at) => {
    triangle.forEach((a, side) => {
      const b = triangle[(side + 1) % 3] as number;
      const key = a < b ? a * count + b : b * count + a;
      const list = sides.get(key);
      if (list) {
        list.push({ triangle: at, up: a < b });
      } else {
        sides.set(key, [{ triangle: at, up: a < b }]);
      }
    });
  });
  const normals = corners.map((triangle) => {
    const [a, b, c] = triangle.map((point) => points[point] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    return cross(minus(b, a), minus(c, a));
  });
  const units = normals.map(unit);
  // The neighbours of each triangle, and whether it turns the same way round as they do.
  const beside: { to: number; same: boolean }[][] = corners.map(() => []);
  // The edges that border one triangle alone, from end to end as the triangle has them.
  const rims = new Map<number, [number, number][]>();
  const join = (a: number, b: number, same: boolean) => {
    beside[a]?.push({ to: b, same });
    beside[b]?.push({ to: a, same });
  };
  for (const [key, list] of sides) {
    const [first, second] = list as [Side, Side | undefined];
    if (!second) {
      const low = Math.floor(key / count);
      const high = key - low * count;
      rims.set(first.triangle, [
        ...(rims.get(first.triangle) ?? []),
        first.up ? [low, high] : [high, low],
      ]);
    } else if (list.length === 2) {
      join(first.triangle, second.triangle, first.up !== second.up);
    } else {
      const from = Math.floor(key / count);
      for (const [a, b] of pairsRound(
        list,
        points[from] as Vec3,
        points[key - from * count] as Vec3,
        units,
      )) {
        join(a, b, true);
      }
    }
  }
  const turned = new Int8Array(corners.length);
  const bodies: Body[] = [];
  for (let start = 0; start < corners.length; start += 1) {
    if (turned[start] !== 0) {
      continue;
    }
    turned[start] = 1;
    const members = [start];
    for (let next = 0; next < members.length; next += 1) {
      const at = members[next] as number;
      for (const { to, same } of beside[at] as {
        to: number;
        same: boolean;
      }[]) {
        if (turned[to] === 0) {
          turned[to] = same ? (turned[at] as number) : -(turned[at] as number);
          members.push(to);
        }
      }
    }
    bodies.push(bodyOf(name, points, corners, normals, turned, members, rims));
  }
  return bodies;
}

/** A body of the triangles that hang together, turned outward, with its own points alone. */
function bodyOf(
  name: string,
  points: readonly Vec3[],
  corners: readonly (readonly [number, number, number])[],
  normals: readonly Vec3[],
  turned: Int8Array,
  members: readonly number[],
  rims: ReadonlyMap<number, readonly (readonly [number, number])[]>,
): Body {
  const of = new Map<number, number>();
  const own: Vec3[] = [];
  const placed = (point: number) => {
    let at = of.get(point);
    if (at === undefined) {
      at = own.length;
      of.set(point, at);
      own.push(points[point] as Vec3);
    }
    return at;
  };
  const kept = members.map((at) => {
    const [a, b, c] = corners[at] as readonly [number, number, number];
    return (turned[at] === 1
      ? [placed(a), placed(b), placed(c)]
      : [placed(a), placed(c), placed(b)]) as unknown as readonly [
      number,
      number,
      number,
    ];
  });
  // Six times the volume, from a point of the body, so that a body far from the origin
  // loses no digits.
  const origin = own[0] as Vec3;
  const six = kept.reduce((sum, triangle) => {
    const [a, b, c] = triangle.map((point) =>
      minus(own[point] as Vec3, origin),
    ) as [Vec3, Vec3, Vec3];
    return sum + dot(a, cross(b, c));
  }, 0);
  const way = six < 0 ? -1 : 1;
  return {
    name,
    points: own,
    triangles: way === 1 ? kept : kept.map(([a, b, c]) => [a, c, b] as const),
    normals: members.map((at) =>
      times(unit(normals[at] as Vec3), way * (turned[at] as number)),
    ),
    areas: members.map((at) => Math.hypot(...(normals[at] as Vec3)) / 2),
    volume: Math.abs(six) / 6,
    open: lackOf(
      points,
      members.flatMap((at) =>
        (rims.get(at) ?? []).map(([from, to]): readonly [number, number] =>
          turned[at] === 1 ? [from, to] : [to, from],
        ),
      ),
    ),
  };
}

/**
 * The area that rims enclose, in mm², each on its own, as the two ends of a tube look
 * away from each other: nothing where an edge only meets two shorter ones.
 */
function lackOf(
  points: readonly Vec3[],
  rims: readonly (readonly [number, number])[],
): number {
  const root = new Map<number, number>();
  const rootOf = (point: number): number => {
    let at = point;
    for (let up = root.get(at); up !== undefined; up = root.get(at)) {
      at = up;
    }
    return at;
  };
  for (const [from, to] of rims) {
    const [a, b] = [rootOf(from), rootOf(to)];
    if (a !== b) {
      root.set(a, b);
    }
  }
  const sums = new Map<number, Vec3>();
  for (const [from, to] of rims) {
    const rim = rootOf(from);
    // From a point of the rim itself, so that one far from the origin loses no digits.
    const origin = points[rim] as Vec3;
    sums.set(
      rim,
      plus(
        sums.get(rim) ?? [0, 0, 0],
        cross(
          minus(points[from] as Vec3, origin),
          minus(points[to] as Vec3, origin),
        ),
      ),
    );
  }
  return [...sums.values()].reduce((sum, area) => sum + length(area) / 2, 0);
}

/** The bodies of a model, object by object as its file names them. */
export function bodiesOf(mesh: Mesh): Body[] {
  if (mesh.triangles.length === 0) {
    return [];
  }
  const reach = mesh.positions.reduce(
    (most, value) => Math.max(most, Math.abs(value)),
    0,
  );
  const { points, of } = welded(mesh, Math.max(LEAST_WELD, reach * WELD));
  const objects = mesh.objects ?? [{ name: "", from: 0 }];
  const end = mesh.triangles.length / 3;
  return objects.flatMap(({ name, from }, at) => {
    const corners: [number, number, number][] = [];
    for (
      let triangle = from;
      triangle < (objects[at + 1]?.from ?? end);
      triangle += 1
    ) {
      const [a, b, c] = [0, 1, 2].map(
        (corner) =>
          of[mesh.triangles[triangle * 3 + corner] as number] as number,
      ) as [number, number, number];
      // Without those that have no area once their points are one.
      if (a !== b && b !== c && c !== a) {
        corners.push([a, b, c]);
      }
    }
    return bodiesOfObject(name, points, corners);
  });
}
