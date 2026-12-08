/**
 * The nesting off the main process: a worker thread runs the search (nest-job.ts), so
 * that the window, the chat and the phone stay responsive however long it takes, and
 * Windows never calls Promptline "not responding" while it nests. The worker tells a
 * way that it tries every PROGRESS_EVERY ms, which the window draws. One nesting runs
 * at a time: a new one, Escape in the window or a step of the drawing ends the one
 * that runs, and the drawing stays as it was.
 */
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { type Document, DocumentError } from "../shared/document/model.ts";
import {
  type FillRequest,
  lookOf,
  type NestAsk,
  type NestProgress,
  type NestRequest,
  type NestResult,
  nestJob,
  PROGRESS_EVERY,
  runFill,
  throttled,
} from "../shared/document/nest-job.ts";
import type {
  Filled,
  FillOptions,
  SvgFile,
} from "../shared/document/svg-files.ts";
import type { NestLook } from "../shared/nest-look.ts";

/**
 * What the worker tells: a way that it tried, what a search for a size tries, its
 * result, or why it failed, `refused` where the drawing can't be nested so.
 */
export type NestMessage =
  | { readonly type: "progress"; readonly progress: NestProgress }
  | { readonly type: "look"; readonly look: NestLook }
  | { readonly type: "done"; readonly result: NestResult | Filled | null }
  | {
      readonly type: "failed";
      readonly message: string;
      readonly refused?: boolean;
    };

/** What a worker is asked: a nesting onto the plates, or the drawings of files to fill the material with. */
export type NestJob = NestRequest | FillRequest;

/** The thread of a worker as the nesting uses it, which the tests stand in for. */
export interface NestThread {
  postMessage(request: NestJob): void;
  on(event: "message", listener: (message: NestMessage) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  on(event: "exit", listener: (code: number) => void): unknown;
  terminate(): unknown;
}

/** How a nesting ended: with its result, or cancelled before it. */
export type NestOutcome<R = NestResult | null> =
  | { readonly kind: "done"; readonly result: R }
  | { readonly kind: "cancelled" };

/** The nestings of the app, one at a time, each in a thread of its own. */
export class Nesting {
  readonly #start: () => NestThread;
  #running: {
    thread: NestThread;
    drawing: Document;
    end: (outcome: NestOutcome<unknown>) => void;
  } | null = null;

  /** The nestings, each in a thread that `start` makes. */
  constructor(start: () => NestThread) {
    this.#start = start;
  }

  /** The drawing that the nesting that runs lays out; null while none runs. */
  get drawing(): Document | null {
    return this.#running?.drawing ?? null;
  }

  /**
   * Runs a nesting in a thread of its own and tells each way that it tries, and what a
   * search for a size tries; the one that ran before ends, cancelled. It fails where
   * the worker does, with a DocumentError where the drawing can't be nested so.
   */
  run<R = NestResult | null>(
    request: NestJob,
    tell: (told: NestProgress | NestLook) => void,
  ): Promise<NestOutcome<R>> {
    this.cancel();
    return new Promise((resolve, reject) => {
      const thread = this.#start();
      let open = true;
      const end = (outcome: NestOutcome<unknown> | Error) => {
        if (!open) {
          return;
        }
        open = false;
        if (this.#running?.thread === thread) {
          this.#running = null;
        }
        thread.terminate();
        if (outcome instanceof Error) {
          reject(outcome);
        } else {
          resolve(outcome as NestOutcome<R>);
        }
      };
      this.#running = { thread, drawing: request.document, end };
      thread.on("message", (message) => {
        if (!open) {
          return;
        }
        if (message.type === "progress") {
          tell(message.progress);
        } else if (message.type === "look") {
          tell(message.look);
        } else if (message.type === "done") {
          end({ kind: "done", result: message.result });
        } else {
          end(
            message.refused
              ? new DocumentError(message.message)
              : new Error(message.message),
          );
        }
      });
      thread.on("error", (error) => end(error));
      thread.on("exit", (code) =>
        end(new Error(`The nesting ended without a result (${code}).`)),
      );
      thread.postMessage(request);
    });
  }

  /** Ends the nesting that runs, which then gives no result; whether one ran. */
  cancel(): boolean {
    const running = this.#running;
    running?.end({ kind: "cancelled" });
    return running !== null;
  }
}

