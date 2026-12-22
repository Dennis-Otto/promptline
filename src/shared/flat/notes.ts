/**
 * What taking a model apart says to the one who asked, and why it makes nothing: each a
 * text of the languages with its values, so that the window says it in its own language
 * and the chat in English.
 */
import { formatNumber, type Locale, type MessageKey, textOf } from "../i18n.ts";

/** A text of the languages with its values. */
export interface KitNote {
  readonly key: Extract<MessageKey, `flat.${string}`>;
  readonly values: Readonly<Record<string, string | number>>;
}

/** A note, its numbers to a hundredth. */
export function note(
  key: KitNote["key"],
  values: KitNote["values"] = {},
): KitNote {
  return {
    key,
    values: Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        name,
        typeof value === "number" ? Math.round(value * 100) / 100 : value,
      ]),
    ),
  };
}

/** A note in a language. */
export function noteText(
  { key, values }: KitNote,
  locale: Locale = "en",
): string {
  return textOf(locale)(
    key,
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        name,
        typeof value === "number" ? formatNumber(locale, value) : value,
      ]),
    ),
  );
}

/** Names in a sentence, a few of them and how many more there are. */
export function namesIn(names: readonly string[], most = 5): string {
  return names.length > most
    ? `${names.slice(0, most).join(", ")} + ${names.length - most}`
    : names.join(", ");
}

/** Why a model can't be taken apart; its message says so in English. */
export class KitError extends Error {
  override readonly name = "KitError";
  readonly why: KitNote;

  constructor(key: KitNote["key"], values: KitNote["values"] = {}) {
    const why = note(key, values);
    super(noteText(note("flat.failed", { why: noteText(why) })));
    this.why = why;
  }
}
