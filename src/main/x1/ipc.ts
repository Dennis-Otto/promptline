/**
 * The calls of the window to the user's X1: its status, the lasers in the network,
 * the pairing by its button, a photo of the bed that becomes one step of the history,
 * the detail photo of the close camera, and the test cross that aligns the camera. Each
 * call that can fail answers why, as a problem that the window words in its language.
 */
import { isIP } from "node:net";
import type { Area } from "../../shared/camera/mosaic.ts";
import type { MaterialGuess } from "../../shared/camera/recognise.ts";
import {
  BED_CAMERAS,
  type BedCamera,
  type Point,
  photographedBed,
  zoneArea,
} from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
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
}

/** What a photo with the thickness of its material found, as the window shows it. */
export interface MeasuredShot extends Shot {
  /** What became of the measurement by the red dot. */
  readonly measured: Measured;
  /** The thickness in mm that the photo is made straight for, measured or the one given. */
  readonly thickness: number;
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
  capture(camera: BedCamera, thickness: number): Promise<LaserAnswer<Shot>>;
  /**
   * A photo by the overview camera and the thickness of its material in one go, the
   * thickness given where nothing is measured; the main process asks before the head
   * moves.
   */
  captureMeasured(thickness: number): Promise<LaserAnswer<MeasuredShot>>;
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
   * The thickness in mm of the material at a point of the bed, in mm from the laser's
   * origin, after the user lets the head move there; null where they don't.
   */
  measure(x: number, y: number): Promise<LaserAnswer<number | null>>;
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

class InputError extends Error {}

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
      problem: error instanceof InputError ? "input" : "refused",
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

/** The calls of the window to the X1, each on its channel of ipcMain. */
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
    | "measureThickness"
  >,
  history: History,
  changed: (document: Document) => void,
  // Whether the user lets the head move, for a measurement or a detail photo; without
  // an alert, never.
  confirm: (move: HeadMove) => Promise<boolean> = async () => false,
): void {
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
  // A photo of the bed and its zone, under the drawing as one step of the user, and
  // what it found, as the window shows it.
  const photographed = (capture: Capture): Shot => {
    changed(
      history.commit({
        label: "Photograph the bed",
        author: { kind: "user" },
        operations: [
          {
            type: "set-bed",
            bed: photographedBed(
              history.document.bed,
              capture.photo,
              capture.zone,
            ),
          },
        ],
      }),
    );
    return {
      pieces: capture.pieces,
      loops: capture.zone.length,
      area: Math.round(zoneArea(capture.zone)),
      material: capture.material ?? null,
    };
  };
  ipcMain.handle("laser-capture", (_event, camera, thickness) =>
    answered(async () =>
      photographed(
        await laser.capture(cameraIn(camera), thicknessIn(thickness)),
      ),
    ),
  );
  // The photo with its thickness: the main process asks before the head moves, as for
  // a measurement; without a yes, the photo stays straight for the thickness given.
  ipcMain.handle("laser-capture-measured", (_event, thickness) =>
    answered(async (): Promise<MeasuredShot> => {
      const capture = await laser.captureMeasured(
        thicknessIn(thickness),
        measuring,
      );
      return {
        ...photographed(capture),
        measured: capture.measured,
        thickness: capture.photo.thickness,
      };
    }),
  );
  // The detail photo: the main process asks before the head moves, with how many stops
  // and how long; the window hears of each photo, and may cancel after the one of the
  // moment.
  ipcMain.handle("laser-capture-mosaic", (event, thickness, area) =>
    answered(async (): Promise<MosaicShot> => {
      const made = await laser.captureMosaic(
        areaIn(area),
        thicknessIn(thickness),
        (plan) =>
          confirm({
            kind: "mosaic",
            stops: plan.stops.length,
            seconds: plan.seconds,
          }),
        (done, of) => event.sender.send("laser-mosaic-progress", done, of),
      );
      return made.result === "taken"
        ? { result: "taken", stops: made.stops, ...photographed(made.capture) }
        : made;
    }),
  );
  ipcMain.handle("laser-cancel-mosaic", () => laser.cancelMosaic());
  ipcMain.handle("laser-align", (_event, thickness) =>
    answered(() => laser.alignCamera(thicknessIn(thickness))),
  );
  // The main process asks before each measurement, so that no page can skip it (0231);
  // a point that isn't one asks nothing.
  ipcMain.handle("laser-measure", async (_event, x, y) => {
    const point = await answered(() => pointIn(x, y));
    if (!point.ok) {
      return point;
    }
    return (await measuring())
      ? answered(() => laser.measureThickness(point.value))
      : { ok: true, value: null };
  });
}
