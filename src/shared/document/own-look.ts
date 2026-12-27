/**
 * How the material of a design looks, also one of the user's own: the library knows no
 * colour of it, but its name says what it is, such as "Schiefer rund 10 cm" or "Black
 * acrylic 3 mm", in English or in German. The canvas made of its material, the picture
 * of it for a customer and the product pictures take it, which showed each of them as
 * birch plywood before.
 */
import { keptBy } from "../kept.ts";
import {
  documentMaterial,
  LOOKS,
  type Look,
  lookOf,
  mixColour,
} from "./look.ts";
import type { Document } from "./model.ts";

/** A look of a kind of material that Promptline brings no values for. */
const look = (
  material: string,
  sheet: string,
  grain: string | null,
  [engrave, cut, score]: readonly [string, string, string],
): Look => ({ material, sheet, grain, engrave, cut, score });

/** The burn of light woods and of dark ones. */
const LIGHT_BURN = ["#5b3a1f", "#3a2412", "#9a7044"] as const;
const DARK_BURN = ["#2f1c0f", "#20130a", "#573720"] as const;

/**
 * The looks by the words of a name, the first that fits: the stones, metals and
 * plastics before the woods, as "Acrylglas" is no glass, and "Pappel" before "Pappe".
 */
const BY_NAME: readonly (readonly [RegExp, Look])[] = [
  [/slate|schiefer|granit/, LOOKS.slate as Look],
  [/\balu|eloxal|eloxiert/, LOOKS["anodised-aluminium"] as Look],
  [/acryl|plexi|perspex|pmma/, LOOKS["acrylic-3"] as Look],
  [
    /glass|glas\b/,
    look("glass", "#d5e2e4", null, ["#f8fbfb", "#eef5f5", "#e6eff0"]),
  ],
  [
    /brass|messing/,
    look("brass", "#c8a85c", null, ["#4a3c22", "#4a3c22", "#80693a"]),
  ],
  [
    /steel|stahl/,
    look("steel", "#b4b9be", null, ["#3b3e42", "#3b3e42", "#73787d"]),
  ],
  [/leather|leder/, LOOKS["leather-2"] as Look],
  [
    /rubber|gummi/,
    look("rubber", "#b4aea6", null, ["#8a847b", "#5e5953", "#9b958d"]),
  ],
  [/cork|kork/, look("cork", "#c79a68", null, LIGHT_BURN)],
  [/felt\b|filz/, look("felt", "#8f9296", null, DARK_BURN)],
  [/kraft/, look("kraft", "#b98f63", null, ["#5a3b20", "#3d2814", "#8a6641"])],
  [/poplar|pappel|basswood|linde\b|lindenholz/, LOOKS["poplar-3"] as Look],
  [/\bcard\b|cardboard|paper|karton|pappe|papier/, LOOKS["card-1"] as Look],
  [/\bmdf\b|\bhdf\b/, LOOKS["mdf-3"] as Look],
  [/walnut|nussbaum|nußbaum/, LOOKS["walnut-3"] as Look],
  // An oak is an Eiche, but soft wood is weiches Holz.
  [/\boak\b|(?<!w)eiche/, look("oak", "#d3b083", "#b08a59", LIGHT_BURN)],
  [/cherry|kirsch/, look("cherry", "#c08a5c", "#a26e42", DARK_BURN)],
  [/bamboo|bambus/, look("bamboo", "#dfc188", "#c6a262", LIGHT_BURN)],
  [/beech|buche/, look("beech", "#dcb58b", "#c69a6c", LIGHT_BURN)],
  [/maple|ahorn/, look("maple", "#ead6b4", "#d8bf95", LIGHT_BURN)],
  [
    /\bpine\b|spruce|\bfir\b|kiefer|fichte|tanne/,
    look("pine", "#e9cd98", "#cf9f5f", LIGHT_BURN),
  ],
];

/**
 * The materials that no laser of the X1 cuts, by their looks: a piece of one is bought in
 * its shape, so that its edges are the material itself, not burnt.
 */
export const UNCUT: ReadonlySet<string> = new Set([
  "slate",
  "anodised-aluminium",
  "glass",
  "brass",
  "steel",
]);

const BLACK = "#1d1e20";

