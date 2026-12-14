/**
 * The count of how many more of the selected part fit, off the page: a large part,
 * such as a path that combine_shapes made of a traced picture, took the page seconds
 * to lay out on the cells of the nesting, and the window stood still from the click
 * that selected it. A worker counts now, says how far it is every moment, and gives
 * back where each copy lies; the page makes the step of the copies from that only when
 * the user places them. A new count ends the one before. Where no worker starts, or
 * one fails, the page counts itself, as before.
 */
import type { Box } from "../shared/document/align.ts";
import { boxOf } from "../shared/document/check.ts";
import { fitMatrices } from "../shared/document/fits.ts";
import type { Document, Id, Matrix } from "../shared/document/model.ts";

/**
 * A count for the worker: the document without its pictures, the part, and the boxes
 * of the texts not yet outlined, which only the page can measure; the worker takes the
 * boxes of the other objects from their own sizes and points.
 */
export interface FitJob {
  readonly id: number;
  readonly document: Document;
  readonly ids: readonly Id[];
  readonly boxes: Readonly<Record<Id, Box | null>>;
}

/** Where a count is: how many so far, or at its end, where each copy lies. */
export type FitAnswer =
  | { readonly id: number; readonly done: false; readonly count: number }
  | {
      readonly id: number;
      readonly done: true;
      readonly count: number;
      readonly capped: boolean;
      /** Where each copy lies; null for a part without a size. */
      readonly matrices: readonly Matrix[] | null;
    };

/** The end of a count, as the page takes it. */
export type FitDone = Omit<Extract<FitAnswer, { done: true }>, "id" | "done">;

/** How often the worker says how far a count is, in ms. */
export const FIT_PROGRESS_MS = 100;

/** Runs a count in the worker, saying how far it is every so often, and at its end. */
export function answerFit(
  job: FitJob,
  post: (answer: FitAnswer) => void,
  now: () => number = () => performance.now(),
  every = FIT_PROGRESS_MS,
): void {
  // Where the copies lie, without the step that places them: the worker only reads
  // the document that the page sent it, and the page makes the step with fitsAt.
  const laying = fitMatrices(
    job.document,
    job.ids,
    (object) => job.boxes[object.id] ?? boxOf(object),
  );
  const matrices: Matrix[] = [];
  let said = now();
  for (;;) {
    const next = laying.next();
    if (next.done) {
      post({
        id: job.id,
        done: true,
        count: matrices.length,
        capped: next.value?.capped ?? false,
        matrices: next.value ? matrices : null,
      });
      return;
    }
    if (next.value.kind === "again") {
      matrices.length = 0;
    } else if (next.value.kind === "laid") {
      matrices.push(next.value.matrix);
    }
    if (now() - said >= every) {
      said = now();
      post({ id: job.id, done: false, count: matrices.length });
    }
  }
}

/** What the page needs of a worker: posting a count, and hearing its answers and its failure. */
export interface FitWorker {
  postMessage(message: FitJob): void;
  onmessage: ((event: { readonly data: FitAnswer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/**
 * Counts a part in the worker, calling back with how far it is, and gives the end of
 * the count; null where it ended without one: a newer count took its place, or no
 * worker could count it, so that the page counts itself.
 */
export type CountFits = (
  job: Omit<FitJob, "id">,
  progress: (count: number) => void,
) => Promise<FitDone | null>;

/**
 * The counts of the page, in a worker that it starts at the first one; a count that
 * runs when a new one comes ends with its worker, which a new one replaces.
 */
export function fitter(start: () => FitWorker): CountFits {
  let worker: FitWorker | null = null;
  let next = 1;
  let running: {
    readonly id: number;
    readonly progress: (count: number) => void;
    readonly done: (answer: FitDone | null) => void;
  } | null = null;
  const end = (answer: FitDone | null) => {
    const ended = running;
    running = null;
    ended?.done(answer);
  };
  const begin = (): FitWorker | null => {
    try {
      const started = start();
      started.onmessage = ({ data }) => {
        if (data.id !== running?.id) {
          return;
        }
        if (data.done) {
          const { id: _id, done: _done, ...made } = data;
          end(made);
        } else {
          running.progress(data.count);
        }
      };
      started.onerror = () => {
        started.terminate();
        worker = null;
        end(null);
      };
      return started;
    } catch {
      return null;
    }
  };
  return (job, progress) => {
    // The count before ends with its worker, which may be busy for seconds yet.
    if (running) {
      worker?.terminate();
      worker = null;
      end(null);
    }
    worker ??= begin();
    if (!worker) {
      return Promise.resolve(null);
    }
    const id = next;
    next += 1;
    const posted = worker;
    return new Promise((resolve) => {
      running = { id, progress, done: resolve };
      posted.postMessage({ ...job, id });
    });
  };
}
