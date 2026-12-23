/**
 * The sheet that makes a picture into a layered picture (Schichtbild): how many sheets
 * of plywood, whether they come from even steps of brightness or from the picture's own
 * tones, and how wide the frame of each is, with a picture of the sheets stacked that
 * follows each change. Plain functions, so that the tests run them without a page.
 */
import {
  LAYERED_LIMITS,
  LAYERED_MODES,
  type LayeredMode,
  type LayeredOptions,
} from "../shared/document/layered.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

const MODE_KEYS: Record<LayeredMode, MessageKey> = {
  levels: "layered.modeLevels",
  tones: "layered.modeTones",
};

/** The form of the sheet as HTML, with the choice it starts with and room for the picture of the stack. */
export function layeredSheetHtml(
  choice: LayeredOptions,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  const [fewest, most] = LAYERED_LIMITS.count;
  const counts = Array.from({ length: most - fewest + 1 }, (_, at) => {
    const count = fewest + at;
    return `<option value="${count}"${count === choice.count ? " selected" : ""}>${count}</option>`;
  }).join("");
  const modes = LAYERED_MODES.map(
    (mode) =>
      `<option value="${mode}"${mode === choice.mode ? " selected" : ""}>${say(MODE_KEYS[mode])}</option>`,
  ).join("");
  return (
    `<p class="hint">${say("layered.hint")}</p>` +
    `<div class="settings-group">` +
    `<label class="setting"><span>${say("layered.count")}</span><select name="count">${counts}</select></label>` +
    `<label class="setting"><span>${say("layered.mode")}</span><select name="mode">${modes}</select></label>` +
    `<label class="setting"><span>${say("layered.frame")}</span><input name="frame" value="${formatNumber(locale, choice.frame)}" inputmode="decimal" autocomplete="off" class="short"></label>` +
    `</div>` +
    `<div class="layered-preview" role="img" aria-label="${say("layered.preview")}"></div>` +
    `<p class="refusal" role="alert" hidden></p>` +
    `<div class="sheet-buttons"><button type="button" value="cancel">${say("file.cancel")}</button>` +
    `<button type="submit" class="primary">${say("layered.make")}</button></div>`
  );
}

/** What the sheet asks for, from the values of its form, or why it can't be. */
export function readLayeredSheet(
  values: Readonly<Record<string, string>>,
  locale: Locale = "en",
): LayeredOptions | string {
  const [fewest, most] = LAYERED_LIMITS.count;
  const count = Math.min(most, Math.max(fewest, Number(values.count) || 0));
  const mode = LAYERED_MODES.includes(values.mode as LayeredMode)
    ? (values.mode as LayeredMode)
    : "levels";
  const frame = parseMm(values.frame ?? "") ?? Number.NaN;
  const [narrowest, widest] = LAYERED_LIMITS.frame;
  if (!(frame >= narrowest && frame <= widest)) {
    return textOf(locale)("layered.refusedFrame", {
      narrowest: formatNumber(locale, narrowest),
      widest: formatNumber(locale, widest),
    });
  }
  return { count, mode, frame };
}
