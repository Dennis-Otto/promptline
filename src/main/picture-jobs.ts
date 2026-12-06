/**
 * The pictures that are being made in the background: generate_pictures starts a job
 * and answers at once, so that the turn ends and the chat goes on while Codex or the
 * API of OpenAI takes its minute or two. The window shows each job as it runs and
 * ends; wait_for_pictures waits for one, and a job may place its first picture when
 * it is done (docs/decisions, "Pictures in the background").
 */

/** What a request for pictures gives: their files, or why there are none. */
export type Made = { readonly files: string[] } | { readonly why: string };

/** What the chat shows of a job: that it runs, since when, and how it ended. */
export type JobEvent =
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "running";
      readonly count: number;
      /** When it started, in ms since 1970, for the time that the chat shows. */
      readonly started: number;
    }
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "done";
      readonly count: number;
    }
  | {
      readonly type: "picture-job";
      readonly id: string;
      readonly state: "failed";
      readonly why: string;
    };

/** How long wait_for_pictures waits at most, in ms, before it says that a job still runs. */
export const PICTURE_WAIT = 5 * 60_000;

interface Job {
  readonly done: Promise<Made>;
}

/** The jobs of the app, each by its id, such as pictures-1. */
export class PictureJobs {
  readonly #jobs = new Map<string, Job>();
  readonly #tell: (event: JobEvent) => void;
  readonly #wait: number;
  readonly #now: () => number;
  #count = 0;

  constructor(
    tell: (event: JobEvent) => void,
    wait = PICTURE_WAIT,
    now: () => number = Date.now,
  ) {
    this.#tell = tell;
    this.#wait = wait;
    this.#now = now;
  }

  /**
   * Starts making `count` pictures and gives the id of the job at once. When they are
   * made, or not, the chat hears of it and then `ready` gets what was made.
   */
  start(
    count: number,
    make: () => Promise<Made>,
    ready?: (made: Made) => void,
  ): string {
    this.#count += 1;
    const id = `pictures-${this.#count}`;
    this.#tell({
      type: "picture-job",
      id,
      state: "running",
      count,
      started: this.#now(),
    });
    const done = (async (): Promise<Made> => {
      let made: Made;
      try {
        made = await make();
      } catch (error) {
        made = { why: (error as Error).message };
      }
      this.#tell(
        "files" in made
          ? { type: "picture-job", id, state: "done", count: made.files.length }
          : { type: "picture-job", id, state: "failed", why: made.why },
      );
      ready?.(made);
      return made;
    })();
    this.#jobs.set(id, { done });
    return id;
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
