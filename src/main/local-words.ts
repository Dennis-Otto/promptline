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
