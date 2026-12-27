/**
 * The shapes of the product pictures that no laser cuts out of a plate: what turns
 * round an axis, as a mug, a glass or its foot, a handle swept along a curve, and a
 * panel with soft edges, as a stretched canvas. Each as triangles with a normal for
 * each point, so that a round wall looks round and an edge sharp. In mm: x to the
 * right, y to the back, z up, the front toward -y.
 *
 * Plain functions and arrays, which three.js takes as they are and the tests read
 * without a page.
 */
import type { Vector } from "../document/assembly.ts";

/** The triangles of a shape, as three.js takes them. */
export interface Triangles {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** The places on its picture, from 0 to 1 across and up. */
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
}

/** A point of a profile: how far from the axis and how high, in mm. */
export type Turned = readonly [radius: number, height: number];

/** A corner of a profile, and how round it is, in mm; sharp where 0. */
export interface Corner {
  readonly at: Turned;
  readonly round?: number;
}

/** A point of a profile with the way that its surface faces there. */
export interface Faced {
  readonly at: Turned;
  readonly normal: Turned;
}

/** How many straight pieces a rounded corner takes. */
const ARC = 8;

const minus = (a: Turned, b: Turned): Turned => [a[0] - b[0], a[1] - b[1]];

const unit = ([x, y]: Turned): Turned => {
  const length = Math.max(Math.hypot(x, y), 1e-9);
  return [x / length, y / length];
};

/** The way that a profile faces where it runs so: to the right of its way, outward where it runs up. */
const facing = ([r, z]: Turned): Turned => [z, -r];

/**
 * The points of a cubic curve between two points, without the first, as many as asked:
 * the shoulder of a bottle, the bowl of a glass.
 */
export function curve(
  from: Turned,
  one: Turned,
  two: Turned,
  to: Turned,
  pieces = 24,
): Turned[] {
  return Array.from({ length: pieces }, (_, step) => {
    const t = (step + 1) / pieces;
    const s = 1 - t;
    const mix = (axis: 0 | 1) =>
      s * s * s * from[axis] +
      3 * s * s * t * one[axis] +
      3 * s * t * t * two[axis] +
      t * t * t * to[axis];
    return [mix(0), mix(1)];
  });
}

/** How nearly two pieces of a profile run the same way to look round, as a cosine: 25°. */
const SMOOTH = Math.cos((25 * Math.PI) / 180);

/**
 * A profile from its corners, each rounded as it says, with the way that the surface
 * faces at each point: the same on both sides where the profile bends gently, one each
 * where it has an edge, so that the edge looks sharp.
 */
export function profile(corners: readonly Corner[]): Faced[] {
  const points: Turned[] = [];
  corners.forEach(({ at, round = 0 }, index) => {
    const before = corners[index - 1]?.at;
    const after = corners[index + 1]?.at;
    if (!(before && after && round > 0)) {
      points.push(at);
      return;
    }
    const back = minus(before, at);
    const on = minus(after, at);
    const [u, v] = [unit(back), unit(on)];
    const angle = Math.acos(
      Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])),
    );
    // No longer than half of the shorter side, which another corner may take too.
    const reach = Math.min(
      round / Math.tan(Math.max(angle, 0.05) / 2),
      Math.hypot(...back) / 2,
      Math.hypot(...on) / 2,
    );
    const [a, b]: [Turned, Turned] = [
      [at[0] + u[0] * reach, at[1] + u[1] * reach],
      [at[0] + v[0] * reach, at[1] + v[1] * reach],
    ];
    // A curve through both ends that leaves along the sides, near enough to an arc.
    const pull = 0.45;
    points.push(
      a,
      ...curve(
        a,
        [
          a[0] + (at[0] - a[0]) * (1 - pull),
          a[1] + (at[1] - a[1]) * (1 - pull),
        ],
        [
          b[0] + (at[0] - b[0]) * (1 - pull),
          b[1] + (at[1] - b[1]) * (1 - pull),
        ],
        b,
        ARC,
      ),
    );
  });
  const kept = points.filter(
    (point, index) =>
      index === 0 ||
      Math.hypot(...minus(point, points[index - 1] as Turned)) > 1e-6,
  );
  const ways = kept
    .slice(1)
    .map((point, index) => unit(minus(point, kept[index] as Turned)));
  return kept.flatMap((at, index): Faced[] => {
    const into = ways[index - 1] ?? (ways[index] as Turned);
    const out = ways[index] ?? into;
    if (into[0] * out[0] + into[1] * out[1] >= SMOOTH) {
      return [
        { at, normal: facing(unit([into[0] + out[0], into[1] + out[1]])) },
      ];
    }
    return [
      { at, normal: facing(into) },
      { at, normal: facing(out) },
    ];
  });
}

