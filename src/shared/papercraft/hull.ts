/**
 * Models of the drawing's own 3D view for papercraft: the hull round all its parts, a
 * closed shape of paper as large as the thing that the plates make, or one plate as a
 * flat prism of its outline and its thickness, its holes left out. Plain functions.
 */
import { fewerLines } from "../document/fewer-lines.ts";
import {
  cross,
  dot,
  length,
  type Mesh,
  minus,
  PaperError,
  unit,
  type Vec3,
} from "./mesh.ts";
import { convexHull, earTriangles, type Point } from "./plane.ts";

/**
 * How far the hull of a design may cut the corners of a curve of many short lines, in
 * mm: as far as the parts built in SolidCraft do, far finer than one folds paper.
 */
const HULL_TOLERANCE = 0.01;

/**
 * The points of an outline that a hull round it can touch: those of its own hull, and of
 * a curve of hundreds of short lines those of the fewer lines within HULL_TOLERANCE.
 */
export function hullPoints(outline: readonly Point[]): Point[] {
  const anchors = convexHull(outline).map((at) => ({ at }));
  return fewerLines({ closed: true, anchors }, HULL_TOLERANCE).anchors.map(
    ({ at }) => at,
  );
}

/** A face of the hull so far, with the points outside it that no other face keeps. */
interface HullFace {
  readonly corners: readonly [number, number, number];
  /** Its normal, outward and of length 1, and how far it lies along it. */
  readonly normal: Vec3;
  readonly offset: number;
  readonly outside: number[];
  /** The farthest of the points outside it, and how far. */
  farthest: number;
  far: number;
}

/**
 * The convex hull of points, as a closed model of triangles, each anticlockwise seen
 * from outside. A RangeError where the points lie in one plane, as they make no body.
 *
 * Each face keeps the points outside it, and the hull grows by the farthest of them
 * (the Quickhull of Barber, Dobkin and Huhdanpaa): a point is tested against the few
 * faces that take the place of the one that kept it, not against every face, which held
 * the app for seconds on the thousands of points of the wheels of a design.
 */
export function convexHull3d(points: readonly Vec3[]): Mesh {
  let size = 1e-9;
  for (const [x, y, z] of points) {
    size = Math.max(size, Math.abs(x), Math.abs(y), Math.abs(z));
  }
  const eps = size * 1e-9;
  const flat = () =>
    new PaperError("The model is flat: its points lie in one plane.", {
      key: "papercraft.why.flat",
    });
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
  const first: [number, number, number][] = below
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
  // Each face of the hull so far by its edges, each from one point to the next.
  const faces = new Set<HullFace>();
  const sides = new Map<number, HullFace>();
  const edge = (from: number, to: number) => from * points.length + to;
  const faceOf = (corners: readonly [number, number, number]): HullFace => {
    const [i, j, k] = corners.map((at) => points[at] as Vec3) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    const outward = unit(cross(minus(j, i), minus(k, i)));
    return {
      corners,
      normal: outward,
      offset: dot(outward, i),
      outside: [],
      farthest: -1,
      far: eps,
    };
  };
  const add = (face: HullFace) => {
    const [i, j, k] = face.corners;
    faces.add(face);
    sides.set(edge(i, j), face);
    sides.set(edge(j, k), face);
    sides.set(edge(k, i), face);
  };
  const above = (face: HullFace, at: number) =>
    dot(face.normal, points[at] as Vec3) - face.offset;
  /** Gives points to the first of some faces that they lie outside of; a point outside none lies in the hull. */
  const share = (list: Iterable<number>, among: readonly HullFace[]) => {
    for (const at of list) {
      for (const face of among) {
        const far = above(face, at);
        if (far > eps) {
          face.outside.push(at);
          if (far > face.far) {
            face.far = far;
            face.farthest = at;
          }
          break;
        }
      }
    }
  };
  const start = first.map(faceOf);
  start.forEach(add);
  share(points.keys(), start);
  // The last of the waiting faces first: its points lie outside none of those that wait
  // before it, which would have got them, so that the hull never loses a waiting face.
  const waiting = start.filter((face) => face.farthest >= 0);
  for (let from = waiting.pop(); from; from = waiting.pop()) {
    const top = from.farthest;
    // The faces that the point sees, from the one that kept it across their edges, and
    // the edges round them, beyond which it sees none.
    const seen = new Set([from]);
    const horizon: [number, number][] = [];
    for (const face of seen) {
      const [i, j, k] = face.corners;
      for (const [u, v] of [
        [i, j],
        [j, k],
        [k, i],
      ] as const) {
        const beyond = sides.get(edge(v, u)) as HullFace;
        if (seen.has(beyond)) {
          continue;
        }
        if (above(beyond, top) > eps) {
          seen.add(beyond);
        } else {
          horizon.push([u, v]);
        }
      }
    }
    for (const face of seen) {
      faces.delete(face);
    }
    const made = horizon.map(([u, v]) => faceOf([u, v, top]));
    made.forEach(add);
    share(
      from.outside.filter((at) => at !== top),
      made,
    );
    waiting.push(...made.filter((face) => face.farthest >= 0));
  }
  return {
    positions: points,
    triangles: [...faces].map(({ corners }) => ({ corners })),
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
