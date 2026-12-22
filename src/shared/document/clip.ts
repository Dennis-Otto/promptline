/**
 * A picture cut to the outline of a part, or to any closed shape: what lies outside it
 * goes clear, so that the laser engraves and the O1 prints on the part alone, never on
 * the parts beside it, in the window, on the phone and in the files for xTool Studio
 * alike, which all take the picture's own clear pixels. The window decodes the
 * picture and writes it again; this works out which of its pixels stay, and where a
 * picture that the picture model drew from a picture of a part lies over that part.
 */
import { cutPart } from "./clip-part.ts";
import type { Document, DrawObject, Frame, Id, Picture } from "./model.ts";
import type { Operation } from "./operations.ts";
import { type Bounds, boundsOf, outlinesOf, type Point } from "./region.ts";

export type { Frame };

/** What a picture is cut to: its closed outlines in mm on the artboard, their box, and what they are. */
export interface ClipShape {
  /** The part by the id that list_parts gives, or the object or group. */
  readonly part: string;
  readonly name: string;
  /** The outlines, the holes among them, filled even-odd: inside one and not in a hole. */
  readonly loops: readonly (readonly Point[])[];
  readonly box: Bounds;
  /** The objects that draw the shape, which a picture of it shows. */
  readonly objects: readonly Id[];
}

/**
 * A part that the laser cuts, by the id that list_parts gives it or by the name of the
 * object of its outline where that gives one part: its outline and its holes; null
 * for none. Found from its own plate alone (clip-part.ts), not among all the parts of
 * the design.
 */
export function partShape(document: Document, ref: string): ClipShape | null {
  const part = cutPart(document, ref);
  return part
    ? {
        part: part.id,
        name: part.name,
        loops: [part.outline, ...part.holes],
        box: boundsOf([part.outline]) as Bounds,
        objects: [...new Set(part.objects)],
      }
    : null;
}

/**
 * The closed outlines of objects as one shape, such as a rectangle, a closed path or a
 * group of them: none of a picture, nor the open lines of a path; null where they have
 * no closed outline.
 */
export function objectsShape(
  objects: readonly DrawObject[],
  part: string,
  name: string,
): ClipShape | null {
  const loops = objects
    .filter((object) => object.kind !== "image")
    .flatMap((object) => outlinesOf(object).loops)
    .filter((loop) => loop.length > 2);
  const box = boundsOf(loops);
  return box && box.width > 0 && box.height > 0
    ? { part, name, loops, box, objects: objects.map((object) => object.id) }
    : null;
}

/** How many lines each row of pixels is sampled at, for smooth edges. */
const SAMPLES = 4;

/**
 * How much of each pixel lies inside the outlines, even-odd, from 0 to 255: rows of
 * `width` pixels, `height` of them, the outlines in pixels, so that an edge that
 * passes through a pixel leaves it partly covered.
 */
export function coverageOf(
  width: number,
  height: number,
  loops: readonly (readonly Point[])[],
): Uint8Array {
  const cover = new Float32Array(width * height);
  // Each edge by the first and the last line that it crosses.
  const lines = height * SAMPLES;
  const starting: [number, number, number, number][][] = Array.from(
    { length: lines },
    () => [],
  );
  const lineOf = (y: number) => Math.ceil(y * SAMPLES - 0.5);
  for (const loop of loops) {
    for (let at = 0; at < loop.length; at += 1) {
      const [x0, y0] = loop[at] as Point;
      const [x1, y1] = loop[(at + 1) % loop.length] as Point;
      const [top, bottom] = y0 < y1 ? [y0, y1] : [y1, y0];
      const first = Math.max(0, lineOf(top));
      const last = Math.min(lines - 1, lineOf(bottom) - 1);
      if (y0 !== y1 && first <= last) {
        (starting[first] as [number, number, number, number][]).push([
          x0,
          y0,
          (x1 - x0) / (y1 - y0),
          last,
        ]);
      }
    }
  }
  let active: [number, number, number, number][] = [];
  const share = 1 / SAMPLES;
  for (let line = 0; line < lines; line += 1) {
    active = active
      .filter((edge) => edge[3] >= line)
      .concat(starting[line] as [number, number, number, number][]);
    const y = (line + 0.5) / SAMPLES;
    const xs = active
      .map(([x0, y0, slope]) => x0 + (y - y0) * slope)
      .sort((a, b) => a - b);
    const row = Math.floor(line / SAMPLES) * width;
    for (let at = 0; at + 1 < xs.length; at += 2) {
      const from = Math.max(0, xs[at] as number);
      const to = Math.min(width, xs[at + 1] as number);
      if (to <= from) {
        continue;
      }
      const [left, right] = [Math.floor(from), Math.floor(to)];
      if (left === right) {
        cover[row + left] = (cover[row + left] as number) + (to - from) * share;
        continue;
      }
      cover[row + left] =
        (cover[row + left] as number) + (left + 1 - from) * share;
      for (let pixel = left + 1; pixel < right; pixel += 1) {
        cover[row + pixel] = (cover[row + pixel] as number) + share;
      }
      if (right < width) {
        cover[row + right] =
          (cover[row + right] as number) + (to - right) * share;
      }
    }
  }
  // In a loop: from() with a function takes a picture of 12 million pixels seconds.
  const parts = new Uint8Array(cover.length);
  for (let at = 0; at < parts.length; at += 1) {
    parts[at] = Math.round(Math.min(1, cover[at] as number) * 255);
  }
  return parts;
}

