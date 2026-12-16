/**
 * The pictures of the canvas of the phone and the photo of the bed under it, as
 * docs/phone.md says: the canvas names each picture by its key, and the phone loads it
 * as it shows it, at most PHONE_PICTURE_PIXELS on its longer side, as a JPEG where it
 * is opaque and as a PNG where it is clear somewhere. The app makes each once, with the
 * codec of Electron, and keeps it a while; the phone keeps it as long as it likes.
 */

import { pictureSize } from "../../shared/document/image.ts";
import type { Document } from "../../shared/document/model.ts";
import { canvasPictureKey, shrunk } from "../../shared/phone.ts";
import { type ChatPicture, pictureType } from "../chat-pictures.ts";

/** The longer side of a picture of the canvas as the phone gets it, in pixels. */
export const PHONE_PICTURE_PIXELS = 2048;

/** The most bytes of pictures made small that the app keeps. */
export const KEPT_PICTURE_BYTES = 96 * 1024 * 1024;

/** How good a JPEG of the phone is, from 0 to 100. */
export const PHONE_JPEG_QUALITY = 80;

/** A picture as Electron's codec, nativeImage, holds it, as far as the phone uses it. */
export interface PhonePictureImage {
  isEmpty(): boolean;
  getSize(): { width: number; height: number };
  resize(options: {
    width: number;
    height: number;
    quality?: "good";
  }): PhonePictureImage;
  toJPEG(quality: number): Buffer;
  toPNG(): Buffer;
  /** Its pixels, four bytes each, the last of which is how opaque it is. */
  toBitmap(): Buffer;
}

/** Electron's codec of pictures, nativeImage, as far as the phone uses it. */
export interface PhonePictureCodec {
  createFromBuffer(buffer: Buffer): PhonePictureImage;
}

/**
 * Makes a picture small for the phone, at most `longest` pixels on its longer side, or
 * as small as the shrinker makes it by itself; null where the codec can't read it.
 */
export type PhoneShrink = (
  bytes: Uint8Array,
  longest?: number,
) => ChatPicture | null;

/** Whether every pixel of a bitmap of four bytes each is opaque. */
function opaque(bitmap: Uint8Array): boolean {
  for (let at = 3; at < bitmap.length; at += 4) {
    if (bitmap[at] !== 255) {
      return false;
    }
  }
  return true;
}

/**
 * Makes a picture small for the phone: at most `longest` pixels on its longer side, as
 * a JPEG where every pixel is opaque, else as a PNG. A JPEG small enough already goes
 * as it is, unread; another picture small enough as it is where it would only grow.
 * Null where the codec can't read it, or where there is no codec, as in the tests.
 */
export function phoneShrinker(
  codec?: PhonePictureCodec,
  most = PHONE_PICTURE_PIXELS,
): PhoneShrink {
  return (bytes, longest = most) => {
    const size = pictureSize(bytes);
    if (size?.type === "jpeg" && Math.max(size.width, size.height) <= longest) {
      return { type: "image/jpeg", data: bytes };
    }
    const picture = codec?.createFromBuffer(Buffer.from(bytes));
    if (!picture || picture.isEmpty()) {
      return null;
    }
    const { width, height } = picture.getSize();
    const fits = shrunk(width, height, longest);
    const same = fits.width === width && fits.height === height;
    const small = same ? picture : picture.resize({ ...fits, quality: "good" });
    const jpeg = size?.type === "jpeg" || opaque(small.toBitmap());
    const made = jpeg ? small.toJPEG(PHONE_JPEG_QUALITY) : small.toPNG();
    return same && made.byteLength >= bytes.byteLength
      ? { type: pictureType(bytes), data: bytes }
      : {
          type: jpeg ? "image/jpeg" : "image/png",
          data: new Uint8Array(made),
        };
  };
}

/** The bytes of a data URL of base64. */
export function bytesOf(src: string): Uint8Array {
  return new Uint8Array(Buffer.from(src.slice(src.indexOf(",") + 1), "base64"));
}

/** The pictures of a drawing by their keys, made once for each drawing. */
const keyed = new WeakMap<Document, ReadonlyMap<string, string>>();

/**
 * The data URL of a picture of a drawing by the key that the canvas of the phone names
 * it by, of the first of the drawings that has it; null where none has it.
 */
export function canvasPictureOf(
  documents: readonly (Document | null | undefined)[],
  key: string,
): string | null {
  for (const document of documents) {
    if (!document) {
      continue;
    }
    let pictures = keyed.get(document);
    if (!pictures) {
      const found = new Map<string, string>();
      for (const object of Object.values(document.objects)) {
        if (object.kind === "image") {
          found.set(canvasPictureKey(object.src), object.src);
        }
      }
      pictures = found;
      keyed.set(document, pictures);
    }
    const src = pictures.get(key);
    if (src !== undefined) {
      return src;
    }
  }
  return null;
}

/**
 * The pictures that the phone loads, made small once and kept, the latest used last,
 * at most `most` bytes of them; without a codec, as they are.
 */
export class PhonePictures {
  readonly #kept = new Map<string, ChatPicture>();
  readonly #shrink: PhoneShrink | null;
  readonly #most: number;
  #bytes = 0;

  constructor(shrink: PhoneShrink | null, most = KEPT_PICTURE_BYTES) {
    this.#shrink = shrink;
    this.#most = most;
  }

  /**
   * The picture of a key, small, at most `longest` pixels on its longer side where
   * that is given; `whole` gives it as it is where the app hasn't made it yet, null
   * where there is none such. A picture that the codec can't read goes as it is.
   */
  get(
    key: string,
    whole: () => Uint8Array | null,
    longest?: number,
  ): ChatPicture | null {
    const kept = this.#kept.get(key);
    if (kept) {
      this.#kept.delete(key);
      this.#kept.set(key, kept);
      return kept;
    }
    const bytes = whole();
    if (!bytes) {
      return null;
    }
    const made = this.#shrink?.(bytes, longest) ?? {
      type: pictureType(bytes),
      data: bytes,
    };
    this.#kept.set(key, made);
    this.#bytes += made.data.byteLength;
    for (const [oldest, picture] of this.#kept) {
      if (this.#bytes <= this.#most || oldest === key) {
        break;
      }
      this.#kept.delete(oldest);
      this.#bytes -= picture.data.byteLength;
    }
    return made;
  }

  /** How many pictures and bytes the app keeps now. */
  get size(): { readonly pictures: number; readonly bytes: number } {
    return { pictures: this.#kept.size, bytes: this.#bytes };
  }
}
