/**
 * What the canvas shows over a picture with print passes on the O1: the mask of the
 * pass being edited as a tint, or the prints as they look on the material of the
 * board's scan, each a picture of at most PREVIEW_SIDE pixels made on the page from the
 * picture's own pixels (pass-mask.ts, pass-look.ts), laid into the picture's box.
 */
import type { Matrix } from "../../shared/document/model.ts";
import type { Pixels } from "../../shared/png.ts";
import type { Canvas, Kit, KitImage } from "./kit.ts";
import { multiply, type View, viewMatrix } from "./view.ts";

/** A picture over a picture: its pixels, laid into the box of the picture. */
export interface PassOverlay {
  readonly transform: Matrix;
  readonly width: number;
  readonly height: number;
  readonly pixels: Pixels;
}

/** The picture of CanvasKit of the pixels drawn last, made once for them. */
let made: { readonly pixels: Pixels; readonly image: KitImage } | null = null;

/** The picture of CanvasKit of pixels, the one before freed; null where it can't. */
function imageOf(kit: Kit, pixels: Pixels): KitImage | null {
  if (made?.pixels === pixels) {
    return made.image;
  }
  made?.image.delete();
  made = null;
  const image = kit.MakeImage(
    {
      width: pixels.width,
      height: pixels.height,
      colorType: kit.ColorType.RGBA_8888,
      alphaType: kit.AlphaType.Unpremul,
      colorSpace: kit.ColorSpace.SRGB,
    },
    pixels.rgba,
    pixels.width * 4,
  );
  made = image ? { pixels, image } : null;
  return image;
}

/**
 * Forgets the picture drawn last without freeing it, as after CanvasKit was made anew:
 * it went with the CanvasKit before.
 */
export function forgetPassOverlay(): void {
  made = null;
}

/** Draws an overlay into the box of its picture, as the view shows it. */
export function drawPassOverlay(
  kit: Kit,
  canvas: Canvas,
  overlay: PassOverlay,
  view: View,
): void {
  const image = imageOf(kit, overlay.pixels);
  if (!image) {
    return;
  }
  const [a, b, c, d, e, f] = multiply(viewMatrix(view), overlay.transform);
  const paint = new kit.Paint();
  paint.setAntiAlias(true);
  canvas.save();
  canvas.concat([a, c, e, b, d, f, 0, 0, 1]);
  canvas.drawImageRect(
    image,
    kit.XYWHRect(0, 0, overlay.pixels.width, overlay.pixels.height),
    kit.XYWHRect(0, 0, overlay.width, overlay.height),
    paint,
  );
  canvas.restore();
  paint.delete();
}
