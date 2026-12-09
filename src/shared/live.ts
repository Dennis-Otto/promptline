/**
 * The live video of the X1's cameras, as Promptline shows it. The laser sends H.264 in
 * Annex B, one access unit to a message, without timestamps: its sequence and picture
 * parameter sets once, at the start of the video, then a picture that a decoder can
 * start at (an IDR) about every second and the pictures between that build on it.
 * Here are what the main process and the window share of it: what a unit holds, the
 * parameter sets put in front of every IDR, as a viewer that joins late needs them;
 * which units a decoder takes after a gap; the newest picture alone; the pictures a
 * second; how the live video stands; and which camera the window wants live.
 */
import type { BedCamera } from "./document/bed.ts";

/** The kinds of NAL units that matter here: a slice of an IDR picture, and the parameter sets. */
export const NAL = { idr: 5, sps: 7, pps: 8 } as const;

/**
 * The kinds of the NAL units at the start of an access unit in Annex B, up to its first
 * slice: the parameter sets come before the slices, and the first slice says whether
 * the picture is an IDR. A start code never occurs within a unit, as H.264 escapes it.
 */
export function nalTypes(unit: Uint8Array): Set<number> {
  const types = new Set<number>();
  for (let at = 0; at + 3 < unit.length; at += 1) {
    if (unit[at] !== 0 || unit[at + 1] !== 0 || unit[at + 2] !== 1) {
      continue;
    }
    const type = (unit[at + 3] as number) & 0x1f;
    types.add(type);
    // A slice, 1 to 5: what follows is its data.
    if (type >= 1 && type <= 5) {
      break;
    }
    at += 3;
  }
  return types;
}

/** Whether a decoder can start at an access unit: an IDR with its parameter sets in front. */
export function startsVideo(unit: Uint8Array): boolean {
  const types = nalTypes(unit);
  return types.has(NAL.idr) && types.has(NAL.sps);
}

/**
 * The name of the codec of the sequence parameter set in an access unit, as WebCodecs
 * takes it, such as avc1.640028 for the High profile at level 4.0; null without one.
 */
export function codecOf(unit: Uint8Array): string | null {
  for (let at = 0; at + 6 < unit.length; at += 1) {
    if (
      unit[at] === 0 &&
      unit[at + 1] === 0 &&
      unit[at + 2] === 1 &&
      ((unit[at + 3] as number) & 0x1f) === NAL.sps
    ) {
      const hex = (byte: number) => byte.toString(16).padStart(2, "0");
      return `avc1.${hex(unit[at + 4] as number)}${hex(unit[at + 5] as number)}${hex(unit[at + 6] as number)}`;
    }
  }
  return null;
}

/**
 * The parameter sets of a video, kept from the start and put in front of every IDR
 * that comes without them, as ha-xtool's stream source does since its pull request
 * #95 (thecodingdad/ha-xtool): the X1 sends them only once, in a unit of their own,
 * so that a viewer who joins at a later IDR could decode nothing.
 */
export class ParameterSets {
  #sets: Uint8Array | null = null;

