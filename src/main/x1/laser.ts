/**
 * The user's X1, as Promptline uses it: found in the network or at its address,
 * paired once by its button, then asked for photos of its bed, which come back made
 * straight onto the artboard in mm, with the material on them and the zone where
 * objects belong, within the laser's reach. The fill light goes on for a photo, never
 * dimmer than it was, and back as it was; the camera measures it first, as long as
 * xTool Studio lets it, and a photo still blown to white is taken again. The overview
 * camera refuses a photo while its live video runs, which then ends. The close
 * camera's sensor lies on its side: its photo is turned a quarter, as its calibration
 * describes it, and made straight at the top of the material, which lies far below
 * the plane that it was calibrated at while the bed is down. The
 * camera's calibration comes from the laser, or else from what xTool Studio keeps of
 * it; the test cross aligns the camera with the laser. The live video of a camera runs
 * on a session of its own, and pauses while the laser works on anything else. The
 * token of the pairing is kept encrypted where the store keeps it. Jobs stay in xTool
 * Studio.
 */

import type { O1Board } from "../../shared/camera/board.ts";
import { agreeing, CROSSES, crossNear } from "../../shared/camera/cross.ts";
import { type FoundPiece, onBed } from "../../shared/camera/found.ts";
import {
  type Camera,
  cameraCentre,
  cameraOf,
  type Rgba,
  scaledCamera,
  straightened,
  turnedLeft,
} from "../../shared/camera/lens.ts";
import { brighter, exposure, tooBright } from "../../shared/camera/light.ts";
import { livePlace } from "../../shared/camera/live.ts";
import { innermostPoint, type Piece } from "../../shared/camera/material.ts";
import {
  type Area,
  emptyMosaic,
  type Frame,
  type GreyTile,
  type Laid,
  type LaidAsk,
  LIGHT_SECONDS,
  laidPhoto,
  type Mosaic,
  type MosaicPlan,
  mosaicFit,
  mosaicImage,
  mosaicPairs,
  mosaicPlan,
  refitted,
} from "../../shared/camera/mosaic.ts";
import {
  type MaterialGuess,
  pieceMaterial,
} from "../../shared/camera/recognise.ts";
import {
  type BedCamera,
  type BedOutlines,
  type BedPhoto,
  inZone,
  MAX_HEIGHTS,
  type Point,
  X1_ORIGIN,
} from "../../shared/document/bed.ts";
import { MACHINES, type Machine } from "../../shared/document/machines.ts";
import type { Material } from "../../shared/document/materials.ts";
import type { LivePlace } from "../../shared/live.ts";
import type { Work } from "../work/jobs.ts";
import {
  discover,
  type FoundLaser,
  newAddresses,
  type Udp,
  X1_CODE,
} from "./discovery.ts";
import {
  type Clock,
  FILE_TYPE,
  LaserError,
  type LaserProblem,
  type X1Link,
} from "./link.ts";
import {
  BED_SPEED,
  BED_TRAVEL,
  CALIBRATION_BLOCK,
  dotOffsetOf,
  type Force,
  forceOf,
  HEAD_SPEED,
  headFor,
  liftFor,
  MAX_THICKNESS,
  PRECISE_RANGE,
  reaches,
  thicknessOf,
} from "./measure.ts";

/** The area the CO2 laser of the X1 works in, in mm, as its profile gives it. */
export const WORK = {
  width: (MACHINES[0] as Machine).width,
  height: (MACHINES[0] as Machine).height,
} as const;
/** Where the laser's origin lies in the frame of the overview camera, until the test cross says. */
export const ALIGNMENT: Point = X1_ORIGIN;
/**
 * The depth in the overview camera's frame of the zero from which the red dot counts
 * the height of material, in mm: xTool Studio's thick_offset of the X1, which makes its
 * photo straight at this depth less the height that the dot measured.
 */
export const DOT_ZERO_Z = 34.5;
/**
 * The depth in the camera's frame of the top of the honeycomb, in mm: 56 mm above the
 * red dot's zero, where xTool Studio measured 3 mm plywood on it at 58.5 to 59.1 mm.
 */
export const BED_Z = DOT_ZERO_Z - 56;
/**
 * What Promptline assumed for every X1 before it took xTool Studio's numbers, which a
 * record keeps until the test cross measures its own: they give way to the numbers.
 * The close camera's photo began 95 mm left of and 80 mm above the laser's spot, in a
 * frame turned across the bed, which a record keeps as no measurement changes it.
 */
const GUESSED: {
  readonly alignment: Point;
  readonly bedZ: number;
  readonly near: Point;
} = {
  alignment: [67, 33],
  bedZ: -11,
  near: [-95, -80],
};
/**
 * Where the close camera's photo begins on the bed from the laser head, in mm, as
 * xTool Studio lays its close-up photos: the head stops 23 mm right of and 122 mm below
 * the corner of the photo on its canvas, which is the overview camera's frame, where
 * the laser's origin lies at X1_ORIGIN. So the spot of the laser lies 115 mm from the
 * photo's left and 135 mm from its top.
 */
export const NEAR_OFFSET: Point = [-23 - X1_ORIGIN[0], -122 - X1_ORIGIN[1]];
/** The pixels per mm of the straight photos of the cameras. */
export const SCALES: Record<BedCamera, number> = { far: 4, near: 8 };
/**
 * The frame of the close camera on the bed, in mm, as its calibration's: 130 mm across
 * and 150 mm down, as xTool Studio lays its photo. Its sensor lies on its side, so the
 * frame runs along the photo turned a quarter (cameraOf, turned).
 */
export const NEAR_FRAME = { width: 130, height: 150 } as const;
/**
 * The depth in the close camera's frame of the red dot's zero with the bed down, in
 * mm. The close camera was calibrated at the laser's working plane, where xTool Studio
 * raises the material for its close-up photos, and a surface lies as deep in its frame
 * as the red dot measures it far, less its calibration distance: for the same point,
 * that and the height that xTool Studio shows came to 153.1 mm on an X1, in four
 * measurements. With the bed down, the top of 3 mm plywood lies some 94 mm below the
 * calibration board, and the close camera sees the bed at little more than half the
 * size that it sees at the working plane. The bed raised by some mm brings it as much
 * nearer.
 */
export const NEAR_DOT_ZERO_Z = 153.1;
/** How long the camera rests after its live video ends, in ms. */
export const LIGHT_WAIT = 800;
/**
 * How long the camera measures the light once the fill light changes, in ms, as xTool
 * Studio waits: longer when the light goes on in the dark, and not at all when it
 * stays as it was.
 */
export const EXPOSURE_WAIT = { dark: 3000, changed: 2000 } as const;
/** How often a photo too bright is taken again, a second apart, as the camera measures. */
export const RETAKES = 3;
/** How long the camera measures before a photo is taken again, in ms. */
export const RETAKE_WAIT = 1000;
/**
 * The requests of a measurement by the red dot, as xTool Studio sends them; not yet
 * checked on an X1 (0231). Its result comes as an event of the laser.
 */
export const MEASURE_MODE = "/v1/project/control/request-measure";
export const MEASURE = "/v1/project/control/laserdot-measure";
export const MEASURE_EVENT = "/v1/project/device/measure";
/** How long a measurement may take, in ms. */
export const MEASURE_TIMEOUT = 60_000;

/** The file in which the X1 keeps the constants of its measurement. */
export const FORCE_FILE = "laser_force_measure.json";
/** The requests and events that move the X1 for a measurement, as xTool Studio's. */
export const MOVE = "/v1/project/control/absolute-move";
export const MOVE_EVENT = "/v1/project/device/move/finish";
export const COORDINATE = "/v1/project/device/coordinate";
export const CONFIG = "/v1/platform/device/config";
export const STATE_EVENT = "/v1/platform/device/state";
export const LID = "/v1/project/peripheral/lid-status";
/** How long a move or a change of mode may take, in ms. */
export const MOVE_TIMEOUT = 30_000;
/**
 * How long the close camera measures its fill light before the first photo of a detail
 * photo, in ms, as xTool Studio waits when the light goes on in the dark; the light
 * stays on for all of its photos.
 */
