/**
 * Why a formula is refused, in the language of the window. The formulas say it in
 * English, as the agents and the main process have it; the inspector and the list of the
 * parameters say it by the texts of the window.
 */
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";

/** What the formulas say, with the text of the window for each and what it names. */
const REFUSALS: readonly [RegExp, MessageKey][] = [
  [/^The formula is empty\.$/, "formula.empty"],
  [/^A comma only writes a decimal number: /, "formula.comma"],
  [
    /^The formula has a sign it doesn't know: (?<sign>.+)$/,
    "formula.unknownSign",
  ],
  [
    /^The formula ends where it needs a number or a name\.$/,
    "formula.endsBeforeValue",
  ],
  [/^The formula ends where it needs (?<sign>.+)\.$/, "formula.endsBefore"],
  [
    /^The formula has (?<found>.+) where it needs a number or a name\.$/,
    "formula.needsValue",
  ],
  [
    /^The formula has (?<found>.+) where it needs (?<sign>.+)\.$/,
    "formula.needs",
  ],
  [/^The formula has (?<found>.+) where it should end\.$/, "formula.goesOn"],
  [/^The document has no parameter (?<name>.+)\.$/, "formula.noParameter"],
  [/^The formula divides by 0\.$/, "formula.dividesByZero"],
  [/^The formula has no function (?<name>.+)\.$/, "formula.noFunction"],
  [/^(?<name>\S+) takes (?<count>\d+) values?\.$/, "formula.takes"],
  [
    /^(?<name>\S+) takes two values or more, parted with a semicolon: /,
    "formula.takesMore",
  ],
  [/^The formula has no finite value\.$/, "formula.notFinite"],
  [
    /^The parameters refer to each other in a loop: (?<chain>.+)\.$/,
    "formula.loop",
  ],
  [
    /^A name of a parameter is letters, digits and underscores, a letter first: (?<name>.*)$/,
    "formula.name",
  ],
  [/^The document has a parameter (?<name>.+) already\.$/, "formula.nameTaken"],
  [/^(?<name>\S+) is a number that formulas know: /, "formula.nameIsNumber"],
  [
    /^The shape takes no (?<key>\S+) of (?<value>.+)\.$/,
    "formula.shapeRefuses",
  ],
  [/^(?<name>.*) makes no shape of (?<numbers>.+)\.$/, "formula.noShape"],
  [/^A formula of the size takes a /, "refused.formulaSize"],
  [/^A formula of the corner radius takes a /, "refused.formulaCorners"],
  [/^(?<name>.*) would be (?<value>\S+) mm wide; /, "formula.noWidth"],
  [/^(?<name>.*) would be (?<value>\S+) mm high; /, "formula.noHeight"],
  [/^(?<name>.*) would have corners of (?<value>\S+) mm; /, "formula.noRadius"],
];

/** Why a formula is refused, in the language of the window; as it is where none of the texts fits. */
export function formulaRefusal(message: string, locale: Locale): string {
  for (const [pattern, key] of REFUSALS) {
    const found = pattern.exec(message);
    if (found) {
      return textOf(locale)(key, { ...found.groups });
    }
  }
  return message;
}
