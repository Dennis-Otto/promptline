/**
 * An assembly guide step by step on the phone, as docs/phone.md describes it: one step
 * a screen, large, its pictures, its words, the parts that it takes and its tip or
 * caution; how far along the user is, a tick per step, and the parts one tap away.
 * Where the user is and the ticks stay on the phone, for each version of a guide.
 * What decides is here, as plain functions; index.ts wires them to the page.
 */
import { onPlates } from "../../shared/guide-plates.ts";
import type { Text } from "../../shared/i18n.ts";
import {
  guidePartAddress,
  guidePictureAddress,
  type PhoneGuide,
} from "../../shared/phone.ts";
import { escapeHtml } from "../html.ts";

/** Where the user is in a guide, from 0, and the steps ticked, from 0. */
export interface GuideProgress {
  readonly at: number;
  readonly ticks: readonly number[];
}

/** Where the phone keeps the progress of a version of a guide, by the key of its PDF. */
export function progressKey(key: string): string {
  return `promptline-guide-${key}`;
}

/**
 * The progress of a guide of `steps` steps as the phone kept it, as JSON: the step
 * held to the guide, the ticks of its steps only; the first step, none ticked, for
 * none or anything else.
 */
export function progressFrom(raw: string | null, steps: number): GuideProgress {
  let kept: { at?: unknown; ticks?: unknown } = {};
  try {
    kept = (JSON.parse(raw ?? "null") ?? {}) as typeof kept;
  } catch {
    // A progress that isn't JSON starts the guide anew.
  }
  const at = Number.isInteger(kept.at)
    ? Math.min(Math.max(kept.at as number, 0), steps - 1)
    : 0;
  const ticks = Array.isArray(kept.ticks)
    ? [
        ...new Set(
          kept.ticks.filter(
            (step): step is number =>
              Number.isInteger(step) && step >= 0 && step < steps,
          ),
        ),
      ].sort((a, b) => a - b)
    : [];
  return { at, ticks };
}

/** The progress at the step `direction` away, held to the guide. */
export function steppedTo(
  progress: GuideProgress,
  direction: number,
  steps: number,
): GuideProgress {
  return {
    ...progress,
    at: Math.min(Math.max(progress.at + direction, 0), steps - 1),
  };
}

/** The progress with the step that it shows ticked, or no more. */
export function tickedHere(progress: GuideProgress): GuideProgress {
  const ticks = progress.ticks.includes(progress.at)
    ? progress.ticks.filter((step) => step !== progress.at)
    : [...progress.ticks, progress.at].sort((a, b) => a - b);
  return { ...progress, ticks };
}

/**
 * How far along the user is: the line, such as "Step 4 of 12", and a mark for each
 * step, the ticked ones filled and the one shown outlined.
 */
export function progressHtml(
  progress: GuideProgress,
  steps: number,
  text: Text,
): string {
  const marks = Array.from(
    { length: steps },
    (_, step) =>
      `<span class="guide-mark${progress.ticks.includes(step) ? " ticked" : ""}${step === progress.at ? " here" : ""}"></span>`,
  ).join("");
  const done = progress.ticks.length;
  return `<span class="guide-count">${escapeHtml(text("guide.progress", { n: progress.at + 1, count: steps }))}</span><span class="guide-ticks">${escapeHtml(text("guide.ticks", { count: done, all: steps }))}</span><div class="guide-marks" aria-hidden="true">${marks}</div>`;
}

/**
 * A part as a step names it: its letter, its outline, its name and how many, of the
 * step where its view counts them, else of the guide; a part that a counted step names
 * without a count lies there from a step before, paler.
 */
function partChipHtml(
  key: string,
  part: PhoneGuide["parts"][number],
  counts: Readonly<Record<string, number>> | undefined,
  text: Text,
): string {
  const many = counts === undefined ? part.count : counts[part.letter];
  const before = counts !== undefined && many === undefined;
  const from = before ? "" : onPlates(part.plates, text);
  return `<li class="guide-part${before ? " before" : ""}"><span class="guide-letter">${escapeHtml(part.letter)}</span><img class="guide-outline" src="${escapeHtml(guidePartAddress(key, part.letter))}" alt="" loading="lazy"><span class="guide-part-name">${escapeHtml(part.name)}${many !== undefined && (many > 1 || counts !== undefined) ? ` <b>${many}×</b>` : ""}</span>${from ? `<small>${escapeHtml(from)}</small>` : ""}</li>`;
}

