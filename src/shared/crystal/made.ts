/**
 * The crystal of a plate, made: its block, by the artboard, and the points of every
 * object that the laser makes on it, from the bottom layer to the top, so that an
 * object above another keeps the cells that both would take. Helpers, hidden layers
 * and what makes nothing are left out, as an export leaves them out. Plain functions,
 * for the thread of the work.
 */
import { crystalOf } from "../document/crystal.ts";
import {
  type Document,
  type DrawObject,
  plateLeft,
  plateTop,
} from "../document/model.ts";
import { plateObjects } from "../document/plate-objects.ts";
import { type Block, type Piece, type PixelsOf, pieceOf } from "./columns.ts";
import { type CrystalPoints, crystalPoints, MOST_POINTS } from "./points.ts";

/** The block of a document's crystal: the artboard as its front, and its crystal. */
export function blockOf(document: Document): Block {
  return {
    width: document.artboard.width,
    height: document.artboard.height,
    ...crystalOf(document.artboard),
  };
}

/** The objects of a plate that become points, from the top layer down, as they take the glass. */
export function crystalObjects(
  document: Document,
  plate: number,
): DrawObject[] {
  const hidden = new Set(
    document.layers
      .filter((layer) => !layer.visible)
      .flatMap((layer) => layer.objects),
  );
  const processOf = new Map(
    document.layers.flatMap((layer) =>
      layer.objects.map((id) => [id, layer.process] as const),
    ),
  );
  return plateObjects(document, plate)
    .map((id) => document.objects[id] as DrawObject)
    .filter(
      (object) =>
        !object.helper &&
        !hidden.has(object.id) &&
        (object.process ?? processOf.get(object.id)) !== "none",
    )
    .reverse();
}

/** The data URLs of the pictures whose pixels the crystal of a plate reads. */
export function crystalSources(document: Document, plate: number): string[] {
  const sources = new Set<string>();
  for (const object of crystalObjects(document, plate)) {
    if (object.kind === "image" && !object.model) {
      sources.add(object.depth ? (object.original ?? object.src) : object.src);
      const from = object.depth && document.objects[object.depth.from];
      if (from?.kind === "image") {
        sources.add(from.src);
      }
    }
  }
  return [...sources];
}

/** The pieces of the crystal of a plate, each object that makes points, the top first. */
export function crystalPieces(
  document: Document,
  plate: number,
  pixels: PixelsOf,
): Piece[] {
  const block = blockOf(document);
  const origin: [number, number] = [
    plateLeft(document, plate),
    plateTop(document, plate),
  ];
  return crystalObjects(document, plate).flatMap((object) => {
    const from =
      object.kind === "image" && object.depth
        ? document.objects[object.depth.from]
        : undefined;
    const piece = pieceOf(
      object,
      block,
      origin,
      pixels,
      from?.kind === "image" ? from : undefined,
    );
    return piece ? [piece] : [];
  });
}

/** The crystal of a plate, made: its block and its points. */
export function crystalMade(
  document: Document,
  plate: number,
  pixels: PixelsOf,
  most: number = MOST_POINTS,
): { readonly block: Block; readonly made: CrystalPoints } {
  const block = blockOf(document);
  return {
    block,
    made: crystalPoints(block, crystalPieces(document, plate, pixels), most),
  };
}
