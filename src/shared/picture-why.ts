/**
 * Why no picture came, as the window and the phone say it. The jobs of pictures say it
 * for the agent, in English and of the user in the third person ("The user adds one in
 * the settings"); the user reads here what it comes down to and what helps, in the
 * language of the window. What isn't known here stays as it was said.
 */
import type { MessageKey, Text } from "./i18n.ts";
import { LIMIT_WORDS } from "./limit-stop.ts";

const WHO = "(?<who>The OpenAI API|The Gemini API|OpenRouter)";
const says = (words: string) => new RegExp(`^${WHO} ${words}`);

/** What each reason comes down to, by its first words, the first that fits. */
const REASONS: readonly (readonly [RegExp, MessageKey])[] = [
  [LIMIT_WORDS, "picture.why.limit"],
  [/^No key of OpenRouter is saved/, "picture.why.signIn"],
  [/^No key of (?<who>.+?) is saved/, "picture.why.noKey"],
  [says("made no picture: it doesn't take the key"), "picture.why.key"],
  [says("made no picture: the key has spent"), "picture.why.keyLimit"],
  [says("made no picture: the credit"), "picture.why.credit"],
  [says("made no picture: (?:its|the) limit of"), "picture.why.busy"],
  [says("refused the picture by its rules"), "picture.why.rules"],
  [says("couldn't be reached"), "picture.why.offline"],
  [says("sent no picture"), "picture.why.none"],
  [/^The answer of (?<who>.+?) broke off/, "picture.why.broke"],
  [/^The model at OpenRouter made no picture/, "picture.why.model"],
  [/^Codex isn't installed here/, "picture.why.noCodex"],
  [
    /^The picture came, but couldn't be saved: (?<why>.*)$/s,
    "picture.why.notSaved",
  ],
];

/** The provider that a reason names, by the name that its users know. */
const providerOf = (who: string) =>
  who.includes("OpenAI")
    ? "OpenAI"
    : who.includes("Gemini")
      ? "Google"
      : "OpenRouter";

/** Why no picture came, as the user reads it; the words themselves where none are known for them. */
export function pictureWhy(why: string, text: Text): string {
  for (const [reason, key] of REASONS) {
    const found = reason.exec(why);
    if (found) {
      const { who = "", why: said = "" } = found.groups ?? {};
      return text(key, { provider: providerOf(who), why: said });
    }
  }
  return why;
}

/** The reasons that the next picture would fail for too, until the user changes something or a limit starts anew. */
const FOR_ALL: ReadonlySet<MessageKey> = new Set([
  "picture.why.limit",
  "picture.why.signIn",
  "picture.why.noKey",
  "picture.why.key",
  "picture.why.keyLimit",
  "picture.why.credit",
  "picture.why.offline",
  "picture.why.noCodex",
  "picture.why.notSaved",
]);

/** Whether the reason that no picture came holds for the next pictures too, so that a list of them stops. */
export function stopsPictures(why: string): boolean {
  const known = REASONS.find(([reason]) => reason.test(why));
  return known !== undefined && FOR_ALL.has(known[1]);
}
