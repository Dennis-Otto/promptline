/** The words of a message that the chat may answer here on the computer (local-turn.ts). */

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
