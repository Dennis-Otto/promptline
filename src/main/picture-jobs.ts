/**
 * The pictures that are being made in the background: generate_pictures starts a job
 * and answers at once, so that the turn ends and the chat goes on while Codex or the
 * API of OpenAI takes its minute or two. The drafts of a job are made side by side,
 * and each shows in the chat as soon as it is there, so that the slideshow grows. The
 * window and the phone show each job as it runs, with a button that cancels it, and
 * as it ends; wait_for_pictures waits for one, and a job may place its first picture
 * as soon as it is there (docs/decisions, "Pictures in the background").
 */

import type { WrapReport } from "../shared/wrap/plan.ts";

/**
 * What a request for pictures gives: their files, or why there are none; how many of
 * those asked for didn't come where only some did, and why; cancelled where the user or
 * the agent cancelled the job, which keeps the pictures that came; and what the requests
 * to an API cost, in US dollars, where they cost the user's money.
 */
export type Made =
  | {
      readonly files: string[];
      readonly missing?: { readonly count: number; readonly why: string };
      readonly cancelled?: true;
      readonly cost?: number;
      /** How the ends of a picture that goes all the way round a cup join. */
      readonly join?: WrapReport;
    }
  | { readonly why: string; readonly cancelled?: true; readonly cost?: number };

/** What the chat shows of a job: that it runs, since when, how many came, and how it ended. */
export type JobEvent =
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "running";
      readonly count: number;
      /** When it started, in ms since 1970, for the time that the chat shows. */
      readonly started: number;
      /** How many of its pictures are there already, which the chat shows as they come. */
      readonly ready?: number;
      /** What it will cost, in US dollars, where the provider prices a picture. */
      readonly estimate?: number;
    }
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "done";
      readonly count: number;
      /** What it cost, in US dollars, where it cost the user's money. */
      readonly cost?: number;
    }
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "failed";
      readonly why: string;
      readonly cost?: number;
    }
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "cancelled";
      /** How many of its pictures came before, which stay in the chat. */
      readonly count: number;
      readonly cost?: number;
    };

/** How long wait_for_pictures waits at most, in ms, before it says that a job still runs. */
export const PICTURE_WAIT = 5 * 60_000;

/** Why a job made no picture when it was cancelled before the first came. */
export const CANCELLED = "The job was cancelled before a picture came.";

/**
 * A job as it runs, for the request that makes its pictures: its id, the signal that
 * cancels it, which stops the runs of Codex and the requests to the API, and where it
 * says that pictures are there, so that the chat shows them at once.
 */
export interface JobRun {
  readonly id: string;
  readonly signal: AbortSignal;
  /** Pictures of the job are there, which the chat shows now. */
  landed(files: readonly string[]): void;
}

/** What a job does as it goes: once its first picture is there, and once it ends. */
export interface JobHooks {
  /** Its first pictures are there, such as to fill a placeholder at once. */
  readonly first?: (files: readonly string[]) => void;
  /** It ended: what it made, or why nothing. */
  readonly ready?: (made: Made) => void;
  /** How many pictures it asks the picture model for at most, for what it will cost, where they aren't those that it gives. */
  readonly asks?: number;
  /** Whether what started it says itself how it ended, as a list of names does: the chat then hears only that it is done. */
  readonly said?: boolean;
}

interface Job {
  done: Promise<Made>;
  readonly stop: AbortController;
  count: number;
  readonly started: number;
  estimate: number | undefined;
  landed: string[];
  ended: boolean;
}

/** What a job that runs looks like, for a phone that comes later. */
export interface RunningJob {
  readonly id: string;
  readonly count: number;
  readonly started: number;
  readonly ready: number;
  /** What it will cost, in US dollars, where the provider prices a picture. */
  readonly estimate?: number;
}

/** The jobs of the app, each by its id, such as pictures-1. */
export class PictureJobs {
  readonly #jobs = new Map<string, Job>();
  readonly #tell: (event: JobEvent) => void;
  readonly #wait: number;
  readonly #now: () => number;
  readonly #estimate: (count: number) => number | undefined;
  readonly #when: (id: string, run: () => void) => void;
  readonly #failed: (error: unknown) => void;
  #count = 0;

  /**
   * `estimate` says what a job of so many pictures will cost with the picture model
   * chosen now, which the chat shows while it runs. `when` runs a hook of a job, which
   * changes its drawing, once that drawing is open; at once unless given. `failed`
   * hears why a hook failed, such as one that places the first picture: the job goes
   * on, as its pictures are made and paid.
   */
  constructor(
    tell: (event: JobEvent) => void,
    wait = PICTURE_WAIT,
    now: () => number = Date.now,
    estimate: (count: number) => number | undefined = () => undefined,
    when: (id: string, run: () => void) => void = (_id, run) => run(),
    failed: (error: unknown) => void = () => {},
  ) {
    this.#tell = tell;
    this.#wait = wait;
    this.#now = now;
    this.#estimate = estimate;
    this.#when = when;
    this.#failed = failed;
  }

