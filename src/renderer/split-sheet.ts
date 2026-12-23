/**
 * The sheet that splits a part larger than the machine into pieces that join: the part
 * with its seams and its numbered pieces, where each seam can be dragged or moved by the
 * arrows, the joint, the largest piece and the kerf, what it makes, and where glue is
 * needed. Plain functions, so that the tests run them without a page.
 */

import { MAX_KERF } from "../shared/document/model.ts";
import { toPathData } from "../shared/document/path-data.ts";
import { SEAM_JOINTS, type SeamJoint } from "../shared/document/seam.ts";
import {
  type PlannedSeam,
  type SplitPlan,
  seamsToGlue,
} from "../shared/document/split-part.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** A number of mm as the sheet shows it, to a tenth. */
const tenth = (locale: Locale, value: number) =>
  formatNumber(locale, Math.round(value * 10) / 10);

/** How far a seam lies from the left or the top edge of the part, and how far it may, in mm. */
export function seamPlace(
  { box }: Pick<SplitPlan, "box">,
  { axis, at, from, to }: PlannedSeam,
): { readonly at: number; readonly from: number; readonly to: number } {
  const edge = axis === "x" ? box.x : box.y;
  // Within the range to the tenth, as a place rounded out of it would be refused.
  return {
    at: Math.round((at - edge) * 10) / 10,
    from: Math.ceil((from - edge) * 10 - 1e-6) / 10,
    to: Math.floor((to - edge) * 10 + 1e-6) / 10,
  };
}

/** The keys that move a seam, by mm, and to the ends of its range. */
const KEYS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
  PageUp: -10,
  PageDown: 10,
  Home: Number.NEGATIVE_INFINITY,
  End: Number.POSITIVE_INFINITY,
};

/** Where a key takes a seam, ten times as far with Shift; null for a key that moves none. */
export function seamMoved(
  place: ReturnType<typeof seamPlace>,
  key: string,
  shift = false,
): number | null {
  const by = KEYS[key];
  return by === undefined
    ? null
    : heldWithin(place, place.at + by * (shift ? 10 : 1));
}

/** A place of a seam held within its range, to a tenth of a mm. */
export function heldWithin(
  { from, to }: { readonly from: number; readonly to: number },
  at: number,
): number {
  return Math.round(Math.min(to, Math.max(from, at)) * 10) / 10;
}

/** The form of the sheet as HTML, with the choice it starts with, the plan as splitPreview shows it below. */
export function splitSheetHtml(plan: SplitPlan, locale: Locale = "en"): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const joints = SEAM_JOINTS.map(
    (joint) =>
      `<option value="${joint}"${joint === plan.joint ? " selected" : ""}>${say(`split.joint.${joint}`)}</option>`,
  ).join("");
  const machine = escapeHtml(
    text("split.widthHint", {
      machine: plan.machine?.name ?? text("check.artboard"),
    }),
  );
  const field = (
    name: string,
    label: MessageKey,
    value: string,
    hint: string,
  ) =>
    `<label class="setting" title="${hint}"><span>${say(label)}</span><span class="with-unit"><input name="${name}" value="${escapeHtml(value)}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`;
  return (
    `<p class="hint">${escapeHtml(
      text("split.hint", {
        name: plan.part.name,
        width: tenth(locale, plan.box.width),
        height: tenth(locale, plan.box.height),
      }),
    )}</p>` +
    `<div class="split-preview"></div>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("split.joint")}</span><select name="joint">${joints}</select></label>` +
    field("width", "split.width", tenth(locale, plan.most.width), machine) +
    field("height", "split.height", tenth(locale, plan.most.height), machine) +
    // Only where the seams make up for it: a kerf typed for nothing would mislead.
    (plan.kerfBy === "seams"
      ? field(
          "kerf",
          "split.kerf",
          formatNumber(locale, plan.kerf),
          say("split.kerfHint"),
        )
      : "") +
    `</div>` +
    `<p class="split-summary" aria-live="polite"></p>` +
    `<p class="hint split-notes" hidden></p>` +
    `<p class="refusal" role="alert" hidden></p>` +
    `<div class="sheet-buttons"><button type="button" data-split="reset">${say("split.reset")}</button>` +
    `<button type="button" data-split="cancel">${say("file.cancel")}</button>` +
    `<button type="submit" class="primary">${say("split.make")}</button></div>`
  );
}

