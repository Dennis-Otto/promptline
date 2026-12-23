/**
 * The fixtures of the tests of the X1's laser service, in x1-laser.test.ts, x1-red-dot.test.ts,
 * x1-detail.test.ts and x1-close-photo.test.ts: a camera, its photos, the service on a fake
 * X1, the bench of the red dot, and the close cameras with their photos. Four files, so
 * that the tests of the laser run side by side.
 */
import assert from "node:assert/strict";
import type { Udp } from "../src/main/x1/discovery.ts";
import {
  ALIGNMENT,
  BED_Z,
  CONFIG,
  COORDINATE,
  DOT_ZERO_Z,
  EXPOSURE_WAIT,
  Laser,
  type LaserRecord,
  MEASURE,
  MEASURE_EVENT,
  MEASURE_MODE,
  MOSAIC_SETTLE,
  MOVE,
  MOVE_EVENT,
  NEAR_DOT_ZERO_Z,
  NEAR_OFFSET,
  SCALES,
  STATE_EVENT,
  type Vision,
} from "../src/main/x1/laser.ts";
import { type LaserError, X1Link } from "../src/main/x1/link.ts";
import {
  BED_SPEED,
  CALIBRATION_BLOCK,
  DOT_OFFSET,
  FORCE,
  HEAD_SPEED,
} from "../src/main/x1/measure.ts";
import { CROSSES } from "../src/shared/camera/cross.ts";
import {
  type Camera,
  cameraCentre,
  cameraOf,
  pixelOf,
  type Rgba,
  scaledCamera,
  straightened,
} from "../src/shared/camera/lens.ts";
import type { Point } from "../src/shared/document/bed.ts";
import type { Material } from "../src/shared/document/materials.ts";
import { keptVision } from "./kept-vision.ts";
import { FakeClock, FakeX1 } from "./x1-fakes.ts";

/** A camera a metre above its frame, looking straight down, a pixel to a mm at a metre. */
export const LENS = JSON.stringify({
  fx: 1000,
  fy: 1000,
  cx: 0,
  cy: 0,
  k1: 0,
  k2: 0,
  k3: 0,
  k4: 0,
  k5: 0,
  k6: 0,
  p1: 0,
  p2: 0,
});
export const CALIBRATION = JSON.stringify({
  once_calib: {
    camera_rvec: [0, 0, 0],
    camera_tvec: [0, 0, 1000],
    object_points: [0, 0, 0, 10, 0, 0, 0, 10, 0],
    img_points: [0, 0, 10, 0, 0, 10],
    img_w: 800,
    img_h: 400,
    work_w: 782,
    work_h: 360,
    z: 0,
  },
});
export const encoder = new TextEncoder();

/** A photo of one grey, of a size. */
export const plain = (width: number, height: number, grey = 150): Rgba => ({
  width,
  height,
  data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, at) =>
    at % 4 === 3 ? 255 : grey,
  ),
});

/**
 * A photo of the test cross scored where the laser's origin lies at a place in the
 * frame, on a surface at a depth: dark lines on light card.
 */
