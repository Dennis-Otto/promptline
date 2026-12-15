/**
 * Models of the drawing's own 3D view for papercraft: the hull round all its parts, a
 * closed shape of paper as large as the thing that the plates make, or one plate as a
 * flat prism of its outline and its thickness, its holes left out. Plain functions.
 */
import { cross, dot, length, type Mesh, minus, type Vec3 } from "./mesh.ts";
import { earTriangles, type Point } from "./plane.ts";

/**
 * The convex hull of points, as a closed model of triangles, each anticlockwise seen
 * from outside. A RangeError where the points lie in one plane, as they make no body.
 */
export function convexHull3d(points: readonly Vec3[]): Mesh {
  const size = Math.max(
    1e-9,
    ...points.flatMap((point) => point.map((value) => Math.abs(value))),
  );
  const eps = size * 1e-9;
  const flat = () =>
    new RangeError("The model is flat: its points lie in one plane.");
  if (points.length < 4) {
    throw flat();
  }
  // A first body of four points far apart: the two farthest apart along an axis,
  // the one farthest from their line, and the one farthest from their plane.
  let widest = { low: 0, high: 0, span: -1 };
  for (let axis = 0; axis < 3; axis += 1) {
    let low = 0;
    let high = 0;
    points.forEach((point, at) => {
      if ((point[axis] as number) < ((points[low] as Vec3)[axis] as number)) {
        low = at;
      }
      if ((point[axis] as number) > ((points[high] as Vec3)[axis] as number)) {
        high = at;
      }
    });
    const span =
      ((points[high] as Vec3)[axis] as number) -
      ((points[low] as Vec3)[axis] as number);
    if (span > widest.span) {
      widest = { low, high, span };
    }
  }
  const a = widest.low;
  const b = widest.high;
  const pa = points[a] as Vec3;
  const ab = minus(points[b] as Vec3, pa);
  let c = -1;
  let far = eps;
  points.forEach((point, at) => {
    const away = length(cross(ab, minus(point, pa)));
    if (away > far) {
      far = away;
      c = at;
    }
  });
  if (c < 0) {
    throw flat();
  }
  const normal = cross(ab, minus(points[c] as Vec3, pa));
  let d = -1;
  far = eps * length(normal);
  points.forEach((point, at) => {
    const away = Math.abs(dot(normal, minus(point, pa)));
    if (away > far) {
      far = away;
      d = at;
    }
  });
  if (d < 0) {
    throw flat();
  }
  const below = dot(normal, minus(points[d] as Vec3, pa)) < 0;
  // Each face turns anticlockwise seen from outside, away from the fourth point.
  let faces: [number, number, number][] = below
    ? [
        [a, b, c],
        [a, d, b],
        [b, d, c],
        [c, d, a],
      ]
    : [
        [a, c, b],
        [a, b, d],
        [b, c, d],
        [c, a, d],
      ];
  const sees = (face: readonly [number, number, number], point: Vec3) => {
    const [i, j, k] = face.map((at) => points[at] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    const n = cross(minus(j, i), minus(k, i));
    return dot(n, minus(point, i)) > eps * length(n);
  };
  points.forEach((point, at) => {
    if (at === a || at === b || at === c || at === d) {
      return;
    }
    const seen = faces.filter((face) => sees(face, point));
    if (seen.length === 0) {
      return;
    }
    const edges = new Set(
      seen.flatMap(([i, j, k]) => [`${i},${j}`, `${j},${k}`, `${k},${i}`]),
    );
    const horizon = seen.flatMap(([i, j, k]) =>
      (
        [
          [i, j],
          [j, k],
          [k, i],
        ] as const
      ).filter(([u, v]) => !edges.has(`${v},${u}`)),
    );
    faces = [
      ...faces.filter((face) => !seen.includes(face)),
      ...horizon.map(([u, v]): [number, number, number] => [u, v, at]),
    ];
  });
  return {
    positions: points,
    triangles: faces.map((corners) => ({ corners })),
  };
}

/** Where a plate lies in 3D: its corner, the ways of its x and of its y (down on the plate), and its normal. */
export interface PlateFrame {
  readonly origin: Vec3;
  readonly x: Vec3;
  readonly down: Vec3;
  readonly normal: Vec3;
}

/** A point of a plate's outline in 3D, at a depth along its normal. */
function placed(frame: PlateFrame, [x, y]: Point, depth: number): Vec3 {
  return [0, 1, 2].map(
    (axis) =>
      (frame.origin[axis] as number) +
      (frame.x[axis] as number) * x +
      (frame.down[axis] as number) * y +
      (frame.normal[axis] as number) * depth,
  ) as unknown as Vec3;
}

/**
 * A plate as a closed model: its outline at the front and at the back, its thickness
 * behind it, and a side for each edge of the outline; its holes left out. Its
 * triangles turn either way: orientMesh turns them outward.
 */
export function plateMesh(
  outline: readonly Point[],
  thickness: number,
  frame: PlateFrame,
): Mesh {
  const n = outline.length;
  const positions = [
    ...outline.map((point) => placed(frame, point, 0)),
    ...outline.map((point) => placed(frame, point, -thickness)),
  ];
  const caps = earTriangles(outline);
  const triangles: { corners: readonly [number, number, number] }[] = [
    ...caps.map((corners) => ({ corners })),
    ...caps.map(([i, j, k]) => ({ corners: [k + n, j + n, i + n] as const })),
  ];
  for (let at = 0; at < n; at += 1) {
    const next = (at + 1) % n;
    triangles.push(
      { corners: [at, next, n + next] },
      { corners: [at, n + next, n + at] },
    );
  }
  return { positions, triangles };
}
