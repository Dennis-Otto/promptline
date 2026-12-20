/**
 * The sheet of the quote: its fields, the count of pieces and the minutes of assembly
 * of each, which take the time of the newest assembly guide of the chat where the
 * field is empty, and the tables of the quote that the main process reckons; its
 * button saves the quote as a PDF. Plain functions, so that the tests run them.
 */
import type { WindowQuote } from "../main/quote.ts";
import type { GuideTime } from "../shared/document/quote.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { quoteTables } from "../shared/quote-page.ts";
import { escapeHtml } from "./html.ts";

/** The fields of the sheet as the user typed them. */
export interface QuoteFields {
  readonly count: string;
  readonly assembly: string;
}

/** A number as the user types it, with a point or a comma; null for none or one that is wrong. */
function typed(value: string): number | null {
  const number = Number(value.trim().replace(",", "."));
  return value.trim() === "" || !Number.isFinite(number) || number < 0
    ? null
    : number;
}

/**
 * What the sheet asks a quote for: the count, 1 where it is wrong, and the minutes of
 * assembly typed, null where the field is empty, for the guide's time.
 */
export function quoteFieldsAsk(fields: QuoteFields): {
  readonly count: number;
  readonly assemblyMinutes: number | null;
} {
  return {
    count: typed(fields.count) ?? 1,
    assemblyMinutes: typed(fields.assembly),
  };
}

/** What the field of assembly shows while it is empty: the guide's minutes, else 0. */
export function assemblyPlaceholder(guide: GuideTime | null): string {
  return String(guide?.minutes ?? 0);
}

/**
 * The body of the sheet in the language: where the minutes of assembly came from,
 * where the user typed none and a guide gave them, and the tables of the quote.
 */
export function quoteSheetHtml(
  shown: WindowQuote,
  typedMinutes: boolean,
  locale: Locale,
): string {
  const text = textOf(locale);
  const guide =
    shown.guide && !typedMinutes
      ? `<p class="hint quote-guide">${escapeHtml(
          text("quote.fromGuide", {
            guide: shown.guide.guide,
            time: shown.guide.time,
          }),
        )}</p>`
      : "";
  return guide + quoteTables(shown.quote, locale);
}
