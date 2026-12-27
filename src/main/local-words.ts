/** The words of a message that the chat may answer here on the computer (local-turn.ts). */
import { letteringText, MAX_LETTERING } from "../shared/document/lettering.ts";

/** The most words that a message here has, so that a longer one goes to the agent. */
export const MOST_WORDS = 9;

/** The words of a message, in small letters, without its punctuation. */
export function wordsOf(prompt: string): string[] {
  return prompt
    .toLowerCase()
    .replace(/[.,!?;:"„“”'’()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** The verbs and the pronouns that a question begins with: "Ist das …", "Soll ich …", "Do I …". */
const ASKING =
  /^(?:ist|sind|war|waren|wird|wurde|werden|muss|müssen|soll|sollte|sollen|darf|brauche|brauchen|brauchst|hat|habe|haben|is|are|was|were|will|must|should|do|does|did|has|have)$/;
const ASKED_OF =
  /^(?:der|die|das|den|dies|dieser|diese|dieses|ich|du|er|sie|es|wir|man|jemand|meine|mein|unsere|the|this|that|these|those|i|you|he|she|it|we|they|my|our)$/;

/**
 * Whether a message asks something rather than says or wants it: by its question mark,
 * or by its first words where the user left it out, as in "Soll ich das spiegeln".
 */
export function asksOnly(prompt: string): boolean {
  const [first = "", second = ""] = wordsOf(prompt);
  return /\?\s*$/.test(prompt) || (ASKING.test(first) && ASKED_OF.test(second));
}

/** Politeness round a request for a name, which asks nothing of its own. */
export const POLITE = String.raw`(?:(?:bitte|mal|doch|jetzt|nun|please|now)\s+)*`;

/** The most words of a name in such a message: with more, it asks for more than a name. */
const NAME_WORDS = 3;

/** A name as a message writes it, without its quotes and its full stop; null for what is none. */
export function writtenName(raw: string): string | null {
  const name = letteringText(
    raw
      .replace(/\s+(?:um|aus|bitte|please)?[.!?]*$/iu, "")
      .replace(/^["„“”'‚‘’«»]+|["„“”'‚‘’«»]+$/gu, ""),
  );
  return name.length <= MAX_LETTERING &&
    name.split(" ").filter((word) => word !== "&").length <= NAME_WORDS &&
    /^\p{L}[\p{L}\p{M}\p{N}&' .-]*$/u.test(name) &&
    !/(?:^|\s)(?:und|oder|and|or)(?:\s|$)/iu.test(name)
    ? name
    : null;
}
