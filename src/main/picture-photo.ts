/**
 * The photo of the bed as a picture of the window needs it. The page draws the photo
 * only where a picture shows the bed, as render_preview does in its mode material, and
 * there only the part of it inside the picture, at the picture's density; yet the
 * document went to the page with the whole photo for every picture, megabytes that the
 * page decoded again as it drew. So the main process sends the page no photo where a
 * picture leaves it out, and elsewhere a small JPEG of the part that shows, cut out of
 * the photo and made no finer than the picture, which lies exactly where that part
 * lay. It decodes each photo once and keeps the last few, so that the next picture of
 * the same photo only cuts.
 */
import type { BedPhoto } from "../shared/document/bed.ts";
import {
  bedPlate,
  type Document,
  plateCorner,
} from "../shared/document/model.ts";
import type { PictureView } from "../shared/geometry-request.ts";
import type { AskPicture } from "./geometry.ts";

/** A picture as Electron's codec, nativeImage, holds it, as far as the cut uses it. */
export interface PhotoImage {
  isEmpty(): boolean;
  getSize(): { width: number; height: number };
  crop(rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): PhotoImage;
  resize(options: {
    width: number;
    height: number;
    quality?: "good" | "better" | "best";
  }): PhotoImage;
  toJPEG(quality: number): Buffer;
  toPNG(): Buffer;
}

/** Electron's codec of pictures, nativeImage, as far as the cut uses it. */
export interface PhotoCodec {
  createFromDataURL(url: string): PhotoImage;
}

/**
 * How many photos stay decoded: that of the overview camera and a detail photo, as the
 * user goes between them.
 */
export const KEPT_PHOTOS = 2;

/**
 * How many pixels of the picture the part of the photo reaches beyond it on each side,
 * so that its edges are smoothed with what lies beside them, as they were.
 */
export const PHOTO_MARGIN = 2;

/** The quality of the JPEG of the part of the photo. */
export const PHOTO_QUALITY = 90;

/**
 * A photo of one pixel, which keeps the bed in a picture that the photo lies outside
 * of, so that the outlines found on it still show there.
 */
export const NOTHING_SHOWN =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==";

/**
 * The document as the page needs it for a picture at a density, as made of its material
 * where `look` says so, of the part and the way that the view says.
 */
export type TrimPhoto = (
  document: Document,
  dpi: number,
  look: boolean,
  view?: PictureView,
) => Document;

/**
 * Trims the photo of the bed to what a picture shows, with the codec that decodes and
 * cuts it; without one, as in the tests, a picture that shows the photo gets it whole.
 */
export function photoTrimmer(
  codec?: PhotoCodec,
  kept: number = KEPT_PHOTOS,
): TrimPhoto {
  // The photos decoded last, by their data, the newest last; null for one that the
  // codec can't read.
  const decoded: { readonly src: string; readonly image: PhotoImage | null }[] =
    [];
  const decode = (src: string): PhotoImage | null => {
    const known = decoded.find((each) => each.src === src);
    if (known) {
      return known.image;
    }
    const image = codec?.createFromDataURL(src);
    const read = image && !image.isEmpty() ? image : null;
    decoded.push({ src, image: read });
    if (decoded.length > kept) {
      decoded.shift();
    }
    return read;
  };
  return (document, dpi, look, view) => {
    const bed = document.bed;
    if (!bed?.photo) {
      return document;
    }
    // The page draws the photo only where the view shows the bed, and never under the
    // look of the material.
    if (view?.bed !== true || look) {
      return { ...document, bed: { ...bed, photo: undefined } };
    }
    const part = photoPart(
      document,
      bed.photo,
      dpi / 25.4,
      view.region ?? { x: 0, y: 0, ...document.artboard },
      decode,
    );
    return part === bed.photo
      ? document
      : { ...document, bed: { ...bed, photo: part } };
  };
}

/**
 * The part of a photo of the bed that a picture of a region in mm on the canvas shows at
 * `scale` pixels per mm, with its margin: cut out at whole pixels of the photo, one more
 * on each side, so that it lies exactly where it lay, and made smaller where the photo
 * is finer than the picture. The photo as it is where the picture shows all of it at
 * its own density, or where the codec can't read it.
 */
function photoPart(
  document: Document,
  photo: BedPhoto,
  scale: number,
  region: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  },
  decode: (src: string) => PhotoImage | null,
): BedPhoto {
  // The photo lies under the plate that it belongs to.
  const [left, top] = plateCorner(document.artboard, bedPlate(document));
  const margin = PHOTO_MARGIN / scale;
  // The part that shows, in mm from the photo's corner.
  const fromX = Math.max(0, region.x - margin - left - photo.x);
  const fromY = Math.max(0, region.y - margin - top - photo.y);
  const toX = Math.min(
    photo.width,
    region.x + region.width + margin - left - photo.x,
  );
  const toY = Math.min(
    photo.height,
    region.y + region.height + margin - top - photo.y,
  );
  if (toX <= fromX || toY <= fromY) {
    return { ...photo, src: NOTHING_SHOWN };
  }
  const image = decode(photo.src);
  if (!image) {
    return photo;
  }
  const { width, height } = image.getSize();
  // The pixels of the photo per mm.
  const across = width / photo.width;
  const down = height / photo.height;
  const x = Math.max(0, Math.floor(fromX * across) - 1);
  const y = Math.max(0, Math.floor(fromY * down) - 1);
  const cut = {
    x,
    y,
    width: Math.min(width, Math.ceil(toX * across) + 1) - x,
    height: Math.min(height, Math.ceil(toY * down) + 1) - y,
  };
  // As many pixels as the picture shows of it, never more than the photo has.
  const size = {
    width: Math.min(cut.width, Math.ceil((cut.width / across) * scale)),
    height: Math.min(cut.height, Math.ceil((cut.height / down) * scale)),
  };
  const smaller = size.width < cut.width || size.height < cut.height;
  if (!smaller && cut.width === width && cut.height === height) {
    return photo;
  }
  const part = image.crop(cut);
  // Made smaller, a JPEG; at the photo's own pixels, which the picture shows larger, a
  // PNG, so that they come as they were rather than as a JPEG of a JPEG.
  const src = smaller
    ? `data:image/jpeg;base64,${part
        .resize({ ...size, quality: "good" })
        .toJPEG(PHOTO_QUALITY)
        .toString("base64")}`
    : `data:image/png;base64,${part.toPNG().toString("base64")}`;
  return {
    ...photo,
    src,
    x: photo.x + x / across,
    y: photo.y + y / down,
    width: cut.width / across,
    height: cut.height / down,
  };
}

/** Pictures as `ask` draws them, each sent with no more of the photo of the bed than it shows. */
export function trimmedPictures(ask: AskPicture, trim: TrimPhoto): AskPicture {
  return (document, dpi, look = false, view) =>
    ask(trim(document, dpi, look, view), dpi, look, view);
}
