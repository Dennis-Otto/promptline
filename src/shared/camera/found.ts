/**
 * What a straight photo of the bed shows, on the artboard in mm: the zone where objects
 * belong, each piece of material and each holder that holds one down, the pieces and
 * the holders each in the order that a reader goes, so that the window, the chat and
 * the document number them alike. The X1's photos, the C1's scans and a photo found
 * again give it the same way.
 */
import {
  type BedOutlines,
  type BedPhoto,
  type BedShape,
  type Point,
  readingOrder,
} from "../document/bed.ts";
import type { Rgba } from "./lens.ts";
import {
  type Area,
  type Found,
  MATERIAL_MARGIN,
  type MaterialOptions,
  materialOf,
  type Piece,
  zoneOf,
} from "./material.ts";
import { matColour, withoutMat } from "./scan.ts";

/** A piece of material or a holder found, as the window and the agent hear of it. */
export interface FoundPiece {
  readonly box: { x: number; y: number; width: number; height: number };
  readonly area: number;
  readonly grey: number;
  readonly holes: number;
}

/** What a photo of the bed shows on the artboard, and what was found on it. */
export interface OnBed {
  /** Where objects belong: the material less the margin, in mm to a hundredth. */
  readonly zone: Point[][];
  /** The pieces of material, in the order that a reader goes. */
  readonly pieces: readonly FoundPiece[];
  /** What holds them down, in the order that a reader goes. */
  readonly holders: readonly FoundPiece[];
  /** The outlines of both, in the same orders. */
  readonly outlines: BedOutlines;
  /** What was found, in mm from the corner of the photo, the largest piece first. */
  readonly found: Found;
}

const round = (value: number, places = 2) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** Pieces found, in mm from the corner of the bed, as the window and the agent get them. */
export const summary = (
  pieces: readonly Piece[],
  [x0, y0]: Point,
): FoundPiece[] =>
  pieces.map((piece) => ({
    box: {
      x: round(piece.box.x + x0, 1),
      y: round(piece.box.y + y0, 1),
      width: round(piece.box.width, 1),
      height: round(piece.box.height, 1),
    },
    area: Math.round(piece.area),
    grey: piece.grey,
    holes: piece.loops.length - 1,
  }));

/** The outline of a piece found, from the corner of the photo onto the artboard. */
const shapeOf = (piece: Piece, [x0, y0]: Point): BedShape =>
  piece.loops.map((loop) =>
    loop.map(([x, y]): Point => [round(x + x0), round(y + y0)]),
  );

/**
 * What a straight photo at a scale of pixels per mm shows, whose corner lies at a point
 * of the artboard: the material within an area from its corner, if given, its zone,
 * its pieces and holders; options as materialOf takes them.
 */
export function onBed(
  photo: Rgba,
  scale: number,
  corner: Point,
  inside?: Area,
  options: MaterialOptions = {},
): OnBed {
  const found = materialOf(photo, scale, inside, options);
  const zone = zoneOf(found.mask, MATERIAL_MARGIN, inside).map((loop) =>
    loop.map(([x, y]): Point => [round(x + corner[0]), round(y + corner[1])]),
  );
  const pieces = readingOrder(found.pieces, ({ box }) => box);
  const holders = readingOrder(found.holders, ({ box }) => box);
  return {
    zone,
    pieces: summary(pieces, corner),
    holders: summary(holders, corner),
    outlines: {
      pieces: pieces.map((piece) => shapeOf(piece, corner)),
      holders: holders.map((holder) => shapeOf(holder, corner)),
    },
    found,
  };
}

/**
 * What the photo of the bed under the drawing shows, found again from its pixels: on a
 * photo of the X1, the material within the reach of its laser, the artboard of a size
 * from 0, 0; on a scan of the C1, the material without the bare mat and no holders, as
 * the C1's own scans find it. Null where its pixels can't be read.
 */
export function foundAgain(
  photo: BedPhoto,
  pixels: (src: string) => Rgba | null,
  reach: { readonly width: number; readonly height: number },
): OnBed | null {
  const image = pixels(photo.src);
  if (!image) {
    return null;
  }
  const scale = image.width / photo.width;
  const corner: Point = [photo.x, photo.y];
  if (photo.camera === "scan") {
    const colour = matColour(image, scale);
    return onBed(
      colour ? withoutMat(image, colour) : image,
      scale,
      corner,
      undefined,
      { bed: false },
    );
  }
  return onBed(image, scale, corner, {
    x: -photo.x,
    y: -photo.y,
    width: reach.width,
    height: reach.height,
  });
}
