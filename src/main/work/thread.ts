/**
 * The jobs of jobs.ts in a thread of their own, so that the main process, which keeps
 * the window answering, never waits for them: Windows calls a window that doesn't
 * answer for a few seconds frozen. The main process posts a job with a number, the
 * thread answers with that number, and a thread that fails leaves its jobs to the
 * main process, as before.
 */
import { availableParallelism } from "node:os";
import type { AsJson } from "../../shared/as-json.ts";
import type { Laid } from "../../shared/camera/mosaic.ts";
import { DocumentError } from "../../shared/document/model.ts";
import type { Refusal } from "../../shared/refusal.ts";
import {
  inlineWork,
  JOBS,
  type JobInput,
  type JobName,
  type JobOutput,
  type JobProgress,
  type Work,
} from "./jobs.ts";

/** A job as the main process posts it to the thread. */
export interface WorkRequest {
  readonly id: number;
  readonly job: JobName;
  readonly input: unknown;
}

/** An error of the thread as it goes to the main process, which a copy of it would lose the parts of. */
interface ErrorWords {
  readonly name: string;
  readonly message: string;
  /** What the window says instead, of a DocumentError. */
  readonly refusal?: Refusal;
  /** Which error of the system it was, such as ENOENT. */
  readonly code?: string;
}

/** The thread's answer to a job: what it gave, or why it failed, or how far it is. */
export type WorkReply =
  | { readonly id: number; readonly output: unknown }
  | {
      readonly id: number;
      readonly error: ErrorWords;
    }
  | { readonly id: number; readonly progress: unknown };

/**
 * Runs a job in the thread, and answers with its output or its error; a job that says
 * how far it is says it to `progress` as it goes.
 */
export function answer(
  request: WorkRequest,
  progress?: (value: unknown) => void,
): WorkReply {
  try {
    const run = JOBS[request.job] as (
      input: unknown,
      progress?: (value: unknown) => void,
    ) => unknown;
    return { id: request.id, output: run(request.input, progress) };
  } catch (error) {
    const { name, message, refusal, code } = error as Error & ErrorWords;
    return {
      id: request.id,
      error: {
        name,
        message,
        ...(refusal ? { refusal } : {}),
        ...(code ? { code } : {}),
      },
    };
  }
}

/**
 * The bytes of an answer that move to the main process rather than being copied: its
 * output where it is bytes, the pixels of a picture or of a photo, or the bytes of its
 * files, as those of a project of xTool Studio, each that has a buffer of its own, once.
 */
export function transferOf(reply: WorkReply): ArrayBuffer[] {
  if (!("output" in reply)) {
    return [];
  }
  const { output } = reply;
  if (output instanceof Uint8Array) {
    return [output.buffer as ArrayBuffer];
  }
  // A project just read, its pictures beside its JSON.
  const read = output as {
    json?: AsJson<Uint8Array>;
    chat?: AsJson<Uint8Array>;
  } | null;
  if (read?.json?.beside && read.chat?.beside) {
    return [...read.json.beside, ...read.chat.beside].map(
      (each) => each.buffer as ArrayBuffer,
    );
  }
  const rgba = (output as { rgba?: unknown } | null)?.rgba;
  if (
    rgba instanceof Uint8Array &&
    rgba.byteLength === rgba.buffer.byteLength
  ) {
    return [rgba.buffer as ArrayBuffer];
  }
  // A photo or a scan, as the camera's code keeps its pixels, alone or with what it shows.
  const photo = output as { data?: unknown; image?: { data?: unknown } } | null;
  const data = photo?.data ?? photo?.image?.data;
  if (
    data instanceof Uint8ClampedArray &&
    data.byteLength === data.buffer.byteLength
  ) {
    return [data.buffer as ArrayBuffer];
  }
  // A detail photo of the close camera, with the grey of the photo laid on it and its preview.
  const laid = output as Partial<Laid> | null;
  if (laid?.mosaic) {
    const { mosaic, grey, preview } = laid;
    return [
      mosaic.detail,
      mosaic.weights,
      mosaic.light.colours,
      mosaic.light.weights,
      ...(grey ? [grey.grey, grey.seen] : []),
      ...(preview ? [preview.image.data] : []),
    ].map((each) => each.buffer as ArrayBuffer);
  }
  const files = (output as { files?: unknown } | null)?.files;
  return files && typeof files === "object"
    ? [
        ...new Set(
          Object.values(files)
            .filter(
              (each): each is Uint8Array =>
                each instanceof Uint8Array &&
                each.byteLength === each.buffer.byteLength,
            )
            .map((each) => each.buffer as ArrayBuffer),
        ),
      ]
    : [];
}

/** The error of a job that failed in the thread, as the job would have thrown it here. */
function errorOf({ name, message, refusal, code }: ErrorWords): Error {
  return name === "DocumentError"
    ? new DocumentError(message, refusal)
    : Object.assign(new Error(message), { name, ...(code ? { code } : {}) });
}

/** What the main process needs of a thread, as node:worker_threads gives it. */
export interface WorkerLike {
  postMessage(message: WorkRequest): void;
  on(event: "message", listener: (reply: WorkReply) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  on(event: "exit", listener: (code: number) => void): unknown;
  /** Lets the app end while the thread waits for work. */
  unref(): void;
  terminate(): Promise<number>;
}

/** How often a thread may fail before the main process does the jobs itself. */
export const THREAD_FAILURES = 3;

interface Waiting {
  readonly request: WorkRequest;
  resolve(output: unknown): void;
  reject(error: Error): void;
  progress?: ((value: unknown) => void) | undefined;
}

/** The jobs in a thread that starts at the first job and waits for the next. */
export class WorkThread implements Work {
  readonly #start: () => WorkerLike;
  #worker: WorkerLike | null = null;
  #failures = 0;
  #next = 0;
  readonly #waiting = new Map<number, Waiting>();

