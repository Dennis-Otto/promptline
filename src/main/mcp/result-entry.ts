/**
 * How a job came out, as the tools of an agent answer it: in English words, with the
 * values also as numbers that a layer takes. The chat reads the same answer where it
 * keeps a word on a job here on the computer (local-results.ts).
 */
import type { C1Settings } from "../../shared/document/c1-tools.ts";
import type { Laser, LaserModule } from "../../shared/document/materials.ts";
import type { Process } from "../../shared/document/model.ts";
import { valuesText } from "../../shared/orders/job-values.ts";
import type { Outcome } from "../../shared/results/page.ts";
import {
  allProven,
  type Result,
  type Verdict,
} from "../../shared/results/result.ts";
import type {
  Change,
  Stuck,
  Suggestion,
} from "../../shared/results/suggest.ts";
import {
  changeText,
  keepingText,
  verdictText,
  whyText,
} from "../../shared/results/words.ts";

/** What to try next after a result, as an agent reads it. */
export interface SuggestionEntry {
  /** The step, or why there is none, as suggest.ts names it. */
  readonly step: Change | Stuck;
  readonly values?: string;
  readonly laser?: Laser;
  readonly c1?: C1Settings;
  readonly why: string;
  /** When the proven values, or the other side of the middle, ran. */
  readonly since?: string;
  readonly materialTestTellsMore?: true;
  /** What keep_values would change; none where no material keeps these values. */
  readonly keepValues?: string;
}

export interface ResultEntry {
  readonly result: string;
  readonly material: string;
  readonly materialName: string;
  readonly device: string;
  readonly process: Process;
  readonly module?: LaserModule;
  readonly values: string;
  readonly laser?: Laser;
  readonly c1?: C1Settings;
  readonly verdict: Verdict;
  readonly says: string;
  readonly at: string;
  readonly note?: string;
  readonly hasPhoto?: true;
  readonly materialTook?: { readonly laser: Laser; readonly as: string };
  readonly suggestion?: SuggestionEntry;
}

/** A result as an agent reads it. */
export function resultEntry(result: Result): ResultEntry {
  const { id, material, device, work, verdict, at, note, photo, kept } = result;
  return {
    result: id,
    material: material.id,
    materialName: material.name,
    device,
    process: work.process,
    ...(work.module ? { module: work.module } : {}),
    values: valuesText(work, "en"),
    ...(work.laser ? { laser: work.laser } : {}),
    ...(work.c1 ? { c1: work.c1 } : {}),
    verdict,
    says: verdictText(work, device, material.name, verdict, "en"),
    at,
    ...(note ? { note } : {}),
    ...(photo ? { hasPhoto: true } : {}),
    ...(kept
      ? { materialTook: { laser: kept.laser, as: kept.preset ?? "standard" } }
      : {}),
  };
}

/** What came of a result, as an agent reads it: with the values to try next and why. */
export function outcomeEntry({
  result,
  suggestion,
  keeping,
}: Outcome): ResultEntry {
  const { work, verdict, material } = result;
  if (!suggestion) {
    return resultEntry(result);
  }
  const { laser, c1, change, stuck, from, test } = suggestion;
  const values = changeText(suggestion, work, "en")?.values;
  return {
    ...resultEntry(result),
    suggestion: {
      step: (change ?? stuck) as Change | Stuck,
      ...(values ? { values } : {}),
      ...(laser ? { laser } : {}),
      ...(c1 ? { c1 } : {}),
      why: whyText(suggestion, work, verdict, "en"),
      ...(from ? { since: from.at } : {}),
      ...(test ? { materialTestTellsMore: true } : {}),
      ...(laser && keeping
        ? { keepValues: keepingText(keeping, material.name, "en") }
        : {}),
    },
  };
}

/** The suggestion that an entry tells of, for its words in another language. */
export function suggestionIn(entry: SuggestionEntry): Suggestion {
  const { step, laser, c1, since, materialTestTellsMore } = entry;
  return {
    ...(laser ? { laser } : {}),
    ...(c1 ? { c1 } : {}),
    ...(laser || c1 ? { change: step as Change } : { stuck: step as Stuck }),
    ...(since ? { from: { at: since } } : {}),
    test: materialTestTellsMore ?? false,
  };
}

/** The proven values of a material, for list_materials and list_results. */
export function provenEntries(results: readonly Result[]) {
  return allProven(results).map(({ result, times }) => ({
    process: result.work.process,
    device: result.device,
    ...(result.work.module ? { module: result.work.module } : {}),
    values: valuesText(result.work, "en"),
    ...(result.work.laser ? { laser: result.work.laser } : {}),
    lastGood: result.at,
    times,
  }));
}
