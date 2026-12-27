/**
 * The nesting off the main process: a worker thread runs the search (nest-job.ts), so
 * that the window, the chat and the phone stay responsive however long it takes, and
 * Windows never calls Promptline "not responding" while it nests. The worker tells a
 * way that it tries every PROGRESS_EVERY ms, which the window draws. One nesting runs
 * at a time: a new one, Escape in the window or a step of the drawing ends the one
 * that runs, and the drawing stays as it was. A series of names runs there too: its
 * copies, each told as it is made, then their nesting.
 */
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import opentype from "opentype.js";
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
import { applyAll } from "../shared/document/operations.ts";
import {
  type PersonalJob,
  type PersonalResult,
  personalJob,
  personalTeller,
} from "../shared/document/personal-job.ts";
import type { CopyProgress } from "../shared/document/personalize.ts";
import type {
  Filled,
  FillOptions,
  SvgFile,
} from "../shared/document/svg-files.ts";
import type { OutlineFont } from "../shared/document/text.ts";
import type { NestLook } from "../shared/nest-look.ts";

/** A font of a series parsed from the bytes that the main process sent, in the worker or beside it. */
export function parsedFont(_family: string, bytes: Uint8Array): OutlineFont {
  return opentype.parse(new Uint8Array(bytes).buffer) as OutlineFont;
}

/**
 * What the worker tells: a way that it tried, what a search for a size tries, the
 * copies of a series made since it last told, its result, or why it failed, `refused`
 * where the drawing can't be nested so.
 */
export type NestMessage =
  | { readonly type: "progress"; readonly progress: NestProgress }
  | { readonly type: "look"; readonly look: NestLook }
  | { readonly type: "copies"; readonly copies: CopyProgress }
  | {
      readonly type: "done";
      readonly result: NestResult | Filled | PersonalResult | null;
    }
  | {
      readonly type: "failed";
      readonly message: string;
      readonly refused?: boolean;
    };

/** What a worker is asked: a nesting onto the plates, the drawings of files to fill the material with, or a series of names. */
export type NestJob = NestRequest | FillRequest | PersonalJob;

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
   * Runs a nesting in a thread of its own and tells each way that it tries, what a
   * search for a size tries, and the copies of a series as they are made; the one that
   * ran before ends, cancelled. It fails where the worker does, with a DocumentError
   * where the drawing can't be nested so. `drawing` is the one that it lays out, where the
   * request has it changed already, as with an offcut under it.
   */
  run<R = NestResult | null>(
    request: NestJob,
    tell: (told: NestProgress | NestLook | CopyProgress) => void,
    drawing: Document = request.document,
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
      this.#running = { thread, drawing, end };
      thread.on("message", (message) => {
        if (!open) {
          return;
        }
        if (message.type === "progress") {
          tell(message.progress);
        } else if (message.type === "look") {
          tell(message.look);
        } else if (message.type === "copies") {
          tell(message.copies);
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
      const personal = "personal" in request;
      const steps: Generator<NestProgress | CopyProgress, unknown> = personal
        ? personalJob(request, parsedFont)
        : nestJob(request);
      const progress = (progress: NestProgress) =>
        send({ type: "progress", progress });
      const tell: (told: NestProgress | CopyProgress) => void = personal
        ? personalTeller(
            {
              copies: (copies) => send({ type: "copies", copies }),
              nest: progress,
            },
            every,
          )
        : (throttled(progress, every) as (told: unknown) => void);
      const go = () => {
        const until = performance.now() + slice;
        try {
          while (!ended) {
            const next = steps.next();
            if (next.done) {
              send({
                type: "done",
                result: next.value as NestResult | PersonalResult | null,
              });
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
 * that it tries and each way at the size found; then commits its result, which may take
 * a moment, and only then shows nothing more. Cancelled where the drawing changed
 * meanwhile.
 */
export async function fillShown(
  nesting: Nesting,
  history: { readonly document: Document },
  files: readonly SvgFile[],
  options: FillOptions,
  show: (look: NestLook | null) => void,
  commit: (made: Filled) => unknown,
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
    await commit(outcome.result);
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
 * Makes a series of names of the drawing as the history has it now beside the main
 * process, and shows each copy as it is made and each way that the nesting of the
 * copies tries; then commits its result, one step, and only then shows nothing more.
 * Cancelled where the drawing changed meanwhile, and then nothing changes. `window`
 * marks what it shows as the window's own, which the chat then doesn't show.
 */
export async function personalShown(
  nesting: Nesting,
  history: { readonly document: Document },
  job: Omit<PersonalJob, "personal" | "document">,
  show: (look: NestLook | null) => void,
  commit: (made: PersonalResult) => void,
  window = false,
): Promise<NestOutcome<PersonalResult>> {
  const start = history.document;
  const own = window ? { window } : {};
  let working = start;
  show({
    kind: "series",
    document: start,
    made: 0,
    of: job.request.rows.length,
    ...own,
  });
  try {
    const outcome = await nesting.run<PersonalResult>(
      { personal: true, ...job, document: start },
      (told) => {
        // A series tells its copies, then the ways of their nesting.
        const step = told as CopyProgress | NestProgress;
        if ("made" in step) {
          working = applyAll(working, step.operations).document;
          show({
            kind: "series",
            document: working,
            made: step.made,
            of: step.of,
            ...own,
          });
        } else {
          show({ ...lookOf(working, step), ...own });
        }
      },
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
 * A worker thread of the bundle of the nesting (dist/main/nest-worker.cjs), read as
 * text and run as a script: a worker can't load a file from inside the archive of the
 * installed app, but the main process reads it there as any other.
 */
export function threadOf(file: string): NestThread {
  return new Worker(readFileSync(file, "utf8"), {
    eval: true,
  }) as unknown as NestThread;
}
