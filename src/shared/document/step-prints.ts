/**
 * The prints of the print passes as steps of a project (steps.ts, printPassesOf): each
 * print of the pictures of a plate of the O1 a step of its own, with the layers of each
 * ink that it lays, how high it stands, and how much of each picture its mask lets the
 * ink cover, as the app measured it last (main/pass-cover.ts); and the key that says
 * whether such a measurement still holds. Plain functions, so that the step bar, the
 * checks and the price take the same prints.
 * docs/decisions/0510-prints-on-the-o1-are-passes-of-one-picture-each-a-project-of-its-own.md
 */
import type { Document, DrawObject, Id, Picture } from "./model.ts";
import type { Operation } from "./operations.ts";
import { placedSize } from "./pass-look.ts";
import { depthMapOf } from "./plate-passes.ts";
import {
  type PrintPass as PicturePass,
  type PrintPasses,
  RAISED_THICKNESS,
  RELIEF_THICKNESS,
} from "./print-passes.ts";
import type { InkLayers, PrintInks, PrintPass } from "./steps.ts";

/** The layers that an object without passes takes: rigid white under colour, as xs.ts exports it. */
const PLAIN: InkLayers = { colour: 1, white: 1, varnish: 0 };

/** One print of the passes as a step: which print it is, counted from 0, as the passes number them. */
export interface StepPrint extends PrintPass {
  readonly at: number;
}

/**
 * The layers of each ink that a pass lays, `layer` mm high each: one of each ink that it
 * prints, and of what stands raised or as a relief as many as its thickness takes.
 */
export function passLayers(pass: PicturePass, layer: number): InkLayers {
  const high = (fallback: number) =>
    Math.max(1, Math.round((pass.thickness ?? fallback) / layer));
  switch (pass.ink) {
    case "color":
      return { colour: 1, white: 0, varnish: 0 };
    case "color-white":
      return PLAIN;
    case "white":
      return { colour: 0, white: 1, varnish: 0 };
    case "varnish":
      return { colour: 0, white: 0, varnish: 1 };
    case "raised-white":
      return { colour: 0, white: high(RAISED_THICKNESS), varnish: 0 };
    case "raised-varnish":
      return { colour: 0, white: 0, varnish: high(RAISED_THICKNESS) };
    case "relief":
      // The white builds the relief up to its full height, the colour lies on it.
      return { colour: 1, white: high(RELIEF_THICKNESS), varnish: 0 };
  }
}