export const MOSAIC_LIGHT_WAIT = LIGHT_SECONDS * 1000;
/**
 * How long the head comes to rest at each stop of a detail photo before its photo, in
 * ms, as xTool Studio waits after each move of its close-up photos: a photo at once
 * shows the head still swinging.
 */
export const MOSAIC_SETTLE = 1500;

/**
 * Moves the head or the bed, as xTool Studio does, and waits until the X1 says that it
 * arrived: the bed slowly, the head fast, never below zero.
 */
async function move(
  link: X1Link,
  to: { readonly x?: number; readonly y?: number; readonly v?: number },
): Promise<void> {
  const coor = Object.fromEntries(
    Object.entries(to).map(([axis, value]) => [
      axis,
      Math.max(0, Math.round(value * 100) / 100),
    ]),
  );
  const arrived = link.nextEvent(MOVE_EVENT, MOVE_TIMEOUT);
  arrived.catch(() => {});
  await link.request("POST", MOVE, {
    data: { coor, speed: "v" in coor ? BED_SPEED : HEAD_SPEED },
    timeout: MOVE_TIMEOUT,
  });
  await arrived;
}

/** Runs a step of tidying up, whose failure changes nothing of what came before. */
async function quietly(step: () => Promise<void>): Promise<void> {
  await step().catch(() => {});
}

/** How high the bed of the X1 stands, in mm. */
async function bedHeight(link: X1Link): Promise<number> {
  const place = await link.request("GET", COORDINATE);
  const v = place.v;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new LaserError("transfer", "The laser doesn't say where its bed is.");
  }
  return v;
}

/**
 * How high the bed stands for a photo, in mm, as far as the X1 says; else down, as it
 * stands but while something raised it. A photo must not fail for it.
 */
async function raisedBy(link: X1Link): Promise<number> {
  return bedHeight(link).catch(() => 0);
}

/** Where the red dot lies from the laser's spot, as the X1 keeps it. */
async function dotOffset(link: X1Link): Promise<Point> {
  const config = await link
    .request("GET", CONFIG, {
      data: { kv: "laserDotCo2OffsetX.laserDotCo2OffsetY" },
    })
    .catch(() => ({}));
  return dotOffsetOf(config);
}

/** Refuses to go on while the lid of the X1 is open, as far as it says. */
async function lidClosed(link: X1Link): Promise<void> {
  const lid: Record<string, unknown> = await link
    .request("GET", LID)
    .catch(() => ({}));
  if (lid.lidStatus) {
    throw new LaserError("lid-open", "The lid of the laser is open.");
  }
}

/**
 * Moves the head or the bed as `move` does, but nothing under an open lid: the user may
 * open it in the middle of a detail photo or a measurement and reach in. The head then
 * stays where it is, rather than go home under a hand.
 */
async function moveClosed(
  link: X1Link,
  to: Parameters<typeof move>[1],
): Promise<void> {
  await lidClosed(link);
  await move(link, to);
}

/** Measure mode on or off, once the X1 says that its mode changed. */
async function measureMode(link: X1Link, action: "on" | "off"): Promise<void> {
  const mode = action === "on" ? "Measure" : "Idle";
  const changed = link.nextEvent(
    STATE_EVENT,
    MOVE_TIMEOUT,
    (data) => data.mode === mode,
  );
  changed.catch(() => {});
  await link.request("POST", MEASURE_MODE, { data: { action } });
  await changed;
}

/** The distance from the red dot to what lies under it, in mm, as its event says. */
async function dotDistance(
  link: X1Link,
  precision: "rough" | "precise",
): Promise<number> {
  const result = link.nextEvent(MEASURE_EVENT, MEASURE_TIMEOUT);
  // Where the request fails first, its error counts, and the wait's goes quiet.
  result.catch(() => {});
  await link.request("POST", MEASURE, {
    data: {
      measurement: { axis: "X", retPos: 0, retSpeed: 0 },
      finish: { action: "NONE" },
      // As xTool Studio: the reference and the last measurement precisely, to some
      // 0.4 mm; the first look at the point roughly, to see whether the bed must rise.
      ...(precision === "precise" ? { type: "high_precision" } : {}),
    },
    timeout: MEASURE_TIMEOUT,
  });
  const data = await result;
  if (Number(data.code ?? 0) !== 0) {
    throw new LaserError(
      "refused",
      `The laser couldn't measure: ${String(data.message ?? data.code)}.`,
    );
  }
  const distance = Number(data.distance);
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new LaserError("transfer", "The laser sent no distance.");
  }
  return distance;
}

/** The fill lights of each camera, and how bright they shine for a photo at least. */
const LIGHTS: Record<BedCamera, { names: readonly string[]; level: number }> = {
  far: { names: ["left", "right"], level: 100 },
  near: { names: ["near"], level: 200 },
};
/** The files of each camera's calibration: its lens, and where it looks from. */
const CALIBRATION: Record<BedCamera, readonly [string, string]> = {
  far: ["global_cam.json", "global_calib.json"],
  near: ["local_cam.json", "local_calib.json"],
};

/** What the app keeps of the paired laser. */
export interface LaserRecord {
  readonly ip: string;
  readonly name: string;
  readonly serial: string;
  /** The token of the pairing, which the laser asks for again. */
  readonly token: string;
  /** The fingerprint of its certificate, which it keeps from then on. */
  readonly fingerprint: string | null;
  /** Where the laser's origin lies in the overview camera's frame, in mm. */
  readonly alignment: Point;
  /** The depth of the honeycomb's top in the overview camera's frame, in mm. */
  readonly bedZ: number;
  /** Where the close camera's photo begins beside the laser head, in mm. */
  readonly near: Point;
}

/** Where the record lives, the token encrypted. */
export interface LaserStore {
  read(): LaserRecord | null;
  write(record: LaserRecord | null): void;
}

/** Pictures in and out: a JPEG or PNG to pixels, and pixels to a JPEG. */
export interface Codec {
  decode(bytes: Uint8Array): Rgba | null;
  jpeg(image: Rgba): Uint8Array;
  /** A PNG, which keeps where a picture is clear. */
  png(image: Rgba): Uint8Array;
}

/**
 * How the laser sees a photo: the material on a straight photo of the bed, a photo
 * made straight, and the photos of the close camera laid, matched and joined into a
 * detail photo, as the camera's modules make them.
 */
export interface Vision {
  readonly onBed: (
    ...args: Parameters<typeof onBed>
  ) => ReturnType<typeof onBed> | Promise<ReturnType<typeof onBed>>;
  readonly straightened: (
    ...args: Parameters<typeof straightened>
  ) => Rgba | Promise<Rgba>;
  /** A photo laid onto a detail photo, which comes back with it: use the one given back. */
  readonly laid: (ask: LaidAsk) => Laid | Promise<Laid>;
  /** How the photos of a detail photo lie against each other, by their greys. */
  readonly fit: (
    corners: readonly Point[],
    greys: readonly GreyTile[],
    scale: number,
  ) => ReturnType<typeof mosaicFit> | Promise<ReturnType<typeof mosaicFit>>;
  /** The detail photo as a picture. */
  readonly image: (mosaic: Mosaic) => Rgba | Promise<Rgba>;
}

/** How the laser sees its photos here, as the camera's modules do. */
export const VISION: Vision = {
  onBed,
  straightened,
  laid: (ask) => laidPhoto(ask),
  fit: (corners, greys, scale) => mosaicFit(corners, mosaicPairs(greys, scale)),
  image: mosaicImage,
};

/**
 * How the laser sees its photos in the thread of the work: the camera's own functions,
 * run there, so that the window keeps answering while a photo of the whole bed is made
 * straight and the material on it found, seconds each, and while each photo of a
 * detail photo is laid.
 */
export function workVision(work: Work): Vision {
  return {
    straightened: (photo, camera, view) =>
      work.run("straightened", { photo, camera, view }),
    onBed: (photo, scale, corner, inside, options) =>
      work.run("onBed", { photo, scale, corner, inside, options }),
    laid: (ask) => work.run("laid", ask),
    fit: (corners, greys, scale) =>
      work.run("mosaicFit", { corners, greys, scale }),
    image: (mosaic) => work.run("mosaicImage", mosaic),
  };
}

