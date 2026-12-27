/**
 * The work on the pixels of pictures, off the page: a worker of its own, with
 * CanvasKit and ONNX Runtime of its own, decodes a picture, draws it at the size that
 * a step needs, engraves it, traces it, crops it, makes its background clear or cuts
 * it to a part, makes it larger by the model tile by tile and by Lanczos, and encodes
 * it, while the window keeps drawing and the chat keeps taking keys; the bar above the
 * canvas hears how far the model came. The page sends the picture and gets the data
 * URLs or the path data back, the same as it made them itself, as the worker runs the
 * same functions on the same CanvasKit. Where no worker starts, or one fails, the page
 * does the work itself, as before.
 */

import {
  bledPatch,
  bleedPixels,
  bleedReach,
} from "../shared/document/bleed.ts";
import type { Area } from "../shared/document/compare.ts";
import type { MadeDepth } from "../shared/document/depth.ts";
import type { Raster } from "../shared/document/dither.ts";
import { type CropArea, pictureSize } from "../shared/document/image.ts";
import type { LayeredOptions } from "../shared/document/layered.ts";
import type { Picture } from "../shared/document/model.ts";
import type { ObjectPatch } from "../shared/document/operations.ts";
import type { Point } from "../shared/document/path-data.ts";
import { encodedUrl, ppiPixels, type Resize } from "../shared/document/ppi.ts";
import {
  modelUpscale,
  type RunTile,
  sharperUpscale,
  upscaleFactor,
} from "../shared/document/sharp-upscale.ts";
import { srcPixels } from "../shared/document/sharpness.ts";
import type { Pixels } from "../shared/png.ts";
import { narrowedTo, widened, widenedTo } from "../shared/wrap/pixels.ts";
import { answer as ditherAnswer } from "./canvas/ditherer.ts";
import {
  type CompareRead,
  clearedPicture,
  clippedPicture,
  compareRead,
  croppedPicture,
  type DepthAsk,
  depthInput,
  depthOf,
  engravePicture,
  engravePictureBy,
  keptPicture,
  ownPixels,
  pictureColors,
  pictureLayers,
  pictureOutline,
  pictureVectorized,
  pixelsUrl,
  type Shown,
  subjectPicture,
  type Vectorized,
  type VectorizeOptions,
} from "./canvas/engrave.ts";
import type { Kit } from "./canvas/kit.ts";
import type { DepthPixels } from "./depth.ts";
import type { Encoded } from "./resize-runner.ts";

/** A piece of work on a picture, and what it needs. */
export type PictureJob =
  | {
      /** The picture engraved as the raster says, at most `most` dots. */
      readonly kind: "engrave";
      readonly picture: Picture;
      readonly raster: Raster;
      readonly lines: number | undefined;
      readonly most: number;
    }
  | {
      /** The part of it that the sheet Compare engraves, read in its dots. */
      readonly kind: "compare";
      readonly picture: Picture;
      readonly raster: Raster;
      readonly lines: number | undefined;
    }
  | {
      /** A part of the picture, in its own mm, engraved again where it is engraved. */
      readonly kind: "crop";
      readonly picture: Picture;
      readonly area: Area;
      readonly lines: number | undefined;
    }
  | {
      /**
       * Its plain background clear, or its subject alone by ISNet's mask, as one black
       * silhouette on white where asked; made larger first where asked, without the
       * clear rim that it leaves with `trim`, engraved again where it is engraved.
       */
      readonly kind: "background";
      readonly picture: Picture;
      readonly tolerance: number;
      readonly upscale: number;
      readonly lines: number | undefined;
      readonly mask?: Float32Array | undefined;
      readonly silhouette?: boolean | undefined;
      readonly trim?: boolean | undefined;
    }
  | {
      /**
       * Whether its background is clear already, as SAM, ISNet or a PNG left it, and
       * where asked its silhouette of its own clear pixels, in its place, or without its
       * clear rim with `trim`, engraved again where it is engraved.
       */
      readonly kind: "kept";
      readonly picture: Picture;
      readonly silhouette: boolean;
      readonly trim?: boolean | undefined;
      readonly lines: number | undefined;
    }
  | {
      /** Its line drawing, pixels of the model of line drawings, in its place, engraved again where it is engraved. */
      readonly kind: "drawn";
      readonly picture: Picture;
      readonly pixels: Pixels;
      readonly lines: number | undefined;
    }
  | {
      /** Cut to closed outlines in mm on the artboard, engraved again where it is engraved. */
      readonly kind: "clip";
      readonly picture: Picture;
      readonly loops: readonly (readonly Point[])[];
      readonly lines: number | undefined;
    }
  | {
      /** Its edge pixels carried outward by a reach in mm. */
      readonly kind: "bleed";
      readonly picture: Picture;
      readonly reach: number;
    }
  | {
      /** Its colours, each as path data. */
      readonly kind: "colors";
      readonly picture: Picture;
      readonly count: number;
      /** The area in mm² below which a shape is a speck and goes; 0 unless given. */
      readonly speck?: number | undefined;
    }
  | {
      /** The outline of what it shows, with its holes where asked. */
      readonly kind: "outline";
      readonly picture: Picture;
      readonly holes: boolean;
    }
  | {
      /** A drawing for the laser. */
      readonly kind: "vectorize";
      readonly picture: Picture;
      readonly options: VectorizeOptions;
    }
  | {
      /** The sheets of a layered picture at a density in pixels per mm. */
      readonly kind: "layers";
      readonly picture: Picture;
      readonly options: LayeredOptions;
      readonly perMm: number;
    }
  | {
      /** What its depth map is made from: the map that the picture model drew, or its pixels for the model. */
      readonly kind: "depth-input";
      readonly picture: Picture;
      readonly ask: DepthAsk;
    }
  | {
      /** Its depth map from the map, as large as the picture, engraved as the raster says. */
      readonly kind: "depth";
      readonly picture: Picture;
      readonly map: DepthPixels;
      readonly ask: DepthAsk;
      readonly raster: Raster;
      readonly lines: number | undefined;
    }
  | {
      /** Made larger by a factor, by the model where asked, engraved again where it is engraved. */
      readonly kind: "upscale";
      readonly picture: Picture;
      readonly factor: number;
      readonly model: boolean;
      readonly lines: number | undefined;
    }
  | {
      /**
       * Made the pixels of 500 PPI from the picture that it came as, `unscaled`: by
       * the model where asked, or what it made of it before, `larger`; engraved again
       * where it is engraved.
       */
      readonly kind: "ppi";
      readonly picture: Picture;
      readonly width: number;
      readonly height: number;
      readonly model: boolean;
      readonly larger: Pixels | undefined;
      readonly lines: number | undefined;
    };

