/**
 * The calls of the window to the user's X1: its status, the lasers in the network,
 * the pairing by its button, a photo of the bed that becomes one step of the history,
 * the detail photo of the close camera, the heights that the red dot measures, also a
 * step, and the test cross that aligns the camera. Each
 * call that can fail answers why, as a problem that the window words in its language.
 */
import { isIP } from "node:net";
import type { Area } from "../../shared/camera/mosaic.ts";
import type { MaterialGuess } from "../../shared/camera/recognise.ts";
import type { PrintKinds } from "../../shared/camera/scan-cut.ts";
import {
  BED_CAMERAS,
  type BedCamera,
  type BedHeight,
  bedOnPlate,
  MAX_HEIGHTS,
  MEASURE_LABEL,
  type MeasuredOn,
  meanHeight,
  PHOTO_MEASURE_LABEL,
  type Point,
  photographedBed,
  zoneArea,
} from "../../shared/document/bed.ts";
import { X1_ROTARY } from "../../shared/document/cup.ts";
import type { History } from "../../shared/document/history.ts";
import { documentMaterial } from "../../shared/document/look.ts";
import { MATERIALS, type Material } from "../../shared/document/materials.ts";
import type { Document } from "../../shared/document/model.ts";
import type { LiveStatus } from "../../shared/live.ts";
import { mosaicLook, type NestLook } from "../../shared/nest-look.ts";
import type { MarksAligned } from "../align-to-marks.ts";
import type { ScanCut } from "../c1/ipc.ts";
import type { FoundLaser } from "./discovery.ts";
import type {
  Alignment,
  Capture,
  FoundPiece,
  HeadMove,
  Laser,
  LaserStatus,
  Measured,
} from "./laser.ts";
import { LaserError, type LaserProblem } from "./link.ts";

/** What a call answers: its value, or the problem that stopped it and its message. */
export type LaserAnswer<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly problem: LaserProblem | "input";
      readonly message: string;
    };

/** What a photo of the bed found, as the window shows it. */
export interface Shot {
  readonly pieces: readonly FoundPiece[];
  /** The outlines of the zone, and its area in mm². */
  readonly loops: number;
  readonly area: number;
  /** What the largest piece looks like it is made of, as a suggestion; null for nothing. */
  readonly material?: MaterialGuess | null;
  /** How many of the holders found may be only a gleam of light; none where all are sure. */
  readonly gleams?: number;
}

/** How many holders of a photo may be only a gleam of light, where any may. */
export function gleamsOf(holders: readonly FoundPiece[]): { gleams?: number } {
  const gleams = holders.filter(({ sure }) => sure === false).length;
  return gleams > 0 ? { gleams } : {};
}

/** What a photo with the height of its material found, as the window shows it. */
export interface MeasuredShot extends Shot {
  /** What became of the measurement by the red dot. */
  readonly measured: Measured;
  /**
   * The height in mm that the photo lies at, measured now or before; null where it is
   * made straight for the thickness given.
   */
  readonly height: number | null;
}

/** What the red dot measured at the points that the user clicked, as the window shows it. */
export interface MeasuredHeights {
  readonly heights: readonly BedHeight[];
  /** Their mean, which the photos lie at now. */
  readonly height: number;
  /** Whether the photo of the overview camera lies at it now, made straight again. */
  readonly straightened: boolean;
}

/**
 * What a detail photo did, as the window shows it: taken, from how many photos, with
 * what it found; not taken, as the user didn't let the head move; or cancelled after
 * some of its photos, the bed photo as it was.
 */
export type MosaicShot =
  | (Shot & { readonly result: "taken"; readonly stops: number })
  | { readonly result: "declined" }
  | {
      readonly result: "cancelled";
      readonly done: number;
      readonly of: number;
    };

