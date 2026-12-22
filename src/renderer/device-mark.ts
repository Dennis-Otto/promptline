/**
 * The mark of what hasn't run on a real device yet, Experimental, as a small tag beside
 * its name: gone once the user passed its tests on their own device (Test My Devices…),
 * and saying so where one of them failed, with the day and what the user saw.
 */
import { dayText } from "../shared/device-test-report.ts";
import type { DeviceMark, MarkStates } from "../shared/device-tests.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** What the mark says beside a name, and in full as its hint; null once its tests passed. */
export function markWords(
  mark: DeviceMark,
  marks: MarkStates,
  hint: string,
  locale: Locale,
): {
  readonly label: string;
  readonly hint: string;
  readonly failed: boolean;
} | null {
  const text = textOf(locale);
  const tested = marks[mark];
  if (tested?.state === "works") {
    return null;
  }
  return tested
    ? {
        label: text("deviceTest.failedHere"),
        hint: text("deviceTest.failedHint", {
          day: dayText(tested.at, locale),
          note: tested.note,
        }).trim(),
        failed: true,
      }
    : { label: text("laser.experimental"), hint, failed: false };
}

/** The tag beside a button of the sheet of the devices; nothing once its tests passed. */
export function markHtml(
  mark: DeviceMark,
  marks: MarkStates,
  hint: string,
  locale: Locale,
): string {
  const words = markWords(mark, marks, hint, locale);
  return words
    ? `<span class="experimental${words.failed ? " failed" : ""}" title="${escapeHtml(words.hint)}">${escapeHtml(words.label)}</span>`
    : "";
}