/** What the service takes from the system, so that the tests give fakes. */
export interface LaserDeps {
  /**
   * The user's library of materials, whose example photos and presets the recognition
   * of a photo suggests; Promptline's without it.
   */
  readonly materials?: () => readonly Material[];
  /** A link to the laser at an address, which refuses a certificate other than one pinned. */
  link(
    ip: string,
    pinned: string | null,
  ): { link: X1Link; fingerprint(): string | null };
  udp(): Udp;
  readonly clock: Clock;
  readonly store: LaserStore;
  readonly codec: Codec;
  /** A file of the camera that xTool Studio keeps for the laser of a serial number, or null. */
  studioFile(serial: string, name: string): string | null;
  now(): Date;
  /**
   * How the laser sees its photos, the camera's own way unless given: the tests give the
   * same functions, which keep what they made for a photo that they saw before.
   */
  readonly vision?: Vision;
}

/** How the laser stands: paired with which, and whether it works on something. */
export interface LaserStatus {
  readonly paired: boolean;
  readonly ip: string | null;
  readonly name: string | null;
  readonly serial: string | null;
  readonly busy: boolean;
}

export type { FoundPiece } from "../../shared/camera/found.ts";
export { summary } from "../../shared/camera/found.ts";

/**
 * A photo of the bed, straight, with the material found on it, the zone where objects
 * belong, and what the largest piece looks like it is made of, as a suggestion: null
 * where it looks like nothing known, none from a scanner, whose light is another. The
 * pieces, and the holders that hold them down, in the order that a reader goes, with
 * their outlines; a scan finds no holders.
 */
export interface Capture {
  readonly photo: BedPhoto;
  readonly zone: Point[][];
  readonly pieces: readonly FoundPiece[];
  readonly holders?: readonly FoundPiece[] | undefined;
  readonly outlines?: BedOutlines | undefined;
  readonly material?: MaterialGuess | null;
}

/**
 * What became of the measurement of a photo with its height, and where the dot was to
 * measure: the height of the material's top in mm as xTool Studio shows it, counted
 * from the red dot's zero, which the photo is made straight at.
 */
export type Measured =
  | {
      readonly result: "measured";
      readonly at: Point;
      readonly height: number;
    }
  /** No piece of material was found that the red dot reaches. */
  | { readonly result: "no-piece" }
  /** The head didn't move: the user didn't let it, or the height given still holds. */
  | { readonly result: "declined"; readonly at: Point }
  | {
      readonly result: "failed";
      readonly at: Point;
      readonly problem: LaserProblem;
      readonly message: string;
    };

/** A photo with the height of its material, measured or not, and what became of that. */
export interface MeasuredCapture extends Capture {
  readonly measured: Measured;
}

/** What the X1 would move its head for, which the user is asked about first (0231, 0253). */
export type HeadMove =
  | { readonly kind: "measure" }
  /** A detail photo: at how many places the head stops, and about how long it takes in s. */
  | {
      readonly kind: "mosaic";
      readonly stops: number;
      readonly seconds: number;
    }
  /** A scan of the board that lies in the O1, which its head runs over. */
  | { readonly kind: "o1-scan"; readonly board: O1Board }
  /** A scan of the mat loaded in the C1, which it pulls through its scanner. */
  | { readonly kind: "c1-scan" }
  /**
   * Close photos of the alignment marks of a print: at how many places the head stops,
   * and about how long it takes in s.
   */
  | {
      readonly kind: "marks";
      readonly stops: number;
      readonly seconds: number;
    };

/**
 * What became of a detail photo: taken, from how many photos; not, where the user
 * didn't let the head move; or cancelled after some of its photos.
 */
export type MosaicResult =
  | {
      readonly result: "taken";
      readonly capture: Capture;
      readonly stops: number;
    }
  | { readonly result: "declined" }
  | {
      readonly result: "cancelled";
      readonly done: number;
      readonly of: number;
    };

/** A close photo of an alignment mark: straight around where it should lie, in mm on the bed. */
export interface MarkShot {
  /** Where the mark was looked for, in mm on the bed. */
  readonly at: Point;
  /** The photo made straight around it, at MARK_SCALE px/mm, its corner at a point of the bed. */
  readonly image: Rgba;
  readonly scale: number;
  readonly corner: Point;
}

/**
 * What became of the close photos of the marks: taken, each where the close camera
 * reached it, null where it reached none; or not, where the user didn't let the head
 * move.
 */
export type MarkShots =
  | {
      readonly result: "taken";
      readonly shots: readonly (MarkShot | null)[];
    }
  | { readonly result: "declined" };

/** The side in mm of the square around a mark that its close photo is made straight on. */
export const MARK_WINDOW = 24;
/** The pixels per mm of the close photos of the marks, about as fine as the close camera sees with the bed down. */
export const MARK_SCALE = 16;
/** About how long the head takes to a mark and its photo, in s. */
export const SECONDS_PER_MARK = 5;

/**
 * A raw photo of a camera, the close camera's turned as its calibration describes it,
 * its calibration scaled to it, where its frame lies on the bed, and how high the bed
 * stood, in mm, which brings the material nearer the close camera.
 */
interface Shot {
  readonly camera: BedCamera;
  readonly photo: Rgba;
  /** The photo as the laser sent it, a JPEG, which keeps it far smaller than its pixels. */
  readonly bytes: Uint8Array;
  readonly model: Camera;
  readonly corner: Point;
  readonly bed: number;
}

/** A photo of a camera, its pixels and the file that the laser sent. */
interface Picture {
  readonly photo: Rgba;
  readonly bytes: Uint8Array;
}

/** Where a camera's frame begins on the bed, and how high the bed stands, in mm. */
interface Place {
  readonly corner: Point;
  readonly bed: number;
}

/**
 * The point of a piece, in mm from the corner of its photo, that lies deepest inside it
 * where the red dot reaches, in mm from the laser's origin; null where it reaches none.
 */
function deepestPoint(piece: Piece, corner: Point): Point | null {
  const point = innermostPoint(piece, ([x, y]) =>
    reaches([x + corner[0], y + corner[1]]),
  );
  return point && [round(point[0] + corner[0]), round(point[1] + corner[1])];
}

/** How far inside the edges, holes and burns of its piece a point that the red dot measures lies at least, in mm. */
export const MEASURE_CLEAR = 5;

/** The distance of a point from a segment, in mm. */
function segmentDistance([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const along =
    length === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length));
  return Math.hypot(x - ax - along * dx, y - ay - along * dy);
}

/** Whether a point, in mm from the corner of the photo, lies on a piece at least MEASURE_CLEAR from its edges. */
function wellInside(piece: Piece, point: Point): boolean {
  return (
    inZone(piece.loops, point) &&
    piece.loops.every((loop) =>
      loop.every(
        (from, at) =>
          segmentDistance(point, from, loop[(at + 1) % loop.length] as Point) >=
          MEASURE_CLEAR,
      ),
    )
  );
}

/**
 * Where the red dot measures the material of a photo, in mm from the laser's origin:
 * at the point aimed at, the middle of the design, where it lies well inside a piece;
 * else at the middle of the largest piece, where that lies well inside it, as the
 * middle of a board or of a coaster does; else at the point deepest inside the
 * largest piece; each only where the dot reaches it. Null without a piece, or where
 * the dot reaches none of it. The pieces lie in mm from the corner of the photo.
 */
export function measurePoint(
  pieces: readonly Piece[],
  corner: Point,
  aim: Point | null = null,
): Point | null {
  const largest = pieces[0];
  if (!largest) {
    return null;
  }
  const onPhoto = ([x, y]: Point): Point => [x - corner[0], y - corner[1]];
  const fits = (point: Point, on: readonly Piece[]) =>
    reaches(point) && on.some((piece) => wellInside(piece, onPhoto(point)));
  if (aim && fits(aim, pieces)) {
    return [round(aim[0]), round(aim[1])];
  }
  const { box } = largest;
  const middle: Point = [
    box.x + box.width / 2 + corner[0],
    box.y + box.height / 2 + corner[1],
  ];
  if (fits(middle, [largest])) {
    return [round(middle[0]), round(middle[1])];
  }
  return deepestPoint(largest, corner);
}

