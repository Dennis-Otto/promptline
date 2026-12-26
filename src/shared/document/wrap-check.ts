/**
 * What the check finds about a picture that goes all the way round a cup: whether its
 * ends still meet on the back, or on both sides of the handle, once somebody changed how
 * wide it is or how round the cup is. Plain functions.
 */
import { isRotary } from "./cup.ts";
import type { Document, Id } from "./model.ts";
import { placedSize } from "./pass-look.ts";

/** The kinds of what the check finds about a picture round a cup. */
export type WrapFindingKind = "wrap-gap" | "wrap-overlap";

/** How far the ends of a picture may miss each other in mm before anybody sees it: as much as a pixel at 500 pixels per inch. */
export const ENDS_MEET = 0.05;

/** A picture whose ends don't meet: by how many mm they leave a gap, or lie over each other. */
export interface WrapItem {
  readonly kind: WrapFindingKind;
  readonly id: Id;
  readonly size: number;
}

/** The pictures round the cup of the artboard whose ends don't meet, on the layers that show. */
export function wrapItems(document: Document): WrapItem[] {
  const { artboard } = document;
  if (!isRotary(artboard.machine)) {
    return [];
  }
  const width = artboard.width;
  return document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) => layer.objects)
    .flatMap((id): WrapItem[] => {
      const object = document.objects[id];
      if (object?.kind !== "image" || !object.wraps) {
        return [];
      }
      const missing = width - placedSize(object).width;
      return Math.abs(missing) < ENDS_MEET
        ? []
        : [
            {
              kind: missing > 0 ? "wrap-gap" : "wrap-overlap",
              id,
              size: Math.round(Math.abs(missing) * 100) / 100,
            },
          ];
    });
}
