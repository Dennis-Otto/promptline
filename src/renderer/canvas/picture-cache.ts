/**
 * The pictures that CanvasKit decoded for the drawings of the window, kept by their
 * data for the next drawing. As many stay as fit into PICTURE_BYTES of pixels, not a
 * number of them: a drawing of a few dozen pictures, which render_preview and the
 * canvas draw again and again, decodes each once, where sixteen at most made it decode
 * all of them for every drawing; two pictures of 300 × 300 mm at 500 PPI fit as well.
 * The picture drawn longest ago goes first, so that the parts of the bed photo that the
 * pictures for the chat draw, each a picture of its own, don't push out the photo that
 * the canvas draws every time; the one drawn last always stays.
 *
 * A picture of more than LARGE_PIXELS comes whole and as a copy of at most SMALL_SIDE
 * pixels on its longer side, which draws it where the canvas shows it smaller than
 * that: see draw.ts and resize-runner.ts, which decode it off the page.
 */
import type { Pixels } from "../../shared/png.ts";
import type { KitImage } from "./kit.ts";

/** How many bytes of pixels the decoded pictures take at most, together. */
export const PICTURE_BYTES = 768 * 1024 * 1024;

/** How many pixels a picture has at least that the window decodes off the page. */
export const LARGE_PIXELS = 16_000_000;

/** The longer side of the copy of a large picture, in pixels, for drawing it smaller. */
export const SMALL_SIDE = 2048;

/** The pixels of a large picture that a worker decoded: whole, and its small copy. */
export interface LargePixels {
  readonly whole: Pixels;
  readonly small: Pixels;
}

/** A picture decoded: whole, and a small copy of a large one, with mipmaps. */
export interface Decoded {
  /** The picture at its pixels; with mipmaps once it was drawn smaller than it is. */
  image: KitImage;
  /** Whether the picture whole has mipmaps, which drawing it smaller smoothly takes. */
  mipmapped: boolean;
  readonly small?: KitImage | undefined;
}

/** The bytes of a picture's pixels, a third more with mipmaps. */
function bytesOf(image: KitImage, mipmapped: boolean): number {
  const pixels = image.width() * image.height() * 4;
  return mipmapped ? Math.ceil((pixels * 4) / 3) : pixels;
}

/** The bytes that a decoded picture takes, whole and small; nothing for one that didn't decode. */
export function decodedBytes(decoded: Decoded | null): number {
  return decoded
    ? bytesOf(decoded.image, decoded.mipmapped) +
        (decoded.small ? bytesOf(decoded.small, true) : 0)
    : 0;
}

/** Frees what CanvasKit holds of a decoded picture. */
function free(decoded: Decoded | null): void {
  decoded?.image.delete();
  decoded?.small?.delete();
}

/** The decoded pictures, by their data, the one drawn last last. */
export class PictureCache {
  readonly #budget: number;
  readonly #kept = new Map<string, Decoded | null>();
  #bytes = 0;

  constructor(budget = PICTURE_BYTES) {
    this.#budget = budget;
  }

  /** How many bytes the pictures kept take now. */
  get bytes(): number {
    return this.#bytes;
  }

  /** How many pictures are kept, those that didn't decode among them. */
  get size(): number {
    return this.#kept.size;
  }

  /** Whether a picture is kept, without drawing it. */
  has(src: string): boolean {
    return this.#kept.has(src);
  }

  /**
   * The picture decoded, now the one drawn last; null for data that didn't decode, and
   * undefined for a picture that isn't kept.
   */
  get(src: string): Decoded | null | undefined {
    const decoded = this.#kept.get(src);
    if (decoded !== undefined) {
      this.#kept.delete(src);
      this.#kept.set(src, decoded);
    }
    return decoded;
  }

  /** Keeps a picture decoded, as the one drawn last, and lets the oldest go beyond the budget. */
  set(src: string, decoded: Decoded | null): void {
    const before = this.#kept.get(src);
    if (before !== undefined) {
      this.#bytes -= decodedBytes(before);
      this.#kept.delete(src);
      if (before !== decoded) {
        free(before);
      }
    }
    this.#kept.set(src, decoded);
    this.#bytes += decodedBytes(decoded);
    this.#fit();
  }

  /** The picture whole gets its mipmaps, which take more bytes. */
  mipmapped(src: string, image: KitImage): void {
    const decoded = this.#kept.get(src);
    if (decoded) {
      this.#bytes -= decodedBytes(decoded);
      decoded.image = image;
      decoded.mipmapped = true;
      this.#bytes += decodedBytes(decoded);
      this.#fit();
    }
  }

  /** Lets the pictures drawn longest ago go until the rest fit, but never the last. */
  #fit(): void {
    const oldest = this.#kept.keys();
    while (this.#bytes > this.#budget && this.#kept.size > 1) {
      const src = oldest.next().value as string;
      const decoded = this.#kept.get(src) as Decoded | null;
      this.#kept.delete(src);
      this.#bytes -= decodedBytes(decoded);
      free(decoded);
    }
  }
}
