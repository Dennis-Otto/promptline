/**
 * Whether a picture has enough pixels for the size that it has on the drawing: its
 * pixels per inch against what its process needs, about 254 dpi for engraving, the 10
 * lines per mm of the X1, or the lines per mm that its raster asks, and 300 dpi for a
 * print of the O1; 500 for a generated picture, which keeps them. The inspector warns
 * of a picture that is too coarse and offers to bring it to 500 pixels per inch, and
 * the check of the design lists it.
 */
import { base64Bytes } from "../base64.ts";
import { pictureSize } from "./image.ts";
import { isO1, MACHINES } from "./machines.ts";
import { type Document, type Picture, processOf } from "./model.ts";
import { pictureMachine } from "./plate-passes.ts";
import { keptAtPpi, PICTURE_PPI, ppiSize } from "./ppi.ts";

/** The pixels per inch that a print of the O1 needs for a sharp picture. */
export const PRINT_DPI = 300;

/** The share of what a picture needs that it may lack before it counts as too coarse. */
export const COARSE_SHARE = 0.8;

/** The lines per mm of a laser where the machine of the plate names none. */
const DEFAULT_LINES = 10;

/** How sharp a picture is for its size: its pixels per inch, what it needs, and how much larger it should be. */
export interface Sharpness {
  /** Its pixels per inch at the size it has on the drawing, the coarser way. */
  readonly dpi: number;
  /** The pixels per inch that its process needs. */
  readonly needed: number;
  /** Whether it has clearly fewer than it needs. */
  readonly coarse: boolean;
  /** How many times larger it should be made, 2 or 4, where it is coarse; 1 where not. */
  readonly factor: number;
  /** Whether it is printed rather than engraved. */
  readonly print: boolean;
}

/** The pixels of a picture that a data URL holds, by the header of its PNG or JPEG; null for another. */
export function srcPixels(
  src: string,
  size: (bytes: Uint8Array) => { width: number; height: number } | null,
): { width: number; height: number } | null {
  const comma = src.indexOf(",");
  if (!src.startsWith("data:image/") || comma < 0) {
    return null;
  }
  // The header of a PNG lies in its first bytes, that of a JPEG mostly in its first
  // kilobyte, else in its first tens of kilobytes behind a profile or a thumbnail; the
  // whole picture where it lies further. Each head is a whole number of base64 groups.
  const read = (length: number) => {
    const head = src.slice(comma + 1, comma + 1 + length);
    return size(base64Bytes(head.slice(0, head.length - (head.length % 4))));
  };
  return read(1_024) ?? read(96_000) ?? read(src.length);
}

/**
 * How sharp a picture is at the size it has, with what its process needs: engraved
 * in raster, or printed on the O1; null for a picture that is neither, such as one
 * that is traced, and for one whose pixels can't be read.
 */
export function pictureSharpness(
  document: Document,
  picture: Picture,
  process: string,
  pixels: { readonly width: number; readonly height: number } | null,
): Sharpness | null {
  // That of its plate, as a plate of a drawing for the X1 may be printed on the O1.
  const machine = pictureMachine(document, picture);
  const print = isO1(machine) || process === "print-and-cut";
  if (!pixels || (!print && process !== "engrave-raster")) {
    return null;
  }
  const [a, b, c, d] = picture.transform;
  const width = picture.width * Math.hypot(a, b);
  const height = picture.height * Math.hypot(c, d);
  const dpi = Math.min(
    (pixels.width * 25.4) / width,
    (pixels.height * 25.4) / height,
  );
  const lines =
    picture.raster?.linesPerMm ??
    MACHINES.find((each) => each.id === machine)?.linesPerMm ??
    DEFAULT_LINES;
  // A generated picture aims at the 500 pixels per inch that it keeps.
  const needed =
    picture.generated || keptAtPpi(picture)
      ? PICTURE_PPI
      : print
        ? PRINT_DPI
        : Math.round(lines * 25.4);
  const coarse = dpi < needed * COARSE_SHARE;
  return {
    dpi: Math.round(dpi),
    needed,
    coarse,
    factor: coarse ? (dpi * 2 >= needed * COARSE_SHARE ? 2 : 4) : 1,
    print,
  };
}

/**
 * How sharp a picture of the drawing is, by its id: its own pixels, before an
 * engraving made them into dots, at its size and for the process of its layer, or for
 * one that keeps 500 pixels per inch, the pixels that it gets; null for anything else.
 */
export function objectSharpness(
  document: Document,
  id: string,
): Sharpness | null {
  const picture = document.objects[id];
  return picture?.kind === "image"
    ? pictureSharpness(
        document,
        picture,
        processOf(document, id),
        sharpnessPixels(picture),
      )
    : null;
}

/**
 * The pixels that a picture is judged by: its own, before an engraving made them into
 * dots, or for one that keeps 500 pixels per inch, those that it gets, which the main
 * process makes after each size; null where they can't be read.
 */
export function sharpnessPixels(
  picture: Picture,
): { readonly width: number; readonly height: number } | null {
  return keptAtPpi(picture)
    ? ppiSize(picture)
    : srcPixels(picture.original ?? picture.src, pictureSize);
}