/**
 * A thread that nests in the main process itself, a slice of `slice` ms at a time with
 * the app's other work between: for a client without the worker of the app, and the
 * tests. It tells a way at most every `every` ms, as the worker does.
 */
export function inProcessThread(
  slice = 25,
  every: number = PROGRESS_EVERY,
): NestThread {
  const listeners: ((message: NestMessage) => void)[] = [];
  let ended = false;
  const send = (message: NestMessage) => {
    for (const listener of listeners) {
      listener(message);
    }
  };
  return {
    postMessage(request) {
      if ("fill" in request) {
        // The search for a size waits between its tries, and the app answers then.
        runFill(
          request,
          throttled((look) => send({ type: "look", look }), every),
        ).then(
          (result) => send({ type: "done", result }),
          (error) => send(failure(error)),
        );
        return;
      }
      const steps = nestJob(request);
      const tell = throttled(
        (progress: NestProgress) => send({ type: "progress", progress }),
        every,
      );
      const go = () => {
        const until = performance.now() + slice;
        try {
          while (!ended) {
            const next = steps.next();
            if (next.done) {
              send({ type: "done", result: next.value });
              return;
            }
            tell(next.value);
            if (performance.now() > until) {
              setImmediate(go);
              return;
            }
          }
        } catch (error) {
          send(failure(error));
        }
      };
      setImmediate(go);
    },
    on(event: string, listener: (message: NestMessage) => void) {
      // Only messages come: a thread in the main process neither errs nor exits.
      if (event === "message") {
        listeners.push(listener);
      }
      return this;
    },
    terminate() {
      ended = true;
    },
  } as NestThread;
}

/** What the worker tells of an error: its message, and whether the drawing refused. */
export function failure(error: unknown): NestMessage {
  return {
    type: "failed",
    message: error instanceof Error ? error.message : String(error),
    ...(error instanceof DocumentError ? { refused: true } : {}),
  };
}

/**
 * Fills the material of the drawing as the history has it now with the drawings of SVG
 * files at the largest size that fits, beside the main process, and shows each size
 * that it tries and each way at the size found; then commits its result and only then
 * shows nothing more. Cancelled where the drawing changed meanwhile.
 */
export async function fillShown(
  nesting: Nesting,
  history: { readonly document: Document },
  files: readonly SvgFile[],
  options: FillOptions,
  show: (look: NestLook | null) => void,
  commit: (made: Filled) => void,
): Promise<NestOutcome<Filled>> {
  const start = history.document;
  try {
    const outcome = await nesting.run<Filled>(
      { fill: true, document: start, files, options },
      (told) => show(told as NestLook),
    );
    if (outcome.kind === "cancelled" || history.document !== start) {
      return { kind: "cancelled" };
    }
    commit(outcome.result);
    return outcome;
  } finally {
    show(null);
  }
}

/**
 * Runs a nesting of the drawing as the history has it now and shows each way that it
 * tries, then commits its result and only then shows nothing more, so that the window
 * goes from the last way straight to the step. Cancelled where the drawing changed
 * meanwhile, and then nothing moves.
 */
export async function nestShown(
  nesting: Nesting,
  history: { readonly document: Document },
  ask: NestAsk,
  show: (look: NestLook | null) => void,
  commit: (result: NestResult) => void,
): Promise<NestOutcome> {
  const start = history.document;
  show(lookOf(start, null));
  try {
    const outcome = await nesting.run({ ...ask, document: start }, (told) =>
      show(lookOf(start, told as NestProgress)),
    );
    if (outcome.kind === "cancelled" || history.document !== start) {
      return { kind: "cancelled" };
    }
    if (outcome.result) {
      commit(outcome.result);
    }
    return outcome;
  } finally {
    show(null);
  }
}

/**
 * A worker thread of the bundle of the nesting (dist/main/nest-worker.cjs), read as
 * text and run as a script: a worker can't load a file from inside the archive of the
 * installed app, but the main process reads it there as any other.
 */
export function threadOf(file: string): NestThread {
  return new Worker(readFileSync(file, "utf8"), {
    eval: true,
  }) as unknown as NestThread;
}