/** A picture made anew, its engraving where it is engraved, and the part of it that it is where its clear rim went. */
export interface Remade {
  readonly src: string;
  readonly engraved: string | null;
  readonly area?: CropArea;
}

/** What each piece of work gives; null where CanvasKit can't, or nothing comes of it. */
export interface PictureResults {
  readonly engrave: string | null;
  readonly compare: CompareRead | null;
  readonly crop: Remade | null;
  readonly background: Remade | null;
  /** "clear" where its background is clear already, no silhouette was asked and no rim goes. */
  readonly kept: Remade | "clear" | null;
  readonly drawn: Remade | null;
  readonly clip: Remade | null;
  readonly bleed: ObjectPatch | null;
  readonly colors: { color: string; d: string }[];
  readonly outline: string | null;
  readonly vectorize: Vectorized | null;
  readonly layers: string[] | null;
  readonly "depth-input":
    | { readonly map: DepthPixels }
    | { readonly pixels: DepthPixels }
    | null;
  readonly depth: MadeDepth | null;
  /** Whether the model was asked but Lanczos made it, as its tiles failed. */
  readonly upscale: (Remade & { readonly local: boolean }) | null;
  /** Whether the model made it sharp, and what the model made four times larger, to keep. */
  readonly ppi:
    | (Remade & {
        readonly sharp: boolean;
        readonly larger: Pixels | undefined;
      })
    | null;
}

/** What a kind of work gives. */
export type PictureResult<
  Kind extends PictureJob["kind"] = PictureJob["kind"],
> = PictureResults[Kind];

/** What the work on pictures needs: CanvasKit, the browser's decoding and encoding, Lanczos and the model. */
export interface PictureTools {
  readonly kit: Kit;
  /** The pixels of a picture of a data URL at a size, decoded by the browser; null where it can't. */
  decode(src: string, width: number, height: number): Promise<Pixels | null>;
  readonly resize: Resize;
  /** The pixels encoded, a JPEG where opaque, else a PNG; null where it can't. */
  encode(pixels: Pixels): Promise<Encoded | null>;
  /** The model, tile by tile; none where it can't come. */
  readonly run?: RunTile | undefined;
  /** How many tiles the model takes at once. */
  readonly lanes?: number | undefined;
  /** Hears how many of how many tiles the model did. */
  progress(done: number, total: number): void;
}

