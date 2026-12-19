/**
 * The work of SolidCraft that the chat asks for, as jobs that never hold a call of a
 * tool longer than a time budget, well under the 15 minutes that Claude Code and Codex
 * wait for a tool of Promptline: a build of 150 parts takes SolidCraft longer than that,
 * and the call that waited for all of it failed, while the calls after it waited behind
 * it. A call that runs past the budget answers with how far its job came and that it
 * goes on; the same call again, or wait_for_solidcraft, waits for it once more and takes
 * its answer once it is done. Any other call while SolidCraft is busy answers at once
 * with what runs and how far it came, rather than wait behind it unseen.
 */
import type { Document } from "../../shared/document/model.ts";
import { DocumentError } from "../../shared/document/model.ts";
import type { SolidcraftWork } from "../solidcraft/build.ts";

/** How long a call of a tool waits for its job of SolidCraft, in ms. */
export const SOLIDCRAFT_BUDGET = 5 * 60_000;

/** SolidCraft as its jobs know it: what it does now, when it is done, and how long a call waits. */
export interface JobHost {
  /** What SolidCraft does now, the menu's build too; null while it does nothing. */
  busy?(): SolidcraftWork | null;
  /** Done once SolidCraft has done all that it was asked so far. */
  idle?(): Promise<void>;
  /** How long a call waits for its job, in ms; SOLIDCRAFT_BUDGET without it. */
  readonly budget?: number | undefined;
}

/** A job of SolidCraft: the tool that asked for it with what, since when, and its answer. */
interface Job {
  readonly tool: string;
  readonly key: string;
  readonly started: number;
  readonly answer: Promise<unknown>;
  settled: boolean;
}

/** What a call answers while its job goes on. */
export interface RunningAnswer {
  readonly running: true;
  readonly tool: string;
  readonly seconds: number;
  readonly progress: string;
  readonly next: string;
}

/** The job of each SolidCraft of the chat, the one at a time that SolidCraft does. */
const jobs = new WeakMap<object, Job>();

/** A number for each design that a job is asked for, so that the same design is known again. */
const designs = new WeakMap<Document, number>();
let counted = 0;

/** The key of a job: the design that it is of, and what else the call asks. */
export function jobKey(document: Document, asked: unknown = null): string {
  let number = designs.get(document);
  if (number === undefined) {
    counted += 1;
    number = counted;
    designs.set(document, number);
  }
  return `${number}:${JSON.stringify(asked)}`;
}

/** How far SolidCraft came with what it does, in words for the agent. */
export function workText(work: SolidcraftWork | null): string {
  if (work === null) {
    return "SolidCraft is done";
  }
  const built =
    work.total === 0
      ? "has built no part yet"
      : work.stage === null
        ? `built ${work.done} of ${work.total} parts, the last ${work.part}`
        : `built all ${work.total} parts and ${STAGES[work.stage]}`;
  switch (work.kind) {
    case "build":
      return `the build ${built}`;
    case "view":
      return work.total === 0
        ? "takes the view"
        : `the build for the view ${built}`;
    case "read":
      return "reads the design back";
    default:
      return "reads the model of a body";
  }
}

/** What a build does after its parts, in words. */
const STAGES: Readonly<Record<NonNullable<SolidcraftWork["stage"]>, string>> = {
  check: "checks the model against the plates",
  joints: "sweeps the joints",
  picture: "takes the picture of the model",
};

/** The seconds since a time, whole. */
function since(started: number): number {
  return Math.round((Date.now() - started) / 1000);
}

/** What a call answers while its job goes on: how far it came, and how to wait for it. */
function running(host: JobHost, job: Job): RunningAnswer {
  return {
    running: true,
    tool: job.tool,
    seconds: since(job.started),
    progress: workText(host.busy?.() ?? null),
    next: "SolidCraft goes on with it: call wait_for_solidcraft to wait for its answer, and tell the user how far it is.",
  };
}

/** Whether something is done within the budget, waiting for it at most so long. */
async function inTime(host: JobHost, done: Promise<unknown>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), host.budget ?? SOLIDCRAFT_BUDGET);
  });
  const first = await Promise.race([
    done.then(
      () => true,
      () => true,
    ),
    late,
  ]);
  clearTimeout(timer);
  return first;
}

/** Waits for the answer of a job, for at most the budget; how far it came where it goes on. */
async function waited<T>(host: JobHost, job: Job): Promise<T | RunningAnswer> {
  if (!(await inTime(host, job.answer))) {
    return running(host, job);
  }
  if (jobs.get(host) === job) {
    jobs.delete(host);
  }
  return job.answer as Promise<T>;
}

/** Why a call doesn't run while SolidCraft does something else, and how to go on. */
function busyError(what: string, seconds: number, work: string): DocumentError {
  return new DocumentError(
    `SolidCraft is still busy with ${what} (for ${seconds} s: ${work}), so this call didn't run. wait_for_solidcraft waits for it; then call this again.`,
  );
}

/**
 * The answer of a call that SolidCraft works on: of its job where the same call of the
 * same design runs already, else of a new job, for at most the budget; how far it came
 * where it goes on. A call while SolidCraft does something else fails at once and says
 * what. A job done that no call took is let go when another call comes.
 */
export async function solidcraftJob<T>(
  host: JobHost,
  tool: string,
  key: string,
  work: () => Promise<T>,
): Promise<T | RunningAnswer> {
  const job = jobs.get(host);
  if (job && job.tool === tool && job.key === key) {
    return waited<T>(host, job);
  }
  if (job && !job.settled) {
    throw busyError(
      `an earlier ${job.tool}`,
      since(job.started),
      workText(host.busy?.() ?? null),
    );
  }
  const other = host.busy?.() ?? null;
  if (other !== null) {
    throw busyError(
      "what the user started in Promptline's window",
      since(other.started),
      workText(other),
    );
  }
  const answer = work();
  const fresh: Job = {
    tool,
    key,
    started: Date.now(),
    answer,
    settled: false,
  };
  const settle = () => {
    fresh.settled = true;
  };
  answer.then(settle, settle);
  jobs.set(host, fresh);
  return waited<T>(host, fresh);
}

/**
 * Fails at once where SolidCraft is busy, for a call that would wait behind what it does,
 * such as one that takes the model of a body from it.
 */
export function notBusy(host: JobHost | undefined): void {
  const work = host?.busy?.() ?? null;
  if (work !== null) {
    throw busyError("something else", since(work.started), workText(work));
  }
}

/**
 * Waits for what SolidCraft does for the chat, for at most the budget: the answer of the
 * job of the last call, as that call would have given it, or that what the user started
 * in the window is done; how far it came where it goes on.
 */
export async function waitForSolidcraft(host: JobHost): Promise<unknown> {
  const job = jobs.get(host);
  if (job) {
    return waited(host, job);
  }
  const work = host.busy?.() ?? null;
  if (work === null || !host.idle) {
    return { running: false, note: "SolidCraft does nothing for the chat." };
  }
  return !(await inTime(host, host.idle()))
    ? {
        running: true,
        seconds: since(work.started),
        // How far it came now: busy is there, as it said what runs.
        progress: workText((host.busy as () => SolidcraftWork | null)()),
        next: "SolidCraft goes on with what the user started in the window: call wait_for_solidcraft again to wait for it.",
      }
    : {
        running: false,
        note: "SolidCraft is done with what the user started in the window.",
      };
}
