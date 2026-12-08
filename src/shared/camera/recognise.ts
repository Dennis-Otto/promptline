/**
 * What material lies on the bed, guessed from a straight photo of the largest piece
 * found: its mean colour, as hue, chroma and lightness, and its texture, how much the
 * grey changes from one spot to the next half a millimetre on, which the grain of wood
 * shows and a smooth sheet of acrylic or MDF doesn't. Each kind of material that the
 * photo tells apart has the look of a sheet of it under the fill light, and each example
 * photo that the user keeps of a material of the library is a look of that material; the
 * nearest look names the material that the sheet of the laser suggests, with how sure
 * the guess is. It stays a suggestion that the user takes or not: dark wood and leather,
 * or white card and white acrylic, look much alike. Clear acrylic is never found, as the
 * honeycomb shows through it. The looks of the kinds are first guesses from the colours
 * of the materials, not yet measured on photos of an X1. Plain functions on pixels in
 * RGBA, so that the tests run them without a window.
 */
import { zoneCells } from "../document/bed.ts";
import { MATERIALS, type Material } from "../document/materials.ts";
import type { Rgba } from "./lens.ts";
import type { Piece } from "./material.ts";

/** The kinds of material that the colour and the texture of a photo tell apart. */
export const MATERIAL_KINDS = [
  "poplar",
  "birch",
  "walnut",
  "mdf",
  "cardboard",
  "card",
  "acrylic-white",
  "acrylic-black",
  "leather",
  "slate",
] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

/** How a piece of material looks on a photo. */
export interface Surface {
  /** The hue of its mean colour in degrees: 0 red, 30 orange, 60 yellow. */
  readonly hue: number;
  /** How colourful it is, from 0 for grey to 1. */
  readonly chroma: number;
  /** How light it is, from 0 for black to 1 for white. */
  readonly lightness: number;
  /** How much its grey changes half a millimetre on, from 0 to 255. */
  readonly texture: number;
}

/** A guess at the material of a piece: its kind, the preset to take, and how sure it is. */
export interface MaterialGuess {
  /** The kind whose look is nearest, or sample where an example photo of the user's is. */
  readonly kind: MaterialKind | "sample";
  /** The id of the material of the library that suits the kind and the thickness best. */
  readonly material: string;
  /** The name of the material in each language, where an example photo suggests it. */
  readonly name?: { readonly en: string; readonly de: string };
  /** From 0 to 1: how much nearer the look of the kind is than those of the others. */
  readonly certainty: number;
  readonly surface: Surface;
}

/**
 * The look of each kind under the fill light, and its presets. Light woods are pale and
 * yellow, poplar more so than birch, with a grain; walnut is dark brown with a grain;
 * MDF a smooth middle brown; cardboard a lighter, duller brown; card nearly white and
 * calm; acrylic white or black and smoother than anything; leather a dark warm brown;
 * slate a dark grey of coarse texture.
 */
const KINDS: Readonly<
  Record<MaterialKind, Surface & { readonly presets: readonly string[] }>
> = {
  poplar: {
    hue: 42,
    chroma: 0.2,
    lightness: 0.72,
    texture: 4,
    presets: ["poplar-3", "poplar-4", "poplar-6"],
  },
  birch: {
    hue: 34,
    chroma: 0.25,
    lightness: 0.64,
    texture: 5,
    presets: ["plywood-3", "plywood-6"],
  },
  walnut: {
    hue: 26,
    chroma: 0.2,
    lightness: 0.32,
    texture: 6,
    presets: ["walnut-3"],
  },
  mdf: {
    hue: 29,
    chroma: 0.3,
    lightness: 0.5,
    texture: 1.5,
    presets: ["mdf-3"],
  },
  cardboard: {
    hue: 36,
    chroma: 0.2,
    lightness: 0.56,
    texture: 2.5,
    presets: ["card-1"],
  },
  card: {
    hue: 40,
    chroma: 0.06,
    lightness: 0.86,
    texture: 2,
    presets: ["card-1"],
  },
  "acrylic-white": {
    hue: 0,
    chroma: 0.01,
    lightness: 0.93,
    texture: 0.5,
    presets: ["acrylic-3"],
  },
  "acrylic-black": {
    hue: 0,
    chroma: 0.01,
    lightness: 0.08,
    texture: 0.5,
    presets: ["acrylic-3"],
  },
  leather: {
    hue: 22,
    chroma: 0.3,
    lightness: 0.36,
    texture: 4.5,
    presets: ["leather-2"],
  },
  slate: {
    hue: 210,
    chroma: 0.04,
    lightness: 0.25,
    texture: 6,
    presets: ["slate"],
  },
};

