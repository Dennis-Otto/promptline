/**
 * The sheet of a QR code: its text, such as a web address, its size in mm and how much
 * of it may be lost and still read. As plain functions, so that the tests run them
 * without a page.
 */
import { MAX_QR_TEXT, QR_LEVELS, type QrLevel } from "../shared/document/qr.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

const PERCENT: Record<QrLevel, string> = { L: "7", M: "15", Q: "25", H: "30" };

/** The form of the sheet as HTML, in the language. */
export function qrSheetHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const levels = QR_LEVELS.map(
    (level) =>
      `<option value="${level}"${level === "M" ? " selected" : ""}>${escapeHtml(text("qr.level", { percent: PERCENT[level] }))}</option>`,
  ).join("");
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("qr.text"))}</span><input name="text" autocomplete="off" spellcheck="false" maxlength="${MAX_QR_TEXT}" placeholder="https://"></label>` +
    `<label class="setting"><span>${escapeHtml(text("qr.size"))}</span><span class="with-unit"><input name="size" value="30" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="setting"><span>${escapeHtml(text("qr.correction"))}</span><select name="level">${levels}</select></label></div>` +
    '<p class="refusal" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-qr="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("qr.make"))}</button></div>`
  );
}

/** The code from the values of the form, or why it isn't one. */
export function readQrSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): { text: string; size: number; level: QrLevel } | string {
  const text = textOf(locale);
  const words = values.text ?? "";
  if (words.trim() === "") {
    return text("qr.empty");
  }
  const size = parseMm(values.size ?? "");
  if (size === null || size <= 0) {
    return text("qr.refusedSize");
  }
  const level = QR_LEVELS.includes(values.level as QrLevel)
    ? (values.level as QrLevel)
    : "M";
  return { text: words, size, level };
}
