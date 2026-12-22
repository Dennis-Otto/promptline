/**
 * The sheet that makes a picture into a drawing for the laser: outlines or middle
 * lines, how smooth, how dark is dark, whether the AI prepares the picture first,
 * whether the picture stays, and whether an SVG file is saved too. With the AI, the
 * sheet asks the assistant of the chat, which has the picture model. Plain functions,
 * so that the tests run them without a page.
 */
import {
  SMOOTHNESS,
  type Smoothness,
  VECTORIZE_MODES,
  type VectorizeMode,
} from "../shared/document/vectorize.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** How the AI prepares the picture first: not at all, as a line drawing or a silhouette. */
export const PREPARATIONS = ["none", "line-art", "silhouette"] as const;
export type Preparation = (typeof PREPARATIONS)[number];

/** What the sheet asks for. */
export interface VectorizeChoice {
  readonly mode: VectorizeMode;
  readonly prepare: Preparation;
  readonly smoothness: Smoothness;
  readonly threshold: number;
  readonly keepPicture: boolean;
  readonly svg: boolean;
}

const MODE_KEYS: Record<VectorizeMode, MessageKey> = {
  outline: "vectorize.modeOutline",
  centerline: "vectorize.modeCenterline",
};
const PREPARE_KEYS: Record<Preparation, MessageKey> = {
  none: "vectorize.prepareNone",
  "line-art": "vectorize.prepareLineArt",
  silhouette: "vectorize.prepareSilhouette",
};

/** The form of the sheet as HTML, starting at a threshold of grey. */
export function vectorizeSheetHtml(
  threshold = 128,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const options = <T extends string>(
    values: readonly T[],
    label: (value: T) => string,
    chosen: T,
  ) =>
    values
      .map(
        (value) =>
          `<option value="${value}"${value === chosen ? " selected" : ""}>${escapeHtml(label(value))}</option>`,
      )
      .join("");
  const select = (name: string, title: MessageKey, body: string, hint = "") =>
    `<label class="setting"><span${hint ? ` title="${escapeHtml(hint)}"` : ""}>${escapeHtml(text(title))}</span><select name="${name}">${body}</select></label>`;
  const check = (name: string, title: MessageKey) =>
    `<label class="setting"><span>${escapeHtml(text(title))}</span><input type="checkbox" name="${name}"></label>`;
  return (
    `<p class="hint">${escapeHtml(text("vectorize.hint"))}</p>` +
    `<div class="settings-group">` +
    select(
      "mode",
      "vectorize.mode",
      options(VECTORIZE_MODES, (mode) => text(MODE_KEYS[mode]), "outline"),
    ) +
    select(
      "prepare",
      "vectorize.prepare",
      options(PREPARATIONS, (each) => text(PREPARE_KEYS[each]), "none"),
      text("vectorize.prepareHint"),
    ) +
    select(
      "smoothness",
      "vectorize.smoothness",
      options(
        Object.keys(SMOOTHNESS) as Smoothness[],
        (each) => text(`vectorize.${each}`),
        "medium",
      ),
    ) +
    `<label class="setting"><span title="${escapeHtml(text("vectorize.thresholdHint"))}">${escapeHtml(text("vectorize.threshold"))}</span><input name="threshold" value="${threshold}" inputmode="decimal" autocomplete="off" class="short"></label>` +
    check("keepPicture", "vectorize.keep") +
    check("svg", "vectorize.svg") +
    `</div><p class="refusal" role="alert" hidden></p>` +
    `<div class="sheet-buttons"><button type="button" value="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="primary">${escapeHtml(text("vectorize.make"))}</button></div>`
  );
}

/** What the sheet asks for, from the values of its form, or why it can't be. */
export function readVectorizeSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): VectorizeChoice | string {
  const pick = <T extends string>(all: readonly T[], value: unknown, or: T) =>
    all.includes(value as T) ? (value as T) : or;
  const threshold = Number(String(values.threshold ?? "").replace(",", "."));
  if (!(Number.isInteger(threshold) && threshold >= 1 && threshold <= 254)) {
    return textOf(locale)("vectorize.refusedThreshold");
  }
  return {
    mode: pick(VECTORIZE_MODES, values.mode, "outline"),
    prepare: pick(PREPARATIONS, values.prepare, "none"),
    smoothness: pick(
      Object.keys(SMOOTHNESS) as Smoothness[],
      values.smoothness,
      "medium",
    ),
    threshold,
    keepPicture: values.keepPicture === true,
    svg: values.svg === true,
  };
}

/** The message to the chat that has the assistant prepare a picture and vectorize it. */
export function vectorizeAsk(
  name: string,
  choice: VectorizeChoice,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return text("vectorize.ask", {
    name,
    how: text(
      choice.prepare === "silhouette"
        ? "vectorize.howSilhouette"
        : "vectorize.howLineArt",
    ),
    mode: choice.mode,
    smoothness: choice.smoothness,
    threshold: choice.threshold,
    keep: String(choice.keepPicture),
    svg: String(choice.svg),
  });
}
