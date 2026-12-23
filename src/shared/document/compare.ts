/**
 * A picture engraved in each raster method side by side, as the sheet Compare and the
 * chat's compare_engraving show it: at the lines per mm that it is engraved at, with
 * its adjustments, in the colours of the material, where the laser's burn shows as
 * dark as its dots are dense. Plain functions on pixels in RGBA, so that the window,
 * its worker and the tests share them.
 */
import { engravingRaster, type Raster, type RasterMode } from "./dither.ts";
import type { Look } from "./look.ts";

/**
 * The methods that are compared, in their order: grey first, then the dots of error
 * diffusion from the finest to the lightest, the threshold, the halftone and the
 * ordered pattern.
 */
export const COMPARE_MODES: readonly RasterMode[] = [
  "grey",
  "floyd-steinberg",
  "jarvis",
  "stucki",
  "atkinson",
  "threshold",
  "halftone",
  "ordered",
];

/**
 * How a preview for the chat shows an engraving: whole, as it looks from a step
 * back, or its middle at the real dots, one pixel each.
 */
export const COMPARE_VIEWS = ["whole", "detail"] as const;
export type CompareView = (typeof COMPARE_VIEWS)[number];

/**
 * The most dots that each method is compared on: a picture that has more at its lines
 * is compared on its middle, so that eight engravings of it stay quick and light.
 */
export const COMPARE_PIXELS = 2_000_000;

/** The longer side of a preview for the chat, in pixels: 256 unless it asks, 64 to 512. */
export const PREVIEW_SIZE = 256;
export const PREVIEW_SIZES = [64, 512] as const;

/** The colours that an engraving is shown in: the material, and the burn of the laser. */
export type Tint = Pick<Look, "sheet" | "engrave">;

/** A part of a picture, in its own mm from its top left corner. */
export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the chat asks the window to compare, for a picture by its id. */
export interface CompareRequest {
  readonly id: string;
  readonly modes: readonly RasterMode[];
  readonly view: CompareView;
  /** The longer side of each preview, in pixels. */
  readonly size: number;
}

/** What the window answers: the previews as PNG, and how they were made. */
export interface CompareAnswer {
  /** The lines per mm that each method was engraved at. */
  readonly lines: number;
  /** The raster that each method was engraved with, but for its mode. */
  readonly raster: Raster;
  /** The part of the picture that was compared, in its own mm. */
  readonly area: Area;
  /** Whether that part is the whole picture. */
  readonly whole: boolean;
  readonly previews: readonly {
    readonly mode: RasterMode;
    readonly png: Uint8Array;
  }[];
}

