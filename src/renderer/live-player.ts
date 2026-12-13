/**
 * What the worker of the live video does with its units, apart from the page: it
 * checks that this computer decodes the camera's H.264 (VideoDecoder.isConfigSupported),
 * decodes each unit with WebCodecs, skipping to the next picture to start at (an IDR)
 * after a gap or where the decoder falls behind, and keeps only the newest picture
 * until the next frame of the screen draws it, never a growing queue. It counts the
 * pictures a second for the status, and makes the mesh that lays a picture straight on
 * the bed. The decoder, the timer and the drawing come from outside, so that the tests
 * run it without WebCodecs; live/index.ts gives it the real ones.
 */
import type { BedCamera } from "../shared/document/bed.ts";
import {
  type Closable,
  codecOf,
  KeyGate,
  type LivePlace,
  type LiveUnit,
  Newest,
  Rate,
} from "../shared/live.ts";
import { type LiveStats, layerSize } from "./live-frame.ts";

/** What the player takes of a VideoDecoder. */
export interface Decoder {
  readonly state: string;
  readonly decodeQueueSize: number;
  configure(config: { codec: string; optimizeForLatency: boolean }): void;
  decode(chunk: unknown): void;
  reset(): void;
  close(): void;
}

/** What the player takes of a VideoFrame. */
export interface Frame extends Closable {
  readonly timestamp: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
}

/** What the worker tells the page: how the pictures come, and which the canvas shows. */
export interface PlayerReport {
  readonly stats: LiveStats;
  /** Whether this computer can't decode the video. */
  readonly unsupported: boolean;
}

export interface PlayerDeps<F extends Frame> {
  decoder(output: (frame: F) => void, error: (error: unknown) => void): Decoder;
  /** An EncodedVideoChunk of a unit. */
  chunk(init: {
    type: "key" | "delta";
    timestamp: number;
    data: Uint8Array;
  }): unknown;
  /** Whether this computer decodes the codec, such as avc1.640028. */
  supported(codec: string): Promise<boolean>;
  /** Runs at the next frame of the screen. */
  schedule(run: () => void): void;
  /** Draws a picture of a camera, which the player closes after. */
  show(frame: F, camera: BedCamera): void;
  now(): number;
  tell(report: PlayerReport): void;
}

/** The time of a picture in the decoder, in µs: about 20 a second, as the far camera sends. */
export const FRAME_TIME = 50_000;

/** The units that wait while the player checks a codec; more wait for the next IDR. */
export const HELD = 30;

/** How often at most the worker tells the page how the pictures come, in ms. */
export const TELL_GAP = 500;

/** A decoded picture and the camera that took it. */
interface Shown<F extends Frame> extends Closable {
  readonly frame: F;
  readonly camera: BedCamera;
}

export class LivePlayer<F extends Frame> {
  readonly #gate = new KeyGate();
  readonly #newest = new Newest<Shown<F>>();
  #rate = new Rate();
  #decoder: Decoder | null = null;
  // The codec that the decoder takes now, and the one being checked.
  #codec: string | null = null;
  #checking: string | null = null;
  #held: LiveUnit[] = [];
  #unsupported = false;
  // The codec that this computer can't decode, which the player asks about once.
  #refused: string | null = null;
  // The camera of each picture in the decoder, by its time.
  readonly #cameras = new Map<number, BedCamera>();
  #frames = 0;
  #dropped = 0;
  #last: { camera: BedCamera; width: number; height: number } | null = null;
  #due = false;
  #told = "";
  #toldAt = Number.NEGATIVE_INFINITY;
  private readonly deps: PlayerDeps<F>;

  constructor(deps: PlayerDeps<F>) {
    this.deps = deps;
  }

  /** A unit of the video from the main process. */
  unit(unit: LiveUnit): void {
    if (this.#checking !== null) {
      if (this.#held.length < HELD) {
        this.#held.push(unit);
      } else {
        this.#dropped += 1;
      }
      return;
    }
    const codec = unit.key ? codecOf(unit.unit) : null;
    if (codec !== null && codec !== this.#codec && codec !== this.#refused) {
      this.#check(codec, unit);
      return;
    }
    this.#decode(unit);
  }

