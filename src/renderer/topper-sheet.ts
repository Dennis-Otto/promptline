/**
 * The sheet of a cake topper: its name, its font, how high its capitals are, whether
 * it stands on one stake or two, how long and wide they are and how long their points,
 * and whether a bar runs under the letters. As plain functions, so that the tests run
 * them without a page.
 */
import {
  MAX_TOPPER_TEXT,
  TOPPER_DEFAULTS,
  type Topper,
  topperProblem,
} from "../shared/document/letters.ts";
import { isSingleLine } from "../shared/document/single-line.ts";
import { FONT_FAMILY } from "../shared/document/text.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm, parseMm } from "./inspector.ts";

/** The numbers of the sheet in mm, in the order it shows them. */
const NUMBERS = ["height", "stakeLength", "stakeWidth", "point"] as const;

/**
 * The fonts that a topper may take, as the options of its list: Inter first, then the
 * others once each, without those of single lines, whose strokes make no piece to cut.
 */
export function topperFontOptions(
  families: readonly string[],
  chosen: string = FONT_FAMILY,
): string {
  const each = [...new Set([FONT_FAMILY, ...families])].filter(
    (family) => !isSingleLine(family),
  );
  return each
    .map(
      (family) =>
        `<option value="${escapeHtml(family)}"${family === chosen ? " selected" : ""}>${escapeHtml(family)}</option>`,
    )
    .join("");
}

/** The form of the sheet as HTML, in the language, with the fonts known so far. */
export function topperSheetHtml(
  families: readonly string[],
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const numbers = NUMBERS.map(
    (key) =>
      `<label class="setting"><span>${escapeHtml(text(`topper.${key}`))}</span>` +
      `<span class="with-unit"><input name="${key}" value="${escapeHtml(formatNumber(locale, formatMm(TOPPER_DEFAULTS[key])))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>`,
  );
  const stakes = ([1, 2] as const)
    .map(
      (count) =>
        `<option value="${count}"${count === TOPPER_DEFAULTS.stakes ? " selected" : ""}>${escapeHtml(text(count === 1 ? "topper.oneStake" : "topper.twoStakes"))}</option>`,
    )
    .join("");
  return (
    `<div class="settings-group">` +
    `<label class="setting"><span>${escapeHtml(text("topper.text"))}</span><input name="text" autocomplete="off" spellcheck="false" maxlength="${MAX_TOPPER_TEXT}" placeholder="${escapeHtml(text("topper.placeholder"))}"></label>` +
    `<label class="setting"><span>${escapeHtml(text("topper.font"))}</span><select name="fontFamily">${topperFontOptions(families)}</select></label>` +
    `${numbers[0]}` +
    `<label class="setting"><span>${escapeHtml(text("topper.stakes"))}</span><select name="stakes">${stakes}</select></label>` +
    `${numbers.slice(1).join("")}` +
    // A bar under the letters, as a topper has one unless asked otherwise.
    `<label class="setting"><span>${escapeHtml(text("topper.bar"))}</span><input type="checkbox" role="switch" name="bar" checked></label></div>` +
    '<p class="refusal" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-topper="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("topper.make"))}</button></div>`
  );
}

/** The topper from the values of the form, or why it isn't one. */
export function readTopperSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): Topper | string {
  const text = textOf(locale);
  const words = String(values.text ?? "").trim();
  if (words === "") {
    return text("topper.empty");
  }
  const number = (key: (typeof NUMBERS)[number]) =>
    parseMm(String(values[key] ?? ""));
  const topper = {
    text: words,
    fontFamily: String(values.fontFamily || FONT_FAMILY),
    height: number("height"),
    stakes: Number(values.stakes),
    stakeLength: number("stakeLength"),
    stakeWidth: number("stakeWidth"),
    point: number("point"),
    bar: values.bar === true,
  };
  return topperProblem(topper)
    ? text("refused.topper")
    : (topper as unknown as Topper);
}
