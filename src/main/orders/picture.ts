/**
 * The small picture of a design that an order shows: what lies on the first plate with
 * something on it, as it looks made in its material, close around it, drawn by the window
 * and made small by the codec of Electron.
 */
import { boxOf } from "../../shared/document/check.ts";
import type { Document, DrawObject } from "../../shared/document/model.ts";
import { plateCount } from "../../shared/document/plate-objects.ts";
import { plateDocument, platesOf } from "../../shared/document/plates.ts";
import { MAX_ORDER_PICTURE } from "../../shared/orders/book.ts";
import type { AskPicture } from "../geometry.ts";

/** The longer side of the picture, in pixels: twice as large as it shows, for a fine screen. */
export const ORDER_PIXELS = 240;
/** How much of the plate shows round the design, as a share of its longer side. */
const ROUND = 0.06;

/** The rectangle of a plate that what lies on it takes with some room round it; null for an empty one. */
export function designRegion(
  plate: Document,
): { x: number; y: number; width: number; height: number } | null {
  let [left, top, right, bottom] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  for (const layer of plate.layers) {
    for (const id of layer.visible ? layer.objects : []) {
      const box = boxOf(plate.objects[id] as DrawObject);
      if (box) {
        left = Math.min(left, box.x);
        top = Math.min(top, box.y);
        right = Math.max(right, box.x + box.width);
        bottom = Math.max(bottom, box.y + box.height);
      }
    }
  }
  const { width, height } = plate.artboard;
  const room = Math.max(1, ROUND * Math.max(right - left, bottom - top));
  [left, top] = [Math.max(0, left - room), Math.max(0, top - room)];
  [right, bottom] = [
    Math.min(width, right + room),
    Math.min(height, bottom + room),
  ];
  return right > left && bottom > top
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : null;
}

/** The picture of a drawing for its order as a data URL; undefined for an empty one, or where the window draws none. */
export async function orderPicture(
  document: Document,
  askPicture: AskPicture,
  shrink: (bytes: Uint8Array, longest?: number) => Uint8Array | null,
): Promise<string | undefined> {
  const at = Array.from({ length: platesOf(document) }, (_, each) => each).find(
    (each) => plateCount(document, each) > 0,
  );
  const plate = at === undefined ? null : plateDocument(document, at);
  const region = plate && designRegion(plate);
  if (!region) {
    return undefined;
  }
  const dpi = Math.max(
    1,
    (2 * ORDER_PIXELS * 25.4) / Math.max(region.width, region.height),
  );
  const drawn = await askPicture(plate, Math.round(dpi), true, {
    region,
    shrunk: true,
  });
  const small =
    drawn instanceof Uint8Array ? shrink(drawn, ORDER_PIXELS) : null;
  const url = small
    ? `data:image/jpeg;base64,${Buffer.from(small).toString("base64")}`
    : "";
  return url && url.length <= MAX_ORDER_PICTURE ? url : undefined;
}
