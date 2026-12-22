/**
 * Solids that the chat builds from a description, as a tree of shapes: spheres,
 * boxes, cylinders, cones, rings, capsules, hearts, outlines extruded and profiles
 * turned round an axis, each where it stands and turned as it lies, joined, cut from
 * each other or overlapped, sharp or smooth, mirrored, hollow, and models of 3D that
 * the user brought or that a picture became, joined with the rest. Each is a field of
 * the distance to its surface, negative inside, which is always closed: so a solid is
 * a real body of 3D, whose every side the crystal shows. In mm, x to the right, y up
 * and z towards the eye. Plain functions, for the thread of the work and the tests.
 */

type Triple = readonly [number, number, number];

/** A shape of a solid, as the chat describes it. */
export type SolidNode = (
  | { readonly shape: "sphere"; readonly r: number }
  | { readonly shape: "ellipsoid"; readonly size: Triple }
  | { readonly shape: "box"; readonly size: Triple; readonly round?: number }
  | {
      readonly shape: "cylinder";
      readonly r: number;
      readonly h: number;
      readonly round?: number;
    }
  | {
      readonly shape: "cone";
      readonly r: number;
      readonly r2?: number;
      readonly h: number;
    }
  | { readonly shape: "torus"; readonly r: number; readonly tube: number }
  | {
      readonly shape: "capsule";
      readonly from: Triple;
      readonly to: Triple;
      readonly r: number;
    }
  | {
      readonly shape: "heart";
      readonly size: number;
      readonly depth: number;
      readonly round?: number;
    }
  | {
      readonly shape: "extrude";
      readonly points: readonly (readonly [number, number])[];
      readonly depth: number;
      readonly round?: number;
    }
  | {
      readonly shape: "revolve";
      readonly points: readonly (readonly [number, number])[];
    }
  | {
      readonly shape: "union" | "subtract" | "intersect";
      readonly of: readonly SolidNode[];
      readonly smooth?: number;
    }
  | {
      /**
       * A model of 3D, as large as `size` about its middle: a mesh of the model that
       * joins it, by its number among that model's meshes, or a solid of shapes.
       */
      readonly shape: "model";
      readonly size: Triple;
      readonly mesh?: number;
      readonly solid?: SolidNode;
      /** The box of what the solid fills, which `size` stretches; that of boxOf without. */
      readonly box?: Box3;
    }
) & {
  /** Where its middle stands. */
  readonly at?: Triple;
  /** How it is turned, in degrees round x, then y, then z. */
  readonly turn?: Triple;
  /** A copy of it mirrored across the plane of an axis through the middle. */
  readonly mirror?: "x" | "y" | "z";
  /** How thick its wall is where it is hollow. */
  readonly hollow?: number;
};

/** A field of distance: negative inside, positive outside, never more than the distance. */
export type Field = (x: number, y: number, z: number) => number;

/** A box in mm. */
export interface Box3 {
  readonly min: Triple;
  readonly max: Triple;
}

/** The field of a mesh that a solid joins, about the middle of its box, and that box. */
export interface ModelField {
  readonly field: Field;
  readonly box: Box3;
}

/** The fields of the meshes that a solid joins, by their number. */
export type ModelFields = (mesh: number) => ModelField;

/** The most meshes that one solid joins, so that a drawing stays of a size to keep. */
export const MOST_MESHES = 8;

/** The fields of a solid that joins no meshes. */
const noMeshes: ModelFields = (mesh) => {
  throw new Error(`The solid joins mesh ${mesh}, which it was given none of.`);
};

/** The most shapes in one solid, so that a field stays quick to reckon. */
export const MOST_SHAPES = 200;

/** The kinds of shapes of a solid. */
export const SOLID_SHAPES = [
  "sphere",
  "ellipsoid",
  "box",
  "cylinder",
  "cone",
  "torus",
  "capsule",
  "heart",
  "extrude",
  "revolve",
  "union",
  "subtract",
  "intersect",
  "model",
] as const;