/** The dots of an engraving made here, as the worker of the dithering makes them. */
const ditherHere = (
  pixels: Uint8Array,
  width: number,
  height: number,
  raster: Raster,
) =>
  Promise.resolve(
    ditherAnswer({ id: 0, pixels, width, height, raster }).pixels,
  );

/** The picture as if it had come as `src`, its size as given, without what it came as. */
function cameAs(
  picture: Picture,
  src: string,
  size?: { readonly width: number; readonly height: number },
): Picture {
  const { original: _original, ...rest } = picture;
  return { ...rest, src, ...size };
}

/** A picture made anew, engraved again where it is engraved. */
function remade(
  kit: Kit,
  picture: Picture,
  src: string,
  lines: number | undefined,
  size?: { readonly width: number; readonly height: number },
): Remade {
  return {
    src,
    engraved: picture.raster
      ? engravePicture(kit, cameAs(picture, src, size), picture.raster, lines)
      : null,
  };
}

/** As remade, of a picture whose clear rim may have gone. */
function shownRemade(
  kit: Kit,
  picture: Picture,
  { src, area }: Shown,
  lines: number | undefined,
): Remade {
  const made = remade(kit, picture, src, lines, area && sizeOf(area));
  return area ? { ...made, area } : made;
}

/** The size alone of an area, as a picture takes it. */
const sizeOf = ({ width, height }: Area) => ({ width, height });

/** A picture brought to 500 PPI from what it came as, engraved again where it is engraved. */
async function ppiMade(
  job: Extract<PictureJob, { kind: "ppi" }>,
  tools: PictureTools,
): Promise<PictureResults["ppi"]> {
  const { kit } = tools;
  const unscaled = job.picture.unscaled as string;
  const { original: _original, ...rest } = job.picture;
  // Its pixels decoded by the browser, not by CanvasKit in its memory.
  const size = srcPixels(unscaled, pictureSize);
  const pixels =
    (size && (await tools.decode(unscaled, size.width, size.height))) ??
    ownPixels(kit, { ...rest, src: unscaled });
  if (!pixels) {
    return null;
  }
  tools.progress(0, 0);
  // Round a cup, with what lies beyond its ends, so that they stay joined.
  const wraps = job.picture.wraps === true;
  const made = await ppiPixels(
    wraps ? widened(pixels) : pixels,
    {
      width: wraps ? widenedTo(pixels.width, job.width) : job.width,
      height: job.height,
    },
    {
      resize: tools.resize,
      run: job.model ? tools.run : undefined,
      lanes: tools.lanes,
      larger: job.larger,
      progress: tools.progress,
    },
  );
  const encoded = await tools.encode(
    wraps ? narrowedTo(made.pixels, job.width) : made.pixels,
  );
  if (!encoded) {
    return null;
  }
  const src = encodedUrl(encoded.bytes, encoded.type);
  return {
    src,
    engraved: job.picture.raster
      ? engravePicture(kit, { ...rest, src }, job.picture.raster, job.lines)
      : null,
    sharp: made.method === "model",
    larger: made.larger,
  };
}

/** A picture made larger and sharp, by the model where asked, else, or where it failed, by Lanczos. */
async function upscaleMade(
  job: Extract<PictureJob, { kind: "upscale" }>,
  tools: PictureTools,
): Promise<PictureResults["upscale"]> {
  const { picture } = job;
  const pixels = ownPixels(tools.kit, picture);
  if (!pixels) {
    return null;
  }
  const factor = upscaleFactor(pixels.width, pixels.height, job.factor);
  if (factor < 2) {
    return null;
  }
  const from = picture.wraps ? widened(pixels) : pixels;
  const made =
    job.model && tools.run
      ? await modelUpscale(from, factor, tools.run, tools.progress, tools.lanes)
      : null;
  const larger = made ?? sharperUpscale(from, factor);
  const src = pixelsUrl(
    tools.kit,
    picture.wraps ? narrowedTo(larger, pixels.width * factor) : larger,
  );
  return src
    ? { ...remade(tools.kit, picture, src, job.lines), local: !made }
    : null;
}

/** The work on a picture done, with the tools given: the result of its kind. */
export function pictureWorkDone<Job extends PictureJob>(
  job: Job,
  tools: PictureTools,
): Promise<PictureResult<Job["kind"]>> {
  return workDone(job, tools) as Promise<PictureResult<Job["kind"]>>;
}

