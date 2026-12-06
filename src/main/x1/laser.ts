/**
 * The user's X1, as Promptline uses it: found in the network or at its address,
 * paired once by its button, then asked for photos of its bed, which come back made
 * straight onto the artboard in mm, with the material on them and the zone where
 * objects belong, within the laser's reach. The fill light goes on for a photo, never
 * dimmer than it was, and back as it was. The overview camera refuses a photo while
 * its live video runs, which then ends. The close camera's sensor lies on its side:
 * its photo is turned a quarter to the bed. The camera's
 * calibration comes from the laser, or else from what xTool Studio keeps of it; the
 * test cross aligns the camera with the laser. The token of the pairing is kept
 * encrypted where the store keeps it. Jobs stay in xTool Studio.
 */

import { CROSSES, crossNear, fitted } from "../../shared/camera/cross.ts";
import {
  type Camera,
  cameraCentre,
  cameraOf,
  type Rgba,
  scaledCamera,
  straightened,
  turnedLeft,
} from "../../shared/camera/lens.ts";
import {
  MATERIAL_MARGIN,
  materialOf,
  type Piece,
  zoneOf,
} from "../../shared/camera/material.ts";
import type { BedCamera, BedPhoto, Point } from "../../shared/document/bed.ts";
import { MACHINES, type Machine } from "../../shared/document/machines.ts";
import { discover, type FoundLaser, type Udp, X1_CODE } from "./discovery.ts";
import { type Clock, FILE_TYPE, LaserError, type X1Link } from "./link.ts";

/** The area the CO2 laser of the X1 works in, in mm, as its profile gives it. */
export const WORK = {
  width: (MACHINES[0] as Machine).width,
  height: (MACHINES[0] as Machine).height,
} as const;
/** Where the laser's origin lies in the frame of the overview camera, until the test cross says. */
export const ALIGNMENT: Point = [67, 33];
/** The depth in the camera's frame of the top of the honeycomb, in mm. */
export const BED_Z = -11;
/**
 * Where the close camera's photo begins on the bed from the laser head, in mm: the
 * spot of the laser lies 95 mm from its left and 80 mm from its top, as the overview
 * camera saw them both on an X1.
 */
export const NEAR_OFFSET: Point = [-95, -80];
/** The pixels per mm of the straight photos of the cameras. */
export const SCALES: Record<BedCamera, number> = { far: 4, near: 8 };
/** The frame of the close camera on the bed, in mm; its calibration's is turned, 130 × 150. */
export const NEAR_FRAME = { width: 150, height: 130 } as const;
/** How long the camera waits for the fill light, in ms. */
export const LIGHT_WAIT = 800;
/**
 * The requests of a measurement by the red dot, as xTool Studio sends them; not yet
 * checked on an X1 (0231). Its result comes as an event of the laser.
 */
export const MEASURE_MODE = "/v1/project/control/request-measure";
export const MEASURE = "/v1/project/control/laserdot-measure";
export const MEASURE_EVENT = "/v1/project/device/measure";
/** How long a measurement may take, in ms. */
export const MEASURE_TIMEOUT = 60_000;

/** Whether an event of the laser is the result of a measurement. */
function isMeasured(event: Record<string, unknown>): boolean {
  const data = (event.data ?? {}) as Record<string, unknown>;
  return (
    String(event.url ?? event.path ?? "").endsWith(MEASURE_EVENT) ||
    (typeof data === "object" && "distance" in data)
  );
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
}

/** What the service takes from the system, so that the tests give fakes. */
export interface LaserDeps {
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
}

/** How the laser stands: paired with which, and whether it works on something. */
export interface LaserStatus {
  readonly paired: boolean;
  readonly ip: string | null;
  readonly name: string | null;
  readonly serial: string | null;
  readonly busy: boolean;
}

/** A piece of material found, as the window and the assistant hear of it. */
export interface FoundPiece {
  readonly box: { x: number; y: number; width: number; height: number };
  readonly area: number;
  readonly grey: number;
  readonly holes: number;
}

/** A photo of the bed, straight, with the material found on it and the zone where objects belong. */
export interface Capture {
  readonly photo: BedPhoto;
  readonly zone: Point[][];
  readonly pieces: readonly FoundPiece[];
}

/** What the test cross found: how many crosses, and the alignment it changed to. */
export interface Alignment {
  readonly found: number;
  readonly of: number;
  readonly alignment: Point;
  readonly bedZ: number;
}

