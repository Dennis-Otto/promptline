/**
 * The language that the window speaks now, and its texts. Each part of the window that is
 * a module of its own takes them from here and has those of now, also after the user chose
 * another language, as an import follows what its module sets.
 */
import { type Locale, type Text, textOf } from "../shared/i18n.ts";

/** The language of now; English until the window knows the user's. */
export let locale: Locale = "en";
/** The texts of the language of now. */
export let text: Text = textOf(locale);

/** Speaks another language from now on. */
export function speak(language: Locale): void {
  locale = language;
  text = textOf(language);
}