async function workDone(
  job: PictureJob,
  tools: PictureTools,
): Promise<PictureResult> {
  const { kit } = tools;
  const { picture } = job;
  switch (job.kind) {
    case "engrave":
      return engravePictureBy(
        ditherHere,
        kit,
        picture,
        job.raster,
        job.lines,
        job.most,
      );
    case "compare":
      return compareRead(kit, picture, job.raster, job.lines);
    case "crop": {
      const cropped = croppedPicture(kit, picture, job.area);
      return cropped
        ? remade(kit, picture, cropped, job.lines, sizeOf(job.area))
        : null;
    }
    case "background": {
      const cleared = job.mask
        ? subjectPicture(
            kit,
            picture,
            job.mask,
            job.upscale,
            job.silhouette ?? false,
            job.trim,
          )
        : clearedPicture(kit, picture, job.tolerance, job.upscale, job.trim);
      return cleared ? shownRemade(kit, picture, cleared, job.lines) : null;
    }
    case "kept": {
      const kept = keptPicture(kit, picture, job.silhouette, job.trim);
      if (kept === true) {
        return "clear";
      }
      return kept ? shownRemade(kit, picture, kept, job.lines) : null;
    }
    case "drawn": {
      const src = pixelsUrl(kit, job.pixels);
      return src ? remade(kit, picture, src, job.lines) : null;
    }
    case "clip": {
      const clipped = clippedPicture(kit, picture, job.loops);
      return clipped && clipped.shown > 0
        ? remade(kit, picture, clipped.src, job.lines)
        : null;
    }
    case "bleed": {
      const own = ownPixels(kit, picture);
      if (!own) {
        return null;
      }
      const pixels = bleedReach(picture, own.width, job.reach);
      const src = pixelsUrl(
        kit,
        bleedPixels(own.rgba, own.width, own.height, pixels),
      );
      return src ? bledPatch(picture, own, pixels, src) : null;
    }
    case "colors":
      return pictureColors(kit, picture, job.count, job.speck);
    case "outline":
      return pictureOutline(kit, picture, job.holes);
    case "vectorize":
      return pictureVectorized(kit, picture, job.options);
    case "layers":
      return pictureLayers(kit, picture, job.options, job.perMm);
    case "depth-input":
      return depthInput(kit, picture, job.ask);
    case "depth":
      return depthOf(
        ditherHere,
        kit,
        picture,
        job.map,
        job.ask,
        job.raster,
        job.lines,
      );
    case "upscale":
      return upscaleMade(job, tools);
    case "ppi":
      return ppiMade(job, tools);
  }
}

/** A message to the worker: the model that makes pictures sharp, or a piece of work. */
export type PictureMessage =
  | { readonly type: "model"; readonly bytes: Uint8Array }
  | { readonly type: "job"; readonly id: number; readonly job: PictureJob };

/** The worker's answer to a piece of work: how far the model came, what it gave, or why it failed. */
export type PictureReply =
  | { readonly id: number; readonly progress: readonly [number, number] }
  | { readonly id: number; readonly result: PictureResult }
  | { readonly id: number; readonly error: string };

/**
 * The buffers of a piece of work or of its answer that move between the page and the
 * worker, not copied: the model, what the model made four times larger, and the
 * pixels that a depth map is made from.
 */
export function picturesMoved(
  value: PictureMessage | PictureReply,
): ArrayBuffer[] {
  if ("bytes" in value) {
    return [value.bytes.buffer as ArrayBuffer];
  }
  if ("job" in value) {
    return value.job.kind === "ppi" && value.job.larger
      ? [value.job.larger.rgba.buffer as ArrayBuffer]
      : [];
  }
  const result =
    "result" in value &&
    typeof value.result === "object" &&
    value.result !== null &&
    !Array.isArray(value.result)
      ? (value.result as {
          readonly larger?: Pixels | undefined;
          readonly map?: Pixels;
          readonly pixels?: Pixels;
        })
      : null;
  const pixels = result?.larger ?? result?.map ?? result?.pixels;
  return pixels ? [pixels.rgba.buffer as ArrayBuffer] : [];
}