  /** @param start starts a thread that runs work/index.ts. */
  constructor(start: () => WorkerLike) {
    this.#start = start;
  }

  run<Name extends JobName>(
    job: Name,
    input: JobInput<Name>,
    progress?: (value: JobProgress<Name>) => void,
  ): Promise<JobOutput<Name>> {
    const worker = this.#started();
    if (!worker) {
      return inlineWork.run(job, input, progress);
    }
    this.#next += 1;
    const request: WorkRequest = { id: this.#next, job, input };
    return new Promise((resolve, reject) => {
      this.#waiting.set(request.id, {
        request,
        resolve: resolve as (output: unknown) => void,
        reject,
        progress: progress as ((value: unknown) => void) | undefined,
      });
      worker.postMessage(request);
    });
  }

  /** The thread, started where it isn't yet; null once it failed too often or can't start. */
  #started(): WorkerLike | null {
    if (this.#worker || this.#failures >= THREAD_FAILURES) {
      return this.#worker;
    }
    let worker: WorkerLike;
    try {
      worker = this.#start();
    } catch {
      this.#failures = THREAD_FAILURES;
      return null;
    }
    worker.unref();
    worker.on("message", (reply) => this.#answered(reply));
    worker.on("error", () => this.#failed(worker));
    worker.on("exit", () => this.#failed(worker));
    this.#worker = worker;
    return worker;
  }

  #answered(reply: WorkReply): void {
    const waiting = this.#waiting.get(reply.id);
    if (!waiting) {
      return;
    }
    if ("progress" in reply) {
      waiting.progress?.(reply.progress);
      return;
    }
    this.#waiting.delete(reply.id);
    if ("error" in reply) {
      waiting.reject(errorOf(reply.error));
    } else {
      waiting.resolve(reply.output);
    }
  }

  /** A thread that failed or ended: the main process does what it left, and the next job starts another. */
  #failed(worker: WorkerLike): void {
    if (this.#worker !== worker) {
      return;
    }
    this.#failures += 1;
    void this.close();
  }

  /** Ends the thread, and does the jobs that it left here; jobs after it start another. */
  async close(): Promise<void> {
    const worker = this.#worker;
    this.#worker = null;
    const left = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const { request, resolve, reject, progress } of left) {
      inlineWork
        .run(request.job, request.input as never, progress)
        .then(resolve, reject);
    }
    await worker?.terminate();
  }
}

/**
 * The jobs that run side by side, each on the least busy of the threads of a pool after
 * its first, such as the pictures of a project of xTool Studio deflated each on its own,
 * the pictures of print passes and those of the pages of a PDF made each on its own, the
 * drafts of a request for pictures, a picture whose clear rim goes as it is placed or that is
 * made to go round a cup, paths made smooth and the blanks on a scan traced in
 * shares; every other job runs on the first, one after the other, as on one thread.
 */
export const SIDE_BY_SIDE: ReadonlySet<JobName> = new Set<JobName>([
  // Seconds in a large drawing, which the save of a project wouldn't wait for.
  "fits",
  "deflate",
  "passPicture",
  // Seconds for a trace of many parts, which the save of a project wouldn't wait for.
  "smooth",
  "png",
  "trimmed",
  "finishedDraft",
  // Seconds each, which the save of a project wouldn't wait for.
  "wrapHere",
  "wrapBridge",
  "wrapBridged",
  "wrapFinished",
  "tracedShare",
]);

/** How many threads work side by side: the cores but one, at least one, at most four. */
export const SIDE_THREADS = Math.max(
  1,
  Math.min(4, availableParallelism() - 1),
);

/** How long a thread side by side waits for its next job before it ends, in ms. */
export const SIDE_IDLE = 30_000;

/**
 * A thread for the jobs one after the other, and threads beside it for the jobs that
 * run side by side, each started at its first job and ended once it waited SIDE_IDLE
 * for the next, so that they hold no memory while nothing is to do.
 */
export class WorkPool implements Work {
  readonly #first: WorkThread;
  readonly #side: { thread: WorkThread; busy: number; idle?: NodeJS.Timeout }[];

  /**
   * @param start starts a thread that runs work/index.ts.
   * @param side how many threads run the jobs side by side.
   */
  constructor(start: () => WorkerLike, side: number = SIDE_THREADS) {
    this.#first = new WorkThread(start);
    this.#side = Array.from({ length: Math.max(1, side) }, () => ({
      thread: new WorkThread(start),
      busy: 0,
    }));
  }

  run<Name extends JobName>(
    job: Name,
    input: JobInput<Name>,
    progress?: (value: JobProgress<Name>) => void,
  ): Promise<JobOutput<Name>> {
    if (!SIDE_BY_SIDE.has(job)) {
      return this.#first.run(job, input, progress);
    }
    const side = this.#side.reduce((least, each) =>
      each.busy < least.busy ? each : least,
    );
    clearTimeout(side.idle);
    side.busy += 1;
    return side.thread.run(job, input, progress).finally(() => {
      side.busy -= 1;
      if (side.busy === 0) {
        side.idle = setTimeout(() => void side.thread.close(), SIDE_IDLE);
        side.idle.unref();
      }
    });
  }

  /** Ends all its threads, and does the jobs that they left here. */
  async close(): Promise<void> {
    for (const side of this.#side) {
      clearTimeout(side.idle);
    }
    await Promise.all([
      this.#first.close(),
      ...this.#side.map((side) => side.thread.close()),
    ]);
  }
}