/** How many pieces a whole turn takes: enough that no edge of it shows in a large picture. */
export const ROUND = 256;

/**
 * A profile turned round the axis, from an angle to another in radians, 0 in front and
 * more to the right as one looks at it: its picture runs from the first angle to the
 * last, and up as the profile runs up.
 */
export function revolved(
  points: readonly Faced[],
  from = -Math.PI,
  to = Math.PI,
): Triangles {
  const across = Math.max(3, Math.ceil((ROUND * (to - from)) / (2 * Math.PI)));
  const up = points.length;
  const count = (across + 1) * up;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  let way = 0;
  const ways = points.map(({ at }, index) => {
    const last = points[index - 1];
    way += last ? Math.hypot(...minus(at, last.at)) : 0;
    return way;
  });
  const whole = Math.max(way, 1e-9);
  for (let step = 0; step <= across; step += 1) {
    const angle = from + ((to - from) * step) / across;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    points.forEach(({ at, normal }, index) => {
      const place = step * up + index;
      positions.set([at[0] * sin, -at[0] * cos, at[1]], place * 3);
      normals.set([normal[0] * sin, -normal[0] * cos, normal[1]], place * 3);
      uvs.set([step / across, (ways[index] as number) / whole], place * 2);
    });
  }
  const indices: number[] = [];
  for (let step = 0; step < across; step += 1) {
    for (let index = 0; index + 1 < up; index += 1) {
      const a = step * up + index;
      const b = a + up;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return { positions, normals, uvs, indices: new Uint32Array(indices) };
}

/** How many points a handle takes round itself. */
const RING = 32;

/**
 * An ellipse swept along a curve in the plane through the axis that lies at an angle,
 * as the handle of a mug: `wide` along the wall and `thick` across it, in mm from its
 * middle, and wider where it meets the wall, as ceramics flow into each other.
 */
export function swept(
  path: readonly Turned[],
  angle: number,
  wide: number,
  thick: number,
): Triangles {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const side: Vector = [cos, sin, 0];
  const count = path.length * (RING + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  path.forEach(([radius, height], at) => {
    const before = path[Math.max(0, at - 1)] as Turned;
    const after = path[Math.min(path.length - 1, at + 1)] as Turned;
    const [nr, nz] = facing(unit(minus(after, before)));
    const normal: Vector = [nr * sin, -nr * cos, nz];
    const share = at / (path.length - 1);
    // Half as wide again at both ends, over the first and the last eighth.
    const end = Math.max(0, 1 - Math.min(share, 1 - share) * 8);
    const grown = 1 + 0.5 * end * end;
    for (let step = 0; step <= RING; step += 1) {
      const turn = (step / RING) * 2 * Math.PI;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const place = at * (RING + 1) + step;
      const facingOut = [0, 1, 2].map(
        (axis) =>
          ((normal[axis] as number) * c) / thick +
          ((side[axis] as number) * s) / wide,
      ) as [number, number, number];
      const length = Math.hypot(...facingOut);
      positions.set(
        [radius * sin, -radius * cos, height].map(
          (value, axis) =>
            value +
            grown *
              (thick * c * (normal[axis] as number) +
                wide * s * (side[axis] as number)),
        ),
        place * 3,
      );
      normals.set(
        facingOut.map((value) => value / length),
        place * 3,
      );
      uvs.set([step / RING, share], place * 2);
    }
  });
  const indices: number[] = [];
  for (let at = 0; at + 1 < path.length; at += 1) {
    for (let step = 0; step < RING; step += 1) {
      const a = at * (RING + 1) + step;
      const b = a + RING + 1;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  return { positions, normals, uvs, indices: new Uint32Array(indices) };
}

/** A panel with soft edges: its front with its picture, and its sides. */
export interface Panel {
  readonly front: Triangles;
  readonly sides: Triangles;
}

/** How many pieces the soft edge of a panel takes. */
const EDGE = 6;

/**
 * A panel that stands or hangs upright, its bottom on z = 0, its middle at x = 0, its
 * front at y = 0 and its depth behind it, its front edges rounded as a canvas folds
 * round its frame. The front reaches over the round of its edges, so that the picture
 * goes to the very edge, as the print does.
 */
export function panel(
  width: number,
  height: number,
  depth: number,
  round: number,
): Panel {
  const soft = Math.min(round, depth / 2, width / 4, height / 4);
  /** A ring round the panel: how far in from its edge, how deep, and the way it faces there: outward and to the front. */
  const rings = [
    ...Array.from({ length: EDGE + 1 }, (_, step) => {
      const turn = (step / EDGE) * (Math.PI / 2);
      return {
        inset: soft * (1 - Math.sin(turn)),
        deep: soft * (1 - Math.cos(turn)),
        out: Math.sin(turn),
        ahead: Math.cos(turn),
      };
    }),
  ];
  const corners = (inset: number): Turned[] => [
    [-width / 2 + inset, inset],
    [width / 2 - inset, inset],
    [width / 2 - inset, height - inset],
    [-width / 2 + inset, height - inset],
  ];
  /** The outward way of each side: down, right, up, left. */
  const outward: readonly Turned[] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const made = () => ({
    positions: [] as number[],
    normals: [] as number[],
    uvs: [] as number[],
    indices: [] as number[],
  });
  type Made = ReturnType<typeof made>;
  const put = (
    into: Made,
    [x, z]: Turned,
    deep: number,
    normal: Vector,
    uv: Turned,
  ) => {
    into.positions.push(x, deep, z);
    into.normals.push(...normal);
    into.uvs.push(...uv);
    return into.positions.length / 3 - 1;
  };
  const front = made();
  const sides = made();
  const onFront = ([x, z]: Turned): Turned => [x / width + 0.5, z / height];
  const flat = corners(soft).map((corner) =>
    put(front, corner, 0, [0, -1, 0], onFront(corner)),
  ) as [number, number, number, number];
  front.indices.push(flat[0], flat[1], flat[2], flat[0], flat[2], flat[3]);
  /** A band between two rings along each side, the picture of the front stretched over it, or the side's own. */
  const band = (
    into: Made,
    one: (typeof rings)[number],
    two: (typeof rings)[number],
    uvOf: (corner: Turned, deep: number, side: number, end: number) => Turned,
  ) => {
    outward.forEach(([ox, oz], side) => {
      const next = (side + 1) % 4;
      const ids = [one, two].flatMap((ring) => {
        const at = corners(ring.inset);
        const normal: Vector = [ox * ring.out, -ring.ahead, oz * ring.out];
        return [side, next].map((corner, end) =>
          put(
            into,
            at[corner] as Turned,
            ring.deep,
            normal,
            uvOf(at[corner] as Turned, ring.deep, side, end),
          ),
        );
      }) as [number, number, number, number];
      // The outer ring lies farther out and deeper: seen from outside, anticlockwise.
      into.indices.push(ids[0], ids[2], ids[3], ids[0], ids[3], ids[1]);
    });
  };
  for (let step = 0; step < EDGE; step += 1) {
    band(
      front,
      rings[step] as (typeof rings)[number],
      rings[step + 1] as (typeof rings)[number],
      onFront,
    );
  }
  const last = rings[EDGE] as (typeof rings)[number];
  band(sides, last, { ...last, deep: depth }, (_corner, deep, side, end) => [
    (end * (side % 2 === 0 ? width : height)) / 100,
    deep / 100,
  ]);
  const done = (from: Made): Triangles => ({
    positions: new Float32Array(from.positions),
    normals: new Float32Array(from.normals),
    uvs: new Float32Array(from.uvs),
    indices: new Uint32Array(from.indices),
  });
  return { front: done(front), sides: done(sides) };
}

/** A block of glass: its large faces, and the bright bevels between them. */
export interface CutBlock {
  readonly faces: Triangles;
  readonly bevels: Triangles;
}

/** A corner of a block: its place in the outline from the front, and how deep it lies. */
type BlockCorner = readonly [place: Turned, depth: number];

/**
 * A block of glass with polished bevels, its bottom on z = 0, its middle at x = 0 and
 * y = 0: its front as the outline says, seen from the front with z up, anticlockwise,
 * and as deep as `depth`. A side of the outline that is shorter than a bevel is wide
 * three times is a bevel too, as the cut corner between two faces; `soft` for an
 * outline of a curve, such as a heart, whose sides run round without an edge.
 */
export function cutBlock(
  outline: readonly Turned[],
  depth: number,
  bevel: number,
  soft: boolean,
): CutBlock {
  const xs = outline.map(([x]) => x);
  const zs = outline.map(([, z]) => z);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [low, high] = [Math.min(...zs), Math.max(...zs)];
  const middle: Turned = [(left + right) / 2, (low + high) / 2];
  const [sx, sz] = [
    1 - (2 * bevel) / Math.max(right - left, 1e-3),
    1 - (2 * bevel) / Math.max(high - low, 1e-3),
  ];
  const inner = outline.map(
    ([x, z]): Turned => [
      middle[0] + (x - middle[0]) * sx,
      middle[1] + (z - middle[1]) * sz,
    ],
  );
  const count = outline.length;
  const outward = outline.map((point, at) => {
    const next = outline[(at + 1) % count] as Turned;
    return facing(unit(minus(next, point)));
  });
  /** The way of the outline at its points: of the side after each, or between the two of a curve. */
  const at = (point: number, side: number): Turned => {
    if (!soft) {
      return outward[side] as Turned;
    }
    const [a, b] = [
      outward[(point + count - 1) % count] as Turned,
      outward[point % count] as Turned,
    ];
    return unit([a[0] + b[0], a[1] + b[1]]);
  };
  const faces: number[][] = [];
  const bevels: number[][] = [];
  /** Three points with the ways that they face, into the faces or the bevels. */
  const triangle = (
    into: number[][],
    points: readonly BlockCorner[],
    normals: readonly Vector[],
  ) => {
    points.forEach(([[x, z], y], index) => {
      into.push([x, y, z, ...(normals[index] as Vector)]);
    });
  };
  const [front, back] = [-depth / 2, depth / 2];
  const slant = Math.SQRT1_2;
  outline.forEach((point, side) => {
    const next = (side + 1) % count;
    const to = outline[next] as Turned;
    const [a, b] = [inner[side] as Turned, inner[next] as Turned];
    const [na, nb] = [at(side, side), at(next, side)];
    triangle(
      faces,
      [
        [middle, front],
        [a, front],
        [b, front],
      ],
      [
        [0, -1, 0],
        [0, -1, 0],
        [0, -1, 0],
      ],
    );
    triangle(
      faces,
      [
        [middle, back],
        [b, back],
        [a, back],
      ],
      [
        [0, 1, 0],
        [0, 1, 0],
        [0, 1, 0],
      ],
    );
    /** Four corners, of which the first two face as this point of the outline and the others as the next. */
    const quad = (
      into: number[][],
      corners: readonly [BlockCorner, BlockCorner, BlockCorner, BlockCorner],
      ways: readonly [Vector, Vector],
    ) => {
      const [one, two, three, four] = corners;
      triangle(into, [one, two, three], [ways[0], ways[0], ways[1]]);
      triangle(into, [one, three, four], [ways[0], ways[1], ways[1]]);
    };
    const leaning = ([x, z]: Turned, y: number): Vector => [
      x * slant,
      y * slant,
      z * slant,
    ];
    quad(
      bevels,
      [
        [a, front],
        [point, front + bevel],
        [to, front + bevel],
        [b, front],
      ],
      [leaning(na, -1), leaning(nb, -1)],
    );
    quad(
      bevels,
      [
        [b, back],
        [to, back - bevel],
        [point, back - bevel],
        [a, back],
      ],
      [leaning(nb, 1), leaning(na, 1)],
    );
    const short = !soft && Math.hypot(...minus(to, point)) < bevel * 3;
    quad(
      short ? bevels : faces,
      [
        [point, front + bevel],
        [point, back - bevel],
        [to, back - bevel],
        [to, front + bevel],
      ],
      [
        [na[0], 0, na[1]],
        [nb[0], 0, nb[1]],
      ],
    );
  });
  const done = (points: readonly number[][]): Triangles => ({
    positions: new Float32Array(points.flatMap((each) => each.slice(0, 3))),
    normals: new Float32Array(points.flatMap((each) => each.slice(3))),
    uvs: new Float32Array(points.length * 2),
    indices: Uint32Array.from(points, (_, index) => index),
  });
  return { faces: done(faces), bevels: done(bevels) };
}
