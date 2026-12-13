/**
 * Pictures made sharp in the window: the worker of depth maps runs Real-ESRGAN too, in
 * an instance of its own, off the page, tile by tile, so that the window keeps
 * answering for the minutes that a large picture takes. The page gets the model from
 * the main process once; the worker gives its memory back a while after the last tile.
 */
import type { RunTile } from "../shared/document/sharp-upscale.ts";

/** A message to the worker: the model to load, or a tile to make larger. */
export type UpscaleMessage =
  | { readonly type: "model"; readonly bytes: Uint8Array }
  | {
      readonly type: "upscale";
      readonly id: number;
      readonly tensor: Float32Array;
      readonly width: number;
      readonly height: number;
    };

/** The worker's answer to a tile: the values of the larger one, or why there are none. */
export type UpscaleReply =
  | { readonly id: number; readonly values: Float32Array }
  | { readonly id: number; readonly error: string };

/** How the worker runs the model on a tensor of 1 × 3 × height × width. */
export type RunUpscale = (
  tensor: Float32Array,
  width: number,
  height: number,
) => Promise<Float32Array>;

/** The worker's answer to a tile: the model's values, or why it failed. */
export async function answerUpscale(
  job: Extract<UpscaleMessage, { type: "upscale" }>,
  run: RunUpscale,
): Promise<UpscaleReply> {
  try {
    return { id: job.id, values: await run(job.tensor, job.width, job.height) };
  } catch (error) {
    return {
      id: job.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the page needs of a worker: posting to it, and hearing its answers and its failure. */
export interface UpscaleWorker {
  postMessage(message: UpscaleMessage, transfer?: Transferable[]): void;
  onmessage: ((event: { readonly data: UpscaleReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** How long the worker keeps the model after the last tile, in ms. */
export const UPSCALE_IDLE = 60_000;

/**
 * The tiles of the page, run by a worker that it starts at the first one with the bytes
 * of the model and ends a while after the last; where it fails, the tiles that wait get
 * none, and the next starts a new one.
 */
export function tileRunner(
  start: () => UpscaleWorker,
  model: () => Promise<Uint8Array | null>,
  failed: (why: string) => void = () => {},
  idle = UPSCALE_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): RunTile {
  let worker: UpscaleWorker | null = null;
  let next = 1;
  let timer: unknown = null;
  const waiting = new Map<number, (reply: UpscaleReply | null) => void>();
  const end = () => {
    worker?.terminate();
    worker = null;
    for (const [id, done] of waiting) {
      waiting.delete(id);
      done(null);
    }
  };
  const rest = () => {
    if (waiting.size === 0) {
      timer = wait(() => {
        timer = null;
        end();
      }, idle);
    }
  };
  // The worker that is starting, which tiles asked meanwhile wait for, so that one
  // worker loads the model once.
  let starting: Promise<UpscaleWorker | null> | null = null;
  const ready = (): Promise<UpscaleWorker | null> => {
    if (worker) {
      return Promise.resolve(worker);
    }
    starting ??= begin().finally(() => {
      starting = null;
    });
    return starting;
  };
  const begin = async (): Promise<UpscaleWorker | null> => {
    const bytes = await model();
    if (!bytes) {
      return null;
    }
    const started = start();
    started.onmessage = ({ data }) => {
      const done = waiting.get(data.id);
      waiting.delete(data.id);
      done?.(data);
      rest();
    };
    started.onerror = () => {
      failed("the worker that makes pictures sharp failed");
      end();
    };
    started.postMessage({ type: "model", bytes });
    worker = started;
    return worker;
  };
  return async (tensor, width, height) => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    const running = await ready();
    if (!running) {
      return null;
    }
    const id = next;
    next += 1;
    const reply = await new Promise<UpscaleReply | null>((resolve) => {
      waiting.set(id, resolve);
      running.postMessage({ type: "upscale", id, tensor, width, height }, [
        tensor.buffer as ArrayBuffer,
      ]);
    });
    if (reply && "error" in reply) {
      failed(reply.error);
      return null;
    }
    return reply ? reply.values : null;
  };
}