/** How many shapes a solid has, all of its groups counted. */
export function shapeCount(node: SolidNode): number {
  return "of" in node
    ? 1 + node.of.reduce((sum, each) => sum + shapeCount(each), 0)
    : node.shape === "model" && node.solid
      ? 1 + shapeCount(node.solid)
      : 1;
}

const length2 = (x: number, y: number) => Math.hypot(x, y);

/** The smooth minimum of two distances, blending over `k` mm. */
function smoothMin(a: number, b: number, k: number): number {
  if (k <= 0) {
    return Math.min(a, b);
  }
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

/**
 * The distance to a closed polygon in the plane, negative inside. Of a profile that is
 * `turned` round the axis x = 0, the edges along that axis are left out: they only close
 * the profile, and no surface of the solid lies there.
 */
function polygonDistance(
  points: readonly (readonly [number, number])[],
  x: number,
  y: number,
  turned: boolean,
): number {
  let best = Infinity;
  let inside = false;
  for (
    let at = 0, before = points.length - 1;
    at < points.length;
    before = at, at += 1
  ) {
    const [ax, ay] = points[at] as readonly [number, number];
    const [bx, by] = points[before] as readonly [number, number];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      inside = !inside;
    }
    if (turned && ax === 0 && bx === 0) {
      continue;
    }
    const ex = bx - ax;
    const ey = by - ay;
    const wx = x - ax;
    const wy = y - ay;
    const t = Math.max(
      0,
      Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)),
    );
    best = Math.min(best, Math.hypot(wx - ex * t, wy - ey * t));
  }
  return inside ? -best : best;
}

/** The distance to a heart in the plane of its width, its tip down, negative inside (Inigo Quilez). */
function heartDistance(size: number, x: number, y: number): number {
  const scale = size / 1.1;
  const px = Math.abs(x / scale);
  const py = y / scale + 0.55;
  let distance: number;
  if (py + px > 1) {
    distance = Math.hypot(px - 0.25, py - 0.75) - Math.SQRT2 / 4;
  } else {
    const a = Math.hypot(px, py - 1);
    const t = Math.max(px + py, 0) * 0.5;
    const b = Math.hypot(px - t, py - t);
    distance = Math.sqrt(Math.min(a * a, b * b)) * Math.sign(px - py);
  }
  return distance * scale;
}

/** A plane field made solid: as deep as `depth`, its edges rounded by `round`. */
function extruded(
  plane: (x: number, y: number) => number,
  depth: number,
  round: number,
): Field {
  const half = Math.max(depth / 2 - round, 0);
  return (x, y, z) => {
    const dx = plane(x, y) + round;
    const dz = Math.abs(z) - half;
    return (
      Math.min(Math.max(dx, dz), 0) +
      length2(Math.max(dx, 0), Math.max(dz, 0)) -
      round
    );
  };
}

/** A rotation by degrees round x, then y, then z, as a function on points, and its inverse. */
export function rotation(turn: Triple): {
  forward: (x: number, y: number, z: number) => Triple;
  back: (x: number, y: number, z: number) => Triple;
} {
  const [ax, ay, az] = turn.map((degrees) => (degrees * Math.PI) / 180) as [
    number,
    number,
    number,
  ];
  const [cx, sx, cy, sy, cz, sz] = [
    Math.cos(ax),
    Math.sin(ax),
    Math.cos(ay),
    Math.sin(ay),
    Math.cos(az),
    Math.sin(az),
  ];
  // R = Rz · Ry · Rx, by rows.
  const m = [
    cz * cy,
    cz * sy * sx - sz * cx,
    cz * sy * cx + sz * sx,
    sz * cy,
    sz * sy * sx + cz * cx,
    sz * sy * cx - cz * sx,
    -sy,
    cy * sx,
    cy * cx,
  ];
  const at = (index: number) => m[index] as number;
  return {
    forward: (x, y, z) => [
      at(0) * x + at(1) * y + at(2) * z,
      at(3) * x + at(4) * y + at(5) * z,
      at(6) * x + at(7) * y + at(8) * z,
    ],
    back: (x, y, z) => [
      at(0) * x + at(3) * y + at(6) * z,
      at(1) * x + at(4) * y + at(7) * z,
      at(2) * x + at(5) * y + at(8) * z,
    ],
  };
}