/** What the test cross found: how many crosses that agree, and the alignment it changed to. */
export interface Alignment {
  readonly found: number;
  readonly of: number;
  /**
   * How far the crosses lie from where they belong at most, in mm, now that the camera is
   * aligned by them; 0 for one cross, which nothing else checks.
   */
  readonly off: number;
  readonly alignment: Point;
  readonly bedZ: number;
}

const round = (value: number, places = 2) =>
  Math.round(value * 10 ** places) / 10 ** places;

/**
 * The live video, as the laser sees it: it pauses while the laser works on anything
 * else, as a camera takes no photo while its video runs, and goes on afterwards; it
 * ends where the laser is unpaired.
 */
export interface LivePause {
  /** Stops the video for some work of the laser; whether one ran. */
  pause(): Promise<boolean>;
  /** The work is done: the video goes on, where it is still wanted. */
  resume(): void;
  /** Ends the video for good, as nobody may watch it any more. */
  end(): void;
}

/** A session with the laser for the live video of a camera, and where its picture lies on the bed. */
export interface LiveSession {
  readonly link: X1Link;
  readonly place: LivePlace;
}

/** A record with xTool Studio's numbers where it keeps those that Promptline guessed. */
function measured(record: LaserRecord | null): LaserRecord | null {
  if (!record) {
    return null;
  }
  const same = ([x, y]: Point, [gx, gy]: Point) => x === gx && y === gy;
  return {
    ...record,
    alignment: same(record.alignment, GUESSED.alignment)
      ? ALIGNMENT
      : record.alignment,
    bedZ: record.bedZ === GUESSED.bedZ ? BED_Z : record.bedZ,
    near: same(record.near, GUESSED.near) ? NEAR_OFFSET : record.near,
  };
}

/**
 * Whether two lasers are one: by their serial numbers where both say one, else by
 * their address, as one paired by its address alone has no serial number.
 */
function sameLaser(
  one: Pick<LaserRecord, "ip" | "serial">,
  two: Pick<LaserRecord, "ip" | "serial">,
): boolean {
  return one.serial && two.serial
    ? one.serial === two.serial
    : one.ip === two.ip;
}

/** A photo of a detail photo as laid, kept to match it with its neighbours and lay it again. */
interface MosaicTile {
  /** Its file, as the laser sent it. */
  readonly bytes: Uint8Array;
  readonly model: Camera;
  /** Where its frame's corner lies on the bed, by the head's place, in mm. */
  readonly corner: Point;
  /** The depth in the camera's frame that it was made straight at. */
  readonly z: number;
  readonly grey: GreyTile;
}

/** The frame of the close camera on the bed, its corner at a point of the bed. */
function nearFrame([x, y]: Point): Frame {
  return { x, y, width: NEAR_FRAME.width, height: NEAR_FRAME.height };
}

