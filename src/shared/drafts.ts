/**
 * The pixels of a request for new pictures: the files that an edit of a region starts
 * from, and a new picture as the request wants it. Plain functions on the bytes of PNGs,
 * which the thread of the work runs, as each takes half a second and more for a picture
 * of the model, and the tests.
 */
import { clearedBackground } from "./document/background.ts";
import { letteringLaid } from "./document/lettering-picture.ts";
import {
  decodePng,
  encodePng,
  hasClearBackground,
  type Pixels,
} from "./png.ts";
import { apiMask, composited, feathered, markedRegion } from "./region-edit.ts";

/** A region of a picture to remake, and the rest kept exactly: the picture, and the weight of each pixel. */
export interface RegionEdit {
  readonly original: Pixels;
  /** From 0, kept, to 1, remade, for each pixel, as regionOf reads the user's mask. */
  readonly region: Float32Array;
  /** Whether the picture is a design in black on white whose name changes, as letteringLaid lays it. */
  readonly lettering?: boolean | undefined;
}

/** The PNGs of an edit of a region: the picture, and as asked with the region marked in colour, and the mask of the API of OpenAI. */
export interface RegionFiles {
  readonly files: {
    readonly original: Uint8Array;
    readonly marked?: Uint8Array;
    readonly mask?: Uint8Array<ArrayBuffer>;
  };
}

/** The PNGs that an edit of a region goes to a picture model with, marked in colour where the model takes no mask, else with its mask. */
export function regionFiles(
  { original, region }: RegionEdit,
  marked: boolean,
): RegionFiles {
  return {
    files: {
      original: encodePng(original),
      ...(marked
        ? { marked: encodePng(markedRegion(original, region)) }
        : {
            mask: encodePng(
              apiMask(region, original.width, original.height),
              true,
            ),
          }),
    },
  };
}

/**
 * A new picture as the request wants it, as a PNG: with a clear background where it
 * asked for one, made clear here where the model left one, and for an edit of a region,
 * laid into that region alone, so that the rest is the picture as it was. "kept" for one
 * that stays as it came; "unreadable" for one that is no PNG.
 */
export function finishedDraft(
  bytes: Uint8Array,
  clear: boolean,
  edit?: RegionEdit,
): Uint8Array | "kept" | "unreadable" {
  const pixels = decodePng(bytes);
  if (!pixels) {
    return "unreadable";
  }
  let made = pixels;
  if (edit) {
    const { original, region, lettering } = edit;
    made = lettering
      ? letteringLaid(original, region, pixels)
      : composited(
          original,
          pixels,
          feathered(region, original.width, original.height),
        );
  }
  if (clear && !hasClearBackground(made)) {
    // The model kept a background: the local removal takes the plain one away.
    const cleared = clearedBackground(made.rgba, made.width, made.height);
    if (cleared) {
      made = { width: made.width, height: made.height, rgba: cleared.rgba };
    }
  }
  return made === pixels ? "kept" : encodePng(made);
}
