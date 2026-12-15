/**
 * The cameras of the xTool X1 as their calibration describes them, and their photos
 * made straight onto the bed in mm. The laser keeps two files per camera, which xTool
 * Studio downloads and keeps too: `*_cam.json` with the lens, OpenCV's rational model
 * (fx, fy, cx, cy, k1 to k6, p1, p2), and `*_calib.json` with where the camera looks
 * from (`once_calib`: a turn and a shift, and the points of the board it was calibrated
 * on, in mm and in pixels). A point on the bed in the camera's frame (x to the right,
 * y down, z away from the camera, in mm) lands on the pixel that the model says; a
 * straight photo samples the photo there for each of its pixels. Plain functions on
 * pixels in RGBA, so that the tests run them without a window.
 */

/** A point in mm in the frame of a camera, or a pixel. */
export type Point = readonly [number, number];

/** The lens of a camera, in pixels of its photo. */
export interface Lens {
  readonly fx: number;
  readonly fy: number;
  readonly cx: number;
  readonly cy: number;
  /** The radial terms k1 to k6 of the rational model. */
  readonly k: readonly [number, number, number, number, number, number];
  readonly p1: number;
  readonly p2: number;
}

/** A camera: its lens, where it looks from, and the photo and frame it was calibrated for. */
export interface Camera {
  readonly lens: Lens;
  /** The turn from the frame to the camera, as a 3 × 3 matrix by rows. */
  readonly rotation: readonly number[];
  /** Where the frame's origin lies before the camera, in mm. */
  readonly translation: readonly [number, number, number];
  /** The size in pixels of the photo that the calibration took. */
  readonly photo: { readonly width: number; readonly height: number };
  /**
   * How far the pixels of the calibration's board lie from where the model puts them,
   * on average: less than a pixel for both cameras of the X1, the close one's turned.
   */
  readonly shift: Point;
  /** The frame that the camera covers, in mm, as xTool Studio makes its photo straight. */
  readonly frame: { readonly width: number; readonly height: number };
  /** The depth z in mm of the board that it was calibrated on. */
  readonly boardZ: number;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** The turn of a rotation vector, as Rodrigues gives it, a 3 × 3 matrix by rows. */
export function rotationOf(vector: readonly number[]): number[] {
  const [x, y, z] = vector as [number, number, number];
  const angle = Math.hypot(x, y, z);
  if (angle < 1e-12) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  const [kx, ky, kz] = [x / angle, y / angle, z / angle];
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const t = 1 - cos;
  return [
    cos + t * kx * kx,
    t * kx * ky - sin * kz,
    t * kx * kz + sin * ky,
    t * kx * ky + sin * kz,
    cos + t * ky * ky,
    t * ky * kz - sin * kx,
    t * kx * kz - sin * ky,
    t * ky * kz + sin * kx,
    cos + t * kz * kz,
  ];
}

/** A list of numbers, flattened from the nested lists that OpenCV writes. */
function numbers(value: unknown): number[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const flat = value.flat(2) as unknown[];
  return flat.every(finite) ? (flat as number[]) : null;
}

/** The pixel of the photo where a point of the frame in mm appears, before the shift. */
function projected(
  camera: Pick<Camera, "lens" | "rotation" | "translation">,
  x: number,
  y: number,
  z: number,
): Point {
  const r = camera.rotation;
  const [tx, ty, tz] = camera.translation;
  const cx =
    (r[0] as number) * x + (r[1] as number) * y + (r[2] as number) * z + tx;
  const cy =
    (r[3] as number) * x + (r[4] as number) * y + (r[5] as number) * z + ty;
  const cz =
    (r[6] as number) * x + (r[7] as number) * y + (r[8] as number) * z + tz;
  const [u, v] = [cx / cz, cy / cz];
  const { lens } = camera;
  const [k1, k2, k3, k4, k5, k6] = lens.k;
  const r2 = u * u + v * v;
  const radial =
    (1 + r2 * (k1 + r2 * (k2 + r2 * k3))) /
    (1 + r2 * (k4 + r2 * (k5 + r2 * k6)));
  const du = 2 * lens.p1 * u * v + lens.p2 * (r2 + 2 * u * u);
  const dv = lens.p1 * (r2 + 2 * v * v) + 2 * lens.p2 * u * v;
  return [
    lens.fx * (u * radial + du) + lens.cx,
    lens.fy * (v * radial + dv) + lens.cy,
  ];
}

/** The pixel of the photo where a point of the frame in mm, at a depth z, appears. */
export function pixelOf(
  camera: Camera,
  x: number,
  y: number,
  z: number,
): Point {
  const [u, v] = projected(camera, x, y, z);
  return [u - camera.shift[0], v - camera.shift[1]];
}

/**
 * The camera that the two files of the laser describe, the lens and the calibration as
 * JSON or as read, or why they describe none. Where the sensor lies on its side, as the
 * close camera's of the X1 does, the calibration measured the board on the photo turned
 * a quarter to the left, `turned`: the lens turns with the photo, its axes swapped and
 * its middle turned, and the camera describes the turned photo, which is as tall as the
 * photo is wide. Its board's pixels then lie where the model puts them, as xTool Studio
 * makes the photo straight.
 */
export function cameraOf(
  lensFile: unknown,
  calibrationFile: unknown,
  turned = false,
): Camera | string {
  const parse = (file: unknown) => {
    if (typeof file !== "string") {
      return file;
    }
    try {
      return JSON.parse(file) as unknown;
    } catch {
      return null;
    }
  };
  const lensRaw = parse(lensFile) as Record<string, unknown> | null;
  const calibration = (parse(calibrationFile) as Record<string, unknown> | null)
    ?.once_calib as Record<string, unknown> | undefined;
  if (!lensRaw || typeof lensRaw !== "object") {
    return "the lens of the camera is no JSON object";
  }
  const names = [
    "fx",
    "fy",
    "cx",
    "cy",
    "k1",
    "k2",
    "k3",
    "k4",
    "k5",
    "k6",
    "p1",
    "p2",
  ];
  if (!names.every((name) => finite(lensRaw[name]))) {
    return `the lens of the camera lacks one of ${names.join(", ")}`;
  }
  const value = (name: string) => lensRaw[name] as number;
  const lens: Lens = {
    fx: value("fx"),
    fy: value("fy"),
    cx: value("cx"),
    cy: value("cy"),
    k: [
      value("k1"),
      value("k2"),
      value("k3"),
      value("k4"),
      value("k5"),
      value("k6"),
    ],
    p1: value("p1"),
    p2: value("p2"),
  };
  if (!calibration || typeof calibration !== "object") {
    return "the calibration of the camera has no once_calib";
  }
  const turn = numbers(calibration.camera_rvec);
  const shift = numbers(calibration.camera_tvec);
  const objects = numbers(calibration.object_points);
  const pixels = numbers(calibration.img_points);
  const sizes = [
    calibration.img_w,
    calibration.img_h,
    calibration.work_w,
    calibration.work_h,
    calibration.z,
  ];
  if (
    turn?.length !== 3 ||
    shift?.length !== 3 ||
    !objects ||
    !pixels ||
    objects.length === 0 ||
    objects.length % 3 !== 0 ||
    pixels.length !== (objects.length / 3) * 2 ||
    !sizes.every(finite) ||
    !sizes.slice(0, 4).every((size) => (size as number) > 0)
  ) {
    return "the calibration of the camera lacks its turn, its shift, its board or its sizes";
  }
  const boardZ = calibration.z as number;
  const [width, height] = [
    calibration.img_w as number,
    calibration.img_h as number,
  ];
  // Turned a quarter to the left, the photo's right edge is its top: a pixel's x
  // becomes its y counted from the bottom, and its y its x.
  const placed = {
    lens: turned
      ? {
          ...lens,
          fx: lens.fy,
          fy: lens.fx,
          cx: lens.cy,
          cy: width - 1 - lens.cx,
          p1: -lens.p2,
          p2: lens.p1,
        }
      : lens,
    rotation: rotationOf(turn),
    translation: shift as unknown as readonly [number, number, number],
  };
  // How far the board's pixels lie from where the model puts the board's points.
  const count = objects.length / 3;
  let [sumX, sumY] = [0, 0];
  for (let at = 0; at < count; at += 1) {
    const [u, v] = projected(
      placed,
      objects[at * 3] as number,
      objects[at * 3 + 1] as number,
      boardZ,
    );
    sumX += u - (pixels[at * 2] as number);
    sumY += v - (pixels[at * 2 + 1] as number);
  }
  return {
    ...placed,
    photo: turned ? { width: height, height: width } : { width, height },
    shift: [sumX / count, sumY / count],
    frame: {
      width: calibration.work_w as number,
      height: calibration.work_h as number,
    },
    boardZ,
  };
}

/**
 * The camera for photos of another size than those it was calibrated on, as the laser
 * sends a smaller photo than its calibration took: its lens and shift in their pixels.
 */
export function scaledCamera(
  camera: Camera,
  width: number,
  height: number,
): Camera {
  const [sx, sy] = [width / camera.photo.width, height / camera.photo.height];
  const { lens } = camera;
  return {
    ...camera,
    lens: {
      ...lens,
      fx: lens.fx * sx,
      cx: lens.cx * sx,
      fy: lens.fy * sy,
      cy: lens.cy * sy,
    },
    shift: [camera.shift[0] * sx, camera.shift[1] * sy],
    photo: { width, height },
  };
}

/** Where the camera is in its frame, in mm: x, y and z, which is negative above the frame. */
export function cameraCentre(camera: Camera): [number, number, number] {
  const r = camera.rotation as number[];
  const [tx, ty, tz] = camera.translation;
  return [
    -((r[0] as number) * tx + (r[3] as number) * ty + (r[6] as number) * tz),
    -((r[1] as number) * tx + (r[4] as number) * ty + (r[7] as number) * tz),
    -((r[2] as number) * tx + (r[5] as number) * ty + (r[8] as number) * tz),
  ];
}

/** How far on average the board's pixels lie from where the camera puts them, in pixels. */
export function boardError(camera: Camera, calibrationFile: unknown): number {
  const calibration = (
    (typeof calibrationFile === "string"
      ? JSON.parse(calibrationFile)
      : calibrationFile) as Record<string, Record<string, unknown>>
  ).once_calib as Record<string, unknown>;
  const objects = numbers(calibration.object_points) as number[];
  const pixels = numbers(calibration.img_points) as number[];
  const count = objects.length / 3;
  let sum = 0;
  for (let at = 0; at < count; at += 1) {
    const [u, v] = pixelOf(
      camera,
      objects[at * 3] as number,
      objects[at * 3 + 1] as number,
      camera.boardZ,
    );
    sum += Math.hypot(
      u - (pixels[at * 2] as number),
      v - (pixels[at * 2 + 1] as number),
    );
  }
  return sum / count;
}

/** Pixels in RGBA, by rows. */
export interface Rgba {
  readonly data: Uint8Array | Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/** The pixels turned a quarter counter-clockwise: the right edge becomes the top. */
export function turnedLeft(image: Rgba): Rgba {
  const { width, height, data } = image;
  const out = new Uint8ClampedArray(width * height * 4);
  // Each row of the pixels becomes a column of the turned ones, from its bottom up.
  for (let y = 0, from = 0; y < height; y += 1) {
    for (
      let to = ((width - 1) * height + y) * 4;
      to >= 0;
      to -= height * 4, from += 4
    ) {
      out[to] = data[from] as number;
      out[to + 1] = data[from + 1] as number;
      out[to + 2] = data[from + 2] as number;
      out[to + 3] = data[from + 3] as number;
    }
  }
  return { data: out, width: height, height: width };
}

/** A part of the frame to make straight: its corner and size in mm, its depth, and its pixels per mm. */
export interface View {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly z: number;
  readonly scale: number;
}

/** How many pixels of the straight photo lie between the points that the model works out. */
const STEP = 8;

/**
 * The photo made straight onto a part of the frame: each pixel sampled, between the
 * four nearest of the photo, where the model puts its middle; clear black where the
 * photo ends, which no material is. The model is worked out on a grid of every eighth pixel, between whose points
 * it bends less than a hundredth of a pixel, and drawn straight between them.
 */
export function straightened(photo: Rgba, camera: Camera, view: View): Rgba {
  const width = Math.max(1, Math.round(view.width * view.scale));
  const height = Math.max(1, Math.round(view.height * view.scale));
  const columns = Math.ceil(width / STEP) + 1;
  const rows = Math.ceil(height / STEP) + 1;
  const grid = new Float64Array(columns * rows * 2);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [u, v] = pixelOf(
        camera,
        view.left + (column * STEP + 0.5) / view.scale,
        view.top + (row * STEP + 0.5) / view.scale,
        view.z,
      );
      grid[(row * columns + column) * 2] = u;
      grid[(row * columns + column) * 2 + 1] = v;
    }
  }
  const out = new Uint8ClampedArray(width * height * 4);
  const { data } = photo;
  const [lastX, lastY] = [photo.width - 1, photo.height - 1];
  const rowBytes = photo.width * 4;
  // The point of the grid before each column, by its place among the numbers of a
  // row of the grid, and how far past it, as a part of a step: the same in every row.
  const before = new Int32Array(width);
  const parts = new Float64Array(width);
  for (let x = 0; x < width; x += 1) {
    const column = Math.floor(x / STEP);
    before[x] = column * 2;
    parts[x] = (x - column * STEP) / STEP;
  }
  for (let y = 0, to = 0; y < height; y += 1) {
    const row = Math.floor(y / STEP);
    const fy = (y - row * STEP) / STEP;
    const gridRow = row * columns * 2;
    for (let x = 0; x < width; x += 1, to += 4) {
      const fx = parts[x] as number;
      const at = gridRow + (before[x] as number);
      const below = at + columns * 2;
      // Between the four points of the grid around the pixel, as near as they are.
      const u =
        (1 - fy) *
          ((1 - fx) * (grid[at] as number) + fx * (grid[at + 2] as number)) +
        fy *
          ((1 - fx) * (grid[below] as number) +
            fx * (grid[below + 2] as number));
      const v =
        (1 - fy) *
          ((1 - fx) * (grid[at + 1] as number) +
            fx * (grid[at + 3] as number)) +
        fy *
          ((1 - fx) * (grid[below + 1] as number) +
            fx * (grid[below + 3] as number));
      // Within the photo: both from 0 to its last pixel, NaN nowhere.
      if (!(Math.min(u, v) >= 0 && Math.max(u - lastX, v - lastY) <= 0)) {
        continue;
      }
      out[to + 3] = 255;
      const u0 = Math.min(Math.floor(u), lastX - 1);
      const v0 = Math.min(Math.floor(v), lastY - 1);
      const su = u - u0;
      const sv = v - v0;
      const p00 = v0 * rowBytes + u0 * 4;
      const p10 = p00 + rowBytes;
      out[to] =
        (1 - sv) *
          ((1 - su) * (data[p00] as number) + su * (data[p00 + 4] as number)) +
        sv *
          ((1 - su) * (data[p10] as number) + su * (data[p10 + 4] as number));
      out[to + 1] =
        (1 - sv) *
          ((1 - su) * (data[p00 + 1] as number) +
            su * (data[p00 + 5] as number)) +
        sv *
          ((1 - su) * (data[p10 + 1] as number) +
            su * (data[p10 + 5] as number));
      out[to + 2] =
        (1 - sv) *
          ((1 - su) * (data[p00 + 2] as number) +
            su * (data[p00 + 6] as number)) +
        sv *
          ((1 - su) * (data[p10 + 2] as number) +
            su * (data[p10 + 6] as number));
    }
  }
  return { data: out, width, height };
}