export class Laser {
  #busy = false;
  /** The live video, which pauses for the work of the laser. */
  #live: LivePause | null = null;
  /** Whether a live video just ended for the work that runs, which darkens the next photo. */
  #afterVideo = false;
  #cameras = new Map<string, Camera>();
  /** Whether the detail photo that runs is to end after its photo of the moment. */
  #cancelled = false;
  /** The overview camera's last photo, raw, and what it was made straight for. */
  #lastShot: {
    readonly shot: Shot;
    readonly record: LaserRecord;
    readonly thickness: number;
    readonly taken: string;
  } | null = null;

  private readonly deps: LaserDeps;
  readonly #vision: Vision;
  readonly #newAddress: ReturnType<typeof newAddresses>;

  constructor(deps: LaserDeps) {
    this.deps = deps;
    this.#newAddress = newAddresses(deps.udp, deps.clock);
    this.#vision = deps.vision ?? VISION;
  }

  status(): LaserStatus {
    const record = this.deps.store.read();
    return {
      paired: record !== null,
      ip: record?.ip ?? null,
      name: record?.name ?? null,
      serial: record?.serial ?? null,
      busy: this.#busy,
    };
  }

  /** The X1s in the network, and at the addresses named. */
  async discover(addresses: readonly string[] = []): Promise<FoundLaser[]> {
    const found = await discover(this.deps.udp(), this.deps.clock, addresses);
    return found.filter((laser) => laser.code === X1_CODE || laser.code === "");
  }

  /** The live video, which pauses while the laser works on anything else. */
  setLive(live: LivePause | null): void {
    this.#live = live;
  }

  /**
   * One thing at a time: the laser answers one client's photo before the next. The live
   * video pauses meanwhile, as the camera takes no photo while it runs, and goes on
   * afterwards.
   */
  async #alone<T>(work: () => Promise<T>): Promise<T> {
    if (this.#busy) {
      throw new LaserError(
        "refused",
        "The laser is still busy with the last request.",
      );
    }
    this.#busy = true;
    const live = this.#live;
    try {
      this.#afterVideo = (await live?.pause()) ?? false;
      return await work();
    } finally {
      this.#afterVideo = false;
      live?.resume();
      this.#busy = false;
    }
  }

  /**
   * Pairs with the laser at an address, which asks for its button: `button` says so to
   * the user, then the pairing waits for the press; the record is kept. The same laser
   * paired again keeps what the test cross found; another one starts anew, as each
   * camera lies a little elsewhere.
   */
  async pair(
    laser: Pick<FoundLaser, "ip" | "name" | "serial">,
    button: () => void,
  ): Promise<LaserStatus> {
    await this.#alone(async () => {
      const { link, fingerprint } = this.deps.link(laser.ip, null);
      const token = await link.connect("", button);
      link.close();
      const kept = measured(this.deps.store.read());
      const before = kept && sameLaser(kept, laser) ? kept : null;
      this.deps.store.write({
        ip: laser.ip,
        name: laser.name,
        serial: laser.serial,
        token,
        fingerprint: fingerprint(),
        alignment: before?.alignment ?? ALIGNMENT,
        bedZ: before?.bedZ ?? BED_Z,
        near: before?.near ?? NEAR_OFFSET,
      });
      this.#cameras.clear();
    });
    return this.status();
  }

  /** Forgets the paired laser; its live video ends. */
  forget(): void {
    this.#live?.end();
    this.deps.store.write(null);
    this.#cameras.clear();
  }

  /** The paired laser's record, or a LaserError that asks to pair. */
  #record(): LaserRecord {
    const record = measured(this.deps.store.read());
    if (!record) {
      throw new LaserError("pairing", "No X1 is paired with Promptline yet.");
    }
    return record;
  }

  /**
   * Keeps changes of the paired laser's record as it is by now, so that a token renewed
   * meanwhile stays; nothing where the user forgot the laser meanwhile.
   */
  #keep(changes: Partial<LaserRecord>): void {
    const record = measured(this.deps.store.read());
    if (record) {
      this.deps.store.write({ ...record, ...changes });
    }
  }

  /**
   * A link with the paired laser, its session open, the token it issued kept. Where the
   * laser itself doesn't answer at its address, it is looked for in the network, as the
   * router may have given it another, which is kept once the laser answered there.
   */
  async #connected(): Promise<{ link: X1Link; record: LaserRecord }> {
    const record = this.#record();
    const { link, fingerprint } = this.deps.link(record.ip, record.fingerprint);
    try {
      return await this.#open(link, record);
    } catch (error) {
      const ip = fingerprint() === null ? await this.#newAddress(record) : null;
      if (!ip || !this.deps.store.read()) {
        throw error;
      }
      const moved = { ...record, ip };
      const made = await this.#open(
        this.deps.link(ip, record.fingerprint).link,
        moved,
      );
      this.#keep({ ip });
      return made;
    }
  }

  /** Opens the session of a link by the token of a record. */
  async #open(
    link: X1Link,
    record: LaserRecord,
  ): Promise<{ link: X1Link; record: LaserRecord }> {
    const token = await link.connect(record.token);
    if (token !== record.token) {
      this.#keep({ token });
    }
    return { link, record };
  }

  /** A session with the paired laser for some work, closed afterwards. */
  async #session<T>(
    work: (link: X1Link, record: LaserRecord) => Promise<T>,
  ): Promise<T> {
    const { link, record } = await this.#connected();
    try {
      return await work(link, record);
    } finally {
      link.close();
    }
  }

  /**
   * A session with the paired laser for the live video of a camera, which stays open
   * until the caller closes it, and where the camera's picture lies on the bed, as its
   * photo would lie: straight for material of a thickness in mm, or at a height that
   * the red dot measured; the close camera's beside the laser head where it is now. Not
   * one thing at a time with the photos, as the video pauses for them.
   */
  async openLive(
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<LiveSession> {
    const { link } = await this.#connected();
    try {
      return {
        link,
        place: await this.livePlace(link, camera, thickness, height),
      };
    } catch (error) {
      link.close();
      throw error;
    }
  }

  /**
   * Where a camera's live picture lies on the bed, from the session of its video: again
   * where the thickness or the height changes while it runs.
   */
  async livePlace(
    link: X1Link,
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<LivePlace> {
    const record = this.#record();
    const calibrated = await this.#camera(link, record, camera);
    const { corner, bed } = await this.#place(link, record, camera);
    return camera === "far"
      ? livePlace(
          calibrated,
          camera,
          corner,
          calibrated.frame,
          this.#depth(record, thickness, height, bed),
        )
      : livePlace(
          calibrated,
          camera,
          corner,
          NEAR_FRAME,
          this.#nearDepth(record, thickness, height, bed),
        );
  }

  /** The calibration of a camera: from the laser, else as xTool Studio keeps it. */
  async #camera(
    link: X1Link,
    record: LaserRecord,
    camera: BedCamera,
  ): Promise<Camera> {
    const key = `${record.serial}/${camera}`;
    const known = this.#cameras.get(key);
    if (known) {
      return known;
    }
    const decoder = new TextDecoder();
    const files: string[] = [];
    for (const name of CALIBRATION[camera]) {
      const file = await link
        .download(FILE_TYPE.config, name)
        .then((bytes) => decoder.decode(bytes))
        .catch(() => this.deps.studioFile(record.serial, name));
      if (file === null) {
        throw new LaserError(
          "calibration",
          `Neither the laser nor xTool Studio has the calibration ${name} of the camera.`,
        );
      }
      files.push(file);
    }
    // The close camera's sensor lies on its side: its calibration measured its photo
    // turned a quarter to the left.
    const made = cameraOf(files[0], files[1], camera === "near");
    if (typeof made === "string") {
      throw new LaserError(
        "calibration",
        `The calibration of the camera is wrong: ${made}.`,
      );
    }
    this.#cameras.set(key, made);
    return made;
  }

  /** The brightness of the fill lights, or null where the laser doesn't say. */
  async #lights(
    link: X1Link,
    names: readonly string[],
  ): Promise<number[] | null> {
    try {
      const levels: number[] = [];
      for (const name of names) {
        const answer = await link.request(
          "GET",
          "/v1/project/peripheral/fill-light",
          { params: { name } },
        );
        // One light, or all of them in a list.
        const listed = Array.isArray(answer.fillLights)
          ? (answer.fillLights as { name?: unknown; brightness?: unknown }[])
              .filter((light) => light?.name === name)
              .at(0)
          : answer;
        const level = Number(listed?.brightness);
        if (!Number.isFinite(level)) {
          return null;
        }
        levels.push(level);
      }
      return levels;
    } catch {
      return null;
    }
  }

  async #light(
    link: X1Link,
    names: readonly string[],
    levels: readonly number[],
  ): Promise<void> {
    for (const [at, name] of names.entries()) {
      await link.request("PUT", "/v1/project/peripheral/fill-light", {
        params: { name },
        data: { brightness: levels[at] },
      });
    }
  }

  /**
   * Asks a camera for a photo. A camera refuses while its live video runs, as the X1
   * keeps the overview camera's: the video ends, and it asks again. The first photo
   * after the video is too dark, before the camera has measured its light: it asks
   * once more and keeps that one.
   */
  async #snap(
    link: X1Link,
    camera: BedCamera,
  ): Promise<Record<string, unknown>> {
    const ask = () =>
      link.request("POST", "/v1/platform/camera/snap", {
        params: { name: camera },
        timeout: 15_000,
      });
    // Promptline's own live video paused for this photo: the first photo after it is
    // too dark, as below, without a stop of its own.
    if (this.#afterVideo) {
      this.#afterVideo = false;
      await this.deps.clock.wait(LIGHT_WAIT);
      await ask();
    }
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof LaserError && error.code === -1)) {
        throw error;
      }
      await link.request("POST", "/v1/platform/camera/live", {
        params: { name: camera, action: "stop" },
      });
      await this.deps.clock.wait(LIGHT_WAIT);
      await ask();
      return await ask();
    }
  }

  /**
   * A photo of a camera, in the light that it wants and with the light put back. The
   * camera first measures the light that went on; a photo still too bright is taken
   * again, a second later, a few times, and the least bright of them kept.
   */
  async #photo(link: X1Link, camera: BedCamera): Promise<Picture> {
    const { names, level } = LIGHTS[camera];
    const before = await this.#lights(link, names);
    try {
      if (before) {
        const wanted = before.map((was) => Math.max(was, level));
        await this.#light(link, names, wanted);
        const changed = wanted.some(
          (brightness, at) => brightness !== before[at],
        );
        if (changed) {
          await this.deps.clock.wait(
            before.every((was) => was === 0)
              ? EXPOSURE_WAIT.dark
              : EXPOSURE_WAIT.changed,
          );
        }
      }
      let photo = await this.#picture(link, await this.#snap(link, camera));
      let light = exposure(photo.photo);
      for (let again = 0; again < RETAKES && tooBright(light); again += 1) {
        await this.deps.clock.wait(RETAKE_WAIT);
        const next = await this.#picture(link, await this.#snap(link, camera));
        const nextLight = exposure(next.photo);
        if (brighter(light, nextLight)) {
          [photo, light] = [next, nextLight];
        }
      }
      return photo;
    } finally {
      if (before) {
        await this.#light(link, names, before).catch(() => undefined);
      }
    }
  }

  /** The picture of a photo that the camera took, downloaded from the laser, and its file. */
  async #picture(
    link: X1Link,
    snap: Record<string, unknown>,
  ): Promise<Picture> {
    if (typeof snap.filename !== "string" || !snap.filename) {
      throw new LaserError("transfer", "The laser took no photo.");
    }
    const bytes = await link.download(FILE_TYPE.photo, snap.filename);
    return { photo: this.#decoded(bytes), bytes };
  }

  /** The pixels of a photo of the laser, or why there are none. */
  #decoded(bytes: Uint8Array): Rgba {
    const photo = this.deps.codec.decode(bytes);
    if (!photo) {
      throw new LaserError(
        "transfer",
        "The photo of the laser is no picture that Promptline reads.",
      );
    }
    return photo;
  }

  /**
   * Where the close camera's photo begins on the bed, the laser head's place and the
   * offset, and how high the bed stands, as the laser says; at 0 where it doesn't.
   */
  async #nearPlace(link: X1Link, record: LaserRecord): Promise<Place> {
    const place = await link.request("GET", "/v1/project/device/coordinate");
    const [x, y, v] = [Number(place.x), Number(place.y), Number(place.v)];
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      throw new LaserError(
        "transfer",
        "The laser doesn't say where its head is.",
      );
    }
    return {
      corner: [x + record.near[0], y + record.near[1]],
      bed: Number.isFinite(v) ? v : 0,
    };
  }

  /**
   * Where a camera's frame begins on the bed. The overview camera's whole frame, as
   * xTool Studio shows it, the bed beyond the laser's reach too: its corner lies before
   * the laser's origin by the alignment. The close camera's beside the laser head. Both
   * see the material nearer where the bed stands raised, as one that a measurement
   * raised stays where the link to the X1 dropped before it went down again.
   */
  async #place(
    link: X1Link,
    record: LaserRecord,
    camera: BedCamera,
  ): Promise<Place> {
    return camera === "near"
      ? this.#nearPlace(link, record)
      : {
          corner: [-record.alignment[0], -record.alignment[1]],
          bed: await raisedBy(link),
        };
  }

  /**
   * The depth in the overview camera's frame that its photo is made straight at: at the
   * height that the red dot measured, as xTool Studio makes it, else for material of a
   * thickness on the honeycomb; nearer by as much as the bed stands raised.
   */
  #depth(
    record: LaserRecord,
    thickness: number,
    height: number | undefined,
    bed: number,
  ): number {
    const top =
      height === undefined ? record.bedZ - thickness : DOT_ZERO_Z - height;
    return top - bed;
  }

  /**
   * The depth in the close camera's frame of the material's top, which its photo is made
   * straight at: the height that the red dot measured, else that of material of a
   * thickness on the honeycomb, which lies as high above the dot's zero as the overview
   * camera sees it; nearer by as much as the bed stands raised.
   */
  #nearDepth(
    record: LaserRecord,
    thickness: number,
    height: number | undefined,
    bed: number,
  ): number {
    const top = height ?? DOT_ZERO_Z - record.bedZ + thickness;
    return NEAR_DOT_ZERO_Z - top - bed;
  }

  /**
   * A raw photo of a camera, its calibration scaled to it, and where it lies, from a
   * session. The close camera's photo is turned a quarter to the left first, as its
   * calibration describes it.
   */
  async #shoot(
    link: X1Link,
    record: LaserRecord,
    camera: BedCamera,
  ): Promise<Shot> {
    const calibrated = await this.#camera(link, record, camera);
    const { corner, bed } = await this.#place(link, record, camera);
    const taken = await this.#photo(link, camera);
    const photo = camera === "near" ? turnedLeft(taken.photo) : taken.photo;
    const model = scaledCamera(calibrated, photo.width, photo.height);
    return { camera, photo, bytes: taken.bytes, model, corner, bed };
  }

  /**
   * The straight photo of a raw one, and its size in mm: at the height that the red dot
   * measured, as xTool Studio makes it, else for material of a thickness on the bed.
   */
  async #straightened(
    shot: Shot,
    record: LaserRecord,
    thickness: number,
    height?: number,
  ): Promise<{ image: Rgba; size: { width: number; height: number } }> {
    const { photo, model } = shot;
    const far = shot.camera === "far";
    const size = far ? model.frame : NEAR_FRAME;
    const image = await this.#vision.straightened(photo, model, {
      left: 0,
      top: 0,
      width: size.width,
      height: size.height,
      z: far
        ? this.#depth(record, thickness, height, shot.bed)
        : this.#nearDepth(record, thickness, height, shot.bed),
      scale: SCALES[shot.camera],
    });
    return { image, size };
  }

  /** The straight photo of a camera, where it lies, and how high the bed stood, from a session. */
  async #straight(
    link: X1Link,
    record: LaserRecord,
    camera: BedCamera,
    thickness: number,
  ): Promise<{
    image: Rgba;
    corner: Point;
    size: { width: number; height: number };
    model: Camera;
    bed: number;
  }> {
    const shot = await this.#shoot(link, record, camera);
    return {
      ...(await this.#straightened(shot, record, thickness)),
      corner: shot.corner,
      model: shot.model,
      bed: shot.bed,
    };
  }

  /**
   * The capture of a raw photo made straight for a thickness: the material found on it
   * within the laser's reach, the zone where objects belong, and the material that its
   * largest piece looks like; also the pieces as found, in mm from the photo's corner.
   */
  async #captured(
    shot: Shot,
    record: LaserRecord,
    thickness: number,
    height?: number,
    taken?: string,
  ): Promise<{ capture: Capture; pieces: readonly Piece[] }> {
    const { image, size } = await this.#straightened(
      shot,
      record,
      thickness,
      height,
    );
    const found = await this.#found(
      image,
      SCALES[shot.camera],
      shot.corner,
      size,
      shot.camera,
      thickness,
      taken,
    );
    // The overview camera's last photo stays, so that a height measured after it makes
    // it straight again without a second shot, as xTool Studio does.
    if (shot.camera === "far") {
      this.#lastShot = {
        shot,
        record,
        thickness,
        taken: found.capture.photo.taken,
      };
    }
    return found;
  }

  /**
   * The overview camera's last photo, taken at a time, made straight again at a height
   * that the red dot measured since, as xTool Studio does: null where its last photo is
   * another, or there is none.
   */
  async straightAgain(taken: string, height: number): Promise<Capture | null> {
    const last = this.#lastShot;
    if (!last || last.taken !== taken) {
      return null;
    }
    return (
      await this.#captured(
        last.shot,
        last.record,
        last.thickness,
        height,
        taken,
      )
    ).capture;
  }

  /**
   * The capture of a straight photo of a scale in px/mm, whose corner lies at a point
   * of the bed, as #captured makes it.
   */
  async #found(
    image: Rgba,
    scale: number,
    corner: Point,
    size: { width: number; height: number },
    camera: BedCamera,
    thickness: number,
    taken = this.deps.now().toISOString(),
  ): Promise<{ capture: Capture; pieces: readonly Piece[] }> {
    // Material only within the laser's reach, from the photo's corner.
    const reach = {
      x: -corner[0],
      y: -corner[1],
      width: WORK.width,
      height: WORK.height,
    };
    const { zone, pieces, holders, outlines, found } = await this.#vision.onBed(
      image,
      scale,
      corner,
      reach,
    );
    // The largest piece suggests its material by its colour and texture.
    const largest = found.pieces[0];
    const jpeg = this.deps.codec.jpeg(image);
    return {
      capture: {
        photo: {
          src: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
          x: corner[0],
          y: corner[1],
          width: size.width,
          height: size.height,
          taken,
          camera,
          thickness,
        },
        zone,
        pieces,
        holders,
        outlines,
        material: largest
          ? pieceMaterial(
              image,
              scale,
              largest,
              thickness,
              this.deps.materials?.(),
            )
          : null,
      },
      pieces: found.pieces,
    };
  }

  /**
   * A photo of the bed by a camera, made straight for material of a thickness in mm, or
   * at a height that the red dot measured, with the material on it and the zone where
   * objects belong: the top of the material lies where it is, by either camera.
   */
  capture(
    camera: BedCamera,
    thickness: number,
    height?: number,
  ): Promise<Capture> {
    return this.#alone(() =>
      this.#session(async (link, record) => {
        const shot = await this.#shoot(link, record, camera);
        return (await this.#captured(shot, record, thickness, height)).capture;
      }),
    );
  }

  /**
   * A photo of the bed by the overview camera and the height of its material in one
   * go, as xTool Studio's smart measurement: the photo, the pieces found on it, the red
   * dot at the point `aim` where it lies well on a piece, else at the middle of the
   * largest piece, else at the point deepest inside it (measurePoint), once `ask` lets
   * the head move, and the same photo made straight again at the height that the dot
   * found, without a second shot. `ask` sees the photo first, straight at the height
   * given, so that it can keep the head still where that height still holds. Where no
   * piece is found, the head may not move, or the dot fails, the photo stays straight
   * at the height given, else for the thickness, and the answer says why. The head goes
   * home as after any measurement.
   */
  captureMeasured(
    thickness: number,
    ask: (first: Capture) => Promise<boolean>,
    height?: number,
    aim: Point | null = null,
  ): Promise<MeasuredCapture> {
    return this.#alone(() =>
      this.#session(async (link, record) => {
        const shot = await this.#shoot(link, record, "far");
        const first = await this.#captured(shot, record, thickness, height);
        const at = measurePoint(first.pieces, shot.corner, aim);
        if (!at) {
          return { ...first.capture, measured: { result: "no-piece" } };
        }
        if (!(await ask(first.capture))) {
          return { ...first.capture, measured: { result: "declined", at } };
        }
        let measured: number;
        try {
          [measured] = (await this.#measureAt(link, record, [at])) as [number];
        } catch (error) {
          if (!(error instanceof LaserError)) {
            throw error;
          }
          return {
            ...first.capture,
            measured: {
              result: "failed",
              at,
              problem: error.problem,
              message: error.message,
            },
          };
        }
        const second = await this.#captured(
          shot,
          record,
          thickness,
          measured,
          first.capture.photo.taken,
        );
        return {
          ...second.capture,
          measured: { result: "measured", at, height: measured },
        };
      }),
    );
  }

  /**
   * A detail photo of an area of the bed, of the whole bed without one, by the close
   * camera: the plan of its stops, which `ask` shows the user before the head moves;
   * then, with the lid closed and the fill light on for all of it, the head stops at
   * each place of the grid and comes to rest, the camera takes a photo, made straight
   * as capture makes it, and lays it where the head was; `progress` hears how many are
   * done and sees the detail photo so far, small. The head goes home at the end, also
   * when cancelled or when something fails, and the light goes back as it was; where the
   * user opens the lid meanwhile, the head stops and stays where it is. Each photo is
   * made straight at the top of the material, at a height that the red dot measured, else for material of a thickness, so that what lies on it lies where it
   * is. At the end, neighbours are matched where they overlap, and all are made
   * straight again as they agree: at the depth where the material lies, where the
   * thickness or the height was a little off, each where its head really stopped. With
   * the material on it and the zone. Not yet tried on an X1.
   */
  captureMosaic(
    area: Area | null,
    thickness: number,
    ask: (plan: MosaicPlan) => Promise<boolean>,
    progress: (done: number, of: number, so?: BedPhoto) => void = () => {},
    height?: number,
  ): Promise<MosaicResult> {
    return this.#alone(async () => {
      const plan = mosaicPlan(
        area,
        WORK,
        NEAR_FRAME,
        this.#record().near,
        SCALES.near,
      );
      if (!plan) {
        throw new LaserError(
          "out-of-reach",
          "The area lies beyond the bed of the laser.",
        );
      }
      if (!(await ask(plan))) {
        return { result: "declined" };
      }
      this.#cancelled = false;
      return this.#session(async (link, record) => {
        await lidClosed(link);
        let mosaic = emptyMosaic(plan.area, plan.scale);
        const tiles: MosaicTile[] = [];
        const of = plan.stops.length;
        const { names, level } = LIGHTS.near;
        const before = await this.#lights(link, names);
        let moved = false;
        try {
          if (before) {
            await this.#light(
              link,
              names,
              before.map((was) => Math.max(was, level)),
            );
            await this.deps.clock.wait(MOSAIC_LIGHT_WAIT);
          }
          progress(0, of);
          for (const [done, [x, y]] of plan.stops.entries()) {
            if (this.#cancelled) {
              return { result: "cancelled", done, of };
            }
            await lidClosed(link);
            moved = true;
            await move(link, { x, y });
            await this.deps.clock.wait(MOSAIC_SETTLE);
            const shot = await this.#shoot(link, record, "near");
            const z = this.#nearDepth(record, thickness, height, shot.bed);
            // Laid, and the detail photo so far made small, in the thread of the work.
            const now = await this.#vision.laid({
              mosaic,
              photo: shot.photo,
              camera: shot.model,
              frame: nearFrame(shot.corner),
              z,
              preview: true,
            });
            mosaic = now.mosaic;
            if (now.grey) {
              tiles.push({
                bytes: shot.bytes,
                model: shot.model,
                corner: shot.corner,
                z,
                grey: now.grey,
              });
            }
            progress(
              done + 1,
              of,
              this.#preview(
                mosaic,
                now.preview as NonNullable<Laid["preview"]>,
                thickness,
              ),
            );
          }
        } finally {
          if (before) {
            await quietly(() => this.#light(link, names, before));
          }
          // The head home, where the overview camera sees the bed free.
          if (moved) {
            await quietly(() => moveClosed(link, { x: 0, y: 0 }));
          }
        }
        const { capture } = await this.#found(
          await this.#matched(mosaic, tiles),
          plan.scale,
          [plan.area.x, plan.area.y],
          { width: plan.area.width, height: plan.area.height },
          "near",
          thickness,
        );
        return { result: "taken", capture, stops: of };
      });
    });
  }

  /**
   * The detail photo with its photos matched where they overlap, each made straight
   * again from its file as they agree; as laid where none matches.
   */
  async #matched(mosaic: Mosaic, tiles: readonly MosaicTile[]): Promise<Rgba> {
    const fit = await this.#vision.fit(
      tiles.map((tile) => tile.corner),
      tiles.map((tile) => tile.grey),
      mosaic.scale,
    );
    if (fit.scale === 0 && fit.shifts.every(([x, y]) => x === 0 && y === 0)) {
      return this.#vision.image(mosaic);
    }
    let again = emptyMosaic(mosaic.area, mosaic.scale);
    for (const [at, tile] of tiles.entries()) {
      const { corner, z } = refitted(
        tile.corner,
        tile.z,
        cameraCentre(tile.model)[2],
        { scale: fit.scale, shift: fit.shifts[at] as Point },
      );
      again = (
        await this.#vision.laid({
          mosaic: again,
          photo: turnedLeft(this.#decoded(tile.bytes)),
          camera: tile.model,
          frame: nearFrame(corner),
          z,
          preview: false,
        })
      ).mosaic;
    }
    return this.#vision.image(again);
  }

  /** The detail photo so far, small, as a photo of the bed for the window to show. */
  #preview(
    mosaic: Mosaic,
    { image, scale }: NonNullable<Laid["preview"]>,
    thickness: number,
  ): BedPhoto {
    return {
      src: `data:image/png;base64,${Buffer.from(this.deps.codec.png(image)).toString("base64")}`,
      x: mosaic.area.x,
      y: mosaic.area.y,
      width: image.width / scale,
      height: image.height / scale,
      taken: this.deps.now().toISOString(),
      camera: "near",
      thickness,
    };
  }

  /**
   * Close photos of the alignment marks of a print, at points of the bed in mm, once
   * `ask` lets the head move: with the lid closed and the fill light on for all of
   * them, the head stops over each point, so that the close camera looks straight down
   * on it, where a wrong height of the material moves the mark least, and comes to
   * rest; its photo is made straight around the point, at the height that the red dot
   * measured, else for material of a thickness. `progress` hears how many are done. A
   * point that the close camera can't see from any place of the head gets none. The
   * head goes home at the end, also where something fails, and the light goes back as
   * it was; under a lid that the user opened meanwhile, the head stays where it is. Not
   * yet tried on an X1.
   */
  captureMarks(
    points: readonly Point[],
    thickness: number,
    ask: (move: HeadMove) => Promise<boolean>,
    progress: (done: number, of: number) => void = () => {},
    height?: number,
  ): Promise<MarkShots> {
    return this.#alone(async () => {
      const of = points.length;
      if (
        !(await ask({
          kind: "marks",
          stops: of,
          seconds: of * SECONDS_PER_MARK + LIGHT_SECONDS,
        }))
      ) {
        return { result: "declined" };
      }
      return this.#session(async (link, record) => {
        await lidClosed(link);
        const camera = await this.#camera(link, record, "near");
        // Where the camera looks straight down, in its frame from the frame's corner.
        const [cx, cy] = cameraCentre(camera);
        const { names, level } = LIGHTS.near;
        const before = await this.#lights(link, names);
        const shots: (MarkShot | null)[] = [];
        let moved = false;
        try {
          if (before) {
            await this.#light(
              link,
              names,
              before.map((was) => Math.max(was, level)),
            );
            await this.deps.clock.wait(MOSAIC_LIGHT_WAIT);
          }
          progress(0, of);
          for (const [done, [x, y]] of points.entries()) {
            const head = (at: number, from: number, end: number) =>
              round(Math.min(end, Math.max(0, at - from)));
            await lidClosed(link);
            moved = true;
            await move(link, {
              x: head(x, record.near[0] + cx, WORK.width),
              y: head(y, record.near[1] + cy, WORK.height),
            });
            await this.deps.clock.wait(MOSAIC_SETTLE);
            const shot = await this.#shoot(link, record, "near");
            const half = MARK_WINDOW / 2;
            const [left, top] = [
              x - shot.corner[0] - half,
              y - shot.corner[1] - half,
            ];
            // The close camera sees the point where its frame holds it.
            const seen =
              x - shot.corner[0] >= 0 &&
              x - shot.corner[0] <= NEAR_FRAME.width &&
              y - shot.corner[1] >= 0 &&
              y - shot.corner[1] <= NEAR_FRAME.height;
            shots.push(
              seen
                ? {
                    at: [x, y],
                    image: straightened(shot.photo, shot.model, {
                      left,
                      top,
                      width: MARK_WINDOW,
                      height: MARK_WINDOW,
                      z: this.#nearDepth(record, thickness, height, shot.bed),
                      scale: MARK_SCALE,
                    }),
                    scale: MARK_SCALE,
                    corner: [shot.corner[0] + left, shot.corner[1] + top],
                  }
                : null,
            );
            progress(done + 1, of);
          }
        } finally {
          if (before) {
            await quietly(() => this.#light(link, names, before));
          }
          // The head home, where the overview camera sees the bed free.
          if (moved) {
            await quietly(() => moveClosed(link, { x: 0, y: 0 }));
          }
        }
        return { result: "taken", shots };
      });
    });
  }

  /** Ends the detail photo that runs after its photo of the moment; the head goes home. */
  cancelMosaic(): void {
    this.#cancelled = true;
  }

  /**
   * The heights of the material at points of the bed, in mm from the laser's origin, as
   * xTool Studio measures and shows them with the red dot: counted from the dot's zero
   * far below the honeycomb, 49.3 for 3 mm plywood on an X1 as it came. The bed down,
   * the dot on the block of the X1 as the reference, precisely; then at each point in
   * turn, roughly, and where that lies far below the dot, the head goes home, the bed
   * rises and the dot measures again, precisely, else precisely where it is. A risen
   * bed goes down beneath the head at home before the next point. Whatever happens,
   * measure mode goes off, the head home and a risen bed back down, as far as the X1
   * still listens and its lid is closed: where it doesn't, as once the link dropped, the
   * error says that the bed may stand raised, also after a measurement that went well,
   * and nothing moves by itself later. The window asks the user
   * before the head moves (decisions 0231 and 0253); several points are one question.
   */
  measureHeights(points: readonly Point[]): Promise<number[]> {
    if (points.length === 0 || points.length > MAX_HEIGHTS) {
      return Promise.reject(
        new LaserError(
          "refused",
          `The red dot measures 1 to ${MAX_HEIGHTS} points at a time.`,
        ),
      );
    }
    if (!points.every(reaches)) {
      return Promise.reject(
        new LaserError("out-of-reach", "The red dot doesn't reach that point."),
      );
    }
    return this.#alone(() =>
      this.#session((link, record) => this.#measureAt(link, record, points)),
    );
  }

  /** The heights that the red dot measures at points that it reaches, from a session. */
  async #measureAt(
    link: X1Link,
    record: LaserRecord,
    points: readonly Point[],
  ): Promise<number[]> {
    await lidClosed(link);
    const force = await this.#force(link, record);
    const offset = await dotOffset(link);
    let bed = await bedHeight(link);
    if (Math.abs(bed) > 0.1) {
      await moveClosed(link, { v: 0 });
      bed = await bedHeight(link);
    }
    let measuring = false;
    let lifted = false;
    const heights: number[] = [];
    // The end of a measurement: whether the bed is down again, as far as it rose.
    const ended = async (): Promise<boolean> => {
      if (measuring) {
        await quietly(() => measureMode(link, "off"));
      }
      // The head home first: the bed goes down only beneath it.
      await quietly(() => moveClosed(link, { x: 0, y: 0 }));
      return (
        !lifted ||
        moveClosed(link, { v: 0 }).then(
          () => true,
          () => false,
        )
      );
    };
    try {
      await moveClosed(link, {
        x: CALIBRATION_BLOCK[0],
        y: CALIBRATION_BLOCK[1],
      });
      measuring = true;
      await measureMode(link, "on");
      const reference = await dotDistance(link, "precise");
      for (const point of points) {
        // The bed risen for the point before goes down first, beneath the head at home.
        if (lifted) {
          await moveClosed(link, { x: 0, y: 0 });
          await moveClosed(link, { v: 0 });
          lifted = false;
          bed = await bedHeight(link);
        }
        const target = headFor(point, offset);
        await moveClosed(link, { x: target[0], y: target[1] });
        const rough = await dotDistance(link, "rough");
        let distance: number;
        if (rough <= PRECISE_RANGE) {
          distance = await dotDistance(link, "precise");
        } else {
          bed = await bedHeight(link);
          const lift = liftFor(rough, reference, bed, force);
          await moveClosed(link, { x: 0, y: 0 });
          if (lift > BED_TRAVEL) {
            throw new LaserError(
              "refused",
              "The bed can't rise far enough for the red dot to measure.",
            );
          }
          await lidClosed(link);
          lifted = true;
          await move(link, { v: lift });
          bed = Math.max(0, lift);
          await moveClosed(link, { x: target[0], y: target[1] });
          distance = await dotDistance(link, "precise");
        }
        const height = thicknessOf(distance, reference, bed, force);
        if (height > MAX_THICKNESS || height < -1) {
          throw new LaserError(
            "refused",
            `The red dot measured ${height} mm, which can't be: measure again.`,
          );
        }
        heights.push(round(height));
      }
    } catch (error) {
      throw (await ended())
        ? error
        : new LaserError(
            "bed-raised",
            `${(error as Error).message} The bed of the X1 may still stand raised: a new measurement lowers it first.`,
          );
    }
    if (!(await ended())) {
      // The heights are right, but the next job would start with the bed up.
      throw new LaserError(
        "bed-raised",
        "The red dot measured, but the bed of the X1 may still stand raised: a new measurement lowers it first.",
      );
    }
    return heights;
  }

  /** The constants of the measurement, from the X1, else from xTool Studio's copy. */
  async #force(link: X1Link, record: LaserRecord): Promise<Force> {
    const file = await link
      .download(FILE_TYPE.config, FORCE_FILE)
      .then((bytes) => new TextDecoder().decode(bytes))
      .catch(() => this.deps.studioFile(record.serial, FORCE_FILE));
    try {
      return forceOf(file === null ? null : JSON.parse(file));
    } catch {
      return forceOf(null);
    }
  }

  /**
   * Aligns the overview camera with the laser by the test cross scored on material of
   * a thickness: finds the crosses, fits the offset and the spread of those that agree,
   * and keeps what they say. What it takes for a cross where none lies, such as lines of
   * the honeycomb beside the card, agrees with no other and doesn't count. Where it finds
   * none, or too few agree, it changes nothing.
   */
  alignCamera(thickness: number): Promise<Alignment> {
    return this.#alone(() =>
      this.#session(async (link, record) => {
        const { image, model, corner, bed } = await this.#straight(
          link,
          record,
          "far",
          thickness,
        );
        const pairs = CROSSES.map((expected) => ({
          expected,
          found: crossNear(image, SCALES.far, corner, expected),
        })).filter(
          (pair): pair is { expected: Point; found: Point } =>
            pair.found !== null,
        );
        if (pairs.length === 0) {
          throw new LaserError(
            "no-cross",
            "No cross of the test stands out on the photo.",
          );
        }
        const [cx, cy, cz] = cameraCentre(model);
        const [ax, ay] = record.alignment;
        const agreed = agreeing(
          pairs.map(({ expected }) => expected),
          pairs.map(({ found }) => found),
          [cx - ax, cy - ay],
        );
        if (!agreed) {
          throw new LaserError(
            "no-cross",
            `The ${pairs.length} crosses found on the photo don't lie to each other as the test cross has them, so the alignment stays as it was: score the crosses on card that lies under all of them.`,
          );
        }
        const { fit, count, off } = agreed;
        // The surface lies as much nearer than assumed as the crosses spread more.
        const assumed = this.#depth(record, thickness, undefined, bed);
        const surface = cz + (assumed - cz) / fit.scale;
        const alignment: Point = [
          round(ax + fit.shift[0] / fit.scale),
          round(ay + fit.shift[1] / fit.scale),
        ];
        const bedZ = count > 1 ? round(surface + thickness + bed) : record.bedZ;
        this.#keep({ alignment, bedZ });
        return {
          found: count,
          of: CROSSES.length,
          off: round(off, 1),
          alignment,
          bedZ,
        };
      }),
    );
  }
}
