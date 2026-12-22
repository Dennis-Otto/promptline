/**
 * The picture of the artboard that an export takes, drawn and encoded as PNG off the
 * page: a large drawing of pictures at 500 PPI took the page 7 to 9 s to decode, draw
 * and encode at 300 dpi, while the window stood still. A worker with CanvasKit of its
 * own, the build that the page has, draws it now with the page's own code, byte for
 * byte as the page drew it, and gives its memory back a while after the last one.
 * Where no worker starts, or one fails, the page draws it itself, as before.
 */
import type { Look } from "../shared/document/look.ts";
import type { Document } from "../shared/document/model.ts";
import type { PictureView } from "../shared/geometry-request.ts";
import type { Kit } from "./canvas/kit.ts";
import { rasterize } from "./canvas/raster.ts";

/**
 * A picture for the worker: the document, its density and the part and way of it, and
 * the look of the material that it is made of, for the preview that a customer sees.
 */
export interface RasterJob {
  readonly id: number;
  readonly document: Document;
  readonly dpi: number;
  readonly view: PictureView;
  readonly look?: Look;
}

/** The answer of the worker to a picture, by its id: the PNG, or why not; or why it failed. */
export type RasterReply =
  | { readonly id: number; readonly answer: Uint8Array | string }
  | { readonly id: number; readonly error: string };

/**
 * Whether the worker draws a picture that the main process asks for: one of an
 * export, whose pictures it draws whole; the page draws a look of a material and a
 * preview of the pictures at the size that the window shows them, which it decoded
 * off the page before.
 */
export function drawsOffPage(
  look: boolean | undefined,
  view?: PictureView,
): boolean {
  return !look && view?.shrunk !== true;
}

/**
 * The worker's answer to a picture, with its CanvasKit, once that loaded: what
 * rasterize gives on the page, its PNG in bytes of their own, which the worker moves
 * to the page rather than copying.
 */
export async function answerRaster(
  job: RasterJob,
  kit: Kit | Promise<Kit>,
): Promise<RasterReply> {
  try {
    const answer = rasterize(
      await kit,
      job.document,
      job.dpi,
      job.look ?? null,
      job.view,
    );
    return {
      id: job.id,
      answer:
        typeof answer === "string" ||
        (answer.byteOffset === 0 &&
          answer.byteLength === answer.buffer.byteLength)
          ? answer
          : answer.slice(),
    };
  } catch (error) {
    return {
      id: job.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** The buffers of a reply that the worker moves to the page: those of its PNG. */
export function rasterTransfer(reply: RasterReply): ArrayBuffer[] {
  return "answer" in reply && typeof reply.answer !== "string"
    ? [reply.answer.buffer as ArrayBuffer]
    : [];
}

/** What the page needs of a worker: posting a picture, and hearing its answers and its failure. */
export interface RasterWorker {
  postMessage(job: RasterJob): void;
  onmessage: ((event: { readonly data: RasterReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** How long the worker waits for the next picture before it gives its memory back, in ms. */
export const RASTER_IDLE = 30_000;

/**
 * A picture of the artboard drawn by the worker: the PNG, or why it can't be drawn, as
 * rasterize says; null where the worker failed or none started, so that the page draws
 * it itself.
 */
export type DrawOffPage = (
  document: Document,
  dpi: number,
  view?: PictureView,
  look?: Look,
) => Promise<Uint8Array | string | null>;

/**
 * The pictures of the page drawn by a worker that it starts at the first one, one
 * after the other; a worker that fails is ended with the pictures that it had, which
 * the page draws, and the next picture starts a new one.
 */
export function rasterer(
  start: () => RasterWorker,
  failed: (why: string) => void = () => {},
  idle = RASTER_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): DrawOffPage {
  let worker: RasterWorker | null = null;
  let next = 1;
  let timer: unknown = null;
  const asked = new Map<number, (answer: Uint8Array | string | null) => void>();
  /** The worker ends, its pictures drawn by the page. */
  const end = (why?: string) => {
    worker?.terminate();
    worker = null;
    if (why !== undefined) {
      failed(why);
    }
    const left = [...asked.values()];
    asked.clear();
    for (const done of left) {
      done(null);
    }
  };
  const begin = (): RasterWorker | null => {
    try {
      const started = start();
      started.onmessage = ({ data }) => {
        const done = asked.get(data.id);
        if (!done) {
          return;
        }
        if ("error" in data) {
          end(data.error);
          return;
        }
        asked.delete(data.id);
        done(data.answer);
        if (asked.size === 0) {
          timer = wait(() => {
            timer = null;
            end();
          }, idle);
        }
      };
      // A worker ended before says nothing of the one after it.
      started.onerror = () => {
        if (worker === started) {
          end("the worker that draws pictures failed");
        }
      };
      return started;
    } catch {
      failed("no worker that draws pictures started");
      return null;
    }
  };
  return (document, dpi, view = {}, look?: Look) => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    worker ??= begin();
    if (!worker) {
      return Promise.resolve(null);
    }
    const id = next;
    next += 1;
    const answered = new Promise<Uint8Array | string | null>((done) =>
      asked.set(id, done),
    );
    try {
      worker.postMessage({
        id,
        document,
        dpi,
        view,
        ...(look ? { look } : {}),
      });
    } catch (error) {
      end(error instanceof Error ? error.message : String(error));
    }
    return answered;
  };
}