  /** How the pictures come now. */
  stats(): LiveStats {
    const last = this.#last;
    return {
      fps: Math.round(this.#rate.perSecond(this.deps.now())),
      frames: this.#frames,
      dropped: this.#dropped,
      camera: last?.camera ?? null,
      width: last?.width ?? 0,
      height: last?.height ?? 0,
    };
  }

  /** Tells the page how the pictures come, where that changed, such as the pictures a second falling once they stop. */
  tick(): void {
    this.#tell(true);
  }

  /** Forgets the video, as it stopped: the next one starts at its first IDR. */
  reset(): void {
    this.#newest.clear();
    this.#gate.reset();
    this.#cameras.clear();
    this.#held = [];
    this.#checking = null;
    this.#rate = new Rate();
    this.#frames = 0;
    this.#dropped = 0;
    this.#last = null;
    if (this.#decoder && this.#decoder.state !== "closed") {
      this.#decoder.reset();
    }
    // A reset decoder takes its codec again.
    this.#codec = null;
    this.#tell(true);
  }

  /** Lets the decoder go, as the worker ends. */
  close(): void {
    this.reset();
    this.#decoder?.close();
    this.#decoder = null;
  }

  #check(codec: string, unit: LiveUnit): void {
    this.#checking = codec;
    this.#held = [unit];
    void this.deps.supported(codec).then((ok) => {
      if (this.#checking !== codec) {
        return;
      }
      const held = this.#held;
      this.#checking = null;
      this.#held = [];
      this.#unsupported = !ok;
      if (!ok) {
        this.#refused = codec;
        this.#dropped += held.length;
        this.#tell(true);
        return;
      }
      this.#open(codec);
      for (const each of held) {
        this.#decode(each);
      }
    });
  }

  #open(codec: string): void {
    if (!this.#decoder || this.#decoder.state === "closed") {
      this.#decoder = this.deps.decoder(
        (frame) => this.#output(frame),
        () => this.#failed(),
      );
    }
    this.#decoder.configure({ codec, optimizeForLatency: true });
    this.#codec = codec;
    this.#gate.reset();
    this.#cameras.clear();
  }

  #decode(unit: LiveUnit): void {
    const decoder = this.#decoder;
    if (
      !decoder ||
      this.#codec === null ||
      !this.#gate.take(unit, decoder.decodeQueueSize)
    ) {
      this.#dropped += 1;
      return;
    }
    const timestamp = unit.n * FRAME_TIME;
    this.#cameras.set(timestamp, unit.camera);
    decoder.decode(
      this.deps.chunk({
        type: unit.key ? "key" : "delta",
        timestamp,
        data: unit.unit,
      }),
    );
  }

  /** The decoder failed, as on a broken unit: a new one starts at the next IDR. */
  #failed(): void {
    this.#codec = null;
    this.#decoder = null;
    this.#gate.reset();
    this.#cameras.clear();
  }

  #output(frame: F): void {
    const camera = this.#cameras.get(frame.timestamp);
    this.#cameras.delete(frame.timestamp);
    if (camera === undefined) {
      frame.close();
      return;
    }
    if (this.#newest.put({ frame, camera, close: () => frame.close() })) {
      this.#dropped += 1;
    }
    if (!this.#due) {
      this.#due = true;
      this.deps.schedule(() => this.#draw());
    }
  }

  #draw(): void {
    this.#due = false;
    const shown = this.#newest.take();
    if (!shown) {
      return;
    }
    // Its size before it closes, as a closed VideoFrame has none.
    const last = {
      camera: shown.camera,
      width: shown.frame.displayWidth,
      height: shown.frame.displayHeight,
    };
    try {
      this.deps.show(shown.frame, shown.camera);
    } finally {
      shown.close();
    }
    this.#rate.tick(this.deps.now());
    this.#frames += 1;
    this.#last = last;
    this.#tell(this.#frames === 1);
  }

  #tell(force: boolean): void {
    const now = this.deps.now();
    if (!force && now - this.#toldAt < TELL_GAP) {
      return;
    }
    const report: PlayerReport = {
      stats: this.stats(),
      unsupported: this.#unsupported,
    };
    const said = JSON.stringify(report);
    if (said === this.#told) {
      return;
    }
    this.#told = said;
    this.#toldAt = now;
    this.deps.tell(report);
  }
}