/**
 * Pixels in RGBA, without premultiplied alpha, cut to outlines in pixels: as clear as
 * they lie outside, a pixel on the edge partly, and a pixel that goes wholly clear
 * white, so that a reader that took no alpha would leave it white too. Also how many
 * pixels show something still.
 */
export function clipPixels(
  rgba: Uint8Array,
  width: number,
  height: number,
  loops: readonly (readonly Point[])[],
): { rgba: Uint8Array; shown: number } {
  const cover = coverageOf(width, height, loops);
  const made = new Uint8Array(rgba);
  let shown = 0;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const alpha = Math.round(
      ((made[pixel * 4 + 3] as number) * (cover[pixel] as number)) / 255,
    );
    if (alpha === 0) {
      made.fill(255, pixel * 4, pixel * 4 + 3);
      made[pixel * 4 + 3] = 0;
    } else {
      made[pixel * 4 + 3] = alpha;
      shown += 1;
    }
  }
  return { rgba: made, shown };
}

/**
 * Outlines in mm on the artboard in the pixels of a picture, as large as given; null
 * for a picture that is flat, whose matrix has no inverse.
 */
export function pictureLoops(
  picture: Pick<Picture, "transform" | "width" | "height">,
  loops: readonly (readonly Point[])[],
  pixels: { readonly width: number; readonly height: number },
): Point[][] | null {
  const [a, b, c, d, e, f] = picture.transform;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-12) {
    return null;
  }
  const [sx, sy] = [
    pixels.width / picture.width,
    pixels.height / picture.height,
  ];
  return loops.map((loop) =>
    loop.map(([x, y]) => {
      const [dx, dy] = [x - e, y - f];
      return [
        ((d * dx - c * dy) / determinant) * sx,
        ((a * dy - b * dx) / determinant) * sy,
      ] as Point;
    }),
  );
}

/**
 * The step that gives a picture its pixels cut to a shape, as a data URL of PNG: an
 * engraved picture engraved again from them where it could be, else as it is now;
 * null where it is no picture.
 */
export function clipEdit(
  document: Document,
  id: Id,
  shape: { readonly part: string; readonly name: string },
  clipped: string,
  engraved: string | null,
): { label: string; operations: Operation[] } | null {
  const picture = document.objects[id];
  if (picture?.kind !== "image") {
    return null;
  }
  const kept = picture.raster && engraved !== null;
  return {
    label: `Cut ${picture.name} to ${shape.name}`,
    operations: [
      {
        type: "update-object",
        id,
        patch: {
          src: kept ? engraved : clipped,
          original: kept ? clipped : undefined,
          raster: kept ? picture.raster : undefined,
          clip: shape.part,
        },
      },
    ],
  };
}

/** The margin round a part that a picture of it shows, as a share of its longer side. */
export const BLEED = 0.04;

/** The least margin round a part, in mm. */
export const MIN_BLEED = 2;