/** The window's calls of the X1, as the preload gives them the page. */
export interface LaserCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(laser: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  /** A photo of the bed, at the heights measured for the document, else for the thickness. */
  capture(camera: BedCamera, thickness: number): Promise<LaserAnswer<Shot>>;
  /**
   * A photo by the overview camera and the height of its material in one go, the
   * height measured before, else the thickness given, where nothing is measured; the
   * main process asks before the head moves. The red dot aims at the middle of the
   * design on the plate shown, in mm, where it lies on the material.
   */
  captureMeasured(
    thickness: number,
    aim?: Point | null,
  ): Promise<LaserAnswer<MeasuredShot>>;
  /**
   * A detail photo of an area of the bed in mm, of the whole bed for null, by the
   * close camera as the head moves over it; the main process asks first and says how
   * long it takes. Its progress comes by onMosaicProgress.
   */
  captureMosaic(
    thickness: number,
    area: Area | null,
  ): Promise<LaserAnswer<MosaicShot>>;
  /** Ends the detail photo that runs, after its photo of the moment. */
  cancelMosaic(): Promise<void>;
  align(thickness: number): Promise<LaserAnswer<Alignment>>;
  /**
   * A cut line around each shape printed on the material that the photo of the bed
   * under the drawing shows, by the overview camera or a detail photo, as one step;
   * white print too, or burns left, as the kinds say.
   */
  cutPrint(kinds?: PrintKinds): Promise<LaserAnswer<ScanCut>>;
  /**
   * The cut lines onto a print of the O1 by the three marks that it printed, found by
   * the X1 or the C1 of the plate shown: the marks of the design of the objects
   * selected, else of the one that the photo shows; the main process asks before the
   * head moves, and says in a line what came of it.
   */
  alignMarks(
    thickness: number,
    selected?: readonly string[],
  ): Promise<LaserAnswer<MarksAligned & { readonly message: string }>>;
  /**
   * The heights of the material at points of the bed, in mm from the laser's origin,
   * as one step of the history, after the user lets the head move there; null where
   * they don't.
   */
  measure(
    points: readonly Point[],
  ): Promise<LaserAnswer<MeasuredHeights | null>>;
  /**
   * The live video of a camera, at the height of the material, or none for null; with
   * `again` it tries once more where another client held it, with `port` it sends the
   * page a new port of its units, which comes as a message of the window; with
   * `frames` and no camera the page keeps its port, to make still pictures for a phone.
   * Returns how it stands; each change comes by onLiveState.
   */
  live(
    camera: BedCamera | null,
    thickness: number,
    options?: {
      readonly again?: boolean;
      readonly port?: boolean;
      readonly frames?: boolean;
    },
  ): Promise<LaserAnswer<LiveStatus>>;
}

/** The part of ipcMain that the calls take, which the tests give as a fake. */
export interface LaserIpc {
  handle(
    channel: string,
    run: (
      event: {
        readonly sender: { send(channel: string, ...args: unknown[]): void };
      },
      ...args: unknown[]
    ) => unknown,
  ): void;
}

/** The most addresses that one search asks besides the multicast. */
export const MAX_ADDRESSES = 8;

/** A wrong input of the window, whose message says what is wrong in its language. */
export class InputError extends Error {}

/** The value of a call, or the problem that stopped it. */
export async function answered<T>(
  run: () => Promise<T> | T,
): Promise<LaserAnswer<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const { message } = error as Error;
    if (error instanceof LaserError) {
      return { ok: false, problem: error.problem, message };
    }
    return {
      ok: false,
      // An error of Promptline's own, which the device didn't refuse.
      problem: error instanceof InputError ? "input" : "failed",
      message,
    };
  }
}

/** The addresses that the window names, each an IPv4 address. */
export function addressesOf(raw: unknown): string[] {
  if (raw === undefined) {
    return [];
  }
  if (
    !Array.isArray(raw) ||
    raw.length > MAX_ADDRESSES ||
    !raw.every((address) => typeof address === "string" && isIP(address) === 4)
  ) {
    throw new InputError(
      "Name the laser by its IPv4 address, such as 192.168.1.20.",
    );
  }
  return raw as string[];
}

/** The device that the window chose to pair, by its address, name and serial number. */
export function chosenOf(
  raw: unknown,
  named = "xTool X1",
): Pick<FoundLaser, "ip" | "name" | "serial"> {
  const { ip, name, serial } = (raw ?? {}) as Record<string, unknown>;
  if (typeof ip !== "string" || isIP(ip) !== 4) {
    throw new InputError(
      "Name the laser by its IPv4 address, such as 192.168.1.20.",
    );
  }
  const text = (value: unknown) =>
    typeof value === "string" ? value.slice(0, 120) : "";
  return { ip, name: text(name) || named, serial: text(serial) };
}

/** A thickness of material in mm that the window gives. */
export function thicknessIn(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 60) {
    throw new InputError("The thickness is from 0 to 60 mm.");
  }
  return raw;
}

/** A point of the bed that the window names, in mm. */
export function pointIn(x: unknown, y: unknown): Point {
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    throw new InputError("The point is two numbers in mm.");
  }
  return [x, y];
}

/** Where the window aims the red dot, in mm; null for none, as for nothing drawn. */
export function aimIn(raw: unknown): Point | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  return Array.isArray(raw) && raw.length === 2
    ? pointIn(raw[0], raw[1])
    : pointIn(undefined, undefined);
}

/** The points of the bed where the red dot measures, 1 to MAX_HEIGHTS, in mm. */
export function pointsIn(raw: unknown): Point[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_HEIGHTS) {
    throw new InputError(
      `The red dot measures at 1 to ${MAX_HEIGHTS} points at a time.`,
    );
  }
  return raw.map((point: unknown) =>
    Array.isArray(point) && point.length === 2
      ? pointIn(point[0], point[1])
      : pointIn(undefined, undefined),
  );
}

