/**
 * Material ironed onto fabric on the C1. Heat transfer vinyl is cut from its back and
 * laid glue side down, and transfer paper for light fabric is printed and laid face
 * down, so that their layers go to the C1 mirrored and come out on the fabric the
 * right way round; transfer paper for dark fabric is laid face up, as drawn. The canvas
 * shows each as it comes out on the fabric; only the export mirrors.
 */
import { ironsMirrored } from "./c1-tools.ts";
import { boxOf } from "./check.ts";
import { mirroredPixels } from "./mirror-pixels.ts";
import {
  type Document,
  type DrawObject,
  type Picture,
  withoutHelpers,
} from "./model.ts";

/**
 * An object mirrored across the upright line at x = middle / 2: a shape by its
 * transform, and a picture of PNG by its pixels, turned in place, so that its own
 * transform keeps from turning it over, as xTool Studio takes the angle and the scale
 * of a picture; another picture by its transform alone.
 */
function mirrored(object: DrawObject, middle: number): DrawObject {
  const [a, b, c, d, e, f] = object.transform;
  const pixels =
    object.kind === "image" ? mirroredPixels((object as Picture).src) : null;
  if (!pixels) {
    // Minus nought turns into nought, which a file reads alike.
    return { ...object, transform: [0 - a, b, 0 - c, d, middle - e, f] };
  }
  // The picture's pixels turn about its own width, then the whole about the line.
  const width = (object as Picture).width;
  return {
    ...object,
    src: pixels,
    transform: [a, 0 - b, 0 - c, d, middle - e - a * width, f + b * width],
  } as Picture;
}

/**
 * The document as the C1 cuts it: the objects of the layers of heat transfer vinyl and
 * of transfer paper for light fabric mirrored across, about the middle of the box
 * around them all, so that their colours and their print and cut still lie on each
 * other; the document itself where no layer leaves mirrored.
 */
export function ironedDocument(document: Document): Document {
  const layers = document.layers.filter(
    (layer) => layer.visible && ironsMirrored(layer.ironOn),
  );
  const shown = withoutHelpers(document);
  const objects = layers.flatMap((layer) =>
    layer.objects
      .map((id) => shown.objects[id])
      .filter((object): object is DrawObject => object !== undefined),
  );
  const boxes = objects.flatMap((object) => {
    const box = boxOf(object);
    return box ? [box] : [];
  });
  if (boxes.length === 0) {
    return document;
  }
  const left = Math.min(...boxes.map((each) => each.x));
  const right = Math.max(...boxes.map((each) => each.x + each.width));
  const middle = left + right;
  const turned = { ...document.objects };
  for (const object of objects) {
    turned[object.id] = mirrored(object, middle);
  }
  return { ...document, objects: turned };
}
