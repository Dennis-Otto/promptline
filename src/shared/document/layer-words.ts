/**
 * What the names of the layers of a drawing say that is done with them, as those who draw
 * for a laser name them: "Cut", "Falzlinien", "Engrave text", "Defpoints". As a plain
 * function, so that the tests run it without a file.
 */
import type { Process } from "./model.ts";

/** What a name says: a process, or an engraving of whichever kind fits the shapes. */
export type NamedWork = Process | "engrave";

/** The words that name a layer for what is done with it, in English and German and a few more. */
const NAMED: readonly (readonly [NamedWork, RegExp])[] = [
  [
    "cut",
    /^(cuts?|cutting|cutouts?|cutlines?|(aus)?schnitt\w*|(aus)?schneide\w*|decoupe\w*|coupe|corte|taglio)$/,
  ],
  [
    "score",
    /^(scor(e|es|ed|ing|elines?)|fold(s|ing|lines?)?|falz\w*|falt(en|linien?|ung)|creases?|(an)?ritz\w*|rill\w*|kiss)$/,
  ],
  [
    "engrave",
    /^(engrav\w*|etch\w*|(ein)?grav(ur|uren|iere?n?|iert|iering|ure|ures|ado)|grabado|raster)$/,
  ],
  [
    "none",
    /^(guides?|guidelines?|helpers?|hilfs\w*|construction|konstruktion\w*|dims?|dimensions?|bemassung\w*|defpoints|annotations?|notes?|notizen|reference|referenz|cent(er|re)lines?|mittellinien?|nocut)$/,
  ],
];

/**
 * What the name of a layer of a file says that is done with it; null for a name that says
 * nothing, or two things at once. "Kiss cut" goes through the upper sheet alone, as a
 * score does, and "do not cut" is no cut.
 */
export function namedProcess(name: string): NamedWork | null {
  const words = name
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z]+/);
  const said = new Set(
    NAMED.filter(([, pattern]) => words.some((word) => pattern.test(word))).map(
      ([process]) => process,
    ),
  );
  if (said.has("cut") && words.some((word) => /^(no|not|nicht)$/.test(word))) {
    return "none";
  }
  if (words.includes("kiss")) {
    said.delete("cut");
  }
  return said.size === 1 ? ([...said][0] as NamedWork) : null;
}
