/**
 * The sheet that fills a sticker sheet: its size, the gap, how the stickers are cut,
 * the peel help of a sticker cut through, and the registration marks. It starts with
 * what was chosen the last time, kept in the storage of the page; the marks start as
 * the sticker is printed or not. The fields of a size of its own and the distance of a
 * peel border show only where they count. As plain functions, so that the tests run
 * them without a page.
 */
import { CUT_MODES, type CutMode } from "../shared/document/model.ts";
import { MAX_BORDER, PEELS, type Peel } from "../shared/document/peel.ts";
import {
  DEFAULT_STICKER_SHEET,
  MAX_GAP,
  SHEET_SIDES,
  SHEET_SIZES,
  type SheetSize,
  type StickerSheet,
  stickerSheetProblem,
} from "../shared/document/sticker-sheet.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The key under which the page keeps the last sheet. */
export const STICKER_SHEET_KEY = "promptline.stickerSheet";

/** The sheet kept the last time, or the default where none or a wrong one is kept. */
export function rememberedSheet(kept: string | null): StickerSheet {
  try {
    const sheet = { ...DEFAULT_STICKER_SHEET, ...JSON.parse(kept ?? "{}") };
    return stickerSheetProblem(sheet) === null
      ? (sheet as StickerSheet)
      : DEFAULT_STICKER_SHEET;
  } catch {
    return DEFAULT_STICKER_SHEET;
  }
}

/** What of the sheet shows, by the values of its form: the size of its own, the peel help and the border. */
export function stickerSheetShown(values: Readonly<Record<string, string>>): {
  custom: boolean;
  peel: boolean;
  border: boolean;
} {
  const peel = values.cut !== "kiss";
  return {
    custom: values.size === "custom",
    peel,
    border: peel && values.peel === "border",
  };
}

/** The note under the fields, by how the stickers are cut and peel. */
export function stickerSheetHint(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return values.cut === "kiss"
    ? text("stickerSheet.hint.kiss")
    : text(
        `stickerSheet.hint.${PEELS.includes(values.peel as Peel) ? (values.peel as Peel) : "tab"}`,
      );
}

/** The form of the sheet as HTML, in the language, starting from a sheet. */
export function stickerSheetHtml(
  locale: Locale = "en",
  start: StickerSheet = DEFAULT_STICKER_SHEET,
): string {
  const text = textOf(locale);
  const number = (value: number) => escapeHtml(formatNumber(locale, value));
  const options = <T extends string>(
    values: readonly T[],
    chosen: T,
    label: (value: T) => string,
  ) =>
    values
      .map(
        (value) =>
          `<option value="${value}"${value === chosen ? " selected" : ""}>${escapeHtml(label(value))}</option>`,
      )
      .join("");
  const length = (name: string, label: string, value: number, part = "") =>
    `<label class="setting"${part ? ` data-part="${part}"` : ""}><span>${escapeHtml(label)}</span><span class="with-unit"><input name="${name}" value="${number(value)}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`;
  const values = {
    size: start.size,
    cut: start.cut,
    peel: start.peel,
  };
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("stickerSheet.size"))}</span><select name="size">${options(SHEET_SIZES, start.size, (size: SheetSize) => text(`stickerSheet.size.${size}`))}</select></label>` +
    length("width", text("stickerSheet.width"), start.width, "custom") +
    length("height", text("stickerSheet.height"), start.height, "custom") +
    length("gap", text("stickerSheet.gap"), start.gap) +
    `<label class="setting"><span>${escapeHtml(text("stickerSheet.cut"))}</span><select name="cut">${options(CUT_MODES, start.cut, (cut: CutMode) => text(`stickerSheet.cut.${cut}`))}</select></label>` +
    `<label class="setting" data-part="peel"><span>${escapeHtml(text("stickerSheet.peel"))}</span><select name="peel">${options(PEELS, start.peel, (peel: Peel) => text(`stickerSheet.peel.${peel}`))}</select></label>` +
    length("border", text("stickerSheet.border"), start.border, "border") +
    `<label class="setting"><span>${escapeHtml(text("stickerSheet.marks"))}</span><input type="checkbox" role="switch" name="marks"${start.marks ? " checked" : ""}></label></div>` +
    `<p class="hint">${escapeHtml(stickerSheetHint(values, locale))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-sticker-sheet="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("stickerSheet.make"))}</button></div>`
  );
}

/** The sticker sheet from the values of the form and its switch of the marks, or why it isn't one. */
export function readStickerSheet(
  values: Readonly<Record<string, string>>,
  marks: boolean,
  locale: Locale = "en",
): StickerSheet | string {
  const text = textOf(locale);
  const [width, height, gap, border] = ["width", "height", "gap", "border"].map(
    (key) => parseMm(values[key] ?? ""),
  );
  const size = values.size as SheetSize;
  const sheet = {
    size,
    width: size === "custom" ? width : DEFAULT_STICKER_SHEET.width,
    height: size === "custom" ? height : DEFAULT_STICKER_SHEET.height,
    gap,
    cut: values.cut as CutMode,
    peel: values.peel as Peel,
    // Only where its field shows: a wrong one that a kiss cut hides stops nothing.
    border: stickerSheetShown(values).border
      ? border
      : DEFAULT_STICKER_SHEET.border,
    marks,
  };
  return stickerSheetProblem(sheet) === null
    ? (sheet as StickerSheet)
    : text("stickerSheet.refused", {
        least: formatNumber(locale, SHEET_SIDES[0]),
        most: formatNumber(locale, SHEET_SIDES[1]),
        gap: formatNumber(locale, MAX_GAP),
        border: formatNumber(locale, MAX_BORDER),
      });
}
