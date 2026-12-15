/**
 * What a nesting of an agent tries while it searches, which the window shows on the
 * canvas and in the chat until the step comes: the drawing as that try lays it. A
 * detail photo of the X1 shows itself the same way as it grows.
 */
import { type BedPhoto, photographedBed } from "./document/bed.ts";
import type { Document } from "./document/model.ts";

export type NestLook =
  /** A size of the drawings of SVG files, and whether nesting fits them all at it. */
  | {
      readonly kind: "size";
      readonly document: Document;
      readonly size: number;
      readonly fits: boolean;
    }
  /** The size found, at which the drawings are nested once more, closer. */
  | {
      readonly kind: "placing";
      readonly document: Document;
      readonly size: number;
    }
  /**
   * A way of nesting the parts, the how-manyth that it tries of how many it plans, on
   * which plate, counted from 0, and the largest free rectangle of the best so far, as
   * a share of the room; `window` where the window's own button started it, which the
   * chat then doesn't show.
   */
  | {
      readonly kind: "nesting";
      readonly document: Document;
      readonly tries: number;
      readonly of?: number;
      readonly best?: number;
      readonly plate?: number;
      readonly window?: boolean;
    }
  /** The copies of a part that fit onto the free material, as many as laid so far. */
  | {
      readonly kind: "fitting";
      readonly document: Document;
      readonly count: number;
    }
  /**
   * The copies of a series of names made so far, the how-manyth of how many, before
   * they are nested; `window` where the window's own sheet started it.
   */
  | {
      readonly kind: "series";
      readonly document: Document;
      readonly made: number;
      readonly of: number;
      readonly window?: boolean;
    }
  /**
   * The shapes that a combination has so far, which the page shows itself while its
   * workers combine them: the pairs combined, of how many.
   */
  | {
      readonly kind: "combining";
      readonly document: Document;
      readonly done: number;
      readonly of: number;
    }
  /**
   * The pieces of the paper of a model laid onto the drawing so far, of how many,
   * before they are nested; `window` where the window's own sheet started it, which the
   * chat then doesn't show.
   */
  | {
      readonly kind: "unfolding";
      readonly document: Document;
      readonly laid: number;
      readonly of: number;
      readonly window?: boolean;
    }
  /**
   * A detail photo of the X1 as it grows, each photo where it lands: the photos taken,
   * of how many; `window` where the window's own sheet started it, which the chat then
   * doesn't show.
   */
  | {
      readonly kind: "mosaic";
      readonly document: Document;
      readonly done: number;
      readonly of: number;
      readonly window?: boolean;
    };

/**
 * The look of a detail photo as it grows: the drawing with the detail photo so far as
 * the photo of its bed, under a plate, where the detail photo will lie.
 */
export function mosaicLook(
  document: Document,
  photo: BedPhoto,
  plate: number,
  done: number,
  of: number,
  window = false,
): NestLook {
  return {
    kind: "mosaic",
    document: {
      ...document,
      bed: photographedBed(
        document.bed,
        photo,
        [],
        document.bed?.heights,
        undefined,
        plate,
      ),
    },
    done,
    of,
    ...(window ? { window } : {}),
  };
}