/**
 * The words of a step under its pictures: what to do, the parts that it takes with
 * their letters and outlines, what to hold, its tip and its caution, and the last
 * word of the guide under its last step.
 */
export function stepHtml(
  guide: PhoneGuide,
  key: string,
  at: number,
  text: Text,
): string {
  const step = guide.steps[at];
  if (!step) {
    return "";
  }
  const words = step.text
    .trim()
    .split(/\n\s*\n/)
    .map(
      (each) =>
        `<p class="guide-paragraph">${escapeHtml(each).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
  const parts = step.parts.flatMap((letter) => {
    const part = guide.parts.find((each) => each.letter === letter);
    return part ? [partChipHtml(key, part, step.counts, text)] : [];
  });
  const note = (kind: "tip" | "warning" | "hold", said: string | undefined) =>
    said
      ? `<p class="guide-note ${kind}"><b>${escapeHtml(text(`guide.${kind}`))}</b><span>${escapeHtml(said)}</span></p>`
      : "";
  const finish =
    at === guide.steps.length - 1 && guide.finish
      ? `<div class="guide-finish"><h3>${escapeHtml(text("guide.done"))}</h3><p class="guide-finish-text">${escapeHtml(guide.finish)}</p></div>`
      : "";
  const chapter =
    step.chapter === undefined
      ? ""
      : `<p class="guide-chapter">${escapeHtml(step.chapter)}</p>`;
  return `${chapter}<h3 class="guide-step-title">${escapeHtml(text("guide.step", { n: at + 1 }))}</h3><div class="guide-words" lang="${guide.language}">${words}</div>${parts.length > 0 ? `<ul class="guide-uses">${parts.join("")}</ul>` : ""}${note("hold", step.hold)}${note("tip", step.tip)}${note("warning", step.warning)}${finish}`;
}

/**
 * The pictures of a step as small buttons under the large one, where it has more than
 * one: a tap shows that one large; the one shown is pressed.
 */
export function thumbsHtml(
  guide: PhoneGuide,
  key: string,
  at: number,
  shown: number,
  text: Text,
): string {
  const pictures = guide.steps[at]?.pictures ?? [];
  return pictures.length < 2
    ? ""
    : pictures
        .map(
          (name, picture) =>
            `<button type="button" class="guide-thumb" data-picture="${picture}" aria-pressed="${picture === shown}" aria-label="${escapeHtml(text("guide.picture", { number: picture + 1, count: pictures.length }))}"><img class="guide-thumb-picture" src="${escapeHtml(guidePictureAddress(key, name))}" alt=""></button>`,
        )
        .join("");
}

/**
 * What the user needs, as the page of the PDF shows it: the tools and material to
 * tick off, then the parts, each with its letter, its outline, its name, how many
 * and its size in mm, saying where the letters are scored on the parts.
 */
export function needHtml(guide: PhoneGuide, key: string, text: Text): string {
  const mm = (value: number) =>
    String(value < 10 ? Math.round(value * 10) / 10 : Math.round(value));
  const tools =
    guide.tools.length > 0
      ? `<h4 class="guide-need-heading">${escapeHtml(text("guide.tools"))}</h4><ul class="guide-tools">${guide.tools.map((tool) => `<li>${escapeHtml(tool)}</li>`).join("")}</ul>`
      : "";
  const parts = guide.parts
    .map(
      (part) =>
        `<li class="guide-need-part"><div class="guide-need-head"><span class="guide-letter">${escapeHtml(part.letter)}</span><b>${part.count}×</b></div><img class="guide-need-outline" src="${escapeHtml(guidePartAddress(key, part.letter))}" alt="" loading="lazy"><span class="guide-part-name">${escapeHtml(part.name)}</span><small>${escapeHtml([`${mm(part.width)} × ${mm(part.height)} mm`, onPlates(part.plates, text)].filter(Boolean).join(" · "))}</small></li>`,
    )
    .join("");
  const lettered = guide.lettered
    ? `<p class="guide-lettered">${escapeHtml(text("guide.lettered"))}</p>`
    : "";
  return `${tools}<h4 class="guide-need-heading">${escapeHtml(text("guide.parts"))}</h4>${lettered}<ul class="guide-need-parts">${parts}</ul>`;
}
