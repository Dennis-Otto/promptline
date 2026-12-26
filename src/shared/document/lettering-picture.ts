/**
 * Another name in the outline of a design, drawn by the picture model: the outline goes
 * to it as a picture, black on white, with the room of the name to draw in, and what
 * comes back is laid into that room alone, so that every edge outside stays the one of
 * the design, and is traced to an outline again. Plain functions on pixels in RGBA, for
 * the threads of the work and the tests.
 */
import { filled, type Grid } from "../crystal/raster.ts";
import { shapeFor } from "../picture-styles.ts";
import type { Pixels } from "../png.ts";
import { boxRegion, resized } from "../region-edit.ts";
import { PICTURE_SHAPES, type PictureShape } from "./clip.ts";
import { exactParts } from "./exact.ts";
import { onWhite } from "./ink.ts";
import type { Lettering, LetteringBox } from "./lettering.ts";
import { DocumentError, IDENTITY } from "./model.ts";
import { type Draft, parsePath, toPathData } from "./path-data.ts";
import { boundsOf, outlinesOfData } from "./region.ts";
import { greyAt } from "./trace.ts";
import { vectorized } from "./vectorize.ts";
import { evenOddParts } from "./winding.ts";

/** The longer side of the picture of a design in pixels, as the picture model makes its squares. */
export const LETTERING_PIXELS = 1254;

/** The margin around the design, as a share of its longer side. */
const MARGIN = 0.03;

/** How many rows and columns of the outline make a pixel, for its soft edges. */
const FINER = 4;

/** The ink above which a pixel belongs to the design, of 255. */
const HALF = 127;

/** The ink that is still paper, and that is all ink already, as a model makes neither quite white nor quite black. */
const PAPER_INK = 24;
const FULL_INK = 231;

/** How far beyond the room what was left of the old name may lie, as a share of the longer side. */
const REACH = 0.04;

/** How far two pixels differ for the new one to be another, of 255. */
const OTHER = 80;

/** A shape of less than so many mm² that the picture model left is a speck. */
const SPECK = 0.5;

/** The picture of a design with the room of its name, and where it lies in mm. */
export interface LetteringPicture {
  readonly original: Pixels;
  /** 1 for each pixel of the room of the name, 0 for the others. */
  readonly region: Float32Array;
  readonly shape: PictureShape;
  /** Where the picture lies in the path's own mm, and the room of the name as it was marked. */
  readonly frame: LetteringBox;
  readonly area: LetteringBox;
  /** How many pieces the design has, 1 for one that comes off the sheet whole. */
  readonly pieces: number;
}

