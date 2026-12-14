/**
 * Shapes combined off the page: many detailed shapes take CanvasKit seconds or
 * minutes to unite, which on the page would freeze the window for as long. A few
 * workers, each with CanvasKit of its own, outline the shapes and combine the pairs
 * side by side, as the page hands them out, while the window draws what they have so
 * far and stays to be used. Where no worker starts, or one fails, the page computes
 * the rest itself, one pair at a time, as before.
 */
import type { Document, DrawObject, Id } from "../shared/document/model.ts";
import type { BooleanOp, Geometry } from "./tools/boolean.ts";

/** A job for a worker: the outline of an object, or two outlines combined. */
export type CombineJob =
  | {
      readonly id: number;
      readonly kind: "outline";
      readonly object: DrawObject;
    }
  | {
      readonly id: number;
      readonly kind: "combine";
      readonly a: string;
      readonly b: string;
      readonly op: BooleanOp;
    };

/** The answer of a worker to a job, by its id: the path data, or why it failed. */
export type CombineReply =
  | { readonly id: number; readonly d: string | null }
  | { readonly id: number; readonly error: string };

/** What the page needs of a worker: posting a job, and hearing its answers and its failure. */
export interface CombineWorker {
  postMessage(job: CombineJob): void;
  onmessage: ((event: { readonly data: CombineReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** The worker's answer to a job, with the geometry of its CanvasKit, once that loaded. */
export async function answerCombine(
  job: CombineJob,
  geometry: Geometry | Promise<Geometry>,
): Promise<CombineReply> {
  try {
    const kit = await geometry;
    return {
      id: job.id,
      d:
        job.kind === "outline"
          ? kit.outline(job.object)
          : kit.combine(job.a, job.b, job.op),
    };
  } catch (error) {
    return {
      id: job.id,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** How long the workers wait for the next job before they give their memory back, in ms. */
export const COMBINE_IDLE = 30_000;

/**
 * How many workers combine side by side: one for each core but the one of the window,
 * four at most, as each holds CanvasKit and its memory.
 */
export function combineWorkers(cores: number): number {
  return Math.max(1, Math.min(4, Math.floor(cores) - 1 || 1));
}

/**
 * How much path data a combination of the selection takes in, as a measure of its
 * work: the length of the path data of each path and text, a little for any other.
 */
export function combineWeight(document: Document, ids: readonly Id[]): number {
  let weight = 0;
  for (const id of ids) {
    const object = document.objects[id];
    weight +=
      object?.kind === "path" || object?.kind === "text"
        ? (object.d?.length ?? 0)
        : 100;
  }
  return weight;
}

/**
 * From how much path data on a combination goes to the workers: less, such as a few
 * rectangles or a heart and a circle, takes CanvasKit on the page no time worth a
 * worker, which first loads CanvasKit of its own.
 */
export const COMBINE_OFF_PAGE = 20_000;

/** The geometry of a combination by the workers, each answer as it comes. */
export interface Combiners {
  outline(object: DrawObject): Promise<string | null>;
  combine(a: string, b: string, op: BooleanOp): Promise<string | null>;
}

/** A job waiting or running, with what to call once it is answered. */
interface Task {
  readonly job: CombineJob;
  readonly resolve: (d: string | null) => void;
  readonly reject: (error: unknown) => void;
}

/** A worker of the pool, and the task that it runs now. */
interface Slot {
  readonly worker: CombineWorker;
  running: Task | null;
}

/**
 * The geometry of a combination by workers off the page: up to as many as given,
 * started as the jobs come and ended a while after the last; the page outlines and
 * combines itself where none starts, and computes the job of a worker that fails and
 * what waits, once no worker is left. A failure keeps new workers from starting until
 * the pool rests again.
 */
export function combiners(
  start: () => CombineWorker,
  size: number,
  page: Pick<Geometry, "outline" | "combine">,
  failed: (why: string) => void = () => {},
  idle = COMBINE_IDLE,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): Combiners {
  let slots: Slot[] = [];
  let queue: Task[] = [];
  let next = 1;
  let broken = false;
  let timer: unknown = null;
  /** The page computes a job itself, after the window had a moment to draw. */
  const onPage = (task: Task) => {
    wait(() => {
      try {
        const { job } = task;
        task.resolve(
          job.kind === "outline"
            ? page.outline(job.object)
            : page.combine(job.a, job.b, job.op),
        );
      } catch (error) {
        task.reject(error);
      }
    }, 0);
  };
  /** The workers end, once nothing is to do for a while, and may start again. */
  const end = () => {
    timer = null;
    for (const slot of slots) {
      slot.worker.terminate();
    }
    slots = [];
    broken = false;
  };
  const lost = (slot: Slot, why: string) => {
    slot.worker.terminate();
    slots = slots.filter((each) => each !== slot);
    broken = true;
    failed(why);
    const task = slot.running;
    slot.running = null;
    if (task) {
      onPage(task);
    }
    pump();
  };
  const begin = (): Slot | null => {
    try {
      const slot: Slot = { worker: start(), running: null };
      slot.worker.onmessage = ({ data }) => {
        const task = slot.running;
        if (task?.job.id !== data.id) {
          return;
        }
        if ("error" in data) {
          lost(slot, data.error);
          return;
        }
        slot.running = null;
        task.resolve(data.d);
        pump();
      };
      slot.worker.onerror = () =>
        lost(slot, "the worker that combines shapes failed");
      slots.push(slot);
      return slot;
    } catch {
      broken = true;
      failed("no worker that combines shapes started");
      return null;
    }
  };
  /** Hands the jobs that wait to the workers that are free, started where need be. */
  const pump = () => {
    if (timer !== null) {
      forget(timer);
      timer = null;
    }
    while (queue.length > 0) {
      const free =
        slots.find((slot) => slot.running === null) ??
        (!broken && slots.length < size ? begin() : null);
      if (!free) {
        break;
      }
      const task = queue.shift() as Task;
      free.running = task;
      free.worker.postMessage(task.job);
    }
    // Without a worker left, the page takes what waits.
    if (slots.length === 0) {
      for (const task of queue) {
        onPage(task);
      }
      queue = [];
    }
    if (queue.length === 0 && slots.every((slot) => slot.running === null)) {
      timer = wait(end, idle);
    }
  };
  /** Queues a job by the number that it gets, and answers once a worker or the page did. */
  const run = (job: (id: number) => CombineJob): Promise<string | null> =>
    new Promise((resolve, reject) => {
      queue.push({ job: job(next), resolve, reject });
      next += 1;
      pump();
    });
  return {
    outline: (object) => run((id) => ({ id, kind: "outline", object })),
    combine: (a, b, op) => run((id) => ({ id, kind: "combine", a, b, op })),
  };
}