/** The luminance of a colour as #rrggbb, from 0 to 255. */
function luminance(color: string): number {
  const [red, green, blue] = rgbOf(color);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The red, green and blue of a colour as #rrggbb; black for any other. */
export function rgbOf(color: string): [number, number, number] {
  const value = /^#[0-9a-f]{6}$/i.test(color)
    ? Number.parseInt(color.slice(1), 16)
    : 0;
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** Whether the laser makes a material lighter, as anodised aluminium and slate, rather than darker. */
export function lightens(tint: Tint): boolean {
  return luminance(tint.engrave) > luminance(tint.sheet);
}

/**
 * The raster that the methods are compared with: the picture's own, with its
 * adjustments; else what suits a laser on the material, swapped where the laser
 * lightens it, which a click on a method then keeps.
 */
export function compareBase(raster: Raster | undefined, tint: Tint): Raster {
  return raster ?? engravingRaster(lightens(tint) ? "dark" : "light");
}

/**
 * The part of a picture that is compared at so many lines per mm, with its size in
 * dots: all of it where it has at most `most` dots, else its middle in the same
 * proportions, which has.
 */
export function compareArea(
  width: number,
  height: number,
  lines: number,
  most = COMPARE_PIXELS,
): Area & { readonly dots: { width: number; height: number } } {
  const shrink = Math.min(1, Math.sqrt(most / (width * height * lines ** 2)));
  const part = { width: width * shrink, height: height * shrink };
  return {
    x: (width - part.width) / 2,
    y: (height - part.height) / 2,
    ...part,
    dots: {
      width: Math.max(1, Math.round(part.width * lines)),
      height: Math.max(1, Math.round(part.height * lines)),
    },
  };
}

/**
 * Engraved pixels in the colours of the material, opaque: the material where the
 * laser leaves it, its burn where it burns, between them as deep as the grey.
 */
export function tinted(engraved: Uint8Array, tint: Tint): Uint8Array {
  const sheet = rgbOf(tint.sheet);
  const burn = rgbOf(tint.engrave);
  const out = new Uint8Array(engraved.length);
  for (let at = 0; at < engraved.length; at += 4) {
    const share = (engraved[at + 3] as number) / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      const from = sheet[channel] as number;
      out[at + channel] = Math.round(
        from + ((burn[channel] as number) - from) * share,
      );
    }
    out[at + 3] = 255;
  }
  return out;
}

/** Pixels in RGBA with their size. */
export interface Pixels {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/**
 * Pixels made smaller to a size, each the mean of those that it covers, as the eye
 * sees dots from a step back; as they are where they are no larger.
 */
export function shrunkTo(pixels: Pixels, wide: number, high: number): Pixels {
  if (wide >= pixels.width && high >= pixels.height) {
    return pixels;
  }
  // Smaller one way, as large as they are the other.
  const width = Math.min(wide, pixels.width);
  const height = Math.min(high, pixels.height);
  const sums = new Float64Array(width * height * 4);
  const counts = new Uint32Array(width * height);
  for (let y = 0; y < pixels.height; y += 1) {
    const row = Math.floor((y * height) / pixels.height) * width;
    for (let x = 0; x < pixels.width; x += 1) {
      const to = row + Math.floor((x * width) / pixels.width);
      const from = (y * pixels.width + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        sums[to * 4 + channel] =
          (sums[to * 4 + channel] as number) +
          (pixels.rgba[from + channel] as number);
      }
      counts[to] = (counts[to] as number) + 1;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let at = 0; at < counts.length; at += 1) {
    for (let channel = 0; channel < 4; channel += 1) {
      rgba[at * 4 + channel] = Math.round(
        (sums[at * 4 + channel] as number) / (counts[at] as number),
      );
    }
  }
  return { rgba, width, height };
}

/** The size of pixels made to fit within a longer side, in their proportions, at least one each way. */
export function fitted(
  width: number,
  height: number,
  longest: number,
): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The middle of pixels, at most `size` either way. */
export function middleOf(pixels: Pixels, size: number): Pixels {
  const width = Math.min(size, pixels.width);
  const height = Math.min(size, pixels.height);
  const left = Math.floor((pixels.width - width) / 2);
  const top = Math.floor((pixels.height - height) / 2);
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const from = ((top + y) * pixels.width + left) * 4;
    rgba.set(pixels.rgba.subarray(from, from + width * 4), y * width * 4);
  }
  return { rgba, width, height };
}

/**
 * The preview of an engraving for the chat: the whole of it within the size, or its
 * middle at the real dots.
 */
export function previewOf(
  pixels: Pixels,
  view: CompareView,
  size: number,
): Pixels {
  if (view === "detail") {
    return middleOf(pixels, size);
  }
  const fit = fitted(pixels.width, pixels.height, size);
  return shrunkTo(pixels, fit.width, fit.height);
}

/** Why the window's answer to a comparison is wrong, or null for one that is right. */
export function compareAnswerProblem(answer: unknown): string | null {
  const raw = (answer ?? {}) as Record<string, unknown>;
  const previews = raw.previews;
  return typeof raw.lines === "number" &&
    typeof raw.whole === "boolean" &&
    typeof raw.raster === "object" &&
    raw.raster !== null &&
    typeof raw.area === "object" &&
    raw.area !== null &&
    Array.isArray(previews) &&
    previews.every(
      (each) =>
        typeof (each as { mode?: unknown })?.mode === "string" &&
        (each as { png?: unknown }).png instanceof Uint8Array,
    )
    ? null
    : "the window compared nothing";
}
