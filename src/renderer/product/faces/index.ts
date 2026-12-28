/**
 * What is drawn on a face of a product, as the picture of its marks: the drawings and
 * the pictures from the bottom up, an engraved picture burnt in and a printed one in its
 * colours, clear where nothing is, for the plates, the vessels and the panels alike. It
 * needs the page, as the e2e test covers it.
 */
import { CanvasTexture, SRGBColorSpace } from "three";
import type { FaceLayer } from "../../../shared/solid/model.ts";
import { GRAIN_PIXELS, grainTile } from "../../../shared/solid/product.ts";
import { burntPicture } from "../../burnt-picture.ts";
import {
  type PictureLayer,
  pictureOnFace,
  sizedSvg,
  svgUrl,
} from "../../model3d/controls.ts";

/** Where the data of a picture on a face loads from; null for one that is gone. */
export type PictureSource = (layer: PictureLayer) => string | null;

/** A picture loaded and decoded, at most at a size; null where it doesn't load. */
async function loaded(
  source: string,
  size: readonly [number, number] | null,
): Promise<ImageBitmap | HTMLImageElement | null> {
  const image = new Image();
  image.decoding = "async";
  image.src = source;
  try {
    await image.decode();
    return size
      ? await createImageBitmap(image, {
          resizeWidth: Math.min(size[0], image.naturalWidth),
          resizeHeight: Math.min(size[1], image.naturalHeight),
          resizeQuality: "high",
        })
      : image;
  } catch {
    return null;
  }
}

/** What marksOn draws. */
export interface Marks {
  readonly layers: readonly FaceLayer[];
  /** The size of the face in mm, and of its picture in pixels. */
  readonly width: number;
  readonly height: number;
  readonly pixels: readonly [number, number];
  /** What the face belongs to, for the words of a failure. */
  readonly name: string;
  /** The pictures that a laser burnt in, and the colour of their burn. */
  readonly burnt: ReadonlySet<string>;
  readonly burn: string;
}

/**
 * The marks of a face alone, clear elsewhere. A mark that doesn't load fails the
 * picture: a piece without its engraving isn't what the user makes.
 */
export async function marksOn(
  { layers, width, height, pixels, name, burnt, burn }: Marks,
  pictureSource: PictureSource,
): Promise<HTMLCanvasElement> {
  const alone = document.createElement("canvas");
  [alone.width, alone.height] = pixels;
  const marked = alone.getContext("2d") as CanvasRenderingContext2D;
  marked.imageSmoothingQuality = "high";
  const marks = await Promise.all(
    layers.map(async (layer) => {
      if (layer.kind === "svg") {
        return {
          layer,
          image: await loaded(
            svgUrl(sizedSvg(layer.svg, pixels[0], pixels[1])),
            null,
          ),
          placed: null,
        };
      }
      const placed = pictureOnFace(layer, width, height, pixels);
      const source = pictureSource(layer);
      return {
        layer,
        image: source ? await loaded(source, placed.pixels) : null,
        placed,
      };
    }),
  );
  for (const { layer, image, placed } of marks) {
    if (!image) {
      throw new Error(
        `${layer.kind === "picture" ? `the picture ${layer.id}` : "a drawing"} on ${name} didn't load`,
      );
    }
    if (!placed) {
      marked.drawImage(image, 0, 0, pixels[0], pixels[1]);
      continue;
    }
    marked.save();
    marked.setTransform(...placed.matrix);
    marked.drawImage(
      layer.kind === "picture" && burnt.has(layer.id)
        ? burntPicture(image, burn)
        : image,
      0,
      0,
      layer.width,
      layer.height,
    );
    marked.restore();
    if (image instanceof ImageBitmap) {
      image.close();
    }
  }
  return alone;
}

/** A canvas as large as another, with its own drawing context. */
export function canvasLike(
  { width, height }: { readonly width: number; readonly height: number },
  draw: (context: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d") as CanvasRenderingContext2D);
  return canvas;
}

/** The marks in one colour, or on a ground of another, as the maps of a material take where they lie. */
export function inColour(
  marks: HTMLCanvasElement,
  colour: string,
  ground: string | null = null,
): HTMLCanvasElement {
  return canvasLike(marks, (context) => {
    context.drawImage(marks, 0, 0);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = colour;
    context.fillRect(0, 0, marks.width, marks.height);
    if (ground !== null) {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = ground;
      context.fillRect(0, 0, marks.width, marks.height);
    }
  });
}

/** A canvas as a picture on a surface, in the colours of the screen. */
export function colourMap(
  canvas: HTMLCanvasElement,
  anisotropy: number,
): CanvasTexture {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = anisotropy;
  return map;
}

/** The tile of the grain of wood as a canvas, to multiply the wood with. */
export function grainCanvas(wood: string, grain: string): HTMLCanvasElement {
  return canvasLike({ width: GRAIN_PIXELS, height: GRAIN_PIXELS }, (context) =>
    context.putImageData(
      new ImageData(
        grainTile(wood, grain, GRAIN_PIXELS) as Uint8ClampedArray<ArrayBuffer>,
        GRAIN_PIXELS,
      ),
      0,
      0,
    ),
  );
}
