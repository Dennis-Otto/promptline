/**
 * A detailed model made simpler, to a number of triangles that paper can take: the
 * edges whose removal changes the shape least go first, each pulled together into one
 * point, by the error of the planes round it (the quadrics of Garland and Heckbert).
 * An edge whose removal would fold a triangle over, pinch the surface or close a hole
 * stays. The colours of the triangles that stay stay with them; places on a picture
 * don't survive the moved points, so the simpler model has none.
 */
import {
  cross,
  dot,
  edgeKey,
  length,
  type Mesh,
  minus,
  type Triangle,
  unit,
  type Vec3,
} from "./mesh.ts";

/** A quadric of a point: the ten numbers of a symmetric 4 × 4 matrix. */
type Quadric = number[];

function planeQuadric(normal: Vec3, offset: number, weight: number): Quadric {
  const [a, b, c] = normal;
  const d = offset;
  return [
    a * a,
    a * b,
    a * c,
    a * d,
    b * b,
    b * c,
    b * d,
    c * c,
    c * d,
    d * d,
  ].map((value) => value * weight);
}

function add(into: Quadric, from: Quadric): void {
  for (let at = 0; at < 10; at += 1) {
    into[at] = (into[at] as number) + (from[at] as number);
  }
}

/** The error of a point by a quadric: the sum of its squared distances to the planes. */
function errorAt(q: Quadric, [x, y, z]: Vec3): number {
  const [a, b, c, d, e, f, g, h, i, j] = q as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return (
    a * x * x +
    2 * b * x * y +
    2 * c * x * z +
    2 * d * x +
    e * y * y +
    2 * f * y * z +
    2 * g * y +
    h * z * z +
    2 * i * z +
    j
  );
}

/** The point of least error of a quadric, where its matrix can be solved; null otherwise. */
function bestPoint(q: Quadric, scale: number): Vec3 | null {
  const [a, b, c, d, e, f, g, h, i] = q as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const det = a * (e * h - f * f) - b * (b * h - f * c) + c * (b * f - e * c);
  if (Math.abs(det) <= 1e-12 * scale) {
    return null;
  }
  // Cramer's rule for [a b c; b e f; c f h] p = -[d g i].
  const solve = (
    m: readonly [Vec3, Vec3, Vec3],
    r: Vec3,
    column: number,
  ): number => {
    const rows = m.map((row, at) =>
      row.map((value, k) => (k === column ? (r[at] as number) : value)),
    ) as [number[], number[], number[]];
    const [p, q2, s] = rows as [
      [number, number, number],
      [number, number, number],
      [number, number, number],
    ];
    return (
      (p[0] * (q2[1] * s[2] - q2[2] * s[1]) -
        p[1] * (q2[0] * s[2] - q2[2] * s[0]) +
        p[2] * (q2[0] * s[1] - q2[1] * s[0])) /
      det
    );
  };
  const m: [Vec3, Vec3, Vec3] = [
    [a, b, c],
    [b, e, f],
    [c, f, h],
  ];
  const r: Vec3 = [-d, -g, -i];
  return [solve(m, r, 0), solve(m, r, 1), solve(m, r, 2)];
}

/** The points of a triangle in order, as one key whichever way it turns. */
function sortedKey(points: readonly number[]): string {
  return [...points].sort((x, y) => x - y).join(",");
}

interface Candidate {
  readonly cost: number;
  readonly a: number;
  readonly b: number;
  readonly to: Vec3;
  readonly stamp: number;
}

/** A heap of the edges, the cheapest on top. */
class Heap {
  readonly #items: Candidate[] = [];

  get size(): number {
    return this.#items.length;
  }

