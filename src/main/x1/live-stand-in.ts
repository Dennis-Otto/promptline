/**
 * A recorded video that stands in for the X1's live video, as the end-to-end test names
 * a file of one in PROMPTLINE_LIVE_STAND_IN while the app runs, so that the whole way of
 * the video through the main process to the window and the phones runs without an X1:
 * no laser is ever reached. The file holds, for each camera, its access units of H.264
 * in Annex B as base64, made by the test itself with WebCodecs, and where its picture
 * lies on the bed; the stand-in sends them over and over, so many a second.
 */
import type { BedCamera } from "../../shared/document/bed.ts";
import type { LivePlace } from "../../shared/live.ts";
import type { LiveSession } from "./laser.ts";
import type { Clock, LiveEnd, X1Link } from "./link.ts";
import type { LiveLaser } from "./live.ts";

/** A camera's video of the stand-in: its units and where its picture lies. */
export interface StandInCamera {
  readonly units: readonly Uint8Array[];
  readonly place: LivePlace;
}

/** The videos of the stand-in, and how many units a second it sends. */
export interface StandIn {
  readonly fps: number;
  readonly cameras: Partial<Record<BedCamera, StandInCamera>>;
}

/** The stand-in of a file's text: { fps, far: { units: [base64], place }, near: … }. */
export function readStandIn(text: string): StandIn {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const cameras: Partial<Record<BedCamera, StandInCamera>> = {};
  for (const camera of ["far", "near"] as const) {
    const each = raw[camera] as
      | { units?: unknown; place?: unknown }
      | undefined;
    if (Array.isArray(each?.units) && each.place) {
      cameras[camera] = {
        units: each.units.map(
          (unit) => new Uint8Array(Buffer.from(String(unit), "base64")),
        ),
        place: each.place as LivePlace,
      };
    }
  }
  return { fps: Number(raw.fps) > 0 ? Number(raw.fps) : 20, cameras };
}

/** The live video of the stand-in, as a laser opens it: a session whose link sends the units of a camera. */
export function standInLaser(standIn: StandIn, clock: Clock): LiveLaser {
  const cameraOf = (camera: BedCamera): StandInCamera => {
    const found = standIn.cameras[camera];
    if (!found) {
      throw new Error(`The stand-in has no video of the ${camera} camera.`);
    }
    return found;
  };
  return {
    openLive: async (camera) => {
      const { place } = cameraOf(camera);
      const link = {
        live: async (
          name: BedCamera,
          unit: (bytes: Uint8Array) => void,
          _ended: (why: LiveEnd) => void,
        ) => {
          const { units } = cameraOf(name);
          let at = 0;
          const next = () => {
            unit(units[at % units.length] as Uint8Array);
            at += 1;
          };
          const stop = clock.every(next, Math.round(1000 / standIn.fps));
          return async () => stop();
        },
        close: () => undefined,
      };
      // The stand-in's link does what the live video asks of a link, and no more.
      return { link: link as unknown as X1Link, place } satisfies LiveSession;
    },
    livePlace: async (_link, camera) => cameraOf(camera).place,
  };
}

/**
 * The laser that the live video opens: the stand-in where a file of one is named now,
 * read once for each name, else the X1 itself.
 */
export function liveLaserOf(
  laser: LiveLaser,
  named: () => string | undefined,
  read: (file: string) => string,
  clock: Clock,
): LiveLaser {
  let kept: { file: string; laser: LiveLaser } | null = null;
  const now = (): LiveLaser => {
    const file = named();
    if (!file) {
      return laser;
    }
    if (kept?.file !== file) {
      kept = { file, laser: standInLaser(readStandIn(read(file)), clock) };
    }
    return kept.laser;
  };
  return {
    openLive: (camera, thickness, height) =>
      now().openLive(camera, thickness, height),
    livePlace: (link, camera, thickness, height) =>
      now().livePlace(link, camera, thickness, height),
  };
}
