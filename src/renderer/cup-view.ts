/**
 * A cup with a picture rolled round it, as the sheet of a picture round a cup shows it:
 * each pixel by the ray that meets the wall there, straight or conical, with its rim, its
 * inside and its handle, so that the picture lies on it as it will on the real cup. Plain
 * functions from sizes and pixels to pixels, without WebGL, so that every computer shows
 * it and the tests run it.
 */
import type { Pixels } from "../shared/png.ts";

/** The cup that shows: its diameters and its height in mm, and the degrees that its handle takes. */
export interface CupShape {
  readonly top: number;
  readonly bottom: number;
  readonly length: number;
  readonly handle: number;
}

/** What a pixel shows. */
const NOTHING = 0;
const WALL = 1;
const PLAIN = 2;

/** How the pixels of a view see a cup, whatever is on it and however it is turned: worked out once for a size and a tilt. */
export interface CupLook {
  readonly shape: CupShape;
  readonly width: number;
  readonly height: number;
  /** NOTHING, WALL for what the picture lies on, or PLAIN for the rim and the inside. */
  readonly kinds: Uint8Array;
  /** Where round the cup a pixel of the wall lies, from -0.5 to 0.5, 0 in front and more to the right. */
  readonly round: Float32Array;
  /** How far down the wall it lies, 0 at the rim to 1 at the bottom. */
  readonly down: Float32Array;
  /** How bright it is, 0 to 1. */
  readonly light: Float32Array;
  /** How far away it is, in mm, for what lies before it. */
  readonly depth: Float32Array;
  /** The way that the ray of each pixel goes from the eye, three numbers each. */
  readonly ways: Float32Array;
  readonly eye: Vector;
}

type Vector = readonly [number, number, number];

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const unit = (a: Vector): Vector => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** The light, from above and a little from the left, as over a table by a window. */
const SUN = unit([-0.45, 0.6, 0.75]);

/** How bright a surface is, by the way that it faces. */
function brightness(normal: Vector): number {
  return 0.62 + 0.38 * Math.max(0, dot(normal, SUN));
}

/** How thick the wall of the cup shows, as a share of its radius. */
const THICK = 0.05;

/** The handle: how far it stands off the wall and how thick it is, as shares of the height of the cup. */
const HANDLE = { straight: 0.16, bend: 0.2, thick: 0.055 } as const;

/** How far the eye is, as many times the size of the cup. */
const FAR = 5;

/** How the pixels of a view see a cup, tilted by so many degrees towards the eye. */
export function cupLook(
  shape: CupShape,
  width: number,
  height: number,
  tilt: number,
): CupLook {
  const [top, bottom, half] = [
    shape.top / 2,
    shape.bottom / 2,
    shape.length / 2,
  ];
  const middle = (top + bottom) / 2;
  const slope = (top - bottom) / shape.length;
  const stands =
    shape.handle > 0 ? (HANDLE.bend + HANDLE.thick) * shape.length : 0;
  const size = Math.hypot(Math.max(top, bottom) + stands, half);
  const angle = (tilt * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const far = FAR * size;
  const eye: Vector = [0, far * sin, far * cos];
  const scale = Math.tan(Math.asin(1.04 / FAR)) / (Math.min(width, height) / 2);
  const ray = (x: number, y: number): Vector => {
    const right = (x + 0.5 - width / 2) * scale;
    const up = (height / 2 - y - 0.5) * scale;
    return unit([right, up * cos - sin, -up * sin - cos]);
  };
  const count = width * height;
  const look = {
    shape,
    width,
    height,
    kinds: new Uint8Array(count),
    round: new Float32Array(count),
    down: new Float32Array(count),
    light: new Float32Array(count),
    depth: new Float32Array(count).fill(Number.POSITIVE_INFINITY),
    ways: new Float32Array(count * 3),
    eye,
  };
  /** Where a ray meets a cone as wide as the cup, or as its inside, both ways through it. */
  const meets = (way: Vector, inside: number): [number, number] | null => {
    const wide = middle * inside + slope * eye[1];
    const a = way[0] ** 2 + way[2] ** 2 - (slope * way[1]) ** 2;
    const b = eye[2] * way[2] - slope * way[1] * wide;
    const c = eye[2] ** 2 - wide ** 2;
    const root = b * b - a * c;
    return root < 0
      ? null
      : [(-b - Math.sqrt(root)) / a, (-b + Math.sqrt(root)) / a];
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const way = ray(x, y);
      const at = y * width + x;
      look.ways.set(way, at * 3);
      const point = (t: number): Vector => [
        way[0] * t,
        eye[1] + way[1] * t,
        eye[2] + way[2] * t,
      ];
      const put = (kind: number, t: number, light: number) => {
        look.kinds[at] = kind;
        look.depth[at] = t;
        look.light[at] = light;
      };
      const outer = meets(way, 1);
      if (outer) {
        const [px, py, pz] = point(outer[0]);
        if (Math.abs(py) <= half) {
          put(WALL, outer[0], brightness(unit([px, -slope * middle, pz])));
          look.round[at] = Math.atan2(px, pz) / (2 * Math.PI);
          look.down[at] = (half - py) / (2 * half);
          continue;
        }
      }
      // Over the rim into the cup: the rim itself, the wall behind it, or the bottom.
      if (way[1] >= 0) {
        continue;
      }
      const over = (half - eye[1]) / way[1];
      const [ox, , oz] = point(over);
      const reach = Math.hypot(ox, oz);
      if (reach > top) {
        continue;
      }
      if (reach > top * (1 - THICK)) {
        put(PLAIN, over, 1);
        continue;
      }
      const inner = meets(way, 1 - THICK) as [number, number];
      const [ix, iy, iz] = point(inner[1]);
      if (iy >= -half) {
        // Darker the deeper it lies.
        put(
          PLAIN,
          inner[1],
          brightness(unit([-ix, 0, -iz])) *
            (0.92 - (0.3 * (half - iy)) / (2 * half)),
        );
      } else {
        put(PLAIN, (-half - eye[1]) / way[1], 0.6);
      }
    }
  }
  return look;
}

