/**
 * Names drawn into a design one after the other, in one job of pictures that the chat
 * shows with its button Cancel, while the user works on: the picture of the design is made
 * once, each name is drawn in its drafts side by side, traced and kept at once
 * (drawn-names.ts), so that nothing drawn is lost where the list stops. A name that fails
 * stays behind with why, and the next one goes on; what the next would fail for too, such
 * as a limit of the plan, a key or the budget, stops the list, and so do several failures
 * in a row. Nothing here knows Electron, so that the tests run it with a picture model of
 * their own.
 */

import { type NameFamily, withDrafts } from "../shared/document/drawn-names.ts";
import { letteringPrompt } from "../shared/document/lettering-picture.ts";
import { limitHitIn } from "../shared/limit-stop.ts";
import type {
  NameEnd,
  NameRun,
  NameStop,
  NamesEnded,
} from "../shared/name-look.ts";
import { stopsPictures } from "../shared/picture-why.ts";
import type { DrawnNameStore } from "./drawn-names.ts";
import { type LetteringHost, tracedOf } from "./lettering-job.ts";
import {
  CANCELLED,
  type JobHooks,
  type JobRun,
  type Made,
} from "./picture-jobs.ts";
import { inlineWork } from "./work/jobs.ts";

/** How many names in a row may fail before the list stops, as the next would fail too. */
export const MOST_MISSES = 3;

/** Why a name has no outline though its pictures came. */
export const NO_SHAPE = "The new picture shows no shape with the name in it.";

/** What drawing names needs of the app. */
export interface NameRunHost
  extends Pick<LetteringHost, "generate" | "read" | "work"> {
  readonly store: Pick<DrawnNameStore, "get" | "put">;
  /** Starts a job of so many pictures. */
  start(
    count: number,
    make: (run: JobRun) => Promise<Made>,
    hooks: JobHooks,
  ): string;
  /** A job that runs makes so many pictures more. */
  more(job: string, count: number): void;
  /** Why no picture can be made now, such as as they are off or the budget is reached; null where they can. */
  blocked(count: number): string | null;
  /** The names of a design stand otherwise. */
  changed(family: string): void;
  /** A list ended: what came of it. */
  ended(end: NamesEnded): void;
  now(): number;
}

/** A list as it is drawn. */
interface Running {
  job: string;
  waiting: string[];
  drawing: string | null;
  /** The drafts of each name. */
  readonly count: number;
}

/** The lists that are drawn now, one for each design, and how the last of each ended. */
export class NameRuns {
  readonly #host: NameRunHost;
  readonly #running = new Map<string, Running>();
  readonly #ends = new Map<string, NameEnd>();

  constructor(host: NameRunHost) {
    this.#host = host;
  }

  /** What draws the names of a design now; null for nothing. */
  run(family: string): NameRun | null {
    const running = this.#running.get(family);
    return running
      ? {
          job: running.job,
          waiting: [...running.waiting],
          drawing: running.drawing,
        }
      : null;
  }

  /** How the last list of a design ended; null for one that none was drawn for since the start. */
  end(family: string): NameEnd | null {
    return this.#ends.get(family) ?? null;
  }

