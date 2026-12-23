/**
 * What a request for pictures adds to its prompt so that the pictures suit the laser:
 * the shape of picture that fits the part (square, landscape 3:2 or portrait 2:3), a
 * clear background where the motif stands alone, and a style of a short list, each
 * worded for the material and the module that make it. The user chooses a style in the
 * window and on the phone, the agent passes one, and Promptline adds its words to the
 * prompt; docs/mcp.md, "Pictures from a prompt", lists them.
 */
import { PICTURE_SHAPES, type PictureShape } from "./document/clip.ts";

export type { PictureShape };

/** The styles that pictures for the laser come in, in the order that the choice lists them. */
export const PICTURE_STYLES = [
  "line",
  "woodcut",
  "stipple",
  "grey",
  "relief",
  "photo",
] as const;
export type PictureStyle = (typeof PICTURE_STYLES)[number];

/** Whether a value is one of the styles. */
export function isPictureStyle(value: unknown): value is PictureStyle {
  return PICTURE_STYLES.includes(value as PictureStyle);
}

/** The materials whose look the words of a style take into account. */
export const STYLE_MATERIALS = ["wood", "acrylic", "slate", "leather"] as const;
export type StyleMaterial = (typeof STYLE_MATERIALS)[number];

/** What makes the picture: a diode laser, a CO2 laser, or the ink of the O1. */
export type StyleModule = "diode" | "co2" | "print";

/** What each style asks of the picture model. */
const STYLE_WORDS: Readonly<Record<PictureStyle, string>> = {
  line: "Style: a clean line drawing, black lines of an even weight on pure white, no shading, no grey and no fills, in simple closed shapes.",
  woodcut:
    "Style: a woodcut print, bold black carved shapes and parallel hatching on white, strong silhouettes, no grey tones.",
  stipple:
    "Style: stippling, the shading made only of black dots of one size on pure white, denser where it is darker, no grey lines or areas.",
  grey: "Style: a high-contrast greyscale picture, deep blacks, clean whites and the full range of greys between, crisp detail, no colour.",
  relief:
    "Style: a bas-relief for engraving in depth, the subject sculpted as a smooth relief in greys, raised parts light and deep parts dark, soft even gradients, lit evenly without cast shadows, no texture noise, on a plain black background.",
  photo:
    "Style: a photo prepared for laser engraving, a sharp and evenly lit subject clearly apart from a plain background, strong local contrast, no blown-out highlights and no crushed shadows.",
};

/** How each material shows an engraving, which the words of a style take into account. */
const MATERIAL_WORDS: Readonly<Record<StyleMaterial, string>> = {
  wood: "It is engraved into wood, which burns darker than the screen shows: keep details larger than 0.3 mm, lift the shadows a little and avoid large solid black areas, which char.",
  acrylic:
    "It is engraved into acrylic, where the marks come out frosted and light: prefer clear shapes and even areas to fine grey gradients, which acrylic shows poorly.",
  slate:
    "It is engraved into slate, where the marks come out light grey on dark stone: strong shapes and medium detail, no tiny dots or hairlines.",
  leather:
    "It is engraved into leather, which darkens and softens the marks: bold shapes and medium detail, no very fine lines.",
};

/** What each module does well, which the words of a style take into account. */
const MODULE_WORDS: Readonly<Record<StyleModule, string>> = {
  diode:
    "A diode laser makes it, which renders clear black and white better than subtle greys.",
  co2: "A CO2 laser makes it, which renders greys and fine detail well.",
  print:
    "It is printed in colour on the xTool O1: rich colours are fine, with crisp edges and no white halo round the motif.",
};

/** The material of a drawing, as its name or id reads, where it is one that a style knows. */
export function styleMaterialOf(
  name: string | undefined,
): StyleMaterial | null {
  const words = (name ?? "").toLowerCase();
  // An oak is an Eiche, but soft leather is weiches Leder.
  if (
    /wood|holz|plywood|sperrholz|birch|birke|walnut|nuss|maple|ahorn|mdf|bamboo|bambus|oak|(?<!w)eiche|cherry|kirsch|pine|kiefer|spruce|fichte|poplar|pappel|beech|buche|basswood|linde/.test(
      words,
    )
  ) {
    return "wood";
  }
  if (/acryl|plexi|pmma/.test(words)) {
    return "acrylic";
  }
  if (/slate|schiefer|stone|stein|granite|granit|marble|marmor/.test(words)) {
    return "slate";
  }
  if (/leather|leder/.test(words)) {
    return "leather";
  }
  return null;
}

/**
 * The words that a style adds to a prompt: what the style is, then how the material and
 * the module show it, where they are known.
 */
export function styleWords(
  style: PictureStyle,
  material: StyleMaterial | null = null,
  module: StyleModule | null = null,
): string {
  return [
    STYLE_WORDS[style],
    ...(material ? [MATERIAL_WORDS[material]] : []),
    ...(module ? [MODULE_WORDS[module]] : []),
  ].join(" ");
}

/**
 * The shape of picture that fits a place of a width and a height: landscape where it
 * is clearly wider than high, portrait where it is clearly higher, square between, by
 * which of the shapes lies nearest to its proportions on a scale of ratios.
 */
export function shapeFor(width: number, height: number): PictureShape {
  const ratio = Math.log(width / height);
  return (Object.keys(PICTURE_SHAPES) as PictureShape[]).reduce((best, each) =>
    Math.abs(Math.log(PICTURE_SHAPES[each]) - ratio) <
    Math.abs(Math.log(PICTURE_SHAPES[best]) - ratio)
      ? each
      : best,
  );
}

/** The pixels of a picture of each shape, as the picture model makes it. */
export const SHAPE_PIXELS: Readonly<
  Record<PictureShape, { readonly width: number; readonly height: number }>
> = {
  square: { width: 1024, height: 1024 },
  landscape: { width: 1536, height: 1024 },
  portrait: { width: 1024, height: 1536 },
};

/** What the picture model is told of the shape of its pictures. */
export function shapeWords(shape: PictureShape): string {
  const { width, height } = SHAPE_PIXELS[shape];
  return {
    square: `Make each picture square, ${width}×${height} pixels.`,
    landscape: `Make each picture in landscape format, ${width}×${height} pixels (3:2).`,
    portrait: `Make each picture in portrait format, ${width}×${height} pixels (2:3).`,
  }[shape];
}

/** What the picture model is told where the motif stands alone without a background. */
export const CLEAR_WORDS =
  "Make the background fully transparent: a PNG with an alpha channel, the motif alone with clean edges, no backdrop, no frame and no shadow on the ground.";

/**
 * What the picture model is told of the style reference of the project, which goes
 * with the request as its last picture: to take its style, not its content.
 */
export const REFERENCE_WORDS =
  "The last attached picture is the style reference of this project: match its style, its line work, its shading and its palette closely, so that the new picture looks like part of the same set; take nothing of its content unless the request asks for it.";
