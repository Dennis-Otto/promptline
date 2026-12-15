/**
 * Photos that stand in for the X1's cameras and the C1's scan while the end-to-end test
 * names a file of them in PROMPTLINE_MARKS_STAND_IN, so that aligning to marks runs its
 * whole way through the window and the chat without a device: the overview photo of the
 * bed, a fine picture of the bed from which each close photo of a mark is cut, and the
 * scan of the C1's mat, each a picture as a data URL and where it lies in mm. The
 * laser and the C1 stand paired; the head asks before it "moves", and moves nothing; the
 * rest of their calls go to the real ones. No device is ever reached.
 */
import type { Point, Rgba } from "../shared/camera/lens.ts";
import type { BedPhoto } from "../shared/document/bed.ts";
import type { Capture, HeadMove, MarkShots } from "./x1/laser.ts";
import { MARK_SCALE, MARK_WINDOW, SECONDS_PER_MARK } from "./x1/laser.ts";

/** A picture of the stand-in and where it lies, in mm of the bed or the mat. */
export interface StandInPicture {
  readonly src: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The pictures of the stand-in: the overview photo, the fine picture of the close camera, the scan. */
export interface MarksStandIn {
  readonly far?: StandInPicture | undefined;
  readonly near?: StandInPicture | undefined;
  readonly scan?: StandInPicture | undefined;
}

/** The stand-in of a file's text, each picture where it has all it needs. */
export function readMarksStandIn(text: string): MarksStandIn {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const picture = (value: unknown): StandInPicture | undefined => {
    const { src, x, y, width, height } = (value ?? {}) as Record<
      string,
      unknown
    >;
    return typeof src === "string" &&
      [x, y, width, height].every((each) => typeof each === "number")
      ? {
          src,
          x: x as number,
          y: y as number,
          width: width as number,
          height: height as number,
        }
      : undefined;
  };
  return {
    far: picture(raw.far),
    near: picture(raw.near),
    scan: picture(raw.scan),
  };
}

/** The status of a device that the stand-in pairs. */
const PAIRED = {
  paired: true,
  ip: "192.0.2.31",
  serial: "STAND-IN",
  busy: false,
} as const;

/** A capture of a picture of the stand-in, as a device's photo or scan, without material found. */
function captured(
  picture: StandInPicture,
  camera: BedPhoto["camera"],
  thickness: number,
): Capture {
  return {
    photo: {
      ...picture,
      taken: new Date(0).toISOString(),
      camera,
      thickness,
    },
    zone: [],
    pieces: [],
  };
}

/**
 * The square around a point of a picture, in mm, as a close photo of it: at MARK_SCALE
 * px/mm, each pixel the picture's nearest, clear where the picture ends.
 */
export function cutOut(
  picture: Rgba,
  where: StandInPicture,
  at: Point,
): { image: Rgba; corner: Point } {
  const side = MARK_WINDOW * MARK_SCALE;
  const corner: Point = [at[0] - MARK_WINDOW / 2, at[1] - MARK_WINDOW / 2];
  const data = new Uint8ClampedArray(side * side * 4);
  const scale = picture.width / where.width;
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) {
      const x = Math.floor(
        (corner[0] + (column + 0.5) / MARK_SCALE - where.x) * scale,
      );
      const y = Math.floor(
        (corner[1] + (row + 0.5) / MARK_SCALE - where.y) * scale,
      );
      if (x >= 0 && y >= 0 && x < picture.width && y < picture.height) {
        const from = (y * picture.width + x) * 4;
        data.set(
          picture.data.subarray(from, from + 4),
          (row * side + column) * 4,
        );
      }
    }
  }
  return { image: { width: side, height: side, data }, corner };
}

/** What the stand-in reads: the file it names, if any, its text, and pictures. */
export interface StandInHost {
  named(): string | undefined;
  read(file: string): string;
  decode(src: string): Rgba | null;
}

/** The stand-in read last, by the file that named it, so that a file is read once. */
const kept = new WeakMap<
  StandInHost,
  { file: string; standIn: MarksStandIn }
>();

/** The stand-in that the host names now, else none. */
function standInOf(host: StandInHost): MarksStandIn | null {
  const file = host.named();
  if (!file) {
    return null;
  }
  const last = kept.get(host);
  if (last?.file === file) {
    return last.standIn;
  }
  const standIn = readMarksStandIn(host.read(file));
  kept.set(host, { file, standIn });
  return standIn;
}

/** An object whose calls go to its own where the stand-in has them, else to the real one's. */
function withCalls<T extends object>(
  real: T,
  own: (standIn: MarksStandIn) => Partial<Record<string, unknown>>,
  host: StandInHost,
): T {
  return new Proxy(real, {
    get(target, key) {
      const standIn = standInOf(host);
      const mine = standIn ? own(standIn)[key as string] : undefined;
      if (mine !== undefined) {
        return mine;
      }
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/**
 * The X1, standing in where the host names a file with an overview photo: paired, its
 * photo by the overview camera that photo, its close photos of the marks cut from the
 * fine picture once `ask` lets the head move.
 */
export function marksLaser<T extends object>(laser: T, host: StandInHost): T {
  return withCalls(
    laser,
    (standIn) =>
      standIn.far
        ? {
            status: () => ({ ...PAIRED, name: "xTool X1" }),
            capture: async (_camera: string, thickness: number) =>
              captured(standIn.far as StandInPicture, "far", thickness),
            captureMarks: async (
              points: readonly Point[],
              _thickness: number,
              ask: (move: HeadMove) => Promise<boolean>,
              progress: (done: number, of: number) => void = () => {},
            ): Promise<MarkShots> => {
              const stops = points.length;
              if (
                !(await ask({
                  kind: "marks",
                  stops,
                  seconds: stops * SECONDS_PER_MARK,
                }))
              ) {
                return { result: "declined" };
              }
              const near = standIn.near;
              const picture = near ? host.decode(near.src) : null;
              return {
                result: "taken",
                shots: points.map((at, done) => {
                  progress(done + 1, stops);
                  if (!(near && picture)) {
                    return null;
                  }
                  const { image, corner } = cutOut(picture, near, at);
                  return { at, image, scale: MARK_SCALE, corner };
                }),
              };
            },
          }
        : {},
    host,
  );
}

/** The C1, standing in where the host names a file with a scan: paired, its last scan that scan. */
export function marksCutter<T extends object>(cutter: T, host: StandInHost): T {
  return withCalls(
    cutter,
    (standIn) =>
      standIn.scan
        ? {
            status: () => ({ ...PAIRED, name: "xTool C1" }),
            lastScan: async () =>
              captured(standIn.scan as StandInPicture, "scan", 0),
          }
        : {},
    host,
  );
}