/** An area of the bed that the window names, in mm; null for the whole bed. */
export function areaIn(raw: unknown): Area | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const { x, y, width, height } = raw as Record<string, unknown>;
  const numbers = [x, y, width, height];
  if (
    !numbers.every(
      (value) => typeof value === "number" && Number.isFinite(value),
    ) ||
    !((width as number) > 0 && (height as number) > 0)
  ) {
    throw new InputError("The area is x, y, a width and a height in mm.");
  }
  return {
    x: x as number,
    y: y as number,
    width: width as number,
    height: height as number,
  };
}

/** A camera of the X1 that the window names. */
export function cameraIn(raw: unknown): BedCamera {
  if (!BED_CAMERAS.includes(raw as BedCamera)) {
    throw new InputError("The camera is far or near.");
  }
  return raw as BedCamera;
}

/** The thickness that a photo takes where nothing says another, in mm. */
export const DEFAULT_THICKNESS = 3;

/** What the phone asks of the X1: a photo of the bed by its far camera, which moves nothing. */
export interface PhoneLaser {
  photograph(): Promise<LaserAnswer<Shot>>;
}

/** The calls of the window to the X1, each on its channel of ipcMain, and the photo that the phone asks for. */
export function laserHandlers(
  ipcMain: LaserIpc,
  laser: Pick<
    Laser,
    | "status"
    | "discover"
    | "pair"
    | "forget"
    | "capture"
    | "captureMeasured"
    | "captureMosaic"
    | "cancelMosaic"
    | "alignCamera"
    | "measureHeights"
    | "straightAgain"
  >,
  history: History,
  changed: (document: Document) => void,
  // Whether the user lets the head move, for a measurement or a detail photo; without
  // an alert, never.
  confirm: (move: HeadMove) => Promise<boolean> = async () => false,
  // The user's library of materials, whose thickness a photo of the phone takes.
  library: () => readonly Material[] = () => MATERIALS,
  // The plate that the window shows, which a new photo of the bed lies under.
  shown: () => number = () => 0,
  // Shows each window the drawing as a detail photo lays it so far; null when it ends.
  look: (look: NestLook | null) => void = () => undefined,
): PhoneLaser {
  const measuring = () => confirm({ kind: "measure" });
  ipcMain.handle("laser-status", () => laser.status());
  ipcMain.handle("laser-discover", (_event, addresses) =>
    answered(() => laser.discover(addressesOf(addresses))),
  );
  // The laser waits for its button; the window says so while it does.
  ipcMain.handle("laser-pair", (event, chosen) =>
    answered(() =>
      laser.pair(chosenOf(chosen), () => event.sender.send("laser-button")),
    ),
  );
  ipcMain.handle("laser-forget", () => {
    laser.forget();
    return laser.status();
  });
  // The heights that the red dot measured for the document, which its photos lie at.
  const measuredHeights = () => history.document.bed?.heights;
  const heightOf = (heights: readonly BedHeight[] | undefined) =>
    meanHeight(heights) ?? undefined;
  // A photo of the bed and its zone, under the drawing as one step of the user, and
  // what it found, as the window shows it; the heights stay with it, which it lies at,
  // and what a height measured with it was measured on, as capture_bed keeps it.
  // It lies under the plate that showed as the call began: a detail photo takes minutes,
  // in which the user may look at another.
  const photographed = (
    capture: Capture,
    plate: number,
    heights = measuredHeights(),
    label = "Photograph the bed",
    on?: MeasuredOn,
  ): Shot => {
    const bed = photographedBed(
      history.document.bed,
      capture.photo,
      capture.zone,
      heights,
      capture.outlines,
      plate,
    );
    changed(
      history.commit({
        label,
        author: { kind: "user" },
        operations: [
          { type: "set-bed", bed: on ? { ...bed, measuredOn: on } : bed },
        ],
      }),
    );
    return {
      pieces: capture.pieces,
      loops: capture.zone.length,
      area: Math.round(zoneArea(capture.zone)),
      material: capture.material ?? null,
      ...gleamsOf(capture.holders ?? []),
    };
  };
  // Refuses a picture or a height of the flat bed where the artboard is round a cup.
  const flat = () => {
    if (history.document.artboard.machine === X1_ROTARY) {
      throw new LaserError(
        "round-cup",
        "The artboard is the surface of a cup, not the bed of the X1.",
      );
    }
  };
  // The thickness of the last photo of the window, which the phone takes where the
  // material of the document has none.
  let lastThickness: number | null = null;
  const capture = async (camera: BedCamera, thickness: number) => {
    flat();
    const plate = shown();
    return photographed(
      await laser.capture(camera, thickness, heightOf(measuredHeights())),
      plate,
    );
  };
  ipcMain.handle("laser-capture", (_event, camera, thickness) =>
    answered(() => {
      const chosen = cameraIn(camera);
      lastThickness = thicknessIn(thickness);
      return capture(chosen, lastThickness);
    }),
  );
  // The photo with its height: the main process asks before the head moves, as for a
  // measurement; without a yes, the photo stays at the height measured before, else
  // straight for the thickness given.
  ipcMain.handle("laser-capture-measured", (_event, thickness, aim) =>
    answered(async (): Promise<MeasuredShot> => {
      flat();
      const plate = shown();
      const before = measuredHeights();
      const given = thicknessIn(thickness);
      const capture = await laser.captureMeasured(
        given,
        measuring,
        heightOf(before),
        aimIn(aim),
      );
      const { measured } = capture;
      const heights =
        measured.result === "measured"
          ? [{ x: measured.at[0], y: measured.at[1], height: measured.height }]
          : before;
      return {
        ...(measured.result === "measured"
          ? // The height keeps what it was measured on, the material of the
            // document, the thickness of the field and the pieces of the photo, so
            // that capture_bed lies a later photo of the same at it without measuring.
            photographed(capture, plate, heights, PHOTO_MEASURE_LABEL, {
              height: measured.height,
              material: history.document.material?.id ?? null,
              thickness: given,
              pieces: capture.pieces.map(({ box }) => box),
            })
          : photographed(capture, plate, heights)),
        measured,
        height: meanHeight(heights),
      };
    }),
  );
  // The detail photo: the main process asks before the head moves, with how many stops
  // and how long; the window hears of each photo, and may cancel after the one of the
  // moment. The canvas shows each photo where it lands, until the detail photo lies
  // under the drawing.
  ipcMain.handle("laser-capture-mosaic", (event, thickness, area) =>
    answered(async (): Promise<MosaicShot> => {
      flat();
      const plate = shown();
      let looked = false;
      try {
        // Its photos lie at the heights measured for the document, as a photo's.
        const made = await laser.captureMosaic(
          areaIn(area),
          thicknessIn(thickness),
          (plan) =>
            confirm({
              kind: "mosaic",
              stops: plan.stops.length,
              seconds: plan.seconds,
            }),
          (done, of, so) => {
            event.sender.send("laser-mosaic-progress", done, of);
            if (so) {
              looked = true;
              look(mosaicLook(history.document, so, plate, done, of, true));
            }
          },
          heightOf(measuredHeights()),
        );
        return made.result === "taken"
          ? {
              result: "taken",
              stops: made.stops,
              ...photographed(
                made.capture,
                plate,
                measuredHeights(),
                "Take a detail photo",
              ),
            }
          : made;
      } finally {
        if (looked) {
          look(null);
        }
      }
    }),
  );
  ipcMain.handle("laser-cancel-mosaic", () => laser.cancelMosaic());
  ipcMain.handle("laser-align", (_event, thickness) =>
    answered(() => laser.alignCamera(thicknessIn(thickness))),
  );
  // The main process asks before each measurement, so that no page can skip it (0231);
  // points that aren't ones ask nothing. The heights become one step of the user: the
  // canvas marks them, and the overview camera's last photo lies at their mean, made
  // straight again where the X1 still has it, as xTool Studio does.
  ipcMain.handle("laser-measure", async (_event, raw) => {
    const plate = shown();
    const points = await answered(() => {
      flat();
      return pointsIn(raw);
    });
    if (!points.ok) {
      return points;
    }
    if (!(await measuring())) {
      return { ok: true, value: null };
    }
    return answered(async (): Promise<MeasuredHeights> => {
      const values = await laser.measureHeights(points.value);
      const heights = points.value.map(([x, y], index) => ({
        x,
        y,
        height: values[index] as number,
      }));
      const height = meanHeight(heights) as number;
      const photo = history.document.bed?.photo;
      const again =
        photo?.camera === "far"
          ? await laser.straightAgain(photo.taken, height)
          : null;
      const { bed } = history.document;
      changed(
        history.commit({
          label: MEASURE_LABEL,
          author: { kind: "user" },
          operations: [
            {
              type: "set-bed",
              bed: again
                ? photographedBed(
                    bed,
                    again.photo,
                    again.zone,
                    heights,
                    again.outlines,
                    plate,
                  )
                : bedOnPlate(
                    { shown: true, kept: false, ...bed, heights },
                    plate,
                  ),
            },
          ],
        }),
      );
      return { heights, height, straightened: again !== null };
    });
  });
  return {
    // Only the far camera, which takes its photo where the head is: the phone moves
    // nothing, for the thickness of the material of the document, else the last.
    photograph: () =>
      answered(() =>
        capture(
          "far",
          library().find(({ id }) => id === documentMaterial(history.document))
            ?.thickness ??
            lastThickness ??
            DEFAULT_THICKNESS,
        ),
      ),
  };
}