/** How far apart two looks count as one step, in each of their measures. */
const SPREAD = {
  hue: 12,
  chroma: 0.07,
  lightness: 0.1,
  texture: 2,
} as const;
/** Below this chroma the hue of a look tells nothing. */
const GREY = 0.08;
/** The least certainty of a guess that the sheet shows; below it, none. */
export const MIN_CERTAINTY = 0.15;
/** The most spots of a piece that are looked at. */
const MAX_SPOTS = 40_000;
/** The fewest spots that make a look; a smaller piece is no sheet to guess. */
const MIN_SPOTS = 25;

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** The grey of a pixel of a photo, or null where it is clear. */
function greyAt(photo: Rgba, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= photo.width || y >= photo.height) {
    return null;
  }
  const at = (y * photo.width + x) * 4;
  return photo.data[at + 3] === 0
    ? null
    : ((photo.data[at] as number) +
        (photo.data[at + 1] as number) +
        (photo.data[at + 2] as number)) /
        3;
}

/**
 * How a piece looks on a straight photo at a scale of pixels per mm, its loops and box
 * in mm from the photo's corner: the mean colour of the spots wholly inside it, a mm
 * apart or more, and how much the grey changes half a mm on from each; null where too
 * few spots lie inside.
 */
export function surfaceOf(
  photo: Rgba,
  scale: number,
  piece: Pick<Piece, "loops" | "box">,
): Surface | null {
  const { box } = piece;
  const cell = Math.max(1, Math.sqrt((box.width * box.height) / MAX_SPOTS));
  const columns = Math.ceil(box.width / cell) + 2;
  const rows = Math.ceil(box.height / cell) + 2;
  const [left, top] = [box.x - cell, box.y - cell];
  const inside = zoneCells(piece.loops, columns, rows, cell, left, top);
  const step = Math.max(1, Math.round(scale / 2));
  const sums = [0, 0, 0];
  let [spots, changes, pairs] = [0, 0, 0];
  inside.forEach((on, index) => {
    if (!on) {
      return;
    }
    const x = Math.floor((left + ((index % columns) + 0.5) * cell) * scale);
    const y = Math.floor(
      (top + (Math.floor(index / columns) + 0.5) * cell) * scale,
    );
    const grey = greyAt(photo, x, y);
    if (grey === null) {
      return;
    }
    const at = (y * photo.width + x) * 4;
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] =
        (sums[channel] as number) + (photo.data[at + channel] as number);
    }
    spots += 1;
    for (const next of [
      greyAt(photo, x + step, y),
      greyAt(photo, x, y + step),
    ]) {
      if (next !== null) {
        changes += Math.abs(next - grey);
        pairs += 1;
      }
    }
  });
  if (spots < MIN_SPOTS) {
    return null;
  }
  const [red, green, blue] = sums.map((sum) => sum / spots / 255) as [
    number,
    number,
    number,
  ];
  const most = Math.max(red, green, blue);
  const least = Math.min(red, green, blue);
  const chroma = most - least;
  const turn =
    chroma === 0
      ? 0
      : most === red
        ? (green - blue) / chroma
        : most === green
          ? (blue - red) / chroma + 2
          : (red - green) / chroma + 4;
  return {
    hue: round((turn * 60 + 360) % 360, 1),
    chroma: round(chroma, 3),
    lightness: round((most + least) / 2, 3),
    texture: round(pairs === 0 ? 0 : changes / pairs, 2),
  };
}

/**
 * How many steps of SPREAD a surface lies from a look: of a kind, or of an example
 * photo; without the texture for a picture file, whose scale is not known.
 */