  push(item: Candidate): void {
    const items = this.#items;
    items.push(item);
    let at = items.length - 1;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if ((items[up] as Candidate).cost <= item.cost) {
        break;
      }
      items[at] = items[up] as Candidate;
      at = up;
    }
    items[at] = item;
  }

  pop(): Candidate {
    const items = this.#items;
    const top = items[0] as Candidate;
    const last = items.pop() as Candidate;
    if (items.length > 0) {
      let at = 0;
      for (;;) {
        const left = 2 * at + 1;
        if (left >= items.length) {
          break;
        }
        const right = left + 1;
        const child =
          right < items.length &&
          (items[right] as Candidate).cost < (items[left] as Candidate).cost
            ? right
            : left;
        if ((items[child] as Candidate).cost >= last.cost) {
          break;
        }
        items[at] = items[child] as Candidate;
        at = child;
      }
      items[at] = last;
    }
    return top;
  }
}

/**
 * The model with no more than `target` triangles, where it had more: the edges whose
 * removal changes it least pulled together first. It may keep more where no further
 * edge can go without folding or pinching the surface.
 */
export function simplifyMesh(mesh: Mesh, target: number): Mesh {
  if (mesh.triangles.length <= target) {
    return mesh;
  }
  const positions = mesh.positions.map(
    (point) => [...point] as unknown as Vec3,
  );
  const corners = mesh.triangles.map(
    (triangle) => [...triangle.corners] as [number, number, number],
  );
  const alive = new Array<boolean>(corners.length).fill(true);
  let count = corners.length;
  const around = positions.map(() => new Set<number>());
  corners.forEach((triangle, at) => {
    for (const corner of triangle) {
      (around[corner] as Set<number>).add(at);
    }
  });
  let scale = 1e-9;
  for (const [x, y, z] of positions) {
    scale = Math.max(scale, Math.abs(x), Math.abs(y), Math.abs(z));
  }
  const quadrics = positions.map(() => new Array<number>(10).fill(0));
  const normalOf = (triangle: readonly number[]): Vec3 => {
    const [a, b, c] = triangle.map((corner) => positions[corner] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    return cross(minus(b, a), minus(c, a));
  };
  const edgeCount = new Map<string, number>();
  corners.forEach((triangle) => {
    const twice = normalOf(triangle);
    const area = length(twice) / 2;
    const normal = unit(twice);
    const q = planeQuadric(
      normal,
      -dot(normal, positions[triangle[0]] as Vec3),
      area,
    );
    for (const corner of triangle) {
      add(quadrics[corner] as Quadric, q);
    }
    triangle.forEach((a, side) => {
      const key = edgeKey(a, triangle[(side + 1) % 3] as number);
      edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
    });
  });
  // An open edge keeps its place: a steep plane through it, across its triangle.
  corners.forEach((triangle) => {
    const normal = unit(normalOf(triangle));
    triangle.forEach((a, side) => {
      const b = triangle[(side + 1) % 3] as number;
      if (edgeCount.get(edgeKey(a, b)) === 1) {
        const along = minus(positions[b] as Vec3, positions[a] as Vec3);
        const across = unit(cross(along, normal));
        const q = planeQuadric(
          across,
          -dot(across, positions[a] as Vec3),
          1000 * dot(along, along),
        );
        add(quadrics[a] as Quadric, q);
        add(quadrics[b] as Quadric, q);
      }
    });
  });
  const stamps = positions.map(() => 0);
  const heap = new Heap();
  const offer = (a: number, b: number) => {
    const q = [...(quadrics[a] as Quadric)];
    add(q, quadrics[b] as Quadric);
    const pa = positions[a] as Vec3;
    const pb = positions[b] as Vec3;
    const middle: Vec3 = [
      (pa[0] + pb[0]) / 2,
      (pa[1] + pb[1]) / 2,
      (pa[2] + pb[2]) / 2,
    ];
    const best = bestPoint(q, scale);
    // The point of least error, unless it lies far off the edge, where the ends and the middle stay.
    const choices = [pa, pb, middle];
    if (best && length(minus(best, middle)) <= length(minus(pa, pb))) {
      choices.push(best);
    }
    let to = pa;
    let cost = Number.POSITIVE_INFINITY;
    for (const choice of choices) {
      const error = errorAt(q, choice);
      if (error < cost) {
        cost = error;
        to = choice;
      }
    }
    heap.push({
      cost,
      a,
      b,
      to,
      stamp: (stamps[a] as number) + (stamps[b] as number),
    });
  };
  const neighbours = (point: number): Set<number> => {
    const found = new Set<number>();
    for (const at of around[point] as Set<number>) {
      for (const corner of corners[at] as number[]) {
        if (corner !== point) {
          found.add(corner);
        }
      }
    }
    return found;
  };
  const offered = new Set<string>();
  corners.forEach((triangle) => {
    triangle.forEach((a, side) => {
      const b = triangle[(side + 1) % 3] as number;
      const key = edgeKey(a, b);
      if (!offered.has(key)) {
        offered.add(key);
        offer(Math.min(a, b), Math.max(a, b));
      }
    });
  });
  const allowed = ({ a, b, to }: Candidate): boolean => {
    const shared = [...(around[a] as Set<number>)].filter((at) =>
      (around[b] as Set<number>).has(at),
    );
    const besideB = neighbours(b);
    const common = [...neighbours(a)].filter((point) => besideB.has(point));
    // The two points share only the triangles of their edge: no pinch.
    if (common.length !== shared.length) {
      return false;
    }
    const kept = new Set(
      [...(around[a] as Set<number>)]
        .filter((at) => !shared.includes(at))
        .map((at) => sortedKey(corners[at] as number[])),
    );
    for (const point of [a, b]) {
      for (const at of around[point] as Set<number>) {
        if (shared.includes(at)) {
          continue;
        }
        const before = corners[at] as number[];
        const after = before.map((corner) =>
          corner === a || corner === b ? -1 : corner,
        );
        const was = normalOf(before);
        const moved = after.map((corner) =>
          corner === -1 ? to : (positions[corner] as Vec3),
        ) as [Vec3, Vec3, Vec3];
        const now = cross(minus(moved[1], moved[0]), minus(moved[2], moved[0]));
        // No triangle folds over or loses its area, and none comes twice.
        if (
          dot(unit(now), unit(was)) < 0.2 ||
          (point === b &&
            kept.has(
              sortedKey(before.map((corner) => (corner === b ? a : corner))),
            ))
        ) {
          return false;
        }
      }
    }
    return true;
  };
  while (count > target && heap.size > 0) {
    const candidate = heap.pop();
    const { a, b } = candidate;
    if (
      candidate.stamp !== (stamps[a] as number) + (stamps[b] as number) ||
      !allowed(candidate)
    ) {
      continue;
    }
    positions[a] = candidate.to;
    add(quadrics[a] as Quadric, quadrics[b] as Quadric);
    for (const at of [...(around[b] as Set<number>)]) {
      const triangle = corners[at] as number[];
      if (triangle.includes(a)) {
        alive[at] = false;
        count -= 1;
        for (const corner of triangle) {
          (around[corner] as Set<number>).delete(at);
        }
      } else {
        triangle[triangle.indexOf(b)] = a;
        (around[a] as Set<number>).add(at);
      }
    }
    (around[b] as Set<number>).clear();
    // The edges of the point that stays cost anew; those of the other are gone.
    stamps[a] = (stamps[a] as number) + 1;
    stamps[b] = (stamps[b] as number) + 1;
    for (const point of neighbours(a)) {
      offer(a, point);
    }
  }
  const triangles: Triangle[] = [];
  corners.forEach((triangle, at) => {
    if (alive[at]) {
      const source = mesh.triangles[at] as Triangle;
      triangles.push({
        corners: triangle as unknown as readonly [number, number, number],
        ...(source.color === undefined ? {} : { color: source.color }),
      });
    }
  });
  return { positions, triangles };
}
