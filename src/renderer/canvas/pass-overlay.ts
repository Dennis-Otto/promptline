/**
 * What the canvas shows over a picture with print passes on the O1: the mask of the
 * pass being edited as a tint, or the prints as they look on the material of the
 * board's scan, each a picture of at most PREVIEW_SIDE pixels made on the page from the
 * picture's own pixels (pass-mask.ts, pass-look.ts), laid into the picture's box.
 */
import type { Matrix } from "../../shared/document/model.ts";
import type { Point } from "../../shared/document/path-data.ts";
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

/** A stroke of the brush while the pointer draws it, over its picture. */
export interface PassStroke {
  readonly transform: Matrix;
  readonly width: number;
  readonly height: number;
  /** Its points, as shares of the width and the height of the picture. */
  readonly points: readonly Point[];
  /** How wide the brush is, in mm on the canvas. */
  readonly brush: number;
  /** The colour of the mask that it adds to, or null where it takes the mask off. */
  readonly tint: readonly [number, number, number] | null;
}

/**
 * Draws a stroke of the brush as far as it came, as wide as the mask will take it: in
 * the tint of its pass, or white where it takes the mask off.
 */
export function drawPassStroke(
  kit: Kit,
  canvas: Canvas,
  stroke: PassStroke,
  view: View,
): void {
  const [a, b, c, d] = stroke.transform;
  // In mm on the canvas, in which the brush is round however the picture is scaled.
  const across = Math.hypot(a, b);
  const down = Math.hypot(c, d);
  const [first, ...rest] = stroke.points.map(
    ([x, y]) => `${x * stroke.width * across} ${y * stroke.height * down}`,
  );
  // A press alone is a line back to where it began, which the round ends make a dot.
  const path = kit.Path.MakeFromSVGString(
    `M${first} ${(rest.length > 0 ? rest : [first]).map((at) => `L${at}`).join(" ")}`,
  );
  const area = path?.makeStroked({
    width: stroke.brush,
    join: kit.StrokeJoin.Round,
    cap: kit.StrokeCap.Round,
  });
  path?.delete();
  if (!area) {
    return;
  }
  const [red, green, blue] = stroke.tint ?? [255, 255, 255];
  const paint = new kit.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(kit.PaintStyle.Fill);
  paint.setColor(kit.Color4f(red / 255, green / 255, blue / 255, 0.55));
  const [sx, ky, kx, sy, x, y] = multiply(
    multiply(viewMatrix(view), stroke.transform),
    [1 / across, 0, 0, 1 / down, 0, 0],
  );
  canvas.save();
  canvas.concat([sx, kx, x, ky, sy, y, 0, 0, 1]);
  canvas.drawPath(area, paint);
  canvas.restore();
  paint.delete();
  area.delete();
}