  /**
   * Draws names into a design, or adds them to those that are drawn into it now: the job
   * of their pictures. A name that failed before is tried again. The family is kept as it
   * is given, with the list that the user made.
   */
  draw(family: NameFamily, names: readonly string[], count: number): string {
    const { id } = family;
    this.#host.store.put(family);
    this.#ends.set(id, {
      failed: new Map(
        [...(this.#ends.get(id)?.failed ?? [])].filter(
          ([name]) => !names.includes(name),
        ),
      ),
      stopped: null,
    });
    const running = this.#running.get(id);
    if (running) {
      const more = names.filter((name) => !running.waiting.includes(name));
      running.waiting.push(...more);
      if (more.length > 0) {
        this.#host.more(running.job, more.length * running.count);
        this.#host.changed(id);
      }
      return running.job;
    }
    // Its list is there before the job begins, whose id comes once it is started.
    const list: Running = {
      job: "",
      waiting: [...names],
      drawing: null,
      count,
    };
    this.#running.set(id, list);
    list.job = this.#host.start(
      names.length * count,
      async (run) => {
        list.job = run.id;
        return this.#names(id, list, run);
      },
      { said: true },
    );
    this.#host.changed(id);
    return list.job;
  }

  /** Draws the names of a list until none waits, or something stops it. */
  async #names(id: string, list: Running, run: JobRun): Promise<Made> {
    const host = this.#host;
    const files: string[] = [];
    const drawn: string[] = [];
    const loose: string[] = [];
    const failed = new Map<string, string>();
    let cost: number | undefined;
    let stopped: NameStop | null = null;
    let misses = 0;
    const family = () => host.store.get(id) as NameFamily;
    const stop = (why: string) => {
      stopped = { why, resets: limitHitIn(why, host.now())?.resets ?? null };
    };
    const failure = (name: string, why: string) => {
      const end = this.#ends.get(id) as NameEnd;
      this.#ends.set(id, {
        ...end,
        failed: new Map([...end.failed, [name, why]]),
      });
      failed.set(name, why);
      misses += 1;
      if (misses >= MOST_MISSES) {
        stop(why);
      }
    };
    try {
      const { base } = family();
      const { original, region, shape, frame, pieces } = await (
        host.work ?? inlineWork
      ).run("lettering", { d: base.d, lettering: { area: base.area } });
      host.store.put({ ...family(), base: { ...base, pieces } });
      while (list.waiting.length > 0 && !stopped && !run.signal.aborted) {
        const why = host.blocked(list.count);
        if (why) {
          stop(why);
          break;
        }
        const name = list.waiting.shift() as string;
        list.drawing = name;
        host.changed(id);
        const from = host.now();
        const made = await host.generate(
          letteringPrompt(base.text, name),
          list.count,
          [],
          undefined,
          {
            shape,
            region: { original, region, lettering: true },
            lettering: { id: "", text: name, area: base.room, frame },
            quiet: true,
            run,
          },
        );
        cost = made.cost === undefined ? cost : (cost ?? 0) + made.cost;
        const came = "files" in made ? made.files : [];
        files.push(...came);
        const drafts = (
          await Promise.all(came.map((file) => tracedOf(host, file, { frame })))
        ).flatMap((each) => (each ? [{ d: each.d, pieces: each.pieces }] : []));
        const missed = "why" in made ? made.why : NO_SHAPE;
        if (drafts.length > 0) {
          const seconds = Math.round((host.now() - from) / 1000);
          host.store.put(withDrafts(family(), name, drafts, seconds));
          drawn.push(name);
          if (drafts.every((draft) => draft.pieces > pieces)) {
            loose.push(name);
          }
          misses = 0;
        } else if (run.signal.aborted) {
          // Cancelled as it was drawn: it is one of those that are left.
          list.waiting.unshift(name);
        } else if (stopsPictures(missed)) {
          list.waiting.unshift(name);
          stop(missed);
        } else {
          failure(name, missed);
        }
        list.drawing = null;
        host.changed(id);
      }
    } catch (error) {
      // Such as a design that can't be drawn as a picture: no other name could be either.
      stop((error as Error).message);
    }
    this.#running.delete(id);
    this.#ends.set(id, { ...(this.#ends.get(id) as NameEnd), stopped });
    host.changed(id);
    const paid = cost === undefined ? {} : { cost };
    host.ended({
      family: id,
      job: run.id,
      drawn,
      loose,
      failed: [...failed.keys()],
      left: list.waiting.length + (list.drawing === null ? 0 : 1),
      stopped,
      cancelled: run.signal.aborted,
      ...paid,
    });
    const why =
      (stopped as NameStop | null)?.why ?? [...failed.values()][0] ?? CANCELLED;
    return files.length > 0 ? { files, ...paid } : { why, ...paid };
  }
}
