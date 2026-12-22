/**
 * What a nesting of an agent tries while it searches, which the window shows on the
 * canvas and in the chat until the step comes: the drawing as that try lays it. A
 * detail photo of the X1 shows itself the same way as it grows.
 */
import { type BedPhoto, photographedBed } from "./document/bed.ts";
import type { Document, DrawObject } from "./document/model.ts";
import type { DocumentPatch } from "./document/patch.ts";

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
  /** How many paths a worker of the window makes smooth now. */
  | {
      readonly kind: "smoothing";
      readonly document: Document;
      readonly count: number;
    }
  /** The parts of the drawing, which the thread of the work puts together in 3D now. */
  | { readonly kind: "assembling"; readonly document: Document }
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
    }
  /**
   * What a scan of the O1's board found, outlined, and the prints gliding onto it: onto
   * loose blanks, onto the parts that the X1 cut, or into the pockets of a jig, and how
   * many; the frame shown, of how many; `window` where the window's own sheet started it.
   */
  | {
      readonly kind: "glide";
      readonly document: Document;
      readonly what: "blanks" | "parts" | "jig";
      readonly count: number;
      readonly done: number;
      readonly of: number;
      readonly window?: boolean;
    }
  /**
   * The blanks on a scan of the O1's board or the C1's mat as they are found exactly
   * (trace-look.ts): the stage, found roughly, their rims followed, or their shapes
   * fitted, the blanks followed of how many; `window` where the window started it.
   */
  | {
      readonly kind: "trace";
      readonly document: Document;
      readonly stage: "rough" | "rim" | "fitted";
      readonly done: number;
      readonly of: number;
      readonly window?: boolean;
    }
  /**
   * Alignment marks looked for (align-to-marks.ts): the stage, a photo or scan of the
   * bed, the search, or the close camera at the how-manyth mark of how many; the drawing
   * with a ring around each mark found so far.
   */
  | {
      readonly kind: "marks";
      readonly document: Document;
      readonly stage: "photo" | "finding" | "close";
      readonly done: number;
      readonly of: number;
      readonly window?: boolean;
    };

/** A look without its drawing, each kind with what it says besides. */
type LookWithout = NestLook extends infer Look
  ? Look extends NestLook
    ? Omit<Look, "document">
    : never
  : never;

/**
 * A look as the main process sends it to a window: its drawing whole, or, where the
 * window has a document of the tab, what the look changes in it, by its number, as a
 * step does (patch.ts). A try of a nesting moves a few parts of a large drawing: the
 * window gets those parts, not the megabytes of its pictures every tenth of a second.
 */
export type SentLook = LookWithout &
  (
    | { readonly document: Document }
    | {
        readonly tab?: number | undefined;
        readonly base: number;
        readonly patch: DocumentPatch;
      }
  );

/**
 * The look that the window got, its drawing made from the document of the tab that it
 * has by `patched`; null where it doesn't have the document that the look changes,
 * which only the next look or step shows.
 */
export function receivedLook(
  sent: SentLook,
  patched: (
    tab: number | undefined,
    base: number,
    patch: DocumentPatch,
  ) => Document | null,
): NestLook | null {
  if ("document" in sent) {
    return sent as NestLook;
  }
  const { tab: _tab, base, patch, ...rest } = sent;
  const document = patched(sent.tab, base, patch);
  return document ? ({ ...rest, document } as NestLook) : null;
}

/** The layer of the look that rings the marks found, above the drawing. */
export const MARKS_LOOK_LAYER = "marks-look";

/**
 * The look of marks looked for: the drawing with a red ring around each mark found so
 * far, in mm on the canvas, on a layer of its own that neither prints nor cuts.
 */
export function marksLook(
  document: Document,
  found: readonly (readonly [number, number])[],
  stage: "photo" | "finding" | "close",
  done: number,
  of: number,
  window = false,
): NestLook {
  const rings = found.map(
    (at, index): DrawObject => ({
      id: `${MARKS_LOOK_LAYER}-${index}`,
      kind: "ellipse",
      name: "",
      transform: [1, 0, 0, 1, at[0], at[1]],
      style: { fill: null, stroke: "#e5484d", strokeWidth: 0.6 },
      process: null,
      helper: true,
      radiusX: 7,
      radiusY: 7,
    }),
  );
  return {
    kind: "marks",
    document: {
      ...document,
      layers: [
        ...document.layers,
        {
          id: MARKS_LOOK_LAYER,
          name: "",
          visible: true,
          locked: true,
          process: "none",
          objects: rings.map(({ id }) => id),
        },
      ],
      objects: {
        ...document.objects,
        ...Object.fromEntries(rings.map((ring) => [ring.id, ring])),
      },
    },
    stage,
    done,
    of,
    ...(window ? { window } : {}),
  };
}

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
