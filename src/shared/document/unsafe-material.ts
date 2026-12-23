/**
 * The materials that no laser may burn, told by the name that the user gave the material
 * of a drawing: those that give off chlorine or fluorine, which harm the lungs and eat
 * the machine (PVC, also as vinyl, and PTFE), hydrogen cyanide (ABS), those that catch
 * fire rather than cut (polycarbonate), and fibres in resin. Makers of lasers list them
 * so. A material that only may be one of them, such as artificial leather, which is PVC
 * or polyurethane, isn't named. A plain function, for the tests.
 */

/** The words that name such a material alone, in lower case. */
const WORDS: ReadonlySet<string> = new Set([
  "pvc",
  "upvc",
  "cpvc",
  // PVC foam by its brands.
  "forex",
  "sintra",
  "ptfe",
  "abs",
  "lexan",
  "makrolon",
  // Glass and carbon fibre in resin.
  "gfk",
  "cfk",
  "gfrp",
  "cfrp",
  "fr4",
  "g10",
]);

/** What such a material is called within a longer word, as German writes it: Klebevinyl, Glasfaserplatte. */
const STEMS = [
  "vinyl",
  "teflon",
  "polycarbonat",
  "fiberglas",
  "fibreglas",
  "glasfaser",
  "kohlefaser",
  "kohlenstofffaser",
] as const;

/** Plastics of vinyl without chlorine: polyvinyl alcohol and polyvinyl acetate. */
const NO_CHLORINE = "polyvinyla";

/** The words before a fibre that make it one of those above: carbon fibre, glass fiber. */
const FIBRES = /\b(?:carbon|glass)[ -]fib(?:er|re)s?\b/;

/** The words that say that a material holds none of it, before its name and after it. */
const WITHOUT: ReadonlySet<string> = new Set([
  "no",
  "non",
  "without",
  "ohne",
  "kein",
  "keine",
]);
const FREE: ReadonlySet<string> = new Set(["free", "frei"]);

/** Whether a word names a material that no laser may burn. */
const names = (word: string) =>
  WORDS.has(word) ||
  (STEMS.some((stem) => word.includes(stem)) && !word.startsWith(NO_CHLORINE));

/** Whether the name of a material says that no laser may burn it. */
export function unsafeForLaser(name: string): boolean {
  const said = name.toLowerCase();
  const words = said.split(/[^\p{L}\p{N}]+/u);
  return (
    FIBRES.test(said) ||
    words.some(
      (word, at) =>
        names(word) &&
        !word.endsWith("frei") &&
        !WITHOUT.has(words[at - 1] ?? "") &&
        !FREE.has(words[at + 1] ?? ""),
    )
  );
}
