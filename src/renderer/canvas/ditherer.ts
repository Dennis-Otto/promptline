/**
 * Dithering off the page: the dots of a large photo take seconds of plain JavaScript,
 * which a worker computes while the window stays responsive. The page hands it the
 * pixels and the raster and gets the engraved pixels back, in the colours of a
 * material where it asks for them, as the sheet Compare shows them; where no worker
 * starts, or one fails, the page engraves them itself, as before.
 */

import { type Tint, tinted } from "../../shared/document/compare.ts";
import { engrave, type Raster } from "../../shared/document/dither.ts";

/** Engraves pixels as the raster says, now or later, in the colours of a material where given. */
export type Dither = (
  pixels: Uint8Array,
  width: number,
  height: number,
  raster: Raster,
  tint?: Tint,
) => Promise<Uint8Array>;

/** A job for the worker: the pixels of a picture in RGBA and how to engrave them. */
export interface Job {
  readonly id: number;
  readonly pixels: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly raster: Raster;
  /** The colours of the material that the engraving is shown in, opaque; none for the dots alone. */
  readonly tint?: Tint;
}

/** The answer of the worker to a job: the engraved pixels, by the id of the job. */
export interface Answer {
  readonly id: number;
  readonly pixels: Uint8Array;
}

/** What the page needs of a worker: posting a job, and hearing its answers and its failure. */
export interface DitherWorker {
  postMessage(message: Job): void;
  onmessage: ((event: { readonly data: Answer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** The worker's answer to a job, which it computes. */
export function answer(job: Job): Answer {
  const pixels = engrave(job.pixels, job.width, job.height, job.raster);
  return { id: job.id, pixels: job.tint ? tinted(pixels, job.tint) : pixels };
}

/**
 * The dithering of the page: in a worker that it starts at the first job, or on the
 * page where none starts; where the worker fails, the page engraves what waits and
 * what follows itself.
 */
export function ditherer(start: () => DitherWorker): Dither {
  let worker: DitherWorker | null | undefined;
  let next = 1;
  const waiting = new Map<
    number,
    { readonly job: Job; readonly done: (pixels: Uint8Array) => void }
  >();
  const begin = (): DitherWorker | null => {
    try {
      const started = start();
      started.onmessage = ({ data }) => {
        const wait = waiting.get(data.id);
        waiting.delete(data.id);
        wait?.done(data.pixels);
      };
      started.onerror = () => {
        started.terminate();
        worker = null;
        for (const [id, wait] of waiting) {
          waiting.delete(id);
          wait.done(answer(wait.job).pixels);
        }
      };
      return started;
    } catch {
      return null;
    }
  };
  return (pixels, width, height, raster, tint) => {
    if (worker === undefined) {
      worker = begin();
    }
    const job: Job = {
      id: next,
      pixels,
      width,
      height,
      raster,
      ...(tint ? { tint } : {}),
    };
    next += 1;
    if (!worker) {
      return Promise.resolve(answer(job).pixels);
    }
    const running = worker;
    return new Promise((done) => {
      waiting.set(job.id, { job, done });
      running.postMessage(job);
    });
  };
}