/** The field of a shape in its own place, before it is moved, turned, mirrored or hollowed. */
function ownField(node: SolidNode, meshes: ModelFields): Field {
  switch (node.shape) {
    case "sphere":
      return (x, y, z) => Math.hypot(x, y, z) - node.r;
    case "ellipsoid": {
      const [a, b, c] = node.size.map((side) => side / 2) as [
        number,
        number,
        number,
      ];
      return (x, y, z) => {
        const k0 = Math.hypot(x / a, y / b, z / c);
        const k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
        return k1 === 0 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
      };
    }
    case "box": {
      const round = Math.min(
        node.round ?? 0,
        ...node.size.map((side) => side / 2),
      );
      const [hx, hy, hz] = node.size.map((side) => side / 2 - round) as [
        number,
        number,
        number,
      ];
      return (x, y, z) => {
        const qx = Math.abs(x) - hx;
        const qy = Math.abs(y) - hy;
        const qz = Math.abs(z) - hz;
        return (
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
          Math.min(Math.max(qx, qy, qz), 0) -
          round
        );
      };
    }
    case "cylinder": {
      const round = Math.min(node.round ?? 0, node.r, node.h / 2);
      return (x, y, z) => {
        const dr = Math.hypot(x, z) - node.r + round;
        const dy = Math.abs(y) - node.h / 2 + round;
        return (
          Math.min(Math.max(dr, dy), 0) +
          length2(Math.max(dr, 0), Math.max(dy, 0)) -
          round
        );
      };
    }
    case "cone": {
      // A profile turned round y: from radius r at the bottom to r2 at the top.
      const half = node.h / 2;
      return revolved([
        [0, -half],
        [node.r, -half],
        [node.r2 ?? 0, half],
        [0, half],
      ]);
    }
    case "torus":
      return (x, y, z) => Math.hypot(Math.hypot(x, y) - node.r, z) - node.tube;
    case "capsule": {
      const [ax, ay, az] = node.from;
      const [bx, by, bz] = node.to;
      const [ex, ey, ez] = [bx - ax, by - ay, bz - az];
      const along = ex * ex + ey * ey + ez * ez || 1;
      return (x, y, z) => {
        const t = Math.max(
          0,
          Math.min(1, ((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / along),
        );
        return (
          Math.hypot(x - ax - ex * t, y - ay - ey * t, z - az - ez * t) - node.r
        );
      };
    }
    case "heart":
      return extruded(
        (x, y) => heartDistance(node.size, x, y),
        node.depth,
        Math.min(node.round ?? node.depth / 2, node.depth / 2),
      );
    case "extrude":
      return extruded(
        (x, y) => polygonDistance(node.points, x, y, false),
        node.depth,
        Math.min(node.round ?? 0, node.depth / 2),
      );
    case "revolve":
      return revolved(node.points);
    case "model":
      return modelField(node, meshes);
    case "union":
    case "subtract":
    case "intersect": {
      const parts = node.of.map((part) => fieldOf(part, meshes));
      const k = node.smooth ?? 0;
      if (node.shape === "union") {
        return (x, y, z) =>
          parts.reduce((d, part) => smoothMin(d, part(x, y, z), k), Infinity);
      }
      if (node.shape === "intersect") {
        return (x, y, z) =>
          parts.reduce(
            (d, part) => -smoothMin(-d, -part(x, y, z), k),
            -Infinity,
          );
      }
      const [first, ...rest] = parts as [Field, ...Field[]];
      return (x, y, z) =>
        rest.reduce(
          (d, part) => -smoothMin(-d, part(x, y, z), k),
          first(x, y, z),
        );
    }
  }
}

/**
 * The field of a model as large as its size: its mesh's, or its solid's, moved to its
 * middle and stretched to the size. Where it is stretched more along one axis than
 * another, the distance is that of the least stretch, so that it is never more than
 * the real one. Its mesh's field, which takes a while, comes where it is first asked.
 */
function modelField(
  node: Extract<SolidNode, { shape: "model" }>,
  meshes: ModelFields,
): Field {
  let made: {
    field: Field;
    middle: Triple;
    scale: Triple;
    least: number;
  } | null = null;
  const make = () => {
    const source = node.solid
      ? {
          field: fieldOf(node.solid, meshes),
          box: node.box ?? boxOf(node.solid),
        }
      : meshes(node.mesh as number);
    const { min, max } = source.box;
    const scale = node.size.map(
      (side, axis) =>
        side / Math.max((max[axis] as number) - (min[axis] as number), 1e-6),
    ) as unknown as Triple;
    made = {
      field: source.field,
      middle: min.map(
        (value, axis) => (value + (max[axis] as number)) / 2,
      ) as unknown as Triple,
      scale,
      least: Math.min(...scale),
    };
    return made;
  };
  return (x, y, z) => {
    const { field, middle, scale, least } = made ?? make();
    return (
      least *
      field(
        middle[0] + x / scale[0],
        middle[1] + y / scale[1],
        middle[2] + z / scale[2],
      )
    );
  };
}

/** A profile in the plane of radius and height turned round the axis y. */
function revolved(points: readonly (readonly [number, number])[]): Field {
  return (x, y, z) => polygonDistance(points, Math.hypot(x, z), y, true);
}

/**
 * The field of a shape where it stands, turned, mirrored and hollowed as it says, with
 * the fields of the meshes that it joins.
 */
export function fieldOf(
  node: SolidNode,
  meshes: ModelFields = noMeshes,
): Field {
  let field = ownField(node, meshes);
  if (node.hollow !== undefined && node.hollow > 0) {
    const inner = field;
    const half = node.hollow / 2;
    field = (x, y, z) => Math.abs(inner(x, y, z) + half) - half;
  }
  if (node.turn) {
    const { back } = rotation(node.turn);
    const turned = field;
    field = (x, y, z) => turned(...back(x, y, z));
  }
  if (node.at) {
    const [ox, oy, oz] = node.at;
    const placed = field;
    field = (x, y, z) => placed(x - ox, y - oy, z - oz);
  }
  if (node.mirror) {
    const axis = { x: 0, y: 1, z: 2 }[node.mirror];
    const once = field;
    field = (x, y, z) => {
      const point = [x, y, z];
      point[axis] = -(point[axis] as number);
      return Math.min(
        once(x, y, z),
        once(...(point as [number, number, number])),
      );
    };
  }
  return field;
}

/** The box of a shape in its own place, before it is moved, turned or mirrored, a little too large where unsure. */
function ownBox(node: SolidNode): Box3 {
  const centred = (x: number, y: number, z: number): Box3 => ({
    min: [-x, -y, -z],
    max: [x, y, z],
  });
  switch (node.shape) {
    case "sphere":
      return centred(node.r, node.r, node.r);
    case "ellipsoid":
    case "box": {
      const [x, y, z] = node.size.map((side) => side / 2) as [
        number,
        number,
        number,
      ];
      return centred(x, y, z);
    }
    case "cylinder":
      return centred(node.r, node.h / 2, node.r);
    case "cone": {
      const r = Math.max(node.r, node.r2 ?? 0);
      return centred(r, node.h / 2, r);
    }
    case "torus":
      return centred(node.r + node.tube, node.r + node.tube, node.tube);
    case "capsule":
      return {
        min: node.from.map(
          (value, axis) => Math.min(value, node.to[axis] as number) - node.r,
        ) as unknown as Triple,
        max: node.from.map(
          (value, axis) => Math.max(value, node.to[axis] as number) + node.r,
        ) as unknown as Triple,
      };
    case "heart":
      return centred(node.size * 0.6, node.size * 0.6, node.depth / 2);
    case "model":
      return centred(node.size[0] / 2, node.size[1] / 2, node.size[2] / 2);
    case "extrude": {
      const xs = node.points.map(([x]) => Math.abs(x));
      const ys = node.points.map(([, y]) => Math.abs(y));
      return centred(Math.max(...xs), Math.max(...ys), node.depth / 2);
    }
    case "revolve": {
      const r = Math.max(...node.points.map(([radius]) => Math.abs(radius)));
      const ys = node.points.map(([, y]) => y);
      return { min: [-r, Math.min(...ys), -r], max: [r, Math.max(...ys), r] };
    }
    case "union":
    case "subtract":
    case "intersect": {
      const boxes = node.of.map(boxOf);
      const pick =
        node.shape === "union"
          ? boxes
          : node.shape === "subtract"
            ? boxes.slice(0, 1)
            : boxes;
      const grow = node.smooth ?? 0;
      const min = [0, 1, 2].map((axis) =>
        node.shape === "intersect"
          ? Math.max(...pick.map((box) => box.min[axis] as number))
          : Math.min(...pick.map((box) => box.min[axis] as number)) - grow,
      );
      const max = [0, 1, 2].map((axis) =>
        node.shape === "intersect"
          ? Math.min(...pick.map((box) => box.max[axis] as number))
          : Math.max(...pick.map((box) => box.max[axis] as number)) + grow,
      );
      return { min: min as unknown as Triple, max: max as unknown as Triple };
    }
  }
}

/** The box of a shape where it stands, turned and mirrored as it says. */
export function boxOf(node: SolidNode): Box3 {
  let box = ownBox(node);
  if (node.turn) {
    const { forward } = rotation(node.turn);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((corner) =>
      forward(
        (corner & 1 ? box.max : box.min)[0],
        (corner & 2 ? box.max : box.min)[1],
        (corner & 4 ? box.max : box.min)[2],
      ),
    );
    box = {
      min: [0, 1, 2].map((axis) =>
        Math.min(...corners.map((corner) => corner[axis] as number)),
      ) as unknown as Triple,
      max: [0, 1, 2].map((axis) =>
        Math.max(...corners.map((corner) => corner[axis] as number)),
      ) as unknown as Triple,
    };
  }
  if (node.at) {
    const at = node.at;
    box = {
      min: box.min.map(
        (value, axis) => value + (at[axis] as number),
      ) as unknown as Triple,
      max: box.max.map(
        (value, axis) => value + (at[axis] as number),
      ) as unknown as Triple,
    };
  }
  if (node.mirror) {
    const axis = { x: 0, y: 1, z: 2 }[node.mirror];
    const reach = Math.max(
      Math.abs(box.min[axis] as number),
      Math.abs(box.max[axis] as number),
    );
    const min = [...box.min];
    const max = [...box.max];
    min[axis] = -reach;
    max[axis] = reach;
    box = { min: min as unknown as Triple, max: max as unknown as Triple };
  }
  return box;
}

/** How finely tightBox finds how far a solid reaches, as a share of the longest side of its box. */
const REACH_SHARE = 1 / 128;

/** How many cells tightBox looks into at most for each side of the box. */
const MOST_CELLS = 100_000;

/** How much farther than the distance that a field gives a surface may lie at least, as some fields are only near it. */
const FIELD_SLACK = 1.2;

/** A cube of space: its middle and half its side. */
type Cell = readonly [x: number, y: number, z: number, half: number];

/**
 * How far a field reaches one way along an axis within a box, a hair more at most; null
 * where nothing of it is found, or not in as many cells as MOST_CELLS.
 */
function reachOf(
  field: Field,
  box: Box3,
  axis: 0 | 1 | 2,
  way: 1 | -1,
  hair: number,
): number | null {
  const middle = [0, 1, 2].map(
    (each) => ((box.min[each] as number) + (box.max[each] as number)) / 2,
  ) as [number, number, number];
  let best = -Infinity;
  // The cell that reaches farthest is looked into first, so that those that reach no
  // farther than what is found are left out at once.
  const cells: Cell[] = [[...middle, longestSide(box) / 2]];
  for (let count = 0; cells.length > 0; count += 1) {
    const [x, y, z, half] = cells.pop() as Cell;
    const along = way * ([x, y, z][axis] as number);
    if (along + half <= best + hair) {
      continue;
    }
    if (count >= MOST_CELLS) {
      return null;
    }
    const distance = field(x, y, z);
    if (distance > half * Math.sqrt(3) * FIELD_SLACK) {
      continue;
    }
    if (half <= hair / 2) {
      // The smallest cells count as filled, though the body may only touch them.
      best = along + half - hair;
      continue;
    }
    if (distance <= 0) {
      best = Math.max(best, along);
    }
    const part = half / 2;
    const parts = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (corner): Cell => [
        x + (corner & 1 ? part : -part),
        y + (corner & 2 ? part : -part),
        z + (corner & 4 ? part : -part),
        part,
      ],
    );
    // The half that reaches farther last, which comes off the pile first.
    cells.push(
      ...parts.sort(
        (a, b) => way * ((a[axis] as number) - (b[axis] as number)),
      ),
    );
  }
  return best === -Infinity ? null : best + hair;
}

/** The longest side of a box. */
function longestSide({ min, max }: Box3): number {
  return Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
}

/**
 * The box of what a field fills within a box that is a little too large where unsure, as
 * boxOf gives it: how far its body reaches to each side, a hundredth more at most. A soft
 * join, a turned shape or an outline beside its middle leave that box half empty, and a
 * solid made 40 mm wide by it came out 22 mm wide in the glass.
 */
export function tightBox(field: Field, box: Box3): Box3 {
  let tight = box;
  // Outward to a ten-thousandth of a mm, as a document keeps it, without the dust of sines.
  const rounded = (value: number) => Math.ceil(value * 1e4 - 1e-6) / 1e4;
  // Twice, as the box found first is smaller, and so are the cells that fill it.
  for (let pass = 0; pass < 2; pass += 1) {
    const within = tight;
    const hair = longestSide(within) * REACH_SHARE;
    const side = (way: 1 | -1) =>
      ([0, 1, 2] as const).map((axis) => {
        const loose = way > 0 ? within.max[axis] : -within.min[axis];
        const reach = reachOf(field, within, axis, way, hair);
        const far = rounded(reach === null ? loose : Math.min(loose, reach));
        return way * far + 0;
      }) as unknown as Triple;
    tight = { min: side(-1), max: side(1) };
  }
  return tight;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  Math.abs(value) <= 10_000;
const positive = (value: unknown): value is number =>
  finite(value) && value > 0;
const triple = (value: unknown, check = finite) =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((each) => check(each));
const outline = (value: unknown) =>
  Array.isArray(value) &&
  value.length >= 3 &&
  value.length <= 2000 &&
  value.every(
    (point) =>
      Array.isArray(point) &&
      point.length === 2 &&
      point.every((each) => finite(each)),
  );

/** Whether a value is a box in mm: three numbers, and three that are each more. */
export function isBox(raw: unknown): boolean {
  const { min, max } = (raw ?? {}) as { min?: unknown; max?: unknown };
  const three = (value: unknown): value is number[] =>
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((each) => typeof each === "number" && Number.isFinite(each));
  return (
    three(min) &&
    three(max) &&
    min.every((value, axis) => value < (max[axis] as number))
  );
}

/** Why a shape of a solid is wrong, or null where it is right; `meshes` is how many meshes it may join. */
export function solidProblem(
  raw: unknown,
  meshes = 0,
  depth = 0,
): string | null {
  const node = (raw ?? {}) as Record<string, unknown>;
  if (depth > 24) {
    return "its groups lie more than 24 deep";
  }
  if (!SOLID_SHAPES.includes(node.shape as (typeof SOLID_SHAPES)[number])) {
    return `each shape is one of ${SOLID_SHAPES.join(", ")}`;
  }
  const shape = node.shape as string;
  // An ellipsoid, an extrude and an intersect, but a union, as each sounds.
  const wrong = (what: string) =>
    `${/^[ei]/.test(shape) ? "an" : "a"} ${shape} has ${what}`;
  switch (node.shape) {
    case "sphere":
      if (!positive(node.r)) return wrong("a radius r");
      break;
    case "ellipsoid":
    case "box":
      if (!triple(node.size, positive))
        return wrong("a size of three positive mm");
      break;
    case "cylinder":
      if (!positive(node.r) || !positive(node.h))
        return wrong("a radius r and a height h");
      break;
    case "cone":
      if (
        !positive(node.r) ||
        !positive(node.h) ||
        !(node.r2 === undefined || (finite(node.r2) && node.r2 >= 0))
      ) {
        return wrong("a radius r at its bottom, r2 at its top and a height h");
      }
      break;
    case "torus":
      if (!positive(node.r) || !positive(node.tube))
        return wrong("a radius r and a tube");
      break;
    case "capsule":
      if (!triple(node.from) || !triple(node.to) || !positive(node.r))
        return wrong("from, to and a radius r");
      break;
    case "heart":
      if (!positive(node.size) || !positive(node.depth))
        return wrong("a size and a depth");
      break;
    case "extrude":
      if (!outline(node.points) || !positive(node.depth))
        return wrong("points of its outline and a depth");
      break;
    case "revolve":
      if (!outline(node.points))
        return wrong("points of its profile, radius and height");
      break;
    case "model": {
      if (!triple(node.size, positive))
        return wrong("a size of three positive mm");
      if ((node.mesh === undefined) === (node.solid === undefined)) {
        return wrong("either the number of a mesh or a solid");
      }
      if (
        node.mesh !== undefined &&
        !(
          Number.isInteger(node.mesh) &&
          (node.mesh as number) >= 0 &&
          (node.mesh as number) < meshes
        )
      ) {
        return wrong(
          `the number of one of the ${meshes} meshes that it may join`,
        );
      }
      if (
        node.box !== undefined &&
        !(node.solid !== undefined && isBox(node.box))
      ) {
        return wrong("a box of its solid of the least and the most x, y and z");
      }
      const problem =
        node.solid === undefined
          ? null
          : solidProblem(node.solid, meshes, depth + 1);
      if (problem) {
        return problem;
      }
      break;
    }
    default: {
      if (
        !Array.isArray(node.of) ||
        node.of.length === 0 ||
        node.of.length > MOST_SHAPES
      ) {
        return wrong(`1 to ${MOST_SHAPES} shapes of`);
      }
      for (const each of node.of) {
        const problem = solidProblem(each, meshes, depth + 1);
        if (problem) {
          return problem;
        }
      }
    }
  }
  for (const key of ["round", "smooth", "hollow"] as const) {
    if (
      node[key] !== undefined &&
      !(finite(node[key]) && (node[key] as number) >= 0)
    ) {
      return wrong(`a ${key} of 0 or more mm`);
    }
  }
  if (node.at !== undefined && !triple(node.at))
    return wrong("a place at of three mm");
  if (node.turn !== undefined && !triple(node.turn))
    return wrong("a turn of three degrees");
  if (
    node.mirror !== undefined &&
    !["x", "y", "z"].includes(node.mirror as string)
  ) {
    return wrong("a mirror of x, y or z");
  }
  return depth === 0 && shapeCount(node as SolidNode) > MOST_SHAPES
    ? `a solid has at most ${MOST_SHAPES} shapes`
    : null;
}
