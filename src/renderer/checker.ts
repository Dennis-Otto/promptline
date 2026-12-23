/**
 * The check for the machine off the page: in a large design it takes longer than a
 * frame, so a worker runs it a moment after the last change, while the user goes on
 * editing. The page hands it the document without its pictures and gets the findings
 * back; only the answer to the newest document counts, so the worker gets one document
 * at a time and next the newest, not each of a run of steps. Where no worker starts, or
 * one fails, the page checks itself, as before.
 */

import { keysOf } from "../shared/document/acknowledge.ts";
import {
  checkReport,
  type Finding,
  leanDocument,
} from "../shared/document/check.ts";
import type { Machine } from "../shared/document/machines.ts";
import type { Document } from "../shared/document/model.ts";

/** A job for the worker: a document to check, and the user's own machines. */
export interface CheckJob {
  readonly id: number;
  readonly document: Document;
  readonly machines: readonly Machine[];
  /** How wide a cell of the user's bed is, in mm; none where nobody measured it. */
  readonly cell?: number | null;
}

/**
 * The answer of the worker to a job, by the id of the job: its findings, and how many
 * places the user or an agent let stand.
 */
export interface CheckAnswer {
  readonly id: number;
  readonly findings: Finding[];
  readonly accepted: number;
}

/** What the page needs of a worker: posting a job, and hearing its answers and its failure. */
export interface CheckWorker {
  postMessage(message: CheckJob): void;
  onmessage: ((event: { readonly data: CheckAnswer }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** The worker's answer to a job, which it computes. */
export function answerCheck(job: CheckJob): CheckAnswer {
  const report = checkReport(job.document, job.machines, { cell: job.cell });
  return {
    id: job.id,
    findings: report.findings,
    accepted: keysOf(report.accepted).length,
  };
}

/**
 * Checks a document a moment later, and calls back with its findings and how many
 * places stand, unless a newer one came.
 */
export type Check = (
  document: Document,
  machines: readonly Machine[],
  done: (findings: Finding[], accepted: number) => void,
  cell?: number | null,
) => void;

/** How long the check waits after a change for the next one, in ms. */
export const CHECK_DELAY = 120;

/**
 * The check of the page: in a worker that it starts at the first job, or on the page
 * where none starts; where the worker fails, the page checks what waits and what
 * follows itself.
 */
export function checker(
  start: () => CheckWorker,
  wait: (run: () => void, ms: number) => unknown = setTimeout,
  forget: (timer: unknown) => void = (timer) =>
    clearTimeout(timer as ReturnType<typeof setTimeout>),
): Check {
  let worker: CheckWorker | null | undefined;
  let newest = 0;
  let timer: unknown = null;
  let waiting: {
    readonly job: CheckJob;
    readonly done: (findings: Finding[], accepted: number) => void;
  } | null = null;
  // Whether the worker is at a document, and whether the newest waits for its answer.
  let running = false;
  let due = false;
  const answered = (answer: CheckAnswer) => {
    if (waiting && answer.id === waiting.job.id) {
      const { done } = waiting;
      waiting = null;
      done(answer.findings, answer.accepted);
    }
  };
  const post = (to: CheckWorker, job: CheckJob) => {
    running = true;
    to.postMessage(job);
  };
  const begin = (): CheckWorker | null => {
    try {
      const started = start();
      started.onmessage = ({ data }) => {
        running = false;
        answered(data);
        if (due && waiting) {
          due = false;
          post(started, waiting.job);
        }
      };
      started.onerror = () => {
        started.terminate();
        worker = null;
        if (waiting) {
          answered(answerCheck(waiting.job));
        }
      };
      return started;
    } catch {
      return null;
    }
  };
  return (document, machines, done, cell = null) => {
    newest += 1;
    const job: CheckJob = {
      id: newest,
      document: leanDocument(document),
      machines,
      ...(cell === null ? {} : { cell }),
    };
    waiting = { job, done };
    due = false;
    if (timer !== null) {
      forget(timer);
    }
    timer = wait(() => {
      timer = null;
      if (worker === undefined) {
        worker = begin();
      }
      if (worker && running) {
        due = true;
      } else if (worker) {
        post(worker, job);
      } else {
        answered(answerCheck(job));
      }
    }, CHECK_DELAY);
  };
}
