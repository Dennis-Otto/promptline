/**
 * The sheet that measures the offset between two devices once, as xTool Studio's
 * calibration of the C1 asks for its line groups: the O1 prints the test, the X1 or
 * the C1 makes its lines beside the printed ones, and the user enters the numbers of the
 * groups whose lines run on as one, in X and in Y. Promptline keeps the offset for the
 * pair and moves the jobs of the second device by it; a second test, made with it,
 * makes it finer. Each part of the test opens in xTool Studio; Promptline starts no
 * job. Plain functions, so that the tests run them without a page.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import {
  GROUPS,
  OFFSET_PAIRS,
  type Offset,
  type OffsetPair,
  type Offsets,
  offsetFor,
  offsetReading,
  pairName,
  secondOf,
} from "../shared/document/device-offset.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** What the sheet shows: the pair chosen, the numbers typed, and what the last action said. */
export interface OffsetSheetState {
  readonly pair: OffsetPair;
  readonly x: string;
  readonly y: string;
  readonly message: string;
  readonly failed: boolean;
}

/** The sheet as it opens for a pair, its fields empty. */
export function offsetSheetState(pair: OffsetPair = "o1>x1"): OffsetSheetState {
  return { pair, x: "", y: "", message: "", failed: false };
}

/** An offset in words, such as "X 0,3 mm, Y −0,2 mm". */
export function offsetWords(offset: Offset, locale: Locale): string {
  const mm = (value: number) => formatNumber(locale, String(value));
  return textOf(locale)("offset.value", { x: mm(offset.x), y: mm(offset.y) });
}

/** The sheet as HTML: the pair, the offset kept, the three steps of the test and its buttons. */
export function offsetSheetHtml(
  state: OffsetSheetState,
  offsets: Offsets,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const kept = offsetFor(offsets, state.pair);
  const second = secondOf(state.pair).toUpperCase();
  const pairs = OFFSET_PAIRS.map(
    (pair) =>
      `<option value="${pair}"${pair === state.pair ? " selected" : ""}>${escapeHtml(pairName(pair))}</option>`,
  ).join("");
  const field = (name: "x" | "y") =>
    `<label class="field"><span class="label">${escapeHtml(text(`offset.${name}`))}</span>` +
    `<input name="${name}" value="${escapeHtml(state[name])}" inputmode="numeric" autocomplete="off" placeholder="1–${GROUPS}" title="${escapeHtml(text("offset.range", { max: GROUPS }))}"></label>`;
  const message = state.message
    ? `<p class="offset-message${state.failed ? " failed" : ""}" role="${state.failed ? "alert" : "status"}">${escapeHtml(state.message)}</p>`
    : "";
  return (
    `<label class="field"><span class="label">${escapeHtml(text("offset.pair"))}</span><select name="pair">${pairs}</select></label>` +
    `<p class="offset-kept">${escapeHtml(
      kept
        ? text("offset.kept", {
            value: offsetWords(kept, locale),
            device: second,
          })
        : text("offset.none"),
    )}</p>` +
    `<ol class="offset-steps">` +
    `<li><p class="offset-step-text">${escapeHtml(text("offset.step1"))}</p><button type="button" data-offset-open="print">${escapeHtml(text("offset.openPrint"))}</button></li>` +
    `<li><p class="offset-step-text">${escapeHtml(text(state.pair === "o1>x1" ? "offset.step2.x1" : "offset.step2.c1"))}</p><button type="button" data-offset-open="cut">${escapeHtml(text("offset.openCut", { device: second }))}</button></li>` +
    `<li><p class="offset-step-text">${escapeHtml(text("offset.step3"))}</p><div class="offset-fields">${field("x")}${field("y")}</div></li>` +
    `</ol>${message}` +
    `<div class="offset-buttons">${kept ? `<button type="button" data-offset-forget>${escapeHtml(text("offset.forget"))}</button>` : ""}<button type="button" data-offset-close>${escapeHtml(text("offset.close"))}</button><button type="button" class="primary" data-offset-keep>${escapeHtml(text("offset.keep"))}</button></div>`
  );
}

/**
 * What the numbers typed say: the offsets with the pair's new offset, and the words
 * that the sheet says of it; or the words that say what to type, where a number is no
 * group's.
 */
export function offsetKept(
  state: OffsetSheetState,
  offsets: Offsets,
  locale: Locale = "en",
):
  | { readonly offset: Offset; readonly message: string }
  | { readonly offset: null; readonly message: string } {
  const text = textOf(locale);
  const group = (value: string) =>
    /^\s*\d+\s*$/.test(value) ? Number(value) : Number.NaN;
  const reading = offsetReading(
    group(state.x),
    group(state.y),
    offsetFor(offsets, state.pair),
  );
  if (!reading) {
    return { offset: null, message: text("offset.range", { max: GROUPS }) };
  }
  const words = text("offset.keptNow", {
    value: offsetWords(reading.offset, locale),
  });
  return {
    offset: reading.offset,
    message: `${words} ${text(reading.edge ? "offset.edge" : "offset.again")}`,
  };
}
