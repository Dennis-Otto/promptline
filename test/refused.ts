import { refusalWords } from "../src/shared/refusal.ts";

/** What the window says in German of what a call refuses; a sentence of its own where it refuses nothing. */
export function germanRefusal(call: () => unknown): string {
  try {
    call();
  } catch (error) {
    return refusalWords(error, "de");
  }
  return "Nothing was refused.";
}
