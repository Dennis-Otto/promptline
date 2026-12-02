/**
 * The language that the agent of the chat answers in: the one the user writes in.
 * The tools of Promptline answer in English, and without a word about the language
 * an agent drifts into it between its calls; so each message to it, and each review
 * of its turn, says which language every message of the turn is in.
 */
import type { Locale } from "../shared/i18n.ts";

/** Words that only German uses, of those that most messages have. */
const GERMAN = new Set(
  "und oder der die das den dem des ein eine einen einem einer ist sind mit für auf aus von zu zum zur im ins nicht ich du wir mir mich bitte mach mache zeichne erstelle füge hinzu noch auch wie wo warum kannst soll sollte dann jetzt etwas alle alles mehr größer kleiner oben unten links rechts mitte".split(
    " ",
  ),
);

/** Words that only English uses, of those that most messages have. */
const ENGLISH = new Set(
  "and or the a is are with for on from to of not i you we me please make draw create add more bigger smaller top bottom left right middle what where why can should then now something all it this that".split(
    " ",
  ),
);

/**
 * The language of a message of the user, by its words; where they don't tell, the
 * language of the app.
 */
export function messageLanguage(message: string, locale: Locale): Locale {
  const words = message.toLowerCase().match(/\p{L}+/gu) ?? [];
  const count = (known: ReadonlySet<string>) =>
    words.filter((word) => known.has(word)).length;
  // Umlauts and ß are German, whatever the words.
  const german = count(GERMAN) + (/[äöüß]/i.test(message) ? 2 : 0);
  const english = count(ENGLISH);
  return german === english ? locale : german > english ? "de" : "en";
}

const NAMES: Record<Locale, string> = { de: "German", en: "English" };

/** The line that tells the agent the language of every message of its turn. */
export function languageNote(language: Locale): string {
  return `\n\n(Write every message of this turn in ${NAMES[language]}, the language of the user: the answer and the short notes between your tool calls alike, even though the tools answer in English.)`;
}
