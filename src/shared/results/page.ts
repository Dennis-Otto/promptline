/**
 * What the window and the main process say to each other about how a job came out: what
 * the small sheet asks about, what the user clicked in it, and what the materials took.
 */
import { orderText } from "../orders/book.ts";
import { type WorkValues, workFrom, workKey } from "../orders/job-values.ts";
import type { Keeping } from "./keep.ts";
import {
  MAX_RESULT_NOTE,
  type Result,
  type ResultMaterial,
  resultPhoto,
  VERDICTS,
  type Verdict,
} from "./result.ts";
import type { Suggestion } from "./suggest.ts";

/** What one process of a job was like, and whether the material takes what comes of it. */
export interface Answer {
  readonly work: WorkValues;
  readonly verdict: Verdict;
  /** Whether the user said *Next time like this*. */
  readonly next: boolean;
}

/** What the sheet says once the user is done. */
export interface Answers {
  readonly material: ResultMaterial;
  readonly device: string;
  readonly note: string;
  readonly photo?: string;
  /** The run of an order that it is of. */
  readonly run?: string;
  readonly answers: readonly Answer[];
}

/** What came of an answer: the result, with what the material took of it, and what to try next. */
export interface Outcome {
  readonly result: Result;
  readonly suggestion: Suggestion | null;
  /** Where the material keeps values of this work; none for a work that it keeps none of. */
  readonly keeping?: Keeping;
}

/** The most processes that one answer tells of. */
const MAX_ANSWERS = 40;

/** What the page says of a job, checked; null where it says nothing that can be kept. */
export function answersFrom(raw: unknown): Answers | null {
  const said = (raw ?? {}) as Record<string, unknown>;
  const material = (said.material ?? {}) as Record<string, unknown>;
  const answers = (Array.isArray(said.answers) ? said.answers : [])
    .slice(0, MAX_ANSWERS)
    .flatMap((each): Answer[] => {
      const answer = (each ?? {}) as Record<string, unknown>;
      const work = workFrom(answer.work);
      const verdict = VERDICTS.find((word) => word === answer.verdict);
      return work && verdict
        ? [{ work, verdict, next: answer.next === true }]
        : [];
    });
  if (typeof material.id !== "string" || answers.length === 0) {
    return null;
  }
  const photo = resultPhoto(said.photo);
  return {
    material: { id: material.id, name: orderText(material.name, 60) },
    device: orderText(said.device, 60),
    note: orderText(said.note, MAX_RESULT_NOTE, true),
    ...(photo ? { photo } : {}),
    ...(typeof said.run === "string" ? { run: said.run } : {}),
    answers,
  };
}

/** The works of a job that can come out differently, each once, its layers named together. */
export function worksToTell(works: readonly WorkValues[]): WorkValues[] {
  const told = new Map<string, WorkValues>();
  for (const work of works) {
    const key = workKey(work);
    const before = told.get(key);
    told.set(
      key,
      before
        ? { ...before, layer: `${before.layer}, ${work.layer}`.slice(0, 60) }
        : work,
    );
  }
  return [...told.values()].filter(({ process }) => process !== "none");
}