/** The triangles that lay a picture straight on the bed, for WebGL. */
export interface Mesh {
  /** The corners in the coordinates of the clip, -1 to 1, y up. */
  readonly positions: Float32Array;
  /** Where each corner takes its colour in the picture, 0 to 1 from its top left. */
  readonly uv: Float32Array;
  readonly indices: Uint16Array;
  /** The size of the layer, in its pixels. */
  readonly width: number;
  readonly height: number;
}

/** The mesh of a place of the picture on the bed: two triangles to a cell of its grid. */
export function meshOf(place: LivePlace): Mesh {
  const columns = place.columns + 1;
  const count = columns * (place.rows + 1);
  const positions = new Float32Array(count * 2);
  for (let at = 0; at < count; at += 1) {
    positions[at * 2] =
      ((place.points[at * 2] as number) / place.width) * 2 - 1;
    positions[at * 2 + 1] =
      1 - ((place.points[at * 2 + 1] as number) / place.height) * 2;
  }
  const indices = new Uint16Array(place.columns * place.rows * 6);
  let next = 0;
  for (let row = 0; row < place.rows; row += 1) {
    for (let column = 0; column < place.columns; column += 1) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.set([a, b, c, b, d, c], next);
      next += 6;
    }
  }
  return {
    positions,
    uv: Float32Array.from(place.uv),
    indices,
    ...layerSize(place),
  };
}

/** The camera that the canvas and the sheet show live, each or none. */
export interface LiveShows {
  /** Whether the canvas shows the picture of the place on the bed. */
  readonly bed: boolean;
  /** The camera of the sheet's picture; null where the sheet shows none. */
  readonly picture: BedCamera | null;
}

/**
 * Where a picture of a camera goes: onto the bed where the canvas shows the video and
 * the place is of its camera; into the sheet where it shows that camera.
 */
export function targetsOf(
  camera: BedCamera,
  shows: LiveShows,
  place: LivePlace | null,
): { bed: boolean; picture: boolean } {
  return {
    bed: shows.bed && place?.camera === camera,
    picture: shows.picture === camera,
  };
}

/** What the page tells the worker of the live video. */
export type LiveMessage =
  /** The port that the units of the video come on, from the main process. */
  | { readonly kind: "port"; readonly port: unknown }
  /** The layer of the canvas, and the picture of the sheet, each once. */
  | { readonly kind: "bed"; readonly canvas: unknown }
  | { readonly kind: "picture"; readonly canvas: unknown }
  /** Where the picture lies on the bed, as the main process works it out. */
  | { readonly kind: "place"; readonly place: LivePlace | null }
  | { readonly kind: "shows"; readonly shows: LiveShows }
  /** Whether a phone that plays no video wants still pictures, sent back on the port. */
  | { readonly kind: "frames"; readonly on: boolean }
  /** Whether the picture of the sheet is zoomed or over the whole screen, and so drawn as large as the camera's own. */
  | { readonly kind: "sharp"; readonly on: boolean }
  /** The video stopped. */
  | { readonly kind: "reset" };

/** What the worker tells the page. */
export type LiveAnswer =
  | ({ readonly kind: "report" } & PlayerReport)
  /** The camera whose picture the layer of the canvas shows now, or none. */
  | { readonly kind: "drawn"; readonly camera: BedCamera | null }
  /** A small still of a camera's last pictures, as a data URL of JPEG, for when another camera is live. */
  | {
      readonly kind: "still";
      readonly camera: BedCamera;
      readonly src: string;
    };

/** The size of the stills, and how often a camera's still follows its video, in ms. */
export const STILL = { width: 320, height: 180, every: 2000 } as const;

/**
 * The still pictures for a phone that plays no video: about ten a second, the far
 * camera's 640 × 360, the close camera's turned a quarter, 360 × 640, as JPEG.
 */
export const PHONE_STILL = { every: 100, long: 640, short: 360, quality: 0.7 };

/** The box of a phone's still picture of a camera: lying, or standing where the camera is turned. */
export function phoneStillBox(camera: BedCamera): {
  readonly width: number;
  readonly height: number;
} {
  return camera === "near"
    ? { width: PHONE_STILL.short, height: PHONE_STILL.long }
    : { width: PHONE_STILL.long, height: PHONE_STILL.short };
}