  /**
   * The unit as a viewer gets it: null for the parameter sets alone, which wait for the
   * next IDR; an IDR without them, with them in front; any other unit as it came.
   */
  pass(unit: Uint8Array): Uint8Array | null {
    const types = nalTypes(unit);
    if (types.has(NAL.sps) && !types.has(NAL.idr)) {
      this.#sets = unit;
      return null;
    }
    if (types.has(NAL.idr) && !types.has(NAL.sps) && this.#sets) {
      const joined = new Uint8Array(this.#sets.length + unit.length);
      joined.set(this.#sets);
      joined.set(unit, this.#sets.length);
      return joined;
    }
    return unit;
  }
}

/** An access unit of the live video as the window gets it: its number, its camera, and whether a decoder can start at it. */
export interface LiveUnit {
  readonly n: number;
  readonly camera: BedCamera;
  readonly key: boolean;
  readonly unit: Uint8Array;
}

/** How many units a decoder may have waiting before the window skips to the next key picture. */
export const DECODER_QUEUE = 3;

/**
 * Which units the decoder of the window takes: from a key picture on, and again only
 * from the next key picture after a gap in the numbers, after a new camera, or where
 * the decoder falls behind. Between, a picture that builds on one never decoded would
 * only show garbage.
 */
export class KeyGate {
  #next = -1;
  #camera: BedCamera | null = null;
  #waiting = true;

  /** Whether the decoder takes the unit, as many wait in it already. */
  take(unit: Omit<LiveUnit, "unit">, waiting = 0): boolean {
    if (
      unit.n !== this.#next ||
      unit.camera !== this.#camera ||
      waiting > DECODER_QUEUE
    ) {
      this.#waiting = true;
    }
    this.#next = unit.n + 1;
    this.#camera = unit.camera;
    if (unit.key) {
      this.#waiting = false;
    }
    return !this.#waiting;
  }

  /** Waits for a key picture again, as after the decoder failed. */
  reset(): void {
    this.#waiting = true;
  }
}

/** Something that frees what it holds, such as a decoded picture. */
export interface Closable {
  close(): void;
}

/**
 * The newest picture alone: a newer one frees the one before that wasn't shown yet,
 * so that a window that draws late shows what the camera sees now and keeps no queue.
 */
export class Newest<T extends Closable> {
  #frame: T | null = null;

  /** A picture that the decoder gave; true where it replaced one not shown. */
  put(frame: T): boolean {
    const replaced = this.#frame !== null;
    this.#frame?.close();
    this.#frame = frame;
    return replaced;
  }

  /** The newest picture, to show and then close; null where none came since. */
  take(): T | null {
    const frame = this.#frame;
    this.#frame = null;
    return frame;
  }

  /** Frees the picture that waits. */
  clear(): void {
    this.#frame?.close();
    this.#frame = null;
  }
}

/** How many pictures came in the last second, as the live mark shows it. */
export class Rate {
  #times: number[] = [];

  /** A picture shown at a time in ms. */
  tick(now: number): void {
    this.#times.push(now);
    this.#drop(now);
  }

  /** The pictures of the last second before a time in ms. */
  perSecond(now: number): number {
    this.#drop(now);
    return this.#times.length;
  }

  #drop(now: number): void {
    while ((this.#times[0] as number) <= now - 1000) {
      this.#times.shift();
    }
  }
}

/**
 * How the live video stands:
 * - off: nobody watches;
 * - starting: it connects, or waits for the first picture;
 * - live: pictures come;
 * - paused: the laser takes a photo or measures, after which the video goes on;
 * - elsewhere: another client shows the X1's video, such as Home Assistant or xTool
 *   Studio, which refused it or took it over; it starts again when the user asks;
 * - unavailable: the X1 is off, out of reach or not paired.
 */
export const LIVE_STATES = [
  "off",
  "starting",
  "live",
  "paused",
  "elsewhere",
  "unavailable",
] as const;
export type LiveState = (typeof LIVE_STATES)[number];

/**
 * Where the picture of a camera lies on the bed: its frame in mm from the laser's
 * origin, and a grid over it, columns × rows cells, which says for each of its points
 * where it lies in the frame, in mm from its corner, and where in the raw picture, as
 * fractions of its width and height. The window draws the picture straight on this
 * grid, as the photo is made straight.
 */
export interface LivePlace {
  readonly camera: BedCamera;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly columns: number;
  readonly rows: number;
  /** x and y in mm of each point, row by row. */
  readonly points: readonly number[];
  /** u and v of each point, 0 to 1 across the raw picture. */
  readonly uv: readonly number[];
}

/** How the live video stands, for which camera, and where its picture lies once it is known. */
export interface LiveStatus {
  readonly state: LiveState;
  readonly camera: BedCamera | null;
  readonly place?: LivePlace | null | undefined;
  /** What the laser said, where it refused or failed. */
  readonly detail?: string | undefined;
}

export const LIVE_OFF: LiveStatus = { state: "off", camera: null };

/** Who watches the live video in the window, and whether the window is seen. */
export interface LiveViewers {
  /** Whether an X1 is paired. */
  readonly paired: boolean;
  /** Whether the window is seen: not hidden or minimised. */
  readonly visible: boolean;
  /** Whether the canvas shows the video under the drawing. */
  readonly canvas: boolean;
  /** Whether the sheet of the devices shows its live picture. */
  readonly sheet: boolean;
  /** The camera chosen: one at a time, as the X1 sends one. */
  readonly camera: BedCamera;
}

/**
 * The camera whose video the window wants, or null where nothing that is seen shows it:
 * no video runs for a hidden window, a closed sheet or a canvas without it.
 */
export function liveWanted(viewers: LiveViewers): BedCamera | null {
  return viewers.paired && viewers.visible && (viewers.canvas || viewers.sheet)
    ? viewers.camera
    : null;
}

/** How long the window may go without a pointer or a key before the live video stops by itself, in ms. */
export const LIVE_IDLE = 10 * 60 * 1000;

/** Whether the live video has gone unwatched long enough to stop, since the last pointer or key. */
export function liveIdle(lastInput: number, now: number): boolean {
  return now - lastInput >= LIVE_IDLE;
}