  /** Runs a hook of a job, which fails alone. */
  #hook(run: () => void): void {
    try {
      run();
    } catch (error) {
      this.#failed(error);
    }
  }

  /** Tells the chat how a job stands that runs. */
  #runs(id: string, { count, started, landed, estimate }: Job): void {
    this.#tell({
      type: "picture-job",
      id,
      state: "running",
      count,
      started,
      ...(landed.length > 0 ? { ready: landed.length } : {}),
      ...(estimate === undefined ? {} : { estimate }),
    });
  }

  /** A job that runs makes so many pictures more, such as of a name that the user added to its list. */
  more(id: string, count: number): void {
    const job = this.#jobs.get(id);
    if (job && !job.ended) {
      job.count += count;
      job.estimate = this.#estimate(job.count);
      this.#runs(id, job);
    }
  }

  /**
   * Starts making `count` pictures and gives the id of the job at once. Each picture
   * that comes is told to the chat; when they are made, or not, or the job was
   * cancelled, the chat hears of it and then `ready` gets what was made.
   */
  start(
    count: number,
    make: (run: JobRun) => Promise<Made>,
    hooks: JobHooks | ((made: Made) => void) = {},
  ): string {
    const { first, ready, asks, said }: JobHooks =
      typeof hooks === "function" ? { ready: hooks } : hooks;
    this.#count += 1;
    const id = `pictures-${this.#count}`;
    const started = this.#now();
    const stop = new AbortController();
    const job: Job = {
      done: Promise.resolve({ files: [] }),
      stop,
      count,
      started,
      estimate: this.#estimate(asks ?? count),
      landed: [],
      ended: false,
    };
    this.#jobs.set(id, job);
    this.#runs(id, job);
    const run: JobRun = {
      id,
      signal: stop.signal,
      landed: (files) => {
        if (job.ended || files.length === 0) {
          return;
        }
        const firstOnes = job.landed.length === 0;
        job.landed = [...job.landed, ...files];
        this.#runs(id, job);
        if (firstOnes && first) {
          this.#when(id, () => this.#hook(() => first(files)));
        }
      },
    };
    job.done = (async (): Promise<Made> => {
      let made: Made;
      try {
        made = await make(run);
      } catch (error) {
        made = { why: (error as Error).message };
      }
      job.ended = true;
      // What the requests cost, which a cancelled job owes for those that went out too.
      const cost = made.cost === undefined ? {} : { cost: made.cost };
      if (stop.signal.aborted) {
        // The pictures that came before stay, and the job says that it was cancelled.
        made =
          job.landed.length > 0
            ? { files: job.landed, cancelled: true, ...cost }
            : { why: CANCELLED, cancelled: true, ...cost };
      }
      if (said) {
        this.#tell({
          type: "picture-job",
          id,
          state: "done",
          count: job.landed.length,
          ...cost,
        });
      } else if (stop.signal.aborted) {
        this.#tell({
          type: "picture-job",
          id,
          state: "cancelled",
          count: job.landed.length,
          ...cost,
        });
      } else {
        this.#tell(
          "files" in made
            ? {
                type: "picture-job",
                id,
                state: "done",
                count: made.files.length,
                ...cost,
              }
            : {
                type: "picture-job",
                id,
                state: "failed",
                why: made.why,
                ...cost,
              },
        );
      }
      if (ready) {
        this.#when(id, () => this.#hook(() => ready(made)));
      }
      return made;
    })();
    return id;
  }

  /**
   * Cancels a job that runs: its runs of Codex end and its requests to the API stop.
   * Whether there was such a job; false for one that ended or that there is not.
   */
  cancel(id: string): boolean {
    const job = this.#jobs.get(id);
    if (!job || job.ended || job.stop.signal.aborted) {
      return false;
    }
    job.stop.abort();
    return true;
  }

  /** The jobs that run now, oldest first, for a phone that comes while they run. */
  running(): RunningJob[] {
    return [...this.#jobs.entries()]
      .filter(([, job]) => !job.ended)
      .map(([id, job]) => ({
        id,
        count: job.count,
        started: job.started,
        ready: job.landed.length,
        ...(job.estimate === undefined ? {} : { estimate: job.estimate }),
      }));
  }

  /**
   * What a job made, once it is done: undefined for a job that there is not, null
   * where it still runs after the time that the jobs wait.
   */
  async wait(id: string): Promise<Made | null | undefined> {
    const job = this.#jobs.get(id);
    if (!job) {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), this.#wait);
    });
    const made = await Promise.race([job.done, late]);
    clearTimeout(timer);
    return made;
  }
}
