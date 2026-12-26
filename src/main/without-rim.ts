/**
 * A picture as it is placed: without the clear rim round what it shows (clear-rim.ts),
 * so that the size and the place that it is given are those of the motif, unless its
 * frame means something (frame-matters.ts). A picture that can have none stays as it
 * came, byte for byte, and at once; of any other, the thread of the work reads the
 * pixels.
 */
import { mayHaveRim, type PixelBox } from "../shared/clear-rim.ts";
import { frameMatters } from "../shared/document/frame-matters.ts";
import { dataUrlOf } from "../shared/document/image.ts";
import type { Document, Picture } from "../shared/document/model.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** The bytes of a picture to place, and where they lay in the whole of it where its rim went. */
export interface ToPlace {
  readonly bytes: Uint8Array;
  readonly cut?: {
    readonly box: PixelBox;
    readonly width: number;
    readonly height: number;
  };
}

/** A picture without its clear rim, where it has one. */
export function trimmedPicture(
  work: Work | undefined,
  bytes: Uint8Array,
): ToPlace | Promise<ToPlace> {
  if (!mayHaveRim(bytes)) {
    return { bytes };
  }
  return (work ?? inlineWork).run("trimmed", { bytes }).then((trimmed) => {
    if (!trimmed) {
      return { bytes };
    }
    const { png, ...cut } = trimmed;
    return { bytes: png, cut };
  });
}

/** A picture as it goes onto a document, as what `picture` says of it: without its clear rim unless its frame means something. */
export function withoutRim(
  work: Work | undefined,
  document: Document,
  bytes: Uint8Array,
  picture: Partial<Picture>,
): ToPlace | Promise<ToPlace> {
  return frameMatters(document, picture)
    ? { bytes }
    : trimmedPicture(work, bytes);
}

/** The data URL of a picture to place: that of the PNG where its rim went, else the one it has. */
export const placedUrl = ({ bytes, cut }: ToPlace, whole: string): string =>
  cut ? dataUrlOf(bytes, "image/png") : whole;
