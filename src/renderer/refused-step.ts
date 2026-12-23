/**
 * Why the drawing took no step by hand, in the words of the window. The history refuses
 * in English and with what an agent needs to correct itself; the user sees that the shape
 * jumped back and has to know that nothing is lost, and what to do where that is known. As
 * a plain function, so that the tests run it without a page.
 */
import type { MessageKey } from "../shared/i18n.ts";

/** The refusals that a step by hand can meet, by the words that the history has for them. */
const REFUSALS: readonly (readonly [RegExp, MessageKey])[] = [
  [/another tab/, "refusedStep.tab"],
  [/^The document has no (?:object|layer|group)/, "refusedStep.gone"],
  [/formula|parameter/i, "refusedStep.formula"],
  [/constrain|\bside \d/i, "refusedStep.constraint"],
];

/** What the note says of a step that the drawing refused. */
export function refusedStep(refusal: string): MessageKey {
  return (
    REFUSALS.find(([words]) => words.test(refusal))?.[1] ?? "refusedStep.other"
  );
}
