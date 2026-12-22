/**
 * Simple shapes made from a few numbers, to unfold into paper: a box, a prism, a
 * pyramid, a cylinder and a cone of some sides, an icosphere and a ball of rings. Each
 * is a model of triangles in mm, Z up, standing on its base, its triangles turned
 * outward, whose flat sides become one face each where they unfold.
 */
import type { Mesh, Vec3 } from "./mesh.ts";

/** The shapes, by their kind. */
export const SHAPE_KINDS = [
  "box",
  "prism",
  "pyramid",
  "cylinder",
  "cone",
  "icosphere",
  "ball",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** The numbers of a shape; each that its kind doesn't take is left alone. */
export interface Shape {
  readonly kind: ShapeKind;
  /** A box's width along X, its depth along Y and the height of any shape, in mm. */
  readonly width?: number | undefined;
  readonly depth?: number | undefined;
  readonly height?: number | undefined;
  /** The diameter of the circle round the base of a prism, pyramid, cylinder or cone, or of a ball, in mm. */
  readonly diameter?: number | undefined;
  /** The diameter round the top of a cone, 0 for a point, in mm. */
  readonly top?: number | undefined;
  /** How many sides a prism, pyramid, cylinder or cone has, or a ball round its middle. */
  readonly sides?: number | undefined;
  /** How many rings a ball has from pole to pole. */
  readonly rings?: number | undefined;
  /** How often the triangles of an icosphere are split into four, 0 for the icosahedron. */
  readonly detail?: number | undefined;
}

/** The numbers of a shape, each given. */
export type FullShape = {
  readonly [K in keyof Shape]-?: Exclude<Shape[K], undefined>;
};

/** What each kind starts with. */
export const SHAPE_DEFAULTS: Readonly<Record<ShapeKind, FullShape>> = {
  box: {
    kind: "box",
    width: 60,
    depth: 40,
    height: 30,
    diameter: 0,
    top: 0,
    sides: 4,
    rings: 0,
    detail: 0,
  },
  prism: {
    kind: "prism",
    width: 0,
    depth: 0,
    height: 60,
    diameter: 50,
    top: 0,
    sides: 6,
    rings: 0,
    detail: 0,
  },
  pyramid: {
    kind: "pyramid",
    width: 0,
    depth: 0,
    height: 50,
    diameter: 60,
    top: 0,
    sides: 4,
    rings: 0,
    detail: 0,
  },
  cylinder: {
    kind: "cylinder",
    width: 0,
    depth: 0,
    height: 60,
    diameter: 50,
    top: 0,
    sides: 12,
    rings: 0,
    detail: 0,
  },
  cone: {
    kind: "cone",
    width: 0,
    depth: 0,
    height: 70,
    diameter: 60,
    top: 0,
    sides: 12,
    rings: 0,
    detail: 0,
  },
  icosphere: {
    kind: "icosphere",
    width: 0,
    depth: 0,
    height: 0,
    diameter: 80,
    top: 0,
    sides: 0,
    rings: 0,
    detail: 1,
  },
  ball: {
    kind: "ball",
    width: 0,
    depth: 0,
    height: 0,
    diameter: 80,
    top: 0,
    sides: 12,
    rings: 6,
    detail: 0,
  },
};

/** The numbers that each kind takes. */
export const SHAPE_NUMBERS: Readonly<
  Record<ShapeKind, readonly (keyof Shape)[]>
> = {
  box: ["width", "depth", "height"],
  prism: ["sides", "diameter", "height"],
  pyramid: ["sides", "diameter", "height"],
  cylinder: ["sides", "diameter", "height"],
  cone: ["sides", "diameter", "top", "height"],
  icosphere: ["diameter", "detail"],
  ball: ["sides", "rings", "diameter"],
};

/** The longest side of a shape, in mm. */
export const MAX_SHAPE = 2000;
/** The most sides round a shape. */
export const MAX_SIDES = 64;
/** The most rings of a ball. */
export const MAX_RINGS = 32;
/** The most splits of an icosphere. */
export const MAX_DETAIL = 3;

/** The least and the most of each number of a shape that counts something. */
export const SHAPE_COUNTS: Readonly<
  Partial<Record<keyof Shape, readonly [number, number]>>
> = {
  sides: [3, MAX_SIDES],
  rings: [2, MAX_RINGS],
  detail: [0, MAX_DETAIL],
};

/** Whether a shape takes a number: a count within its limits, or a size above 0, the top of a cone also 0. */
export function shapeTakes(key: keyof Shape, value: number): boolean {
  const count = SHAPE_COUNTS[key];
  return count
    ? Number.isInteger(value) && value >= count[0] && value <= count[1]
    : (value > 0 || (value === 0 && key === "top")) && value <= MAX_SHAPE;
}

/** The numbers of a shape with those its kind starts with where it gives none. */
export function shapeOf(given: Shape): FullShape {
  const start = SHAPE_DEFAULTS[given.kind];
  return Object.fromEntries(
    Object.entries(start).map(([key, value]) => [
      key,
      (given as unknown as Record<string, unknown>)[key] ?? value,
    ]),
  ) as unknown as FullShape;
}

/** Why the numbers make no shape, or null for numbers that do. */
export function shapeProblem(given: Shape): string | null {
  const shape = shapeOf(given);
  for (const key of SHAPE_NUMBERS[shape.kind]) {
    if (shapeTakes(key, shape[key] as number)) {
      continue;
    }
    return key === "sides"
      ? `A ${shape.kind} has 3 to ${MAX_SIDES} sides.`
      : key === "rings"
        ? `A ball has 2 to ${MAX_RINGS} rings.`
        : key === "detail"
          ? `An icosphere is split 0 to ${MAX_DETAIL} times.`
          : `The ${key} takes a number of mm above 0 and at most ${MAX_SHAPE}.`;
  }
  return null;
}

/** A model of the polygons, each turned outward, as triangles fanned from its first corner. */
function polygons(
  positions: readonly Vec3[],
  faces: readonly (readonly number[])[],
): Mesh {
  return {
    positions,
    triangles: faces.flatMap((corners) =>
      corners.slice(2).map((last, at) => ({
        corners: [
          corners[0] as number,
          corners[at + 1] as number,
          last,
        ] as const,
      })),
    ),
  };
}

/** The points round a circle at a height, the first on the X axis when the sides are odd, else half a side on. */
function ring(sides: number, radius: number, z: number): Vec3[] {
  const start = sides % 2 === 1 ? Math.PI / 2 : Math.PI / sides;
  return Array.from({ length: sides }, (_, at) => {
    const angle = start + (2 * Math.PI * at) / sides;
    return [radius * Math.cos(angle), radius * Math.sin(angle), z] as Vec3;
  });
}

/** A box on its base, its corner at the origin. */
function box(width: number, depth: number, height: number): Mesh {
  const positions: Vec3[] = [
    [0, 0, 0],
    [width, 0, 0],
    [width, depth, 0],
    [0, depth, 0],
    [0, 0, height],
    [width, 0, height],
    [width, depth, height],
    [0, depth, height],
  ];
  return polygons(positions, [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ]);
}

/**
 * A prism, a cylinder or a cone of some sides on its base: a ring at the bottom and one
 * at the top, or a point where the top is 0.
 */
function frustum(
  sides: number,
  bottom: number,
  top: number,
  height: number,
): Mesh {
  const low = ring(sides, bottom / 2, 0);
  if (top === 0) {
    const apex = sides;
    return polygons(
      [...low, [0, 0, height]],
      [
        low.map((_, at) => sides - 1 - at),
        ...low.map((_, at) => [at, (at + 1) % sides, apex]),
      ],
    );
  }
  const high = ring(sides, top / 2, height);
  return polygons(
    [...low, ...high],
    [
      low.map((_, at) => sides - 1 - at),
      high.map((_, at) => sides + at),
      ...low.map((_, at) => [
        at,
        (at + 1) % sides,
        sides + ((at + 1) % sides),
        sides + at,
      ]),
    ],
  );
}

/** An icosahedron of a diameter, its triangles split into four `detail` times and pushed onto the sphere. */
function icosphere(diameter: number, detail: number): Mesh {
  const r = diameter / 2;
  const t = (1 + Math.sqrt(5)) / 2;
  let points: Vec3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  let faces: (readonly [number, number, number])[] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  const onSphere = ([x, y, z]: Vec3): Vec3 => {
    const size = Math.hypot(x, y, z);
    return [(x * r) / size, (y * r) / size, (z * r) / size];
  };
  points = points.map(onSphere);
  for (let round = 0; round < detail; round += 1) {
    const middles = new Map<string, number>();
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let at = middles.get(key);
      if (at === undefined) {
        const [p, q] = [points[a] as Vec3, points[b] as Vec3];
        at = points.length;
        points.push(
          onSphere([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]),
        );
        middles.set(key, at);
      }
      return at;
    };
    faces = faces.flatMap(([a, b, c]) => {
      const ab = middle(a, b);
      const bc = middle(b, c);
      const ca = middle(c, a);
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ] as const;
    });
  }
  // Standing on the ground, as the other shapes stand.
  return polygons(
    points.map(([x, y, z]) => [x, y, z + r] as Vec3),
    faces,
  );
}

