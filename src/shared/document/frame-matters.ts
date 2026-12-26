/**
 * Where the frame of a picture means something, so that its clear rim stays (clear-rim.ts):
 * what something else was laid on, cut to, drawn from or measured by. Anywhere else a
 * picture is what it shows, and its rim goes as it is cut out or placed.
 */
import type { PixelBox } from "../clear-rim.ts";
import { isRotary } from "./cup.ts";
import type { CropArea } from "./image.ts";
import type { Document, Picture } from "./model.ts";
import { namersOf } from "./named-ids.ts";

/**
 * Whether the frame of a picture of a document, or of one about to be placed on it,
 * means something: it goes round a cup and meets itself at its ends, is cut to a part,
 * was drawn for one, is a depth map, has one or a model of 3D, has prints of the O1
 * with their masks or a bleed, takes its size or its place from a formula or from
 * another object, or something else keeps to it, such as a hole that stays in its
 * middle or alignment marks.
 */
export function frameMatters(
  document: Document,
  picture: Partial<Picture>,
): boolean {
  const { artboard, groups = {} } = document;
  const { id, generated } = picture;
  return (
    goesRound(picture) ||
    goesRound(generated) ||
    artboard.cup !== undefined ||
    isRotary(artboard.machine) ||
    [
      picture.clip,
      picture.bleed,
      picture.passes,
      picture.model,
      picture.depth,
      picture.crystal,
      generated?.frame,
      picture.formulas,
      picture.follows,
      picture.centres,
    ].some((each) => each !== undefined) ||
    (id !== undefined &&
      (namersOf(document, [id]).length > 0 ||
        Object.values(groups).some(({ marks }) => marks?.frames.includes(id))))
  );
}

/** Whether a picture, or the request that made it, has the mark of one that goes round a cup (shared/wrap). */
const goesRound = (marked: object | undefined): boolean =>
  (marked as { readonly wraps?: boolean } | undefined)?.wraps === true;

/** A box of the pixels of a picture in mm of the picture, as a crop takes it. */
export function boxArea(
  picture: { readonly width: number; readonly height: number },
  box: PixelBox,
  pixels: { readonly width: number; readonly height: number },
): CropArea {
  const [across, down] = [
    picture.width / pixels.width,
    picture.height / pixels.height,
  ];
  return {
    x: box.x * across,
    y: box.y * down,
    width: box.width * across,
    height: box.height * down,
  };
}
