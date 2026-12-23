/**
 * A picture as the laser burns it into a material: in the colour of the burn, as opaque
 * as it is dark, so that its light is the material that it lies on. The product pictures
 * and the 3D view draw their engraved pictures so.
 */
import { burnIn } from "../shared/solid/product.ts";

/** A picture burnt in, on a canvas of its own as large as it. */
export function burntPicture(
  image: ImageBitmap | HTMLImageElement,
  burn: string,
  canvas: HTMLCanvasElement = document.createElement("canvas"),
): HTMLCanvasElement {
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  burnIn(pixels.data, burn);
  context.putImageData(pixels, 0, 0);
  return canvas;
}
