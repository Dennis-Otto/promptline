/**
 * The check for the machine off the page: in a large design it takes longer than a
 * frame, so a worker runs it a moment after the last change, while the user goes on
 * editing. The page hands it the document without its pictures and gets the findings
 * back; only the answer to the newest document counts. Where no worker starts, or one
 * fails, the page checks itself, as before.
 */

import { keysOf } from "../shared/document/acknowledge.ts";
import { checkReport, type Finding } from "../shared/document/check.ts";
import type { Machine } from "../shared/document/machines.ts";
import type { Document, DrawObject } from "../shared/document/model.ts";

/** A job for the worker: a document to check, and the user's own machines. */
export interface CheckJob {
  readonly id: number;
  readonly document: Document;
  readonly machines: readonly Machine[];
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
  const report = checkReport(job.document, job.machines);
  return {
    id: job.id,
    findings: report.findings,
    accepted: keysOf(report.accepted).length,
  };
}

/**
 * The document as the check reads it: without the pixels of its pictures, its photo
 * of the bed and its fonts, which the check never looks at and which would only be
 * copied to the worker.
 */
export function leanDocument(document: Document): Document {
  const objects: Record<string, DrawObject> = {};
  for (const [id, object] of Object.entries(document.objects)) {
    if (object.kind === "image") {
      const { original: _original, ...picture } = object;
      objects[id] = { ...picture, src: "" };
    } else {
      objects[id] = object;
    }
  }
  const { fonts: _fonts, ...rest } = document;
  return {
    ...rest,
    objects,
    ...(document.bed ? { bed: { ...document.bed, photo: undefined } } : {}),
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
  const answered = (answer: CheckAnswer) => {
    if (waiting && answer.id === waiting.job.id) {
      const { done } = waiting;
      waiting = null;
      done(answer.findings, answer.accepted);
    }
  };
  const begin = (): CheckWorker | null => {
    try {
      const started = start();
      started.onmessage = ({ data }) => answered(data);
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
  return (document, machines, done) => {
    newest += 1;
    const job: CheckJob = {
      id: newest,
      document: leanDocument(document),
      machines,
    };
    waiting = { job, done };
    if (timer !== null) {
      forget(timer);
    }
    timer = wait(() => {
      timer = null;
      if (worker === undefined) {
        worker = begin();
      }
      if (worker) {
        worker.postMessage(job);
      } else {
        answered(answerCheck(job));
      }
    }, CHECK_DELAY);
  };
}
