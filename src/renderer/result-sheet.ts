/**
 * The small sheet that asks how a job came out: for each process that ran a choice of
 * three words, and below it what to try next, the new values beside the old ones with
 * the reason, which the material takes only where the user says so; a photo and a note,
 * where they want. As plain functions, so that the tests run them without a page.
 * docs/results.md
 */
import { ArrowRight, Camera, X } from "lucide";
import type { ListedMaterial } from "../shared/document/material-library.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import {
  doneText,
  valuesText,
  type WorkValues,
} from "../shared/orders/job-values.ts";
import { keepingOf, keepsAlready } from "../shared/results/keep.ts";
import type { Answers } from "../shared/results/page.ts";
import {
  MAX_RESULT_NOTE,
  type Result,
  type ResultMaterial,
  VERDICTS,
  type Verdict,
} from "../shared/results/result.ts";
import { type Suggestion, suggestionFor } from "../shared/results/suggest.ts";
import {
  changeText,
  keepingText,
  verdictText,
  whyText,
} from "../shared/results/words.ts";
import { escapeHtml } from "./html.ts";
import { materialPickerHtml } from "./material-picker.ts";
import { iconOfSize } from "./page.ts";

/** A process that ran, with what the user clicked so far. */
export interface ToldWork {
  readonly work: WorkValues;
  readonly verdict: Verdict | null;
  /** *Next time like this* rather than *Keep as it is*. */
  readonly next: boolean;
  /** Whether the open drawing takes the new values too. */
  readonly here: boolean;
}

/** What the sheet asks about, and what the user said so far. */
export interface ResultAsk {
  /** What it is of, such as the file that ran or the drawing. */
  readonly name: string;
  readonly device: string;
  readonly material: ResultMaterial | null;
  readonly works: readonly ToldWork[];
  readonly run?: string;
  readonly photo?: string;
}

/** What the sheet knows besides: the library, and the results of the material so far. */
export interface ResultFacts {
  readonly library: readonly ListedMaterial[];
  readonly results: readonly Result[];
  /** Whether the open drawing has layers with the values of a work. */
  readonly inDrawing: (work: WorkValues) => boolean;
}

/** What to try next after a word on a work; null for none. */
export function askedSuggestion(
  { device, material }: Pick<ResultAsk, "device" | "material">,
  { work, verdict }: ToldWork,
  results: readonly Result[],
): Suggestion | null {
  return verdict && material
    ? suggestionFor({ device, material, work, verdict }, results)
    : null;
}

/** The two ways to go on, of which the values stay as they are unless the user says otherwise. */
function choiceHtml(index: number, next: boolean, locale: Locale): string {
  const text = textOf(locale);
  const way = (value: "next" | "stay", key: MessageKey) =>
    `<label class="result-way"><input class="result-radio" type="radio" name="way:${index}" value="${value}"${(value === "next") === next ? " checked" : ""}><span>${escapeHtml(text(key))}</span></label>`;
  return `<div class="result-ways" role="radiogroup" aria-label="${escapeHtml(text("results.suggestion"))}">${way("next", "results.next")}${way("stay", "results.stay")}</div>`;
}

const hereHtml = (
  index: number,
  here: boolean,
  key: MessageKey,
  locale: Locale,
) =>
  `<label class="result-here"><input type="checkbox" name="here:${index}"${here ? " checked" : ""}><span>${escapeHtml(textOf(locale)(key))}</span></label>`;

const line = (words: string, look = "") =>
  `<p class="result-words${look}">${escapeHtml(words)}</p>`;

/** What follows from a word on a work: the values to try next with why, or that they are proven; "" for nothing. */
export function adviceHtml(
  ask: ResultAsk,
  index: number,
  { library, results, inDrawing }: ResultFacts,
  locale: Locale,
): string {
  const text = textOf(locale);
  const told = ask.works[index] as ToldWork;
  const { work, verdict, next, here } = told;
  const { device, material } = ask;
  if (!(verdict && material)) {
    return verdict ? line(text("results.noMaterial")) : "";
  }
  const kept = library.find(({ id }) => id === material.id);
  const keeping = kept && keepingOf(kept, work, device);
  if (verdict === "good") {
    if (!(kept && keeping)) {
      return "";
    }
    return keepsAlready(kept, work, device)
      ? line(text("results.goodProven", { material: material.name }), " good")
      : line(text("results.goodNew", { material: material.name })) +
          choiceHtml(index, next, locale);
  }
  const suggestion = askedSuggestion(ask, told, results) as Suggestion;
  const words = line(whyText(suggestion, work, verdict, locale));
  const test =
    suggestion.test && device === "X1"
      ? `<button type="button" class="result-button" data-result-act="test">${escapeHtml(text("menu.testGrid"))}</button>`
      : "";
  const values = changeText(suggestion, work, locale);
  if (!values) {
    return words + test;
  }
  const change =
    `<p class="result-change"><span class="result-old">${escapeHtml(values.before)}</span>` +
    `${iconOfSize(ArrowRight, 14)}<strong>${escapeHtml(values.values)}</strong></p>`;
  if (suggestion.c1) {
    return (
      change +
      words +
      (inDrawing(work) ? hereHtml(index, here, "results.hereOnly", locale) : "")
    );
  }
  return (
    change +
    words +
    (keeping
      ? choiceHtml(index, next, locale) +
        (next
          ? line(keepingText(keeping, material.name, locale), " quiet") +
            (inDrawing(work)
              ? hereHtml(index, here, "results.here", locale)
              : "")
          : "")
      : "") +
    test
  );
}

