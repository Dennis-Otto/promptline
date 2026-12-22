/**
 * Paths made smooth off the page: the steps of a traced picture are thousands of short
 * lines, whose curves take seconds, for which the window would stand still. A worker of
 * its own makes them and ends with its work. Where none starts, or it fails, the page
 * makes them itself, as before.
 */
import type { Document, DrawObject, Id } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { smoothEdit } from "../shared/document/smooth-path.ts";

/** The step that makes paths smooth. */
export type Smoothing = NonNullable<ReturnType<typeof smoothEdit>>;

/** What the worker makes smooth: the paths alone, not the drawing with its pictures. */
export interface SmoothJob {
  readonly paths: readonly DrawObject[];
}

/** The answer of the worker: the step, or why it failed. */
export type SmoothReply =
  { readonly made: Smoothing | null } | { readonly error: string };

/** What the page needs of a worker: posting its job, and hearing its answer and its failure. */
export interface SmoothWorker {
  postMessage(job: SmoothJob): void;
  onmessage: ((event: { readonly data: SmoothReply }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  terminate(): void;
}

/** Makes the paths of a job smooth, for the worker and for the page alike. */
function smoothed({ paths }: SmoothJob): Smoothing | null {
  return smoothEdit(
    {
      objects: Object.fromEntries(paths.map((path) => [path.id, path])),
    } as unknown as Document,
    paths.map((path) => path.id),
  );
}

/** The worker's answer to its job. */
export function answerSmooth(job: SmoothJob): SmoothReply {
  try {
    return { made: smoothed(job) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * The step that makes the paths among ids smooth, made by a worker, which ends with it;
 * null without a path among them.
 */
export function smoothOffPage(
  start: () => SmoothWorker,
  document: Document,
  ids: readonly Id[],
): Promise<Smoothing | null> {
  const paths = ids.flatMap((id) => {
    const object = document.objects[id];
    return object?.kind === "path" ? [object] : [];
  });
  const job = { paths };
  return new Promise((resolve, reject) => {
    const here = () => {
      const reply = answerSmooth(job);
      if ("error" in reply) {
        reject(new Error(reply.error));
      } else {
        resolve(reply.made);
      }
    };
    let worker: SmoothWorker;
    try {
      worker = start();
    } catch {
      here();
      return;
    }
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if ("error" in data) {
        reject(new Error(data.error));
      } else {
        resolve(data.made);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      here();
    };
    worker.postMessage(job);
  });
}

/**
 * The operations of a step whose object is still as it was as the step was asked for:
 * the drawing may have changed while the worker made it, also to that of another tab.
 */
export function stillAsked(
  operations: readonly Operation[],
  asked: Document,
  now: Document,
): Operation[] {
  return operations.filter(
    (operation) =>
      operation.type === "update-object" &&
      now.objects[operation.id] !== undefined &&
      now.objects[operation.id] === asked.objects[operation.id],
  );
}
