/**
 * The engraving of a picture in the window, which has CanvasKit: the picture as it
 * came, decoded, drawn at the dots per mm of the laser onto white, read as pixels,
 * engraved in grey or in black and white, and encoded as PNG again. The step keeps the
 * picture as it came, so that Original brings it back.
 */
import {
  engrave,
  engravingSize,
  type Raster,
} from "../../shared/document/dither.ts";
import type { Document, Id, Picture } from "../../shared/document/model.ts";
import type { Edit } from "../tools/shapes.ts";
import type { Kit } from "./kit.ts";

function bytesOf(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function urlOf(bytes: Uint8Array): string {
  let binary = "";
  // In pieces, so that a large picture doesn't overflow the arguments of a call.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/** The picture engraved as the raster says, as a data URL of PNG; null where CanvasKit can't. */
export function engravePicture(
  kit: Kit,
  picture: Picture,
  raster: Raster,
): string | null {
  const image = kit.MakeImageFromEncoded(
    bytesOf(picture.original ?? picture.src),
  );
  if (!image) {
    return null;
  }
  const { width, height } = engravingSize(picture.width, picture.height);
  const surface = kit.MakeSurface(width, height);
  if (!surface) {
    image.delete();
    return null;
  }
  const canvas = surface.getCanvas();
  canvas.clear(kit.parseColorString("#ffffff"));
  const smooth = new kit.Paint();
  smooth.setAntiAlias(true);
  canvas.drawImageRect(
    image,
    kit.XYWHRect(0, 0, image.width(), image.height()),
    kit.XYWHRect(0, 0, width, height),
    smooth,
  );
  smooth.delete();
  image.delete();
  const snapshot = surface.makeImageSnapshot();
  const info = {
    width,
    height,
    colorType: kit.ColorType.RGBA_8888,
    alphaType: kit.AlphaType.Unpremul,
    colorSpace: kit.ColorSpace.SRGB,
  };
  const pixels = snapshot.readPixels(0, 0, info);
  snapshot.delete();
  surface.delete();
  if (!(pixels instanceof Uint8Array)) {
    return null;
  }
  const engraved = kit.MakeImage(
    info,
    engrave(pixels, width, height, raster),
    width * 4,
  );
  const png = engraved?.encodeToBytes() ?? null;
  engraved?.delete();
  return png ? urlOf(png) : null;
}

/**
 * The step that engraves a picture as the raster says, its engraving `src` made by
 * the page, or that brings back the picture as it came; null where nothing changes.
 */
export function rasterEdit(
  document: Document,
  id: Id,
  raster: Raster | null,
  src: string | null,
): Edit | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  if (!raster) {
    return picture.original === undefined
      ? null
      : {
          label: `Restore ${picture.name}`,
          operations: [
            {
              type: "update-object",
              id,
              patch: {
                src: picture.original,
                original: undefined,
                raster: undefined,
              },
            },
          ],
        };
  }
  if (!src) {
    return null;
  }
  return {
    label: `Engrave ${picture.name} (${raster.mode})`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          src,
          original: picture.original ?? picture.src,
          raster,
        },
      },
    ],
  };
}
