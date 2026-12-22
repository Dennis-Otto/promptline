/**
 * The accent of the system as the window can use it: an area in the accent that words
 * can be read on, the colour of those words, black or white, and the accent as the
 * colour of words, dark enough in the light look and light enough in the dark one. A
 * system may have an accent as light as yellow, on which white words are gone.
 */

/** A colour as its red, green and blue, from 0 to 255. */
type Color = readonly [number, number, number];

/** The least contrast of words to what they stand on, as WCAG 2.2 asks for it (AA). */
export const READABLE = 4.5;

/** The contrast of words in the accent, with some to spare for a tint of it under them. */
const TINTED = 5;

/** The least contrast of large words and of controls. */
const VISIBLE = 3;

/** What words stand on where that is hardest to read on: a filled row of a sheet, in the light and the dark look. */
export const LIGHT_GROUND = "#e7e7ea";
export const DARK_GROUND = "#3b3b40";

/** The words on a light accent: the black of the light look. */
const BLACK = "#1d1d1f";
const WHITE = "#ffffff";

function colorOf(hex: string): Color {
  const [red, green, blue] = [1, 3, 5].map((at) =>
    Number.parseInt(hex.slice(at, at + 2), 16),
  );
  return [red as number, green as number, blue as number];
}

function hexOf(color: Color): string {
  return `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

/** The relative luminance of a colour, from 0 for black to 1 for white, as WCAG defines it. */
export function luminance(hex: string): number {
  const [red, green, blue] = colorOf(hex).map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast of two colours, from 1 for the same to 21 for black on white. */
export function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** A colour moved towards black or white, in steps of a hundredth, until it has a contrast to a ground. */
function readableOn(
  hex: string,
  ground: string,
  towards: string,
  least: number,
): string {
  const from = colorOf(hex);
  const to = colorOf(towards);
  let color = hex;
  for (
    let step = 1;
    contrast(color, ground) < least && step <= 100;
    step += 1
  ) {
    color = hexOf([
      from[0] + ((to[0] - from[0]) * step) / 100,
      from[1] + ((to[1] - from[1]) * step) / 100,
      from[2] + ((to[2] - from[2]) * step) / 100,
    ]);
  }
  return color;
}

/**
 * The properties of style.css that an accent gives. White stands on an accent that white
 * can be seen on, a little darker where the words need it; black on a lighter one.
 */
export function accentProperties(accent: string): Record<string, string> {
  const white = contrast(WHITE, accent) >= VISIBLE;
  return {
    "--accent": white ? readableOn(accent, WHITE, "#000000", READABLE) : accent,
    "--on-accent": white ? WHITE : BLACK,
    "--accent-on-light": readableOn(accent, LIGHT_GROUND, "#000000", TINTED),
    "--accent-on-dark": readableOn(accent, DARK_GROUND, WHITE, TINTED),
  };
}
