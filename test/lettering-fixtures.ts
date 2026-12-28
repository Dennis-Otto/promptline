/**
 * A sign with a name for the tests of names within outlines: a frame of 100 by 80 mm
 * with an opening above a bar and one below it, in which a strip stands for the name
 * Muster, joined to both sides. And what a picture model would draw in its place.
 */
import type { Made } from "../src/main/picture-jobs.ts";
import type { PictureOptions } from "../src/main/pictures.ts";
import type { Lettering } from "../src/shared/document/lettering.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { RegionEdit } from "../src/shared/drafts.ts";
import { encodePng, type Pixels } from "../src/shared/png.ts";

const box = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y} L${x + width} ${y} L${x + width} ${y + height} L${x} ${y + height} Z`;

/** An opening, wound against the outside, so that it stays open however it is filled. */
const hole = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y} L${x} ${y + height} L${x + width} ${y + height} L${x + width} ${y} Z`;

/** The outline of the sign, its name a strip from 55 to 62 mm across the lower opening. */
export const SIGN = [
  box(0, 0, 100, 80),
  hole(10, 10, 80, 25),
  hole(10, 45, 80, 10),
  hole(10, 62, 80, 8),
].join(" ");

/** Where the name of the sign was marked, in shares of its outline. */
export const MARKED: Lettering = {
  text: "Muster",
  area: { x: 0.1, y: 0.65, width: 0.8, height: 0.15 },
};

/** A stake for a cake: its name is the widest part of it, so that a short one is a narrow piece. */
export const stake = (width: number) =>
  [
    `M${50 - width / 2} 0 L${50 + width / 2} 0 L${50 + width / 2} 20`,
    `L52 20 L52 60 L48 60 L48 20 L${50 - width / 2} 20 Z`,
  ].join(" ");

/** The name of the stake of 100 mm: across its whole width. */
export const STAKE_NAME: Lettering = {
  text: "Muster",
  area: { x: 0, y: 0, width: 1, height: 1 / 3 },
};

/** A drawing with the sign, moved to 20, 30 mm, with its name marked unless told otherwise. */
export function signDocument(lettering: Lettering | null = MARKED): Document {
  const document = createDocument({ width: 300, height: 200 });
  return applyAll(document, [
    {
      type: "add-object",
      layer: document.layers[0]?.id as string,
      index: 0,
      object: {
        id: "sign",
        kind: "path",
        name: "Schild Muster",
        transform: [1, 0, 0, 1, 20, 30],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        d: SIGN,
        ...(lettering ? { lettering } : {}),
      },
    },
  ]).document;
}

/** A black strip in the room of the name, in mm of the sign, beside what is white there. */
export interface Strip {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * What a picture model draws: the picture that it was given with its room empty but for
 * the strips, neither quite black nor quite white, as such models draw.
 */
export function drawn(
  { original, region }: Pick<RegionEdit, "original" | "region">,
  frame: { x: number; y: number; width: number },
  strips: readonly Strip[],
): Pixels {
  const { width, height } = original;
  const pitch = frame.width / width;
  const rgba = new Uint8Array(original.rgba);
  for (let at = 0; at < width * height; at += 1) {
    if ((region[at] as number) > 0) {
      const x = frame.x + ((at % width) + 0.5) * pitch;
      const y = frame.y + (Math.floor(at / width) + 0.5) * pitch;
      const ink = strips.some(
        (strip) =>
          x >= strip.x &&
          y >= strip.y &&
          x < strip.x + strip.width &&
          y < strip.y + strip.height,
      );
      rgba.fill(ink ? 9 : 247, at * 4, at * 4 + 3);
    }
  }
  return { width, height, rgba };
}

/** A strip that joins both sides, as the letters of a name do. */
export const JOINED: Strip = { x: 8, y: 57, width: 84, height: 6 };

/** A strip that touches nothing, as a name without a hold. */
export const LOOSE: Strip = { x: 30, y: 57, width: 40, height: 6 };

/** Makes pictures of a name as a picture model would, one of each set of strips, by their paths. */
export function painter(
  sets: readonly (readonly Strip[])[],
  files: Map<string, Uint8Array>,
  laid: (edit: RegionEdit, made: Pixels) => Pixels,
) {
  const asked: { prompt: string; count: number; options: PictureOptions }[] =
    [];
  const generate = async (
    prompt: string,
    count: number,
    _from: readonly string[],
    _framed: unknown,
    options: PictureOptions = {},
  ): Promise<Made> => {
    asked.push({ prompt, count, options });
    const edit = options.region as RegionEdit;
    const frame = options.lettering?.frame as {
      x: number;
      y: number;
      width: number;
    };
    return {
      files: sets.map((strips, at) => {
        const file = `C:/chat/name-${files.size}-${at}.png`;
        files.set(file, encodePng(laid(edit, drawn(edit, frame, strips))));
        return file;
      }),
    };
  };
  return { asked, generate };
}