/** The worker's answer to a piece of work, with the tools of the worker; it hears how far the model came. */
export async function answerPicture(
  message: Extract<PictureMessage, { type: "job" }>,
  tools: Omit<PictureTools, "progress">,
  heard: (reply: PictureReply) => void,
): Promise<PictureReply> {
  try {
    return {
      id: message.id,
      result: await pictureWorkDone(message.job, {
        ...tools,
        progress: (done, total) =>
          heard({ id: message.id, progress: [done, total] }),
      }),
    };
  } catch (error) {
    return {
      id: message.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the page needs of a worker: posting to it, and hearing its answers and its failure. */
export interface PictureWorker {
  postMessage(message: PictureMessage, transfer?: Transferable[]): void;
  onmessage: ((event: { readonly data: PictureReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** Does a piece of work on a picture; `progress` hears how many of how many tiles the model did. */
export type PictureWork = (<Job extends PictureJob>(
  job: Job,
  progress?: (done: number, total: number) => void,
) => Promise<PictureResult<Job["kind"]>>) & {
  /**
   * Starts the worker where none runs, for a piece of work that will likely come, so
   * that CanvasKit is loaded and compiled by then; it ends a while later without one.
   */
  readonly warm: () => void;
};

/** How the page does a piece of work itself, where no worker does it. */
export type PictureHere = (
  job: PictureJob,
  progress: (done: number, total: number) => void,
) => Promise<PictureResult>;

/** How long the worker stays after the last piece of work, in ms, before it gives its memory back. */
export const PICTURE_IDLE = 60_000;

/** How often a worker may fail before the page does all the work itself. */
export const PICTURE_FAILURES = 2;

/**
 * The work on the pictures of the page, by a worker that it starts at the first piece,
 * or earlier where warm() expects one, and ends a while after the last, with the model
 * that makes pictures sharp where a piece asks for it, given to each worker once. Where the worker can't do a piece, the
 * page does it; where the worker fails, the page does what waits, and the next piece
 * starts a new one, until workers failed PICTURE_FAILURES times.
 */
export function pictureWork(
  start: () => PictureWorker,
  here: PictureHere,
  model: () => Promise<Uint8Array | null> = () => Promise.resolve(null),
  idle = PICTURE_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): PictureWork {
  let worker: PictureWorker | null = null;
  // The model given to the worker, or on its way to it.
  let modelled: Promise<void> | null = null;
  let failures = 0;
  let next = 1;
  let timer: unknown = null;
  const waiting = new Map<
    number,
    {
      readonly job: PictureJob;
      readonly progress: (done: number, total: number) => void;
      readonly done: (result: PictureResult | Promise<PictureResult>) => void;
    }
  >();
  // The page does a piece itself; what the model made before went to the worker with it.
  const instead = (
    job: PictureJob,
    progress: (done: number, total: number) => void,
  ) =>
    here(
      job.kind === "ppi" && job.larger?.rgba.byteLength === 0
        ? { ...job, larger: undefined }
        : job,
      progress,
    );
  const end = () => {
    worker?.terminate();
    worker = null;
    modelled = null;
  };
  const rest = () => {
    if (waiting.size === 0) {
      timer = wait(() => {
        timer = null;
        end();
      }, idle);
    }
  };
  const begin = (): PictureWorker | null => {
    let started: PictureWorker;
    try {
      started = start();
    } catch {
      failures = PICTURE_FAILURES;
      return null;
    }
    started.onmessage = ({ data }) => {
      const asked = waiting.get(data.id);
      if (!asked) {
        return;
      }
      if ("progress" in data) {
        asked.progress(data.progress[0], data.progress[1]);
        return;
      }
      waiting.delete(data.id);
      // What the worker couldn't do, the page does.
      asked.done(
        "result" in data ? data.result : instead(asked.job, asked.progress),
      );
      rest();
    };
    started.onerror = () => {
      failures += 1;
      end();
      for (const [id, asked] of waiting) {
        waiting.delete(id);
        asked.done(instead(asked.job, asked.progress));
      }
    };
    return started;
  };
  /** Gives the worker the model once, where the piece asks for it and the model came. */
  const withModel = (running: PictureWorker, job: PictureJob) => {
    if (!((job.kind === "ppi" || job.kind === "upscale") && job.model)) {
      return Promise.resolve();
    }
    modelled ??= model().then((bytes) => {
      if (!bytes) {
        modelled = null;
      } else if (worker === running) {
        running.postMessage({ type: "model", bytes }, [
          bytes.buffer as ArrayBuffer,
        ]);
      }
    });
    return modelled;
  };
  /** The worker, started where none runs, its time to end put off. */
  const awake = () => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    if (!worker && failures < PICTURE_FAILURES) {
      worker = begin();
    }
    return worker;
  };
  const work = async (
    job: PictureJob,
    progress: (done: number, total: number) => void = () => {},
  ) => {
    const running = awake();
    if (!running) {
      return here(job, progress);
    }
    await withModel(running, job);
    if (worker !== running) {
      // The worker failed while the model came.
      return here(job, progress);
    }
    const id = next;
    next += 1;
    const message: PictureMessage = { type: "job", id, job };
    return new Promise<PictureResult>((done) => {
      waiting.set(id, { job, progress, done });
      running.postMessage(message, picturesMoved(message));
    });
  };
  return Object.assign(work, {
    warm: () => {
      if (awake()) {
        rest();
      }
    },
  }) as PictureWork;
}