/** What the sheet asks for, from the values of its form, or why it can't be. */
export function readSplitSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
):
  | {
      readonly joint: SeamJoint;
      readonly width: number;
      readonly height: number;
      readonly kerf: number;
    }
  | string {
  // Without its field, the seams make up for no kerf.
  const [width, height, kerf] = ["width", "height", "kerf"].map(
    (name) =>
      parseMm(values[name] ?? (name === "kerf" ? "0" : "")) ?? Number.NaN,
  ) as [number, number, number];
  return width > 0 && height > 0 && kerf >= 0 && kerf <= MAX_KERF
    ? {
        joint: SEAM_JOINTS.find((joint) => joint === values.joint) ?? "puzzle",
        width,
        height,
        kerf,
      }
    : textOf(locale)("split.refused.number", {
        most: formatNumber(locale, MAX_KERF),
      });
}

/** How many tints tell the pieces apart. */
const TINTS = 6;

/** The room round the part in its picture, as a share of its longer side. */
const ROOM = 0.03;

/**
 * The part with its pieces, each tinted and numbered, what is drawn on it, and its seams,
 * each a slider that the pointer drags and the arrows move, with a line wide enough to
 * take hold of. Without the shapes of the text, in the mm of the plan.
 */
export function splitPreviewSvg(
  plan: SplitPlan,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const { box, pieces, seams } = plan;
  const long = Math.max(box.width, box.height);
  const room = long * ROOM;
  const view = [
    box.x - room,
    box.y - room,
    box.width + 2 * room,
    box.height + 2 * room,
  ].map((value) => Math.round(value * 10) / 10);
  const numbered = pieces.map(({ number, box: own }) => {
    const size = Math.min(long / 14, own.width / 2, own.height / 1.5);
    return `<text x="${own.x + own.width / 2}" y="${own.y + own.height / 2}" font-size="${size}">${number}</text>`;
  });
  const drawn = pieces.map(({ number, loops, items }) => {
    const marks = items
      .filter(({ item }) => item.look !== "stroke")
      .map(
        ({ item, drafts }) =>
          `<path class="split-mark ${item.as === "fill" ? "filled" : "lined"}" d="${toPathData(drafts)}"/>`,
      );
    return `<g class="split-piece tint-${number % TINTS}"><path d="${toPathData(loops)}"/>${marks.join("")}</g>`;
  });
  const sliders = seams.map((seam) => {
    const { at, from, to } = seamPlace(plan, seam);
    const across = seam.axis === "x";
    const label = text("split.seam", {
      id: seam.id,
      at: tenth(locale, at),
      side: text(across ? "split.side.left" : "split.side.top"),
    });
    const line = across
      ? `x1="${seam.at}" y1="${seam.start}" x2="${seam.at}" y2="${seam.end}"`
      : `x1="${seam.start}" y1="${seam.at}" x2="${seam.end}" y2="${seam.at}"`;
    return (
      `<g class="split-seam ${across ? "down" : "across"}" data-seam="${seam.id}" role="slider" tabindex="0" aria-orientation="${across ? "horizontal" : "vertical"}" ` +
      `aria-label="${escapeHtml(label)}" aria-valuemin="${from}" aria-valuemax="${to}" aria-valuenow="${at}" aria-valuetext="${escapeHtml(label)}">` +
      `<title>${escapeHtml(label)}</title><line class="grip" ${line}/><line class="line" ${line}/></g>`
    );
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="split-picture" viewBox="${view.join(" ")}" role="group" aria-label="${escapeHtml(text("split.preview"))}">${drawn.join("")}<g class="split-numbers">${numbered.join("")}</g>${sliders.join("")}</svg>`;
}

/** What the split makes, as the sheet says it. */
export function splitSummary(plan: SplitPlan, locale: Locale = "en"): string {
  const largest = (side: "width" | "height") =>
    Math.max(...plan.pieces.map(({ box }) => box[side]));
  return textOf(locale)("split.summary", {
    pieces: plan.pieces.length,
    width: tenth(locale, largest("width")),
    height: tenth(locale, largest("height")),
    seams: plan.seams.length,
  });
}

/** Where glue is needed, what loses its numbers, and that a layer's own kerf counts; empty for none. */
export function splitNotes(
  plan: SplitPlan,
  numbers: readonly string[],
  layer: string,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const { plain, gaps } = seamsToGlue(plan);
  const listed = (key: MessageKey, seams: readonly string[]) =>
    seams.length > 0
      ? [text(key, { count: seams.length, seams: seams.join(", ") })]
      : [];
  return [
    ...listed("split.note.plain", plain),
    ...listed("split.note.gaps", gaps),
    ...numbers.map((name) => text("split.note.numbers", { name })),
    ...(plan.kerfBy === "export"
      ? [text("split.kerfOnExport", { layer })]
      : []),
  ].join(" ");
}