const round = (value: number, places = 2) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** The pieces found, in mm from the corner of the bed, as the window and the agent get them. */
export const summary = (
  pieces: readonly Piece[],
  [x0, y0]: Point,
): FoundPiece[] =>
  pieces.map((piece) => ({
    box: {
      x: round(piece.box.x + x0, 1),
      y: round(piece.box.y + y0, 1),
      width: round(piece.box.width, 1),
      height: round(piece.box.height, 1),
    },
    area: Math.round(piece.area),
    grey: piece.grey,
    holes: piece.loops.length - 1,
  }));

export class Laser {
  #busy = false;
  #cameras = new Map<string, Camera>();

  private readonly deps: LaserDeps;

  constructor(deps: LaserDeps) {
    this.deps = deps;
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

  /** One thing at a time: the laser answers one client's photo before the next. */
  async #alone<T>(work: () => Promise<T>): Promise<T> {
    if (this.#busy) {
      throw new LaserError(
        "refused",
        "The laser is still busy with the last request.",
      );
    }
    this.#busy = true;
    try {
      return await work();
    } finally {
      this.#busy = false;
    }
  }

  /**
   * Pairs with the laser at an address, which asks for its button: `button` says so to
   * the user, then the pairing waits for the press; the record is kept.
   */
  async pair(
    laser: Pick<FoundLaser, "ip" | "name" | "serial">,
    button: () => void,
  ): Promise<LaserStatus> {
    await this.#alone(async () => {
      const { link, fingerprint } = this.deps.link(laser.ip, null);
      const token = await link.connect("", button);
      link.close();
      const before = this.deps.store.read();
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

  /** Forgets the paired laser. */
  forget(): void {
    this.deps.store.write(null);
    this.#cameras.clear();
  }

  /** The paired laser's record, or a LaserError that asks to pair. */
  #record(): LaserRecord {
    const record = this.deps.store.read();
    if (!record) {
      throw new LaserError("pairing", "No X1 is paired with Promptline yet.");
    }
    return record;
  }