function distance(surface: Surface, look: Surface, texture = true): number {
  // The hue counts as much as both are colourful; round the circle, the shorter way.
  const turn = Math.abs(surface.hue - look.hue) % 360;
  const hue =
    (Math.min(turn, 360 - turn) / SPREAD.hue) *
    Math.min(1, Math.min(surface.chroma, look.chroma) / GREY);
  return Math.hypot(
    hue,
    (surface.chroma - look.chroma) / SPREAD.chroma,
    (surface.lightness - look.lightness) / SPREAD.lightness,
    texture ? (surface.texture - look.texture) / SPREAD.texture : 0,
  );
}

/**
 * The preset of a kind whose thickness lies nearest a thickness in mm, else its first,
 * among those that the library has; null where it has none of them.
 */
export function presetFor(
  kind: MaterialKind,
  thickness?: number,
  library: readonly Material[] = MATERIALS,
): string | null {
  const presets = KINDS[kind].presets.flatMap((id) => {
    const material = library.find((each) => each.id === id);
    return material ? [material] : [];
  });
  const [first] = presets;
  if (!first) {
    return null;
  }
  if (thickness === undefined) {
    return first.id;
  }
  const away = (material: Material) => Math.abs(material.thickness - thickness);
  return presets.reduce((best, each) => (away(each) < away(best) ? each : best))
    .id;
}

/**
 * The material of the library that a surface looks like most: of the kind whose look
 * is nearest, its preset nearest a thickness in mm, or the material of the user's
 * example photo that is nearest; null where nothing looks like it enough to suggest one.
 * The certainty is the likeness of the nearest material, weighed by how much it stands
 * out from the others, each material counted once by its nearest look.
 */
export function guessMaterial(
  surface: Surface,
  thickness?: number,
  library: readonly Material[] = MATERIALS,
): MaterialGuess | null {
  const likeness = (away: number) => Math.exp(-(away ** 2) / 2);
  const looks = [
    ...MATERIAL_KINDS.flatMap((kind) => {
      const material = presetFor(kind, thickness, library);
      return material === null
        ? []
        : [
            {
              kind,
              material,
              score: likeness(distance(surface, KINDS[kind])),
            },
          ];
    }),
    ...library.flatMap((material) =>
      (material.samples ?? []).map((sample) => ({
        kind: "sample" as const,
        material: material.id,
        name: material.name,
        score: likeness(
          distance(surface, sample.surface, sample.source === "bed"),
        ),
      })),
    ),
  ].sort((one, two) => two.score - one.score);
  // Each material by its nearest look only, so that two looks of one don't share it.
  const counted = new Set<string>();
  const nearest = looks.filter(({ material }) => {
    const first = !counted.has(material);
    counted.add(material);
    return first;
  });
  const best = nearest[0];
  if (!best) {
    return null;
  }
  const total = nearest.reduce((sum, { score }) => sum + score, 0);
  const certainty = round(
    total === 0 ? 0 : (best.score * best.score) / total,
    2,
  );
  if (certainty < MIN_CERTAINTY) {
    return null;
  }
  return {
    kind: best.kind,
    material: best.material,
    ...("name" in best ? { name: best.name } : {}),
    certainty,
    surface,
  };
}

/** The look of a kind, for the tests and the agent: its surface under the fill light. */
export function lookOfKind(kind: MaterialKind): Surface {
  const { hue, chroma, lightness, texture } = KINDS[kind];
  return { hue, chroma, lightness, texture };
}

/**
 * What a piece on a straight photo at a scale of pixels per mm looks like it is made
 * of, a material of the library, the preset nearest a thickness in mm; null where it is
 * too small to tell or looks like nothing known.
 */
export function pieceMaterial(
  photo: Rgba,
  scale: number,
  piece: Pick<Piece, "loops" | "box">,
  thickness?: number,
  library: readonly Material[] = MATERIALS,
): MaterialGuess | null {
  const surface = surfaceOf(photo, scale, piece);
  return surface ? guessMaterial(surface, thickness, library) : null;
}
