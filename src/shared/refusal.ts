/**
 * Why something can't be made, said twice: an error has the words for an agent, in
 * English and with the tools that help, and may carry what the window says instead, in
 * the language of the user and with what the user can do there.
 */
import {
  type Locale,
  type MessageKey,
  numberText,
  type Text,
  textOf,
} from "./i18n.ts";

/** What the window says of an error: a text, and what it names; a value may be a text itself. */
export interface Refusal {
  readonly key: MessageKey;
  readonly values?: Readonly<
    Record<string, string | number | { readonly key: MessageKey }>
  >;
}

/** A refusal in the words of a language, its numbers as the language writes them. */
export function refusalIn(refusal: Refusal, text: Text): string {
  return text(
    refusal.key,
    Object.fromEntries(
      Object.entries(refusal.values ?? {}).map(([name, value]) => [
        name,
        typeof value === "object"
          ? text(value.key)
          : typeof value === "number"
            ? numberText(text, value)
            : value,
      ]),
    ),
  );
}

/** What the window says of an error: its refusal, the numbers as the language writes them, else its words. */
export function refusalWords(error: unknown, locale: Locale): string {
  const { refusal, message } = error as Error & {
    readonly refusal?: Refusal | undefined;
  };
  return refusal ? refusalIn(refusal, textOf(locale)) : message;
}