/** The colours that a name says of an acrylic, a leather, a card or a felt, the first that fits, each with its plain word. */
const COLOURS = [
  [/black|schwarz/, BLACK, "black"],
  [/white|wei(?:ß|ss)/, "#f3f3f1", "white"],
  [/gr[ae]y|grau/, "#8d9196", "grey"],
  [/orange/, "#e8792b", "orange"],
  [/yellow|gelb/, "#f0c62f", "yellow"],
  [/turquoise|t(?:ü|ue)rkis|petrol/, "#1f8f93", "turquoise"],
  [/pink|rosa|magenta/, "#e58aa9", "pink"],
  [/purple|violet|lila/, "#7a4f9c", "purple"],
  [/green|gr(?:ü|ue)n/, "#2f7d4a", "green"],
  [/blue|blau/, "#2a5fa8", "blue"],
  [/\bred\b|(?:^|[^a-z])rot(?:e|er|es)?(?![a-z])/, "#b3272d", "red"],
  [/brown|braun|cognac/, "#6b4225", "brown"],
] as const;

/** The plain words of the colours, such as black, which the window offers. */
export const COLOUR_WORDS = COLOURS.map(([, , word]) => word);
export type ColourWord = (typeof COLOURS)[number][2];

/** The colour that a name says, such as that of a mug or of the coat of a tumbler, as #rrggbb; null where it says none. */
export function colourByName(name: string): string | null {
  const words = name.toLowerCase().normalize("NFC");
  return COLOURS.find(([said]) => said.test(words))?.[1] ?? null;
}

/** The three channels of a colour, from 0 to 255. */
const channels = (colour: string): readonly [number, number, number] => {
  const value = Number.parseInt(colour.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
};

/** The plain word of the colour that is nearest to one, for a person to read. */
export function colourWord(colour: string): ColourWord {
  const [red, green, blue] = channels(colour);
  const far = COLOURS.map(([, hex, word]) => {
    const [r, g, b] = channels(hex);
    return { word, far: Math.hypot(r - red, g - green, b - blue) };
  });
  return far.reduce((best, each) => (each.far < best.far ? each : best)).word;
}

/** The kinds that a name may give a colour; the woods keep theirs. */
const COLOURED = new Set(["acrylic-3", "leather-2", "card-1", "felt"]);

/** How a colour takes the laser: what it burns toward, and how far an engraving, a cut and a score go. */
type Burn = readonly [to: string, engrave: number, cut: number, score: number];

/** An acrylic, which the laser frosts lighter and whose cut edge stays clear. */
const FROST: Burn = ["#ffffff", 0.72, 0.15, 0.5];
/** A leather, a card or a felt, which the laser burns darker, and a dark one lighter, as its dye goes. */
const CHAR: Burn = ["#20150c", 0.7, 0.85, 0.45];
const FADE: Burn = ["#9b8b78", 0.6, 0.15, 0.4];

/** A look in the colour that a name says. */
function coloured(base: Look, sheet: string): Look {
  const [to, engrave, cut, score] =
    base.material === "acrylic-3" ? FROST : sheet === BLACK ? FADE : CHAR;
  return {
    ...base,
    sheet,
    engrave: mixColour(sheet, to, engrave),
    cut: mixColour(sheet, to, cut),
    score: mixColour(sheet, to, score),
  };
}

/** The look that a name says, the same for the same name; null where it says none that Promptline knows. */
export const lookByName = keptBy(
  (name: string) => name,
  (name): Look | null => {
    const words = name.toLowerCase().normalize("NFC");
    const base = BY_NAME.find(([said]) => said.test(words))?.[1];
    if (!base) {
      return null;
    }
    const colour = COLOURED.has(base.material)
      ? COLOURS.find(([said]) => said.test(words))?.[1]
      : undefined;
    return colour ? coloured(base, colour) : base;
  },
  64,
);

/** The words of a name that say that light goes through it, and those that say it doesn't though it shines. */
const CLEAR = /clear|transparent|klar|see-through|durchsichtig/;
const DULL =
  /mirror|spiegel|opal|milk|milch|frost|satin|matt|diffus|solid|deckend/;

/**
 * Whether one sees through the material of a design: glass, and an acrylic whose name
 * says no colour, as the one that Promptline knows, or says that it is clear.
 */
export function seeThrough(document: Document): boolean {
  const look = documentLook(document);
  const name = (document.material?.name ?? "").toLowerCase();
  return (
    (look.material === "glass" || look.material === "acrylic-3") &&
    !DULL.test(name) &&
    // One of a colour has a look of its own, made from that of the kind.
    (BY_NAME.some(([, base]) => base === look) || CLEAR.test(name))
  );
}

/**
 * The look of the material of a design: as Promptline knows it, else as its name says,
 * and birch plywood where neither does.
 */
export function documentLook(document: Document): Look {
  const material = documentMaterial(document);
  const known = material !== null && Object.hasOwn(LOOKS, material);
  return (
    (known ? null : lookByName(document.material?.name ?? "")) ??
    lookOf(material)
  );
}
