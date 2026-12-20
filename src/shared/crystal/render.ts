/**
 * A picture of the points inside their block, as the engraved crystal will look on a
 * dark ground: each point a speck of light, many of them brighter together, inside the
 * edges and the faint faces of the glass, seen from the front, from a side, from above
 * or at an angle. Drawn here in TypeScript, without a window, so that the chat looks at
 * the crystal however it was made, and always alike for the same points.
 */
import type { Point } from "../document/region.ts";
import type { Pixels } from "../png.ts";
import type { Block } from "./columns.ts";
import { heartOutline } from "./points.ts";
import { filled } from "./raster.ts";

/** From where a picture looks at the crystal, in degrees: round it from the front, and from above. */
export interface CrystalView {
  readonly yaw: number;
  readonly pitch: number;
}

/** The named views of the crystal. */
export const CRYSTAL_VIEWS = {
  front: { yaw: 0, pitch: 0 },
  angle: { yaw: 32, pitch: 18 },
  side: { yaw: 90, pitch: 0 },
  top: { yaw: 0, pitch: 89 },
  back: { yaw: 180, pitch: 0 },
} as const satisfies Record<string, CrystalView>;

export type CrystalViewName = keyof typeof CRYSTAL_VIEWS;

/** The field of view of the picture, in degrees, as a lens of a long focal length. */
const FOV = 26;

type Vector = readonly [number, number, number];