/** A ball of rings from pole to pole, each of `sides` flat sides, the poles of triangles. */
function ball(diameter: number, sides: number, rings: number): Mesh {
  const r = diameter / 2;
  const positions: Vec3[] = [[0, 0, 0]];
  for (let at = 1; at < rings; at += 1) {
    const angle = (Math.PI * at) / rings;
    positions.push(
      ...ring(sides, r * Math.sin(angle), r - r * Math.cos(angle)),
    );
  }
  const top = positions.length;
  positions.push([0, 0, diameter]);
  const point = (band: number, around: number) =>
    1 + band * sides + (around % sides);
  const faces: number[][] = [];
  for (let around = 0; around < sides; around += 1) {
    faces.push([0, point(0, around + 1), point(0, around)]);
    for (let band = 0; band < rings - 2; band += 1) {
      faces.push([
        point(band, around),
        point(band, around + 1),
        point(band + 1, around + 1),
        point(band + 1, around),
      ]);
    }
    faces.push([point(rings - 2, around), point(rings - 2, around + 1), top]);
  }
  return polygons(positions, faces);
}

/** The model of a shape, in mm; a RangeError for numbers that make none. */
export function shapeMesh(given: Shape): Mesh {
  const problem = shapeProblem(given);
  if (problem) {
    throw new RangeError(problem);
  }
  const shape = shapeOf(given);
  switch (shape.kind) {
    case "box":
      return box(shape.width, shape.depth, shape.height);
    case "prism":
    case "cylinder":
      return frustum(shape.sides, shape.diameter, shape.diameter, shape.height);
    case "pyramid":
      return frustum(shape.sides, shape.diameter, 0, shape.height);
    case "cone":
      return frustum(shape.sides, shape.diameter, shape.top, shape.height);
    case "icosphere":
      return icosphere(shape.diameter, shape.detail);
    default:
      return ball(shape.diameter, shape.sides, shape.rings);
  }
}

/** The name of a shape in English, such as Ball or Box. */
export function shapeName(kind: ShapeKind): string {
  return `${kind.slice(0, 1).toUpperCase()}${kind.slice(1)}`;
}