export function crossPhoto(
  origin: Point,
  z: number,
  crosses: readonly Point[] = CROSSES,
): Rgba {
  const [width, height] = [800, 400];
  const data = new Uint8ClampedArray(width * height * 4);
  const scale = (1000 + z) / 1000;
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const [x, y] = [u * scale - origin[0], v * scale - origin[1]];
      const dark = crosses.some(
        ([cx, cy]) =>
          (Math.abs(y - cy) < 0.7 && Math.abs(x - cx) <= 8) ||
          (Math.abs(x - cx) < 0.7 && Math.abs(y - cy) <= 8),
      );
      data.fill(dark ? 40 : 200, (v * width + u) * 4, (v * width + u) * 4 + 3);
      data[(v * width + u) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

/** The straight photos made so far, by their depth, as each takes a while. */
export const straightPhotos = new Map<number, Rgba>();

/**
 * The overview camera's photo of a bed of one grey, made straight at a depth in its
 * frame in mm, as the laser makes it.
 */
export function straightAt(z: number): Rgba {
  const known = straightPhotos.get(z);
  if (known) {
    return known;
  }
  const model = scaledCamera(cameraOf(LENS, CALIBRATION) as Camera, 400, 200);
  const made = straightened(plain(400, 200), model, {
    left: 0,
    top: 0,
    width: model.frame.width,
    height: model.frame.height,
    z,
    scale: SCALES.far,
  });
  straightPhotos.set(z, made);
  return made;
}

/**
 * A laser service on a fake X1, its record kept in memory, and the user's library of
 * materials where one is given. It sees its photos as the camera does, through the
 * vision that keeps what it made for a photo seen before in this file, unless told to
 * take the camera's own (null).
 */
export function service(
  record: LaserRecord | null = null,
  materials?: () => readonly Material[],
  vision: Vision | null = keptVision,
) {
  const x1 = new FakeX1();
  x1.files.set("global_cam.json", encoder.encode(LENS));
  x1.files.set("global_calib.json", encoder.encode(CALIBRATION));
  x1.files.set("local_cam.json", encoder.encode(LENS));
  x1.files.set("local_calib.json", encoder.encode(CALIBRATION));
  x1.files.set("far.jpg", new Uint8Array([1]));
  x1.files.set("near.jpg", new Uint8Array([1]));
  const clock = new FakeClock();
  // The camera measures the light for as long as xTool Studio lets it.
  clock.quick.add(EXPOSURE_WAIT.dark).add(EXPOSURE_WAIT.changed);
  const photos = new Map<number, Rgba>([[1, plain(400, 200)]]);
  const encoded: Rgba[] = [];
  const previews: Rgba[] = [];
  const studio = new Map<string, string>();
  const links: [string, string | null][] = [];
  let kept = record;
  const writes: (LaserRecord | null)[] = [];
  let now = new Date("2026-12-05T12:00:00.000Z");
  let udp: Udp = {
    send: () => undefined,
    listen: () => undefined,
    close: () => undefined,
  };
  const laser = new Laser({
    link: (ip, pinned) => {
      links.push([ip, pinned]);
      return {
        link: new X1Link((channel) => x1.open(channel), clock, "UTC"),
        fingerprint: () => "AA:BB",
      };
    },
    udp: () => udp,
    clock,
    store: {
      read: () => kept,
      write: (next) => {
        kept = next;
        writes.push(next);
      },
    },
    codec: {
      decode: (bytes) => photos.get(bytes[0] as number) ?? null,
      jpeg: (image) => {
        encoded.push(image);
        return new Uint8Array([0xff, 0xd8, 0xff]);
      },
      png: (image) => {
        previews.push(image);
        return new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
      },
    },
    studioFile: (_serial, name) => studio.get(name) ?? null,
    now: () => now,
    ...(materials ? { materials } : {}),
    ...(vision ? { vision } : {}),
  });
  return {
    x1,
    clock,
    laser,
    photos,
    encoded,
    previews,
    studio,
    links,
    writes,
    kept: () => kept,
    setUdp: (next: Udp) => {
      udp = next;
    },
    /** Lets the time go on, as when the user answers a question later. */
    setNow: (next: string) => {
      now = new Date(next);
    },
  };
}

export const PAIRED: LaserRecord = {
  ip: "192.0.2.10",
  name: "X1",
  serial: "SERIAL",
  token: "token-1",
  fingerprint: "AA:BB",
  alignment: ALIGNMENT,
  bedZ: BED_Z,
  near: NEAR_OFFSET,
};

export const problem = (kind: string) => (error: unknown) =>
  (error as LaserError).problem === kind;

/** How high the honeycomb's top lies above the dot's zero, in mm. */
export const HONEYCOMB = DOT_ZERO_Z - BED_Z;

/** What the dot asks of the X1: roughly, the first look at a point. */
export const ROUGH = {
  measurement: { axis: "X", retPos: 0, retSpeed: 0 },
  finish: { action: "NONE" },
};

/** Precisely, as xTool Studio measures the block and the point at last. */
export const PRECISE = { ...ROUGH, type: "high_precision" };

/**
 * An X1 on a bench: its head, its bed and what lies on it. The red dot hangs 200 mm
 * above the bed's zero, the block of the reference stands at 170 mm, and the top of
 * the honeycomb lies at `floor` plus its height V, `honeycomb` mm above the dot's zero,
 * 56 unless said; material of `thick` mm lies where `on` says, unless `material` says
 * how thick it is at each point. The bed only rises while the head is home, and the
 * dot never comes closer to the material than to the block.
 */
export function bench({
  thick = 3,
  honeycomb = HONEYCOMB,
  floor = 170 - (FORCE.b + FORCE.c - FORCE.a) + honeycomb,
  on = ([x, y]) => x >= 100 && x <= 200 && y >= 50 && y <= 150,
  material = (point) => (on(point) ? thick : 0),
  offset = { laserDotCo2OffsetX: 0, laserDotCo2OffsetY: 0 },
  v = 2,
  home = true,
  record = PAIRED,
  vision = keptVision,
}: {
  thick?: number;
  honeycomb?: number;
  floor?: number;
  on?: (point: Point) => boolean;
  material?: (point: Point) => number;
  offset?: unknown;
  v?: number;
  home?: boolean;
  record?: LaserRecord;
  /** How the laser sees its photos: the camera's own where null. */
  vision?: Vision | null;
} = {}) {
  const setup = service(record, undefined, vision);
  const { x1 } = setup;
  const state = { x: 100, y: 50, v };
  const moves: Record<string, number>[] = [];
  const measured: number[] = [];
  let dot: Point = DOT_OFFSET;
  const config = offset as Record<string, unknown>;
  if (Number(config.laserDotCo2OffsetX) || Number(config.laserDotCo2OffsetY)) {
    dot = [
      Number(config.laserDotCo2OffsetX),
      Number(config.laserDotCo2OffsetY),
    ];
  }
  x1.answers.set(COORDINATE, () => ({ code: 0, data: { ...state } }));
  x1.answers.set(CONFIG, () => ({ code: 0, data: offset }));
  x1.answers.set(MOVE, (request) => {
    const { coor, speed } = request.data as {
      coor: Record<string, number>;
      speed: number;
    };
    moves.push(coor);
    if (!home && coor.x === 0 && coor.y === 0) {
      return { code: 7, message: "blocked" };
    }
    if (coor.v !== undefined) {
      assert.equal(speed, BED_SPEED);
      if (coor.v > state.v) {
        assert.deepEqual(
          [state.x, state.y],
          [0, 0],
          "The bed rose under the head.",
        );
      }
    } else {
      assert.equal(speed, HEAD_SPEED);
    }
    Object.assign(state, coor);
    // As the X1 reports events: a list of named ones.
    x1.push({ data: [{ name: MOVE_EVENT, level: 1, info: {} }] });
    return { code: 0 };
  });
  x1.answers.set(MEASURE_MODE, (request) => {
    const { action } = request.data as { action: string };
    // As the X1 reports its state: keyed by the path.
    x1.push({
      [STATE_EVENT]: { mode: action === "on" ? "Measure" : "Idle" },
    });
    return { code: 0 };
  });
  x1.answers.set(MEASURE, () => {
    const atBlock =
      state.x === CALIBRATION_BLOCK[0] && state.y === CALIBRATION_BLOCK[1];
    const point: Point = [state.x - dot[0], state.y - dot[1]];
    const top = atBlock ? 170 : floor + state.v + material(point);
    const distance = Math.round((200 - top) * 1000) / 1000;
    measured.push(distance);
    if (!atBlock) {
      assert.ok(
        distance >= 200 - 170,
        "The material came closer than the block.",
      );
    }
    x1.push({
      data: [{ name: MEASURE_EVENT, content: { code: 0, distance } }],
    });
    return { code: 0 };
  });
  // The head comes to rest at each stop of a detail photo, which the fake X1 needs not.
  setup.clock.quick.add(MOSAIC_SETTLE);
  return { ...setup, state, moves, measured };
}

/** What the X1 was asked for at each measurement of the dot, in turn. */
export const asked = (x1: FakeX1) =>
  x1.requests
    .filter((request) => request.url === MEASURE)
    .map((request) => request.data);

/**
 * What the laser makes with its fill light on for all of its photos, once it waited `ms`
 * for the camera to measure that light. The wait passes at once, as service() lets the
 * one of a single photo in the dark pass, which is as long: a laser that didn't wait
 * would go unseen, so this counts it.
 */
export async function passing<T>(
  clock: FakeClock,
  ms: number,
  running: Promise<T>,
): Promise<T> {
  const before = clock.waits.length;
  const made = await running;
  assert.equal(
    clock.waits.slice(before).filter((wait) => wait === ms).length,
    1,
    `The laser didn't wait ${ms} ms once for its light.`,
  );
  return made;
}

/** An area of 200 × 100 mm, which the close camera covers in two photos side by side. */
export const AREA = { x: 100, y: 50, width: 200, height: 100 };

/**
 * A close camera as the X1's, made smaller: its sensor of 1680 × 1248 pixels lies on
 * its side, 122 mm above the board that it was calibrated on, 2 mm deep in its frame,
 * its foot 63 mm across and 86 mm down its frame of 130 × 150 mm, and its calibration
 * measured the board on the photo turned a quarter to the left, as xTool Studio's
 * files of an X1 describe it.
 */
export const SENSOR = { width: 1680, height: 1248, f: 1020, cx: 874, cy: 624 };

export const FOOT: Point = [63, 86];

export const ABOVE = 122;

/** The middle of the lens on the photo turned left. */
export const TURNED: Point = [SENSOR.cy, SENSOR.width - 1 - SENSOR.cx];

export const NEAR_LENS = JSON.stringify({
  fx: SENSOR.f,
  fy: SENSOR.f,
  cx: SENSOR.cx,
  cy: SENSOR.cy,
  k1: 0,
  k2: 0,
  k3: 0,
  k4: 0,
  k5: 0,
  k6: 0,
  p1: 0,
  p2: 0,
});

export const BOARD: Point[] = [
  [5, 15],
  [65, 15],
  [125, 15],
  [5, 135],
  [125, 135],
];

export const NEAR_CALIBRATION = JSON.stringify({
  once_calib: {
    camera_rvec: [0, 0, 0],
    camera_tvec: [-FOOT[0], -FOOT[1], ABOVE],
    object_points: BOARD.flatMap(([x, y]) => [x, y, 0]),
    img_points: BOARD.flatMap(([x, y]) => [
      TURNED[0] + (SENSOR.f * (x - FOOT[0])) / (ABOVE + 2),
      TURNED[1] + (SENSOR.f * (y - FOOT[1])) / (ABOVE + 2),
    ]),
    img_w: SENSOR.width,
    img_h: SENSOR.height,
    work_w: 130,
    work_h: 150,
    z: 2,
  },
});

/** Where the laser head is and how high the bed stands, as the X1 says, in mm. */
export type Head = { x: number; y: number; v: number };

/**
 * The point of the bed in mm that a pixel of that close camera's raw photo sees, the
 * head at a place, the bed at a height v and the top of the material at a height
 * above the red dot's zero, which lies as deep in the camera's frame as
 * NEAR_DOT_ZERO_Z says.
 */
export function seenAt(head: Head, top: number, u: number, v: number): Point {
  const far = NEAR_DOT_ZERO_Z - top - head.v + ABOVE;
  // On the photo turned left, the pixel lies at v, width - 1 - u.
  return [
    head.x + NEAR_OFFSET[0] + FOOT[0] + ((v - TURNED[0]) * far) / SENSOR.f,
    head.y +
      NEAR_OFFSET[1] +
      FOOT[1] +
      ((SENSOR.width - 1 - u - TURNED[1]) * far) / SENSOR.f,
  ];
}

/**
 * The raw photo of that close camera: the top of the material light, with a dark
 * round mark of 3 mm on it at a point of the bed.
 */
export function nearPhoto(head: Head, top: number, mark: Point): Rgba {
  const { width, height } = SENSOR;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const [x, y] = seenAt(head, top, u, v);
      const dark = Math.hypot(x - mark[0], y - mark[1]) <= 3;
      const at = (v * width + u) * 4;
      data.fill(dark ? 30 : 200, at, at + 3);
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

/** Where the dark mark lies on a straight photo of a scale whose corner lies at a point, in mm. */
export function markOn(image: Rgba, scale: number, [left, top]: Point): Point {
  let [sumX, sumY, count] = [0, 0, 0];
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const at = (y * image.width + x) * 4;
      if (image.data[at + 3] === 255 && (image.data[at] as number) < 115) {
        [sumX, sumY, count] = [sumX + x + 0.5, sumY + y + 0.5, count + 1];
      }
    }
  }
  assert.ok(count > 0, "No mark on the photo.");
  return [left + sumX / count / scale, top + sumY / count / scale];
}

/**
 * Lets the close camera of a fake X1 take each photo as a file of its own, which
 * shows what a camera sees with the head where it stopped: each file decodes to the
 * same photo whenever it is decoded, also after the head went home.
 */
export function nearFiles(
  setup: ReturnType<typeof bench>,
  seen: (head: Head) => Rgba,
): void {
  const { x1, photos, state } = setup;
  const heads = new Map<number, Head>();
  const made = new Map<number, Rgba>();
  x1.answers.set("/v1/platform/camera/snap", (request) => {
    const { name } = request.params as { name: string };
    if (name !== "near") {
      return { code: 0, data: { filename: `${name}.jpg` } };
    }
    // Files from 10 on, one byte each, which the codec decodes by that byte.
    const key = 10 + heads.size;
    heads.set(key, { ...state });
    x1.files.set(`near-${key}.jpg`, new Uint8Array([key]));
    return { code: 0, data: { filename: `near-${key}.jpg` } };
  });
  const plainOf = photos.get.bind(photos);
  photos.get = (key) => {
    const head = heads.get(key);
    if (!head) {
      return plainOf(key);
    }
    const known = made.get(key) ?? seen(head);
    made.set(key, known);
    return known;
  };
}

/** A fake X1 on a bench whose close camera is that one, seeing the mark at a point. */
export function nearBench(mark: Point, top: number, v = 0) {
  const setup = bench({ v });
  setup.x1.files.set("local_cam.json", encoder.encode(NEAR_LENS));
  setup.x1.files.set("local_calib.json", encoder.encode(NEAR_CALIBRATION));
  nearFiles(setup, (head) => nearPhoto(head, top, mark));
  return setup;
}

/**
 * A close camera like the X1's, its numbers rounded, its sensor a quarter as large:
 * 1052 × 780 pixels on its side, the rational model of its lens, which bends the
 * photo towards its corners, and the calibration's board 1.9 mm deep in its frame of
 * 130 × 150 mm, the camera some 121 mm above it, a little tilted.
 */
export const X1_SENSOR = { width: 1052, height: 780 };

export const X1_LENS = {
  fx: 637.5,
  fy: 637.7,
  cx: 546.2,
  cy: 389.6,
  k1: 23,
  k2: 5.7,
  k3: 15.1,
  k4: 23,
  k5: 4.9,
  k6: 16.3,
  p1: 0.0001,
  p2: 0.0001,
};

export const X1_POSE = {
  camera_rvec: [0.009, 0.0002, 0.0007],
  camera_tvec: [-63.1, -86.9, 121.1],
};

/** The calibration of that camera, its board's pixels where its model puts them. */
export const X1_CALIBRATION = (() => {
  const board: Point[] = [];
  for (let y = 15; y <= 135; y += 30) {
    for (let x = 5; x <= 125; x += 30) {
      board.push([x, y]);
    }
  }
  const calibration = (pixels: Point[]) => ({
    once_calib: {
      ...X1_POSE,
      object_points: board.flatMap(([x, y]) => [x, y, 1.9]),
      img_points: pixels.flat(),
      img_w: X1_SENSOR.width,
      img_h: X1_SENSOR.height,
      work_w: 130,
      work_h: 150,
      z: 1.9,
    },
  });
  // A first camera with the board anywhere, whose shift says how far the model puts
  // its pixels from there: the board's pixels then are where the model puts them.
  const first = cameraOf(
    JSON.stringify(X1_LENS),
    calibration(board),
    true,
  ) as Camera;
  return JSON.stringify(
    calibration(
      board.map(([x, y]): Point => {
        const [u, v] = pixelOf(first, x, y, 1.9);
        return [u + first.shift[0], v + first.shift[1]];
      }),
    ),
  );
})();

/** The point of the frame in mm, at a depth, that a pixel of a camera's photo sees. */
export function frameAt(
  camera: Camera,
  u: number,
  v: number,
  z: number,
): Point {
  const { lens } = camera;
  const [k1, k2, k3, k4, k5, k6] = lens.k;
  const xd = (u + camera.shift[0] - lens.cx) / lens.fx;
  const yd = (v + camera.shift[1] - lens.cy) / lens.fy;
  let [x, y] = [xd, yd];
  for (let step = 0; step < 12; step += 1) {
    const r2 = x * x + y * y;
    const radial =
      (1 + r2 * (k1 + r2 * (k2 + r2 * k3))) /
      (1 + r2 * (k4 + r2 * (k5 + r2 * k6)));
    const dx = 2 * lens.p1 * x * y + lens.p2 * (r2 + 2 * x * x);
    const dy = lens.p1 * (r2 + 2 * y * y) + 2 * lens.p2 * x * y;
    [x, y] = [(xd - dx) / radial, (yd - dy) / radial];
  }
  const r = camera.rotation as number[];
  // The ray in the frame, from the camera's centre.
  const ray = [0, 1, 2].map(
    (axis) =>
      (r[axis] as number) * x +
      (r[3 + axis] as number) * y +
      (r[6 + axis] as number),
  ) as [number, number, number];
  const centre = cameraCentre(camera);
  const along = (z - centre[2]) / ray[2];
  return [centre[0] + along * ray[0], centre[1] + along * ray[1]];
}

/**
 * Material with dark round marks of 1 mm on it, 4 mm apart, each a little off the
 * grid, so that no two places look alike: its grey at a point of the bed in mm, the
 * marks' edges soft over a pixel of the photo.
 */
export function marked(x: number, y: number, soft: number): number {
  const column = Math.round(x / 4);
  const row = Math.round(y / 4);
  let near = Number.POSITIVE_INFINITY;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const at = ((row + dy + 50) * 300 + column + dx + 50) * 2;
      near = Math.min(
        near,
        Math.hypot(x - (MARKS[at] as number), y - (MARKS[at + 1] as number)),
      );
    }
  }
  const dark = Math.min(1, Math.max(0, 0.5 + (1 - near) / soft));
  return 210 - 160 * dark;
}

