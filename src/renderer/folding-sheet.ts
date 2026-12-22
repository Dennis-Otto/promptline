/**
 * The sheet of a folding box, a greeting card or an envelope: the few numbers of each,
 * which start as those of a small carton and of a card of A6. As plain functions, so
 * that the tests run them without a page.
 */

import {
  FOILS,
  type Foil,
  PENS,
  type Pen,
} from "../shared/document/c1-tools.ts";
import {
  CARD_FOLDS,
  type CardFold,
  FOLDING_DEFAULTS,
  type Folding,
  type FoldingKind,
  foldingProblem,
  MAX_FOLDING,
} from "../shared/document/folding.ts";
import {
  FOLDING_TEXT_DEFAULTS,
  type FoldingText,
  type FoldingTextNames,
} from "../shared/document/folding-text.ts";
import { SINGLE_LINE_FAMILIES } from "../shared/document/single-line.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The fields of each kind, by the number they set and the label they show. */
const FIELDS: Record<
  FoldingKind,
  readonly { readonly key: string; readonly label: MessageKey }[]
> = {
  box: [
    { key: "length", label: "folding.length" },
    { key: "width", label: "folding.width" },
    { key: "height", label: "folding.height" },
    { key: "thickness", label: "folding.thickness" },
    { key: "glue", label: "folding.glue" },
  ],
  card: [
    { key: "width", label: "folding.width" },
    { key: "height", label: "folding.height" },
  ],
  envelope: [
    { key: "width", label: "folding.cardWidth" },
    { key: "height", label: "folding.cardHeight" },
  ],
};

/**
 * The words that the C1 draws on a card or an envelope: the words, a name in one line
 * or an address in several, their single-line font, and the foil or the pen.
 */
function wordsHtml(kind: "card" | "envelope", locale: Locale): string {
  const text = textOf(locale);
  const start = FOLDING_TEXT_DEFAULTS[kind];
  const field =
    kind === "card"
      ? '<input name="text" autocomplete="off" spellcheck="false">'
      : '<textarea name="text" rows="3" spellcheck="false"></textarea>';
  const options = (
    choices: readonly string[],
    chosen: string,
    label: (choice: string) => string,
  ) =>
    choices
      .map(
        (each) =>
          `<option value="${escapeHtml(each)}"${each === chosen ? " selected" : ""}>${escapeHtml(label(each))}</option>`,
      )
      .join("");
  const color =
    kind === "card"
      ? `<label class="setting"><span>${escapeHtml(text("c1.foil"))}</span><select name="foil">${options(FOILS, start.foil as string, (each) => text(`c1.foil.${each as Foil}`))}</select></label>`
      : `<label class="setting"><span>${escapeHtml(text("c1.pen"))}</span><select name="pen">${options(PENS, start.pen as string, (each) => text(`c1.pen.${each as Pen}`))}</select></label>`;
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text(`folding.text.${kind}`))}</span>${field}</label>` +
    `<label class="setting"><span>${escapeHtml(text("folding.textFont"))}</span><select name="font">${options(SINGLE_LINE_FAMILIES, start.font, (each) => each)}</select></label>` +
    color +
    `</div><p class="hint">${escapeHtml(text(`folding.textHint.${kind}`))}</p>`
  );
}

/**
 * The words that the C1 draws on the thing of a kind from the values of the form, or
 * null without any: a box takes none.
 */
export function readFoldingText(
  kind: FoldingKind,
  values: Readonly<Record<string, string>>,
): FoldingText | null {
  const words = (values.text ?? "").trim();
  if (kind === "box" || words === "") {
    return null;
  }
  const start = FOLDING_TEXT_DEFAULTS[kind];
  return {
    ...start,
    text: words,
    font: SINGLE_LINE_FAMILIES.includes(values.font ?? "")
      ? (values.font as string)
      : start.font,
    ...(kind === "card" && FOILS.includes(values.foil as Foil)
      ? { foil: values.foil as Foil }
      : {}),
    ...(kind === "envelope" && PENS.includes(values.pen as Pen)
      ? { pen: values.pen as Pen }
      : {}),
  };
}

/** The names of the layers of the words, in the language. */
export function foldingTextNamesOf(locale: Locale): FoldingTextNames {
  const text = textOf(locale);
  return {
    foil: (foil) => text("c1.layer.foil", { foil: text(`c1.foil.${foil}`) }),
    pen: (pen) => text("c1.layer.pen", { pen: text(`c1.pen.${pen}`) }),
  };
}

/** The form of the sheet of a kind as HTML, in the language. */
export function foldingSheetHtml(
  kind: FoldingKind,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const start = FOLDING_DEFAULTS[kind] as unknown as Record<string, number>;
  const fields = FIELDS[kind]
    .map(
      ({ key, label }) =>
        `<label class="setting"><span>${escapeHtml(text(label))}</span>` +
        `<span class="with-unit"><input name="${key}" value="${escapeHtml(formatNumber(locale, start[key] as number))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`,
    )
    .join("");
  const fold =
    kind === "card"
      ? `<label class="setting"><span>${escapeHtml(text("folding.fold"))}</span><select name="fold">${CARD_FOLDS.map(
          (each) =>
            `<option value="${each}"${each === FOLDING_DEFAULTS.card.fold ? " selected" : ""}>${escapeHtml(text(`folding.${each}`))}</option>`,
        ).join("")}</select></label>`
      : "";
  return (
    `<div class="settings-group">${fields}${fold}</div>` +
    (kind === "box" ? "" : wordsHtml(kind, locale)) +
    `<p class="hint">${escapeHtml(text(`folding.hint.${kind}`))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-folding="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("folding.make"))}</button></div>`
  );
}

/** The folding thing of a kind from the values of the form, or why it isn't one. */
export function readFoldingSheet(
  kind: FoldingKind,
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): Folding | string {
  const text = textOf(locale);
  const numbers: Record<string, number> = {};
  for (const { key, label } of FIELDS[kind]) {
    const value = parseMm(values[key] ?? "");
    if (
      value === null ||
      value < 0 ||
      (value === 0 && key !== "thickness") ||
      value > MAX_FOLDING
    ) {
      return text("folding.refused", {
        field: text(label),
        most: formatNumber(locale, MAX_FOLDING),
      });
    }
    numbers[key] = value;
  }
  const folding = {
    ...FOLDING_DEFAULTS[kind],
    ...numbers,
    ...(kind === "card" && CARD_FOLDS.includes(values.fold as CardFold)
      ? { fold: values.fold }
      : {}),
  } as Folding;
  return foldingProblem(folding) ? text("folding.refusedBox") : folding;
}
