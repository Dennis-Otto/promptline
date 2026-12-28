/**
 * What the check finds on a blank: what lies beyond where it takes print, such as over the
 * rim of a cup or the hole of a slate, and what lies off a blank that is no rectangle, such
 * as beside a round coaster. Plain functions.
 */
import type { Point } from "./bed.ts";
import { boxOf, outlinePoint } from "./check.ts";
import {
  type BlankShape,
  blankOn,
  blankPlates,
  onShape,
} from "./document-blank.ts";
import {
  type Document,
  type DrawObject,
  type Id,
  plateAt,
  plateCornerOf,
} from "./model.ts";
import { type Bounds, boundsOf } from "./region.ts";

/** An object of a blank that lies beyond where it takes print, and the first place where it does. */
export interface BlankItem {
  readonly id: Id;
  readonly at: Point;
}

/** How far a picture that covers a whole blank may reach beyond it in mm, as a print without a margin does. */
const BLEED = 5;

/** Whether a picture covers a whole blank and hardly more. */
function coversAll(object: DrawObject, outline: BlankShape): boolean {
  const own = object.kind === "image" ? boxOf(object) : null;
  if (!own) {
    return false;
  }
  const { x, y, width, height } = boundsOf(outline) as Bounds;
  const sides = [
    x - own.x,
    y - own.y,
    own.x + own.width - x - width,
    own.y + own.height - y - height,
  ];
  return sides.every((over) => over > -1 && over < BLEED);
}

/**
 * The objects that reach beyond where the blank of the drawing takes print, on each plate
 * that is one of it. What reaches beyond the artboard itself the check tells of already, and
 * where the blank says nothing of its area, a print that covers all of it is one without a
 * margin.
 */
export function blankItems(document: Document): BlankItem[] {
  const blank = blankOn(document);
  if (!(blank && (blank.outline || blank.area))) {
    return [];
  }
  const { outline, area } = blank;
  const tests = [outline, area].flatMap((shape) =>
    shape ? [onShape(shape)] : [],
  );
  const plates = new Set(blankPlates(document));
  return document.layers
    .filter((layer) => layer.visible)
    .flatMap((layer) =>
      layer.objects.flatMap((id): BlankItem[] => {
        const object = document.objects[id] as DrawObject;
        const box = boxOf(object);
        if ((object.process ?? layer.process) === "none" || !box) {
          return [];
        }
        const plate = plateAt(
          document,
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
        const [left, top] = plateCornerOf(document, plate);
        const [x, y] = [box.x - left, box.y - top];
        const outside =
          x < -1e-6 ||
          y < -1e-6 ||
          x + box.width > blank.width + 1e-6 ||
          y + box.height > blank.height + 1e-6;
        if (!plates.has(plate) || outside) {
          return [];
        }
        const here: DrawObject =
          left === 0 && top === 0
            ? object
            : {
                ...object,
                transform: [
                  ...(object.transform.slice(0, 4) as [
                    number,
                    number,
                    number,
                    number,
                  ]),
                  object.transform[4] - left,
                  object.transform[5] - top,
                ],
              };
        if (!area && coversAll(here, outline as BlankShape)) {
          return [];
        }
        const at = outlinePoint(here, (point) =>
          tests.some((on) => !on(point)),
        );
        return at ? [{ id, at: [at[0] + left, at[1] + top] }] : [];
      }),
    );
}
