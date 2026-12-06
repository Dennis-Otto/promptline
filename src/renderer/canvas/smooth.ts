/**
 * Pictures drawn smaller than they are, smoothly: with mipmaps, a picture of fine dots,
 * such as one dithered for engraving, averages to its greys instead of a coarse noise,
 * and a large photo shrinks without the jagged pattern of skipped pixels. A kit without
 * mipmaps, such as a fake of the tests, draws it plainly.
 */
import type { Canvas, Kit, KitImage, Paint, Value } from "./kit.ts";

/** The picture with mipmaps where the kit makes them; the picture itself otherwise. */
export function withMipmaps(image: KitImage): KitImage {
  if (!image.makeCopyWithDefaultMipmaps) {
    return image;
  }
  const copy = image.makeCopyWithDefaultMipmaps();
  image.delete();
  return copy;
}

/**
 * Draws a part of a picture into a box, smoothly where the kit can; the dots of an
 * engraving as sharp squares where they are drawn larger than they are, so that the
 * window shows each line of the machine, and averaged to their greys where smaller.
 */
export function drawSmooth(
  kit: Kit,
  canvas: Canvas,
  image: KitImage,
  from: Value,
  to: Value,
  paint: Paint,
  dots = false,
): void {
  if (canvas.drawImageRectOptions && kit.FilterMode && kit.MipmapMode) {
    canvas.drawImageRectOptions(
      image,
      from,
      to,
      dots ? kit.FilterMode.Nearest : kit.FilterMode.Linear,
      kit.MipmapMode.Linear,
      paint,
    );
  } else {
    canvas.drawImageRect(image, from, to, paint);
  }
}