/** The bare cup, as white as glazed ceramics. */
const BARE = [246, 246, 243] as const;

/**
 * The handle of the cup turned so: how bright it is where a ray meets it before anything
 * else, by the ray and how far away the cup is there; null where the ray misses it.
 */
function handleOf(
  { shape, eye, ways, depth }: CupLook,
  turned: number,
): (at: number) => number | null {
  const { length } = shape;
  const wide = (shape.top + shape.bottom) / 4;
  const sin = Math.sin(turned);
  const cos = Math.cos(turned);
  const straight = HANDLE.straight * length;
  const bend = HANDLE.bend * length;
  const thick = HANDLE.thick * length;
  const ball = straight + bend + thick;
  const [ex, ey, ez] = eye;
  const [tx, ty, tz] = [wide * sin - ex, -ey, wide * cos - ez];
  const whole = tx * tx + ty * ty + tz * tz;
  /** How far a point is from the handle: a ring, stretched upright, half of it in the wall. */
  const distance = (x: number, y: number, z: number) => {
    const out = x * sin + z * cos - wide;
    const up = Math.max(0, Math.abs(y) - straight);
    const ring = Math.sqrt(out * out + up * up) - bend;
    const side = x * cos - z * sin;
    return Math.sqrt(ring * ring + side * side) - thick;
  };
  return (at) => {
    const wx = ways[at * 3] as number;
    const wy = ways[at * 3 + 1] as number;
    const wz = ways[at * 3 + 2] as number;
    const near = tx * wx + ty * wy + tz * wz;
    const off = whole - near * near;
    if (off > ball * ball) {
      return null;
    }
    const end = Math.min(depth[at] as number, near + ball);
    let t = near - Math.sqrt(ball * ball - off);
    while (t < end) {
      const [x, y, z] = [ex + wx * t, ey + wy * t, ez + wz * t];
      const away = distance(x, y, z);
      if (away < 0.02 * thick) {
        const step = 0.05 * thick;
        return brightness(
          unit([
            distance(x + step, y, z) - away,
            distance(x, y + step, z) - away,
            distance(x, y, z + step) - away,
          ]),
        );
      }
      t += away;
    }
    return null;
  };
}

/**
 * The colour of a picture on the cup at a place, 0 to 1 across and down, between its
 * pixels and round where its ends meet, times how bright it is there, put at a pixel.
 */
function put(
  into: Uint8ClampedArray,
  at: number,
  { width, height, rgba }: Pixels,
  across: number,
  down: number,
  meets: boolean,
  bright: number,
): void {
  const x = across * width - 0.5;
  const y = Math.max(0, Math.min(height - 1, down * height - 0.5));
  const left = Math.floor(x);
  const over = Math.floor(y);
  const dx = x - left;
  const dy = y - over;
  const last = width - 1;
  // Beyond an end the other goes on, or the last column where they don't meet.
  const one = left < 0 ? (meets ? last : 0) : left;
  const two = left >= last ? (meets ? 0 : last) : left + 1;
  const row = over * width;
  const under = Math.min(height - 1, over + 1) * width;
  const a = (row + one) * 4;
  const b = (row + two) * 4;
  const c = (under + one) * 4;
  const d = (under + two) * 4;
  const mixed = (channel: number) =>
    ((rgba[a + channel] as number) * (1 - dx) +
      (rgba[b + channel] as number) * dx) *
      (1 - dy) +
    ((rgba[c + channel] as number) * (1 - dx) +
      (rgba[d + channel] as number) * dx) *
      dy;
  const alpha = mixed(3) / 255;
  for (let channel = 0; channel < 3; channel += 1) {
    into[at + channel] =
      bright *
      (mixed(channel) * alpha + (BARE[channel] as number) * (1 - alpha));
  }
}

/**
 * The cup with a picture round it, turned so that `front` of the way round, from 0 to 1,
 * lies in front: at 0 the ends of the picture meet there, or the handle stands there, and
 * at 0.5 the middle of the picture lies there. Bare without a picture.
 */
export function paintedCup(
  look: CupLook,
  picture: Pixels | null,
  front: number,
): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, kinds, round, down, light, shape } = look;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const free = shape.handle / 360;
  const handle = free > 0 ? handleOf(look, -front * 2 * Math.PI) : null;
  for (let at = 0; at < kinds.length; at += 1) {
    const grip = handle ? handle(at) : null;
    if (grip === null && kinds[at] === NOTHING) {
      continue;
    }
    const bright = grip ?? (light[at] as number);
    rgba[at * 4 + 3] = 255;
    if (picture && grip === null && kinds[at] === WALL) {
      const place = (round[at] as number) + front;
      const across = (place - Math.floor(place) - free / 2) / (1 - free);
      if (across >= 0 && across < 1) {
        put(
          rgba,
          at * 4,
          picture,
          across,
          down[at] as number,
          free === 0,
          bright,
        );
        continue;
      }
    }
    for (let channel = 0; channel < 3; channel += 1) {
      rgba[at * 4 + channel] = (BARE[channel] as number) * bright;
    }
  }
  return rgba;
}
