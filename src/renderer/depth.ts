/**
 * Depth maps in the window: a worker runs Depth Anything off the page, in
 * WebAssembly, so that the window keeps answering for the seconds that the estimate
 * takes. The page gets the model from the main process once, hands the worker the
 * pixels of a picture at the size of the model and gets the depth map in grey back;
 * the worker gives its memory back a while after the last one.
 */
import { depthGreys, depthTensor } from "../shared/document/depth.ts";

/** A message to the worker: the model to load, or the pixels of a picture to estimate. */
export type DepthMessage =
  | { readonly type: "model"; readonly bytes: Uint8Array }
  | {
      readonly type: "estimate";
      readonly id: number;
      readonly rgba: Uint8Array;
      readonly width: number;
      readonly height: number;
      readonly invert: boolean;
    };

/** The worker's answer to a picture: its depth map in grey and its size, or why there is none. */
export type DepthReply =
  | {
      readonly id: number;
      readonly rgba: Uint8Array;
      readonly width: number;
      readonly height: number;
    }
  | { readonly id: number; readonly error: string };

/** How the worker runs the model on a picture: how near each pixel is, and the size of the answer. */
export type RunModel = (
  tensor: Float32Array,
  width: number,
  height: number,
) => Promise<{ values: Float32Array; width: number; height: number }>;

/** The worker's answer to a picture: the model's estimate as a depth map in grey, near white. */
export async function answerDepth(
  job: Extract<DepthMessage, { type: "estimate" }>,
  run: RunModel,
): Promise<DepthReply> {
  try {
    const made = await run(
      depthTensor(job.rgba, job.width, job.height),
      job.width,
      job.height,
    );
    return {
      id: job.id,
      rgba: depthGreys(made.values, made.width, made.height, job.invert),
      width: made.width,
      height: made.height,
    };
  } catch (error) {
    return {
      id: job.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the page needs of a worker: posting to it, and hearing its answers and its failure. */
export interface DepthWorker {
  postMessage(message: DepthMessage, transfer?: Transferable[]): void;
  onmessage: ((event: { readonly data: DepthReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** A depth map in grey, as RGBA, and its size. */
export interface DepthPixels {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/**
 * Estimates the depth map of pixels in RGBA, near white unless `invert`; null where
 * there is no model, or the model failed, as `failed` hears.
 */
export type EstimateDepth = (
  rgba: Uint8Array,
  width: number,
  height: number,
  invert: boolean,
) => Promise<DepthPixels | null>;

/** How long the worker keeps the model after the last depth map, in ms, before it gives its memory back. */
export const DEPTH_IDLE = 120_000;

/**
 * The estimates of the page, in a worker that it starts at the first one with the
 * bytes of the model, and ends a while after the last; where it fails, the depth maps
 * that wait get none, and the next starts a new one. So does the next after a map that
 * the model made none of: one that ran out of memory never runs again.
 */
export function depthEstimator(
  start: () => DepthWorker,
  model: () => Promise<Uint8Array | null>,
  failed: (why: string) => void = () => {},
  idle = DEPTH_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): EstimateDepth {
  let worker: DepthWorker | null = null;
  let next = 1;
  let timer: unknown = null;
  const waiting = new Map<number, (reply: DepthReply | null) => void>();
  const end = () => {
    worker?.terminate();
    worker = null;
    for (const [id, done] of waiting) {
      waiting.delete(id);
      done(null);
    }
  };
  const rest = () => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    if (waiting.size === 0) {
      timer = wait(() => {
        timer = null;
        end();
      }, idle);
    }
  };
  /** The worker with the model loaded, started where there is none; null without a model. */
  const ready = async (): Promise<DepthWorker | null> => {
    if (worker) {
      return worker;
    }
    const bytes = await model();
    if (!bytes) {
      return null;
    }
    if (!worker) {
      const started = start();
      started.onmessage = ({ data }) => {
        const done = waiting.get(data.id);
        waiting.delete(data.id);
        done?.(data);
        // The maps that wait may still come; the last of them that fails ends the worker.
        if (done && "error" in data && waiting.size === 0) {
          end();
        } else {
          rest();
        }
      };
      started.onerror = () => {
        failed("the worker of depth maps failed");
        end();
      };
      started.postMessage({ type: "model", bytes });
      worker = started;
    }
    return worker;
  };
  return async (rgba, width, height, invert) => {
    const running = await ready();
    if (!running) {
      return null;
    }
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    const id = next;
    next += 1;
    const reply = await new Promise<DepthReply | null>((resolve) => {
      waiting.set(id, resolve);
      running.postMessage(
        { type: "estimate", id, rgba, width, height, invert },
        [rgba.buffer as ArrayBuffer],
      );
    });
    if (reply && "error" in reply) {
      failed(reply.error);
      return null;
    }
    return reply
      ? { rgba: reply.rgba, width: reply.width, height: reply.height }
      : null;
  };
}
