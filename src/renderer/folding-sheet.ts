/**
 * The sheet of a folding box, a greeting card or an envelope: the few numbers of each,
 * which start as those of a small carton and of a card of A6. As plain functions, so
 * that the tests run them without a page.
 */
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
    `<p class="hint">${escapeHtml(text(`folding.hint.${kind}`))}</p>` +
    '<p class="refusal" hidden></p>' +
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