const minus = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector): Vector => {
  const length = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/**
 * A camera round the middle of the block: where it stands, and where a point of the
 * world lands on the picture and how far ahead it lies.
 */
export function cameraOf(
  block: Block,
  view: CrystalView,
  width: number,
  height: number,
): {
  readonly eye: Vector;
  readonly project: (point: Vector) => readonly [number, number, number];
} {
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = (Math.max(-89, Math.min(89, view.pitch)) * Math.PI) / 180;
  const radius = Math.hypot(block.width, block.height, block.depth) / 2;
  const half = (FOV * Math.PI) / 360;
  const aspect = Math.min(1, width / height);
  const distance = (radius * 1.12) / Math.sin(half * aspect);
  const eye: Vector = [
    distance * Math.sin(yaw) * Math.cos(pitch),
    distance * Math.sin(pitch),
    distance * Math.cos(yaw) * Math.cos(pitch),
  ];
  const forward = unit(minus([0, 0, 0], eye));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const focal = height / 2 / Math.tan(half);
  return {
    eye,
    project: (point) => {
      const relative = minus(point, eye);
      const depth = dot(relative, forward);
      return [
        width / 2 + (dot(relative, right) / depth) * focal,
        height / 2 - (dot(relative, up) / depth) * focal,
        depth,
      ];
    },
  };
}

/** A point of the block, in mm from its left, top and front, in the world round its middle. */
function world(block: Block, x: number, y: number, z: number): Vector {
  return [x - block.width / 2, block.height / 2 - y, block.depth / 2 - z];
}

/** The outline of the front of the block, in mm from its top left corner. */
function frontOutline(block: Block): Point[] {
  return block.shape === "heart"
    ? heartOutline(block.width, block.height)
    : [
        [0, 0],
        [block.width, 0],
        [block.width, block.height],
        [0, block.height],
      ];
}

/**
 * A picture of the crystal, `width` × `height` pixels in RGBA: its points as light on a
 * dark ground, inside the edges and the faces of its block.
 */
export function crystalPicture(
  block: Block,
  points: Float32Array,
  count: number,
  view: CrystalView,
  width: number,
  height: number,
): Pixels {
  const { eye, project } = cameraOf(block, view, width, height);
  const rgba = new Uint8Array(width * height * 4);
  const light = new Float32Array(width * height * 3);
  // A dark ground, lighter towards its middle, as a crystal stands in a studio.
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const across = (column - width / 2) / width;
      const down = (row - height * 0.45) / height;
      const glow = Math.max(0, 1 - Math.hypot(across, down) * 1.6);
      const at = (row * width + column) * 3;
      light[at] = 0.004 + 0.012 * glow;
      light[at + 1] = 0.005 + 0.015 * glow;
      light[at + 2] = 0.007 + 0.02 * glow;
    }
  }
  const outline = frontOutline(block);
  const corners = (z: number) =>
    outline.map(([x, y]) => project(world(block, x, y, z)));
  const front = corners(0);
  const back = corners(block.depth);
  // Whether a face of the glass, by its outward normal and a point of it, faces the eye.
  const eyeSide = (normal: Vector, through: Vector) =>
    dot(normal, minus(eye, through)) > 0;
  // A face of the glass, a faint veil over what lies behind it.
  const veil = (
    loop: readonly (readonly [number, number, number])[],
    share: number,
  ) => {
    const cover = filled(
      { x: 0, y: 0, columns: width, rows: height, pitch: 1 },
      [loop.map(([x, y]) => [x, y] as [number, number])],
    );
    for (let cell = 0; cell < cover.length; cell += 1) {
      if (cover[cell]) {
        light[cell * 3] =
          (light[cell * 3] as number) * (1 - share) + 0.55 * share;
        light[cell * 3 + 1] =
          (light[cell * 3 + 1] as number) * (1 - share) + 0.7 * share;
        light[cell * 3 + 2] =
          (light[cell * 3 + 2] as number) * (1 - share) + 0.8 * share;
      }
    }
  };
  // An edge of the glass, a thin line of light.
  const edge = (
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    share: number,
  ) => {
    const steps =
      Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * 2) + 1;
    for (let step = 0; step <= steps; step += 1) {
      const x = from[0] + ((to[0] - from[0]) * step) / steps;
      const y = from[1] + ((to[1] - from[1]) * step) / steps;
      const column = Math.round(x);
      const row = Math.round(y);
      if (column >= 0 && row >= 0 && column < width && row < height) {
        const at = (row * width + column) * 3;
        light[at] = (light[at] as number) * (1 - share) + 0.75 * share;
        light[at + 1] = (light[at + 1] as number) * (1 - share) + 0.88 * share;
        light[at + 2] = (light[at + 2] as number) * (1 - share) + 0.95 * share;
      }
    }
  };
  const loopEdges = (
    loop: readonly (readonly [number, number, number])[],
    share: number,
  ) => {
    loop.forEach((point, at) => {
      edge(
        point,
        loop[(at + 1) % loop.length] as readonly [number, number, number],
        share,
      );
    });
  };
  // The faces of the block towards the eye, and those away from it.
  const frontFacing = eyeSide(
    [0, 0, 1],
    world(block, block.width / 2, block.height / 2, 0),
  );
  // The sides of the block, between the corners of its outline that stand out from the eye.
  const sides: [number, number][] = [];
  const steps = outline.length;
  for (let at = 0; at < steps; at += 1) {
    const [x0, y0] = outline[at] as Point;
    const [x1, y1] = outline[(at + 1) % steps] as Point;
    const middle = world(block, (x0 + x1) / 2, (y0 + y1) / 2, block.depth / 2);
    // The outward normal of the side, in the world, where the outline runs clockwise.
    const normal: Vector = [y1 - y0, x1 - x0, 0];
    sides.push([at, eyeSide(normal, middle) ? 1 : 0]);
  }
  veil(frontFacing ? back : front, 0.03);
  loopEdges(frontFacing ? back : front, 0.25);
  // The points, as specks of light, each spread over the four pixels round it.
  const glow = new Float32Array(width * height);
  for (let at = 0; at < count; at += 1) {
    const [x, y] = project(
      world(
        block,
        points[at * 3] as number,
        points[at * 3 + 1] as number,
        points[at * 3 + 2] as number,
      ),
    );
    const column = Math.floor(x - 0.5);
    const row = Math.floor(y - 0.5);
    const fx = x - 0.5 - column;
    const fy = y - 0.5 - row;
    for (const [dc, dr, share] of [
      [0, 0, (1 - fx) * (1 - fy)],
      [1, 0, fx * (1 - fy)],
      [0, 1, (1 - fx) * fy],
      [1, 1, fx * fy],
    ] as const) {
      const c = column + dc;
      const r = row + dr;
      if (c >= 0 && r >= 0 && c < width && r < height) {
        glow[r * width + c] = (glow[r * width + c] as number) + share;
      }
    }
  }
  // As bright as the brightest few pixels allow, as a camera exposes.
  const lit = Array.from(glow.filter((value) => value > 0)).sort(
    (a, b) => a - b,
  );
  const high =
    lit.length > 0 ? (lit[Math.floor(lit.length * 0.995)] as number) : 1;
  const gain = -Math.log(0.12) / Math.max(high, 1e-6);
  for (let cell = 0; cell < glow.length; cell += 1) {
    const value = 1 - Math.exp(-(glow[cell] as number) * gain);
    light[cell * 3] = (light[cell * 3] as number) + value * 0.92;
    light[cell * 3 + 1] = (light[cell * 3 + 1] as number) + value * 0.96;
    light[cell * 3 + 2] = (light[cell * 3 + 2] as number) + value;
  }
  // The sides that stand out, and the face towards the eye, over the points.
  for (const [at, out] of sides) {
    if (out) {
      const next = (at + 1) % steps;
      if (block.shape !== "heart") {
        veil(
          [front[at], front[next], back[next], back[at]] as (readonly [
            number,
            number,
            number,
          ])[],
          0.04,
        );
      }
    }
  }
  const nearFace = frontFacing ? front : back;
  veil(nearFace, 0.05);
  loopEdges(nearFace, 0.55);
  // The edges along the depth: at each corner of a cuboid, at the widest of a heart.
  const along =
    block.shape === "heart"
      ? [
          0,
          Math.round(steps / 4),
          Math.round(steps / 2),
          Math.round((3 * steps) / 4),
        ]
      : [0, 1, 2, 3];
  for (const at of along) {
    edge(
      front[at] as readonly [number, number, number],
      back[at] as readonly [number, number, number],
      0.4,
    );
  }
  for (let cell = 0; cell < width * height; cell += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const value = Math.min(1, light[cell * 3 + channel] as number);
      // From linear light to the bytes of sRGB, near enough.
      rgba[cell * 4 + channel] = Math.round(255 * value ** (1 / 2.2));
    }
    rgba[cell * 4 + 3] = 255;
  }
  return { width, height, rgba };
}