  /** A session with the paired laser for some work, closed afterwards. */
  async #session<T>(
    work: (link: X1Link, record: LaserRecord) => Promise<T>,
  ): Promise<T> {
    const record = this.#record();
    const { link } = this.deps.link(record.ip, record.fingerprint);
    const token = await link.connect(record.token);
    if (token !== record.token) {
      this.deps.store.write({ ...record, token });
    }
    try {
      return await work(link, record);
    } finally {
      link.close();
    }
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
          "transfer",
          `Neither the laser nor xTool Studio has the calibration ${name} of the camera.`,
        );
      }
      files.push(file);
    }
    const made = cameraOf(files[0], files[1]);
    if (typeof made === "string") {
      throw new LaserError(
        "transfer",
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

  /** A photo of a camera, in the light that it wants and with the light put back. */
  async #photo(link: X1Link, camera: BedCamera): Promise<Rgba> {
    const { names, level } = LIGHTS[camera];
    const before = await this.#lights(link, names);
    let bytes: Uint8Array;
    try {
      if (before) {
        await this.#light(
          link,
          names,
          before.map((was) => Math.max(was, level)),
        );
        await this.deps.clock.wait(LIGHT_WAIT);
      }
      const snap = await this.#snap(link, camera);
      if (typeof snap.filename !== "string" || !snap.filename) {
        throw new LaserError("transfer", "The laser took no photo.");
      }
      bytes = await link.download(FILE_TYPE.photo, snap.filename);
    } finally {
      if (before) {
        await this.#light(link, names, before).catch(() => undefined);
      }
    }
    const photo = this.deps.codec.decode(bytes);
    if (!photo) {
      throw new LaserError(
        "transfer",
        "The photo of the laser is no picture that Promptline reads.",
      );
    }
    return photo;
  }

  /** Where the close camera's photo begins on the bed: the laser head's place and the offset. */
  async #nearCorner(link: X1Link, record: LaserRecord): Promise<Point> {
    const place = await link.request("GET", "/v1/project/device/coordinate");
    const [x, y] = [Number(place.x), Number(place.y)];
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      throw new LaserError(
        "transfer",
        "The laser doesn't say where its head is.",
      );
    }
    return [x + record.near[0], y + record.near[1]];
  }

  /** The straight photo of a camera, and where it lies, from a session. */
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
  }> {
    const calibrated = await this.#camera(link, record, camera);
    // The overview camera's whole frame, as xTool Studio shows it, the bed beyond the
    // laser's reach too: its corner lies before the laser's origin by the alignment.
    const corner =
      camera === "near"
        ? await this.#nearCorner(link, record)
        : ([-record.alignment[0], -record.alignment[1]] as Point);
    const photo = await this.#photo(link, camera);
    const model = scaledCamera(calibrated, photo.width, photo.height);
    if (camera === "far") {
      const image = straightened(photo, model, {
        left: 0,
        top: 0,
        width: model.frame.width,
        height: model.frame.height,
        z: record.bedZ - thickness,
        scale: SCALES.far,
      });
      return { image, corner, size: model.frame, model };
    }
    // The close camera's frame runs across the bed: its x along the bed's y, backwards.
    const image = turnedLeft(
      straightened(photo, model, {
        left: 0,
        top: 0,
        width: NEAR_FRAME.height,
        height: NEAR_FRAME.width,
        z: model.boardZ,
        scale: SCALES.near,
      }),
    );
    return { image, corner, size: NEAR_FRAME, model };
  }

  /**
   * A photo of the bed by a camera, made straight for material of a thickness in mm,
   * with the material on it and the zone where objects belong.
   */
  capture(camera: BedCamera, thickness: number): Promise<Capture> {
    return this.#alone(() =>
      this.#session(async (link, record) => {
        const { image, corner, size } = await this.#straight(
          link,
          record,
          camera,
          thickness,
        );
        // Material only within the laser's reach, from the photo's corner.
        const reach = {
          x: -corner[0],
          y: -corner[1],
          width: WORK.width,
          height: WORK.height,
        };
        const found = materialOf(image, SCALES[camera], reach);
        const zone = zoneOf(found.mask, MATERIAL_MARGIN, reach).map((loop) =>
          loop.map(
            ([x, y]): Point => [round(x + corner[0]), round(y + corner[1])],
          ),
        );
        const jpeg = this.deps.codec.jpeg(image);
        return {
          photo: {
            src: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}`,
            x: corner[0],
            y: corner[1],
            width: size.width,
            height: size.height,
            taken: this.deps.now().toISOString(),
            camera,
            thickness,
          },
          zone,
          pieces: summary(found.pieces, corner),
        };
      }),
    );
  }

  /**
   * The distance from the red dot to what lies under the head, in mm, as the X1
   * measures it: measure mode on, the measurement, its result as an event, measure
   * mode off, whatever happens. The head and its V axis may move, so the window asks
   * the user before each measurement (0231). Promptline sends no move of its own.
   */
  measureDistance(): Promise<number> {
    return this.#alone(() =>
      this.#session(async (link) => {
        await link.request("POST", MEASURE_MODE, { data: { action: "on" } });
        try {
          const result = link.nextEvent(isMeasured, MEASURE_TIMEOUT);
          // Where the request fails first, its error counts, and the wait's goes quiet.
          result.catch(() => {});
          await link.request("POST", MEASURE, {
            data: {
              type: "high_precision",
              measurement: { axis: "X", retPos: 0, retSpeed: 0 },
              finish: { action: "NONE" },
            },
            timeout: MEASURE_TIMEOUT,
          });
          const event = await result;
          const data = (
            typeof event.data === "object" && event.data !== null
              ? event.data
              : event
          ) as Record<string, unknown>;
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
        } finally {
          await link
            .request("POST", MEASURE_MODE, { data: { action: "off" } })
            .catch(() => {});
        }
      }),
    );
  }

  /**
   * Aligns the overview camera with the laser by the test cross scored on material of
   * a thickness: finds the crosses, fits their offset and spread, and keeps what they
   * say. Where it finds none, it changes nothing.
   */
  alignCamera(thickness: number): Promise<Alignment> {
    return this.#alone(() =>
      this.#session(async (link, record) => {
        const { image, model, corner } = await this.#straight(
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
            "transfer",
            "No cross of the test stands out on the photo.",
          );
        }
        const [cx, cy, cz] = cameraCentre(model);
        const [ax, ay] = record.alignment;
        const fit = fitted(
          pairs.map(({ expected }) => expected),
          pairs.map(({ found }) => found),
          [cx - ax, cy - ay],
        );
        // The surface lies as much nearer than assumed as the crosses spread more.
        const assumed = record.bedZ - thickness;
        const surface = cz + (assumed - cz) / fit.scale;
        const alignment: Point = [
          round(ax + fit.shift[0] / fit.scale),
          round(ay + fit.shift[1] / fit.scale),
        ];
        const bedZ =
          pairs.length > 1 ? round(surface + thickness) : record.bedZ;
        this.deps.store.write({ ...record, alignment, bedZ });
        return { found: pairs.length, of: CROSSES.length, alignment, bedZ };
      }),
    );
  }
}