/** A short hash of a text, FNV-1a of 32 bits, as hex. */
function hashOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let at = 0; at < text.length; at += 1) {
    hash ^= text.charCodeAt(at);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * The key of what a pass's mask covers: its picture's pixels, by the length and the end
 * of the data of what it is made from, which a picture brought to 500 pixels per inch
 * keeps (ppi.ts) while each size makes it again; the size it lies at, which the areas of
 * the mask are in mm of; and the mask itself. A measurement of another key no longer
 * holds, and is measured again.
 */
export function coverKey(picture: Picture, pass: PicturePass): string {
  const pixels = picture.unscaled ?? picture.src;
  const { width, height } = placedSize(picture);
  return `${pixels.length}-${hashOf(
    `${pixels.slice(-32)}|${width.toFixed(2)}x${height.toFixed(2)}|${JSON.stringify(pass.mask)}`,
  )}`;
}

/**
 * The share of its picture that a pass prints on, as measured last, which may be of the
 * mask a step before until it is measured again; all of it, the most it may take, where
 * it was never measured.
 */
export function passShare(pass: PicturePass): number {
  return pass.covers?.share ?? 1;
}

/** A pass whose cover isn't measured for what it is now: its picture, its place and its key. */
export interface StaleCover {
  readonly picture: Picture;
  readonly at: number;
  readonly pass: PicturePass;
  readonly key: string;
}

/** The passes of the pictures of a document whose cover isn't measured for what they are now. */
export function staleCovers(document: Document): StaleCover[] {
  return Object.values(document.objects).flatMap((object) =>
    object.kind === "image" && object.passes
      ? object.passes.passes.flatMap((pass, at) => {
          const key = coverKey(object, pass);
          return pass.covers?.key === key
            ? []
            : [{ picture: object, at, pass, key }];
        })
      : [],
  );
}

/**
 * The steps that keep what the masks cover, measured by key: each picture whose passes
 * were measured, once, its other passes as they are. None where nothing was measured.
 */
export function coverOperations(
  document: Document,
  measured: ReadonlyMap<string, number>,
): Operation[] {
  return Object.values(document.objects).flatMap((object) => {
    if (object.kind !== "image" || !object.passes) {
      return [];
    }
    let changed = false;
    const passes = object.passes.passes.map((pass) => {
      const key = coverKey(object, pass);
      const share = measured.get(key);
      if (share === undefined || pass.covers?.key === key) {
        return pass;
      }
      changed = true;
      return { ...pass, covers: { share, key } };
    });
    return changed
      ? [
          {
            type: "update-object" as const,
            id: object.id,
            patch: { passes: { ...object.passes, passes } },
          },
        ]
      : [];
  });
}

/**
 * The prints of objects of a plate of the O1 that pictures with passes are among, each a
 * step, in their order: the first with everything that has no passes, each after it with
 * the passes of that number of the pictures; a pass that is hidden prints in none, and a
 * print with nothing in it is none. The depth maps that a relief prints from print in
 * none, as the relief takes them. Each print lays the most layers of each ink of what it
 * prints, and each object of it the layers of its own pass, times the share of the
 * picture that its mask covers, for the ink. Null where no picture has passes: the
 * objects print as one.
 */
export function stepPrints(
  document: Document,
  ids: readonly Id[],
  layer: number,
): StepPrint[] | null {
  const objects = ids.map((id) => document.objects[id] as DrawObject);
  const pictures = objects.filter(
    (object): object is Picture =>
      object.kind === "image" && object.passes !== undefined,
  );
  if (pictures.length === 0) {
    return null;
  }
  const depths = new Set(
    pictures.flatMap((picture) =>
      picture.passes?.passes.some((pass) => pass.ink === "relief")
        ? [depthMapOf(document, picture)?.id ?? ""]
        : [],
    ),
  );
  const plain = objects.filter(
    (object) =>
      !depths.has(object.id) &&
      !(object.kind === "image" && object.passes !== undefined),
  );
  const count = Math.max(
    ...pictures.map((picture) => (picture.passes as PrintPasses).passes.length),
  );
  const prints: StepPrint[] = [];
  for (let at = 0; at < count; at += 1) {
    const printing = pictures.flatMap((picture) => {
      const pass = picture.passes?.passes[at];
      return pass && !pass.hidden ? [{ picture, pass }] : [];
    });
    const others = at === 0 ? plain : [];
    if (printing.length === 0 && others.length === 0) {
      continue;
    }
    const byObject: Record<Id, InkLayers> = {};
    for (const object of others) {
      byObject[object.id] = PLAIN;
    }
    for (const { picture, pass } of printing) {
      const layers = passLayers(pass, layer);
      const share = passShare(pass);
      byObject[picture.id] = {
        colour: layers.colour * share,
        white: layers.white * share,
        varnish: layers.varnish * share,
      };
    }
    const most = [
      ...(others.length > 0 ? [PLAIN] : []),
      ...printing.map(({ pass }) => passLayers(pass, layer)),
    ];
    const inks: PrintInks = {
      colour: Math.max(...most.map((each) => each.colour)),
      white: Math.max(...most.map((each) => each.white)),
      varnish: Math.max(...most.map((each) => each.varnish)),
      byObject,
    };
    prints.push({
      at,
      // In the order of the layers, from the bottom.
      ids: ids.filter((id) => byObject[id] !== undefined),
      inks,
      height:
        Math.max(
          ...most.map((each) => each.colour + each.white + each.varnish),
        ) * layer,
    });
  }
  return prints;
}
