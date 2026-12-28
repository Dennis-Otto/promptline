/**
 * The results of the user's jobs, on the shelf `results` of the library that their
 * computers share: how each came out, with what to try next, which the material takes
 * only where the user says so (docs/results.md).
 */

import type { Laser, Material } from "../../shared/document/materials.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { keepingOf, withKept } from "../../shared/results/keep.ts";
import type { Answers, Outcome } from "../../shared/results/page.ts";
import {
  newestFirst,
  type Result,
  resultFrom,
  tooOld,
} from "../../shared/results/result.ts";
import { suggestionFor } from "../../shared/results/suggest.ts";
import type { RecordStore } from "../library/record-store.ts";

/** The library of the materials, as the results change it. */
interface Materials {
  list(): Material[];
  save(material: Material): unknown;
}

/** For how long after it a suggestion waits for "next time like this", in ms. */
const WAITS_FOR = 24 * 60 * 60 * 1000;

interface ResultBookHost {
  readonly store: RecordStore<Result>;
  readonly materials: Materials;
  readonly now: () => Date;
  readonly newId: () => string;
  readonly locale: () => "en" | "de";
}

export class ResultBook {
  readonly #host: ResultBookHost;
  /** When the last new result came, in ms. */
  #last = 0;

  constructor(host: ResultBookHost) {
    this.#host = host;
  }

  /** The results, the newest first; of one material where it is named. */
  list(material?: string): Result[] {
    return newestFirst(
      this.#host.store
        .list()
        .filter(
          (each) => material === undefined || each.material.id === material,
        ),
    );
  }

  find(id: string): Result {
    const result = this.#host.store.find(id);
    if (!result) {
      throw new DocumentError(
        `There is no result ${id}: list_results lists them.`,
        {
          key: "results.gone",
          values: {},
        },
      );
    }
    return result;
  }

  /** Whether a run of an order has a result. */
  has(run: string): boolean {
    return this.#host.store.list().some((each) => each.run === run);
  }

  /** What to try next after a result, and where its material keeps it. */
  outcome(result: Result): Outcome {
    const earlier = this.#host.store
      .list()
      .filter((each) => each.id !== result.id && each.at <= result.at);
    const material = this.#material(result.material.id);
    const keeping = material && keepingOf(material, result.work, result.device);
    return {
      result,
      suggestion: suggestionFor(result, earlier),
      ...(keeping ? { keeping } : {}),
    };
  }

  /** Keeps what the user said of a job, and gives its material the values that they agreed to. */
  add({ material, device, note, photo, run, answers }: Answers): Outcome[] {
    const { store, newId, locale } = this.#host;
    const known = this.#material(material.id)?.name[locale()] ?? material.name;
    return answers.map(({ work, verdict, next }) => {
      const result = resultFrom({
        id: newId(),
        material: { id: material.id, name: known },
        device,
        work,
        verdict,
        at: this.#moment(),
        note,
        photo,
        run,
      });
      if (!result) {
        throw new DocumentError("The result names no material or no work.", {
          key: "results.notSaved",
          values: {},
        });
      }
      for (const id of tooOld(store.list(), result)) {
        store.remove(id);
      }
      store.save(result);
      const outcome = this.outcome(result);
      return next && this.#taken(outcome) ? this.keep(result.id) : outcome;
    });
  }

  /**
   * Gives the material what a result says: the values that it suggests, or, of one that
   * was good, those that ran. A DocumentError where it suggests none or no material keeps
   * them.
   */
  keep(id: string): Outcome {
    const outcome = this.outcome(this.find(id));
    const { result, keeping } = outcome;
    // Its preset holds other values since, so a second time went to the standard ones.
    if (result.kept) {
      throw new DocumentError(
        `The material took the values of the result ${id} already.`,
        { key: "results.keptAlready", values: {} },
      );
    }
    const laser = this.#taken(outcome);
    const material = this.#material(result.material.id);
    if (!(laser && keeping && material)) {
      throw new DocumentError(
        `No material keeps values of the result ${id}: it suggests none for the laser, or the library no longer has ${result.material.name}.`,
        { key: "results.nothing", values: {} },
      );
    }
    this.#host.materials.save(withKept(material, keeping, laser));
    const kept = this.#host.store.save({
      ...result,
      kept: {
        laser,
        ...(keeping.preset === null ? {} : { preset: keeping.preset }),
      },
    });
    return { ...outcome, result: kept };
  }

  /**
   * The newest result of these runs, those of the order of a project, where its material
   * still waits for the user to take what it suggests, for as long as a day. The newest of
   * all could be of another project, or come from another computer.
   */
  waiting(runs: readonly string[]): string | undefined {
    const last = this.list().find(
      ({ run }) => run !== undefined && runs.includes(run),
    );
    return last &&
      !last.kept &&
      last.verdict !== "good" &&
      this.#host.now().getTime() - Date.parse(last.at) < WAITS_FOR &&
      this.#taken(this.outcome(last))
      ? last.id
      : undefined;
  }

  remove(id: string): Result {
    const result = this.find(id);
    this.#host.store.remove(id);
    return result;
  }

  /**
   * The moment of a new result, later than that of the one before: a quick computer keeps
   * those of a job within the same millisecond, and which is the newest would be chance.
   */
  #moment(): string {
    this.#last = Math.max(this.#host.now().getTime(), this.#last + 1);
    return new Date(this.#last).toISOString();
  }

  /** The values that a material takes from a result: those suggested, or the good ones that ran; undefined where it takes none. */
  #taken({ result, suggestion, keeping }: Outcome): Laser | undefined {
    return !keeping
      ? undefined
      : result.verdict === "good"
        ? result.work.laser
        : suggestion?.laser;
  }

  #material(id: string): Material | undefined {
    return this.#host.materials.list().find((each) => each.id === id);
  }
}