/** Where the marks lie, by their row and column on the grid of 4 mm, from -50 on. */
export const MARKS = (() => {
  const marks = new Float64Array(300 * 300 * 2);
  for (let r = -50; r < 250; r += 1) {
    for (let c = -50; c < 250; c += 1) {
      const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
      const jitter = hash - Math.floor(hash);
      marks.set(
        [
          c * 4 + (jitter - 0.5) * 1.6,
          r * 4 + ((jitter * 7.13) % 1) * 1.6 - 0.8,
        ],
        ((r + 50) * 300 + c + 50) * 2,
      );
    }
  }
  return marks;
})();

/**
 * The raw photo that the X1-like close camera takes of that material, the head where
 * it stopped, its top at a height above the red dot's zero, the bed at v: its fill
 * light falls off from the middle of its frame.
 */
export function scenePhoto(camera: Camera, head: Head, top: number): Rgba {
  const { width, height } = X1_SENSOR;
  const z = NEAR_DOT_ZERO_Z - top - head.v;
  const [cornerX, cornerY] = [head.x + NEAR_OFFSET[0], head.y + NEAR_OFFSET[1]];
  // Where each pixel looks in the frame, the same for each photo at that depth.
  const key = `${z}`;
  let seen = sceneRays.get(key);
  if (!seen) {
    seen = new Float64Array(width * height * 2);
    for (let v = 0; v < height; v += 1) {
      for (let u = 0; u < width; u += 1) {
        // The pixel on the photo turned left, which the camera describes.
        seen.set(frameAt(camera, v, width - 1 - u, z), (v * width + u) * 2);
      }
    }
    sceneRays.set(key, seen);
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      const fx = seen[(v * width + u) * 2] as number;
      const fy = seen[(v * width + u) * 2 + 1] as number;
      const light =
        1.05 - 0.4 * (((fx - 65) / 100) ** 2 + ((fy - 75) / 100) ** 2);
      const grey = marked(cornerX + fx, cornerY + fy, 0.17) * light;
      const at = (v * width + u) * 4;
      data.fill(grey, at, at + 3);
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

/** Where the pixels of the X1-like close camera look in its frame, by the depth. */
export const sceneRays = new Map<string, Float64Array>();

/**
 * How a picture of a scale in px/mm, its corner at a point of the bed, matches the
 * material where it shows it, in a square of 6 mm around a point: the shift in mm
 * within a mm each way at which its grey correlates best with the material's, and
 * how well, from -1 to 1. A part of a picture that shows a mark twice, as two
 * photos laid over each other a little apart, matches far worse than one that
 * shows it once, and one that lies off matches best shifted.
 */
export function matchAt(
  image: Rgba,
  scale: number,
  [left, top]: Point,
  [x, y]: Point,
): { shift: Point; alike: number } {
  const half = 3 * scale;
  const [cx, cy] = [
    Math.round((x - left) * scale),
    Math.round((y - top) * scale),
  ];
  const reach = scale;
  const side = 2 * half;
  const truth = new Float64Array(side * side);
  for (let py = 0; py < side; py += 1) {
    for (let px = 0; px < side; px += 1) {
      truth[py * side + px] = marked(
        left + (cx - half + px + 0.5) / scale,
        top + (cy - half + py + 0.5) / scale,
        1 / scale,
      );
    }
  }
  let best = { alike: -2, shift: [0, 0] as Point };
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      let [n, sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0, 0];
      for (let py = 0; py < side; py += 1) {
        for (let px = 0; px < side; px += 1) {
          const at =
            ((cy - half + py + dy) * image.width + cx - half + px + dx) * 4;
          const a = image.data[at] as number;
          const b = truth[py * side + px] as number;
          n += 1;
          sa += a;
          sb += b;
          saa += a * a;
          sbb += b * b;
          sab += a * b;
        }
      }
      const alike =
        (sab - (sa * sb) / n) /
        Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n));
      if (alike > best.alike) {
        best = { alike, shift: [dx / scale, dy / scale] };
      }
    }
  }
  return best;
}
