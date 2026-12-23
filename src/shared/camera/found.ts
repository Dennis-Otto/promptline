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
  MAX_BED_SHAPES,
  MAX_ZONE_LOOPS,
  MAX_ZONE_POINTS,
  type Point,
  readingOrder,
} from "../document/bed.ts";
import { boardColour } from "./board.ts";
import { edgeSeen, gleams } from "./edge-sure.ts";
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
  /**
   * Whether the photo of the X1's bed is sure of it: of a piece, that all of its edge
   * shows clearly; of a holder, that it is no gleam of light. None for a scan.
   */
  readonly sure?: boolean;
  /** The share of its edge that shows clearly, where that isn't all of it. */
  readonly edge?: number;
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

/** The area of a loop in mm², whichever way it runs. */
function areaOf(loop: readonly Point[]): number {
  let twice = 0;
  loop.forEach(([x, y], at) => {
    const [nextX, nextY] = loop[(at + 1) % loop.length] as Point;
    twice += x * nextY - nextX * y;
  });
  return Math.abs(twice) / 2;
}

/**
 * The loops of a zone that a bed keeps: of 3 points or more, and of more than
 * MAX_ZONE_LOOPS loops or MAX_ZONE_POINTS points, the largest; in their order.
 */
export function boundedZone(zone: readonly (readonly Point[])[]): Point[][] {
  const loops = zone.filter((loop) => loop.length >= 3);
  let points = MAX_ZONE_POINTS;
  const kept = new Set<readonly Point[]>();
  for (const loop of [...loops].sort((one, two) => areaOf(two) - areaOf(one))) {
    if (kept.size < MAX_ZONE_LOOPS && loop.length <= points) {
      kept.add(loop);
      points -= loop.length;
    }
  }
  return loops.filter((loop) => kept.has(loop)).map((loop) => [...loop]);
}

/**
 * The pieces or holders that a bed keeps, largest first as found: at most
 * MAX_BED_SHAPES, each its outline, its largest loop, and of its holes and burns at
 * most as many as a zone has loops, all of them at most MAX_ZONE_POINTS points; the
 * largest outlines first, then the largest holes. Loops of fewer than 3 points none.
 */
export function boundedPieces(pieces: readonly Piece[]): Piece[] {
  let points = MAX_ZONE_POINTS;
  const outlines = new Map<Piece, readonly Point[]>();
  for (const piece of pieces.slice(0, MAX_BED_SHAPES)) {
    const [outline] = piece.loops
      .filter((loop) => loop.length >= 3)
      .sort((one, two) => areaOf(two) - areaOf(one));
    if (outline && outline.length <= points) {
      outlines.set(piece, outline);
      points -= outline.length;
    }
  }
  const holes = [...outlines].flatMap(([piece, outline]) =>
    piece.loops
      .filter((loop) => loop !== outline && loop.length >= 3)
      .map((loop) => ({ piece, loop, area: areaOf(loop) })),
  );
  const kept = new Set<readonly Point[]>(outlines.values());
  const count = new Map<Piece, number>();
  for (const { piece, loop } of holes.sort((one, two) => two.area - one.area)) {
    const loops = (count.get(piece) ?? 1) + 1;
    if (loops <= MAX_ZONE_LOOPS && loop.length <= points) {
      kept.add(loop);
      count.set(piece, loops);
      points -= loop.length;
    }
  }
  return [...outlines.keys()].map((piece) => ({
    ...piece,
    loops: piece.loops.filter((loop) => kept.has(loop)),
  }));
}

/**
 * What a straight photo at a scale of pixels per mm shows, whose corner lies at a point
 * of the artboard: the material within an area from its corner, if given, its zone,
 * its pieces and holders; options as materialOf takes them. On the bed of the X1, also how
 * sure it is of each, and the stretches of their edges that it only guesses.
 */
export function onBed(
  photo: Rgba,
  scale: number,
  corner: Point,
  inside?: Area,
  options: MaterialOptions = {},
): OnBed {
  const found = materialOf(photo, scale, inside, options);
  // No more than a bed keeps, so that a photo of any material goes under the drawing.
  const zone = boundedZone(zoneOf(found.mask, MATERIAL_MARGIN, inside)).map(
    (loop) =>
      loop.map(([x, y]): Point => [round(x + corner[0]), round(y + corner[1])]),
  );
  const pieces = readingOrder(boundedPieces(found.pieces), ({ box }) => box);
  const holders = readingOrder(boundedPieces(found.holders), ({ box }) => box);
  const outlines: BedOutlines = {
    pieces: pieces.map((piece) => shapeOf(piece, corner)),
    holders: holders.map((holder) => shapeOf(holder, corner)),
  };
  if (options.bed === false) {
    return {
      zone,
      pieces: summary(pieces, corner),
      holders: summary(holders, corner),
      outlines,
      found,
    };
  }
  const outlineOf = (piece: Piece) =>
    [...piece.loops].sort(
      (one, two) => areaOf(two) - areaOf(one),
    )[0] as Point[];
  const seen = pieces.map((piece) => edgeSeen(photo, scale, outlineOf(piece)));
  const unsure = seen.flatMap((each) =>
    each.unsure.map((line) =>
      line.map(([x, y]): Point => [round(x + corner[0]), round(y + corner[1])]),
    ),
  );
  return {
    zone,
    pieces: summary(pieces, corner).map((piece, at) => {
      const { share, unsure } = seen[at] as (typeof seen)[number];
      return unsure.length === 0
        ? { ...piece, sure: true }
        : { ...piece, sure: false, edge: round(share) };
    }),
    holders: summary(holders, corner).map((holder, at) => ({
      ...holder,
      sure: !gleams(photo, scale, outlineOf(holders[at] as Piece)),
    })),
    outlines: unsure.length > 0 ? { ...outlines, unsure } : outlines,
    found,
  };
}

/**
 * What a scan of the O1's board shows, cut to the board, at `scale` pixels per mm, its
 * corner at a point of the artboard: the material without the bare board's grey, and no
 * holders, as on a scan of the C1.
 */
export function onBoard(
  image: Rgba,
  scale: number,
  corner: Point = [0, 0],
): OnBed {
  return onBed(
    withoutMat(image, boardColour(image, scale)),
    scale,
    corner,
    undefined,
    { bed: false },
  );
}

/**
 * What a scan of the C1 made straight onto its mat shows, at `scale` pixels per mm, its
 * corner at a point of the artboard: the material without the bare mat, by its colour
 * beside its grid where that shows, and no holders, as nothing holds a sheet on the mat.
 */
export function onMat(
  image: Rgba,
  scale: number,
  corner: Point = [0, 0],
): OnBed {
  const colour = matColour(image, scale);
  return onBed(
    colour ? withoutMat(image, colour) : image,
    scale,
    corner,
    undefined,
    { bed: false },
  );
}

/**
 * What the photo of the bed under the drawing shows, found again from its pixels: on a
 * photo of the X1, the material within the reach of its laser, the artboard of a size
 * from 0, 0; on a scan of the C1, the material without the bare mat and no holders, as
 * the C1's own scans find it; on a scan of the O1's board, the same without its board.
 * Null where its pixels can't be read.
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
  if (photo.camera === "board") {
    return onBoard(image, scale, corner);
  }
  if (photo.camera === "scan") {
    return onMat(image, scale, corner);
  }
  return onBed(image, scale, corner, {
    x: -photo.x,
    y: -photo.y,
    width: reach.width,
    height: reach.height,
  });
}