/** Ink from 0 to 255 as grey pixels, black on white. */
function inkPicture(ink: Uint8Array, width: number, height: number): Pixels {
  const rgba = new Uint8Array(ink.length * 4);
  for (let at = 0; at < ink.length; at += 1) {
    rgba.fill(255 - (ink[at] as number), at * 4, at * 4 + 3);
    rgba[at * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

/** The ink of a picture of black on white, what is nearly paper or nearly ink as such. */
function inkOfPicture(pixels: Pixels): Uint8Array {
  const paper = onWhite(pixels);
  const ink = new Uint8Array(pixels.width * pixels.height);
  for (let at = 0; at < ink.length; at += 1) {
    const dark = 255 - greyAt(paper, at);
    ink[at] = Math.round(
      Math.min(1, Math.max(0, (dark - PAPER_INK) / (FULL_INK - PAPER_INK))) *
        255,
    );
  }
  return ink;
}

/** The outline of path data as loops of points, each hole the other way round than what it lies in. */
function loopsOfPath(d: string) {
  const parts = parsePath(d);
  const loops = parts
    ? outlinesOfData(toPathData(evenOddParts(parts).parts), IDENTITY, true)
        .loops
    : [];
  const box = boundsOf(loops);
  if (!box || box.width <= 0 || box.height <= 0) {
    throw new DocumentError(
      "Only a filled outline can hold a name to change: make the design one shape first.",
    );
  }
  return { loops, box };
}

/**
 * The patches of pixels that agree with a test, 4-connected, each as its pixels and
 * whether it reaches the edge of the picture.
 */
function patches(
  width: number,
  height: number,
  wanted: (at: number) => boolean,
): { readonly pixels: number[]; readonly open: boolean }[] {
  const seen = new Uint8Array(width * height);
  const found: { pixels: number[]; open: boolean }[] = [];
  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || !wanted(start)) {
      continue;
    }
    const pixels = [start];
    let open = false;
    seen[start] = 1;
    for (const at of pixels) {
      const x = at % width;
      const y = Math.floor(at / width);
      open ||= x === 0 || y === 0 || x === width - 1 || y === height - 1;
      for (const [to, inside] of [
        [at - 1, x > 0],
        [at + 1, x < width - 1],
        [at - width, y > 0],
        [at + width, y < height - 1],
      ] as const) {
        if (inside && !seen[to] && wanted(to)) {
          seen[to] = 1;
          pixels.push(to);
        }
      }
    }
    found.push({ pixels, open });
  }
  return found;
}

/**
 * The picture of a design for the picture model: its outline black on white in the
 * middle of a picture of one of the model's shapes, and the room of its name, which is
 * the box given and each opening of the design that the box touches, such as the half of
 * a ring below a bar, as another name may reach lower or run wider there.
 */
export function letteringPicture(
  d: string,
  { area }: Pick<Lettering, "area">,
): LetteringPicture {
  const { loops, box } = loopsOfPath(d);
  const shape = shapeFor(box.width, box.height);
  const ratio = PICTURE_SHAPES[shape];
  const margin = MARGIN * Math.max(box.width, box.height);
  // As large as holds the design with its margin, in the proportions of the shape.
  const high = Math.max(
    box.height + 2 * margin,
    (box.width + 2 * margin) / ratio,
  );
  const wide = high * ratio;
  const pitch = Math.max(wide, high) / LETTERING_PIXELS;
  const width = Math.round(wide / pitch);
  const height = Math.round(high / pitch);
  const frame = {
    x: box.x + (box.width - width * pitch) / 2,
    y: box.y + (box.height - height * pitch) / 2,
    width: width * pitch,
    height: height * pitch,
  };
  const grid: Grid = {
    x: frame.x,
    y: frame.y,
    columns: width * FINER,
    rows: height * FINER,
    pitch: pitch / FINER,
  };
  const cells = filled(grid, loops);
  const counts = new Uint8Array(width * height);
  for (let at = 0; at < cells.length; at += 1) {
    if (cells[at]) {
      const pixel =
        Math.floor(Math.floor(at / grid.columns) / FINER) * width +
        Math.floor((at % grid.columns) / FINER);
      counts[pixel] = (counts[pixel] as number) + 1;
    }
  }
  const ink = Uint8Array.from(counts, (each) =>
    Math.round((each * 255) / (FINER * FINER)),
  );
  const room: LetteringBox = {
    x: box.x + area.x * box.width,
    y: box.y + area.y * box.height,
    width: area.width * box.width,
    height: area.height * box.height,
  };
  const region = boxRegion(width, height, {
    x: (room.x - frame.x) / frame.width,
    y: (room.y - frame.y) / frame.height,
    width: room.width / frame.width,
    height: room.height / frame.height,
  });
  const asked = Float32Array.from(region);
  for (const { pixels, open } of patches(
    width,
    height,
    (at) => (ink[at] as number) <= HALF,
  )) {
    if (!open && pixels.some((at) => (asked[at] as number) > 0)) {
      for (const at of pixels) {
        region[at] = 1;
      }
    }
  }
  return {
    original: inkPicture(ink, width, height),
    region,
    shape,
    frame,
    area: room,
    pieces: piecesOf(ink, width, SPECK / pitch ** 2),
  };
}

/**
 * What the picture model drew, laid into the room of the name alone: the new pixels
 * there, and those of the design everywhere else, black on white. Beside the room, the
 * new pixels count too where what differs reaches it, as an end of the old name that
 * stood out of its box or the edge of a part that the new name meets.
 */
export function letteringLaid(
  original: Pixels,
  region: Float32Array,
  made: Pixels,
): Pixels {
  const { width, height } = original;
  const before = inkOfPicture(original);
  const after = inkOfPicture(
    made.width === width && made.height === height
      ? made
      : resized(made, width, height),
  );
  const ink = new Uint8Array(before);
  // How far each pixel lies from the room, by the steps that reached it.
  const steps = new Int32Array(ink.length).fill(-1);
  const queue: number[] = [];
  region.forEach((weight, at) => {
    if (weight > 0) {
      steps[at] = 0;
      queue.push(at);
    }
  });
  const reach = Math.round(REACH * Math.max(width, height));
  for (const at of queue) {
    ink[at] = after[at] as number;
    const step = steps[at] as number;
    const x = at % width;
    const y = Math.floor(at / width);
    for (const [to, inside] of [
      [at - 1, x > 0],
      [at + 1, x < width - 1],
      [at - width, y > 0],
      [at + width, y < height - 1],
    ] as const) {
      if (
        inside &&
        step < reach &&
        steps[to] === -1 &&
        Math.abs((after[to] as number) - (before[to] as number)) > OTHER
      ) {
        steps[to] = step + 1;
        queue.push(to);
      }
    }
  }
  return inkPicture(ink, width, height);
}

/** The outline of a design with another name. */
export interface LetteringPath {
  readonly d: string;
  /** How many pieces the design has, 1 for one that comes off the sheet whole. */
  readonly pieces: number;
}

/** How many pieces black on white has, without its specks. */
function piecesOf(ink: Uint8Array, width: number, least: number): number {
  return patches(
    width,
    ink.length / width,
    (at) => (ink[at] as number) > HALF,
  ).filter(({ pixels }) => pixels.length >= least).length;
}

/**
 * The outline of a picture that letteringLaid made, in the path's own mm: its edges as
 * they are drawn, its round and straight ones exact, as those of the design are. Null
 * for a picture without a shape.
 */
export function letteringPath(
  laid: Pixels,
  frame: LetteringBox,
): LetteringPath | null {
  const { width, height } = laid;
  const ink = inkOfPicture(laid);
  const d = vectorized(
    { ink, level: HALF },
    width,
    height,
    frame.width,
    frame.height,
    [1, 0, 0, 1, frame.x, frame.y],
    { mode: "outline", smoothness: "strong", speck: SPECK },
  );
  if (!d) {
    return null;
  }
  const exact = exactParts(parsePath(d) as Draft[]);
  return {
    d: exact ? toPathData(exact.parts) : d,
    pieces: piecesOf(ink, width, SPECK / (frame.width / width) ** 2),
  };
}

/** What the picture model is told to draw: the new name by the hand of the old one, joined as it was. */
export function letteringPrompt(from: string, to: string): string {
  return [
    `the lettering "${to}" in place of "${from}", spelled exactly "${to}", drawn by the same hand:`,
    "the same letter shapes, slant, stroke thickness and rounded ends, as one flat solid black silhouette on pure white.",
    "Fit it to the room that the old lettering had: as wide, from one side of the design to the other, its letters narrower or wider rather than smaller.",
    "Every letter is joined with the next one, every dot and accent touches its letter, and the lettering touches the parts of the design around it where the old one did,",
    "so that the whole design stays one connected piece that can be cut out of a sheet.",
  ].join(" ");
}