/** The shapes of picture that the picture model makes: square, landscape 3:2 and portrait 2:3. */
export const PICTURE_SHAPES = {
  square: 1,
  landscape: 3 / 2,
  portrait: 2 / 3,
} as const;
export type PictureShape = keyof typeof PICTURE_SHAPES;

/**
 * The frame of a picture of a part for the picture model: the part in its middle with
 * a margin round it, in the shape of picture that the model makes that wastes the
 * least, so that the new picture laid onto the frame lies exactly over the part.
 */
export function referenceFrame(part: string, box: Bounds): Framed {
  const margin = Math.max(MIN_BLEED, BLEED * Math.max(box.width, box.height));
  const [width, height] = [box.width + 2 * margin, box.height + 2 * margin];
  const framed = (Object.keys(PICTURE_SHAPES) as PictureShape[])
    .map((shape) => {
      const ratio = PICTURE_SHAPES[shape];
      return {
        shape,
        width: Math.max(width, height * ratio),
        height: Math.max(height, width / ratio),
      };
    })
    .reduce((best, each) =>
      each.width * each.height < best.width * best.height - 1e-9 ? each : best,
    );
  const tidy = (value: number) => Math.round(value * 1000) / 1000 + 0;
  return {
    shape: framed.shape,
    frame: {
      part,
      x: tidy((box.width - framed.width) / 2),
      y: tidy((box.height - framed.height) / 2),
      width: tidy(framed.width),
      height: tidy(framed.height),
      box: { width: tidy(box.width), height: tidy(box.height) },
    },
  };
}

/** The frame of a picture of a part on the artboard, in mm. */
export function frameArea(
  box: Bounds,
  frame: Frame,
): { x: number; y: number; width: number; height: number } {
  return {
    x: box.x + frame.x,
    y: box.y + frame.y,
    width: frame.width,
    height: frame.height,
  };
}

/**
 * A picture of a part that new pictures are drawn from: where they lie over the part,
 * which their files keep, and the shape of picture that the model makes for it.
 */
export interface Framed {
  readonly frame: Frame;
  readonly shape: PictureShape;
}

/** How far the box of a part may have changed for a frame to fit it still, in mm. */
const SAME_BOX = 0.5;

/**
 * Where a picture goes over a part, in mm on the artboard: over the frame that it was
 * drawn in where it was drawn from a picture of this part as it still is, else
 * covering the part and a margin round it, in the middle; always in its own
 * proportions, `ratio` its width by its height, so that it covers the frame or the
 * part whole.
 */
export function placeOnPart(
  part: { readonly part: string; readonly box: Bounds },
  ratio: number,
  frame?: Frame,
): { x: number; y: number; width: number; height: number; framed: boolean } {
  const { box } = part;
  const framed =
    frame !== undefined &&
    frame.part === part.part &&
    Math.abs(frame.box.width - box.width) <= SAME_BOX &&
    Math.abs(frame.box.height - box.height) <= SAME_BOX;
  const margin = Math.max(MIN_BLEED, BLEED * Math.max(box.width, box.height));
  const area = framed
    ? frameArea(box, frame)
    : {
        x: box.x - margin,
        y: box.y - margin,
        width: box.width + 2 * margin,
        height: box.height + 2 * margin,
      };
  const width = Math.max(area.width, area.height * ratio);
  const height = width / ratio;
  const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;
  return {
    x: tidy(area.x + (area.width - width) / 2),
    y: tidy(area.y + (area.height - height) / 2),
    width: tidy(width),
    height: tidy(height),
    framed,
  };
}

/**
 * What the picture model is told of a picture of a part: to keep its framing and to
 * fill the frame edge to edge, so that the new picture can be laid onto the part and
 * cut to its outline.
 */
export function framePrompt(shape: PictureShape): string {
  const named = {
    square: "a square picture",
    landscape: "a landscape picture of 3:2",
    portrait: "a portrait picture of 2:3",
  }[shape];
  return `The attached picture shows the outline of a part that the new picture will be laid onto exactly and cut to: make ${named}, keep the framing of the attached picture exactly, the part in the same place and as large, and fill the whole picture edge to edge, the margin round the part as well, with no border, background or shadow of its own.`;
}