/** A process that ran: what it did and with which values, and the three words to choose from. */
function workHtml(
  ask: ResultAsk,
  index: number,
  facts: ResultFacts,
  locale: Locale,
): string {
  const { work, verdict } = ask.works[index] as ToldWork;
  const values = valuesText(work, locale);
  // A layer called as what it does, in either language, says nothing more.
  const layer = (["en", "de"] as const).some(
    (each) => doneText(work, ask.device, each) === work.layer,
  )
    ? ""
    : work.layer;
  return (
    `<fieldset class="result-work" data-at="${index}">` +
    `<legend><strong>${escapeHtml(doneText(work, ask.device, locale))}</strong>${layer ? ` <span class="result-quiet">${escapeHtml(layer)}</span>` : ""}</legend>` +
    (values ? `<p class="result-values">${escapeHtml(values)}</p>` : "") +
    `<div class="result-verdicts">${VERDICTS.map(
      (each) =>
        `<label class="result-verdict ${each}"><input class="result-radio" type="radio" name="verdict:${index}" value="${each}"${each === verdict ? " checked" : ""}><span>${escapeHtml(verdictText(work, ask.device, ask.material?.name ?? "", each, locale))}</span></label>`,
    ).join("")}</div>` +
    `<div class="result-advice" aria-live="polite">${adviceHtml(ask, index, facts, locale)}</div>` +
    "</fieldset>"
  );
}

/** The photo chosen, with the button that takes it away, or the one that chooses one. */
export function resultPhotoHtml(
  photo: string | undefined,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return photo
    ? `<figure class="result-photo"><img class="result-shown" src="${escapeHtml(photo)}" alt="${say("results.photoShown")}"><button type="button" class="result-icon-button" data-result-act="no-photo" title="${say("results.photoRemove")}" aria-label="${say("results.photoRemove")}">${iconOfSize(X, 14)}</button></figure>`
    : `<button type="button" class="result-button" data-result-act="photo">${iconOfSize(Camera, 16)}<span>${say("results.photo")}</span></button>`;
}

/** The parts of the sheet, for a job and what the user said of it so far. */
export function resultSheetHtml(
  ask: ResultAsk,
  facts: ResultFacts,
  note: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return (
    `<p class="result-lead">${ask.name ? `<strong class="result-name">${escapeHtml(ask.name)}</strong> ` : ""}${say("results.lead")}</p>` +
    '<div class="result-body">' +
    // A job that names its material keeps it; else the user says which it was.
    (ask.run && ask.material
      ? `<p class="result-material"><span class="result-quiet">${say("results.material")}</span> ${escapeHtml(ask.material.name)}</p>`
      : `<label class="result-field"><span class="result-quiet">${say("results.material")}</span>${materialPickerHtml("result-material", facts.library, locale, { chosen: ask.material?.id ?? null, ...(ask.material ? { missing: ask.material.name } : {}), none: text("results.chooseMaterial") })}</label>`) +
    ask.works.map((_, index) => workHtml(ask, index, facts, locale)).join("") +
    `<label class="result-field"><span class="result-quiet">${say("results.note")}</span><textarea class="result-text" name="note" rows="2" maxlength="${MAX_RESULT_NOTE}">${escapeHtml(note)}</textarea></label>` +
    `<div class="result-photo-row">${resultPhotoHtml(ask.photo, locale)}</div>` +
    `<p class="result-rule">${say("results.rule")}</p>` +
    "</div>" +
    '<p class="refusal" role="alert" hidden></p>' +
    '<div class="alert-buttons">' +
    `<button type="button" class="other" data-result-act="later">${say("results.later")}</button>` +
    `<button type="submit" class="default">${say("results.save")}</button>` +
    "</div>"
  );
}

/** What the user said, as main keeps it; or the text that says what is missing. */
export function askedAnswers(
  ask: ResultAsk,
  note: string,
): Answers | { readonly refused: MessageKey } {
  const { material, device, run, photo, works } = ask;
  const answers = works.flatMap(({ work, verdict, next }) =>
    verdict ? [{ work, verdict, next }] : [],
  );
  if (answers.length === 0) {
    return { refused: "results.nothingSaid" };
  }
  if (!material) {
    return { refused: "results.noMaterial" };
  }
  return {
    material,
    device,
    note: note.trim(),
    ...(photo ? { photo } : {}),
    ...(run ? { run } : {}),
    answers,
  };
}
