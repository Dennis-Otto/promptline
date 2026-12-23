/**
 * The prints of the print passes of a plate of the O1, as xTool Studio gets them: each
 * picture with a pass made from its one source, on its own pixels, with the mask of the
 * pass in its alpha and mirrored where the stack mirrors, in the thread of the work, and
 * the inks that xTool Studio prints it by (xs-inks.ts). Where the O1 printed a pass
 * before, the next one lies on it by the scan of the board (pass-register.ts).
 */
import { isO1 } from "../shared/document/machines.ts";
import {
  type Document,
  type Id,
  type Picture,
  withoutHelpers,
} from "../shared/document/model.ts";
import { placedSize } from "../shared/document/pass-look.ts";
import type { Registered } from "../shared/document/pass-register.ts";
import {
  depthMapOf,
  hasPasses,
  type PlatePass,
  passDocument,
  platePasses,
} from "../shared/document/plate-passes.ts";
import type { PrintPass } from "../shared/document/print-passes.ts";
import { stepPrints } from "../shared/document/step-prints.ts";
import {
  type DeviceStep,
  INK_LAYER,
  projectSteps,
} from "../shared/document/steps.ts";
import type { PassInks } from "../shared/document/xs.ts";
import { decodePng, type Pixels } from "../shared/png.ts";
import type { PassSource, Work } from "./work/jobs.ts";
import { SIDE_THREADS } from "./work/thread.ts";

/** A picture as Electron's codec, nativeImage, holds it, as far as the passes use it. */
export interface PassImage {
  isEmpty(): boolean;
  getSize(): { width: number; height: number };
  toBitmap(): Buffer;
}

/** Electron's codec of pictures, nativeImage, as far as the passes use it. */
export interface PassCodec {
  createFromDataURL(url: string): PassImage;
}

/**
 * Reads the pixels of a picture by its data URL; null where it can't. Its `source`, where
 * it has one, gives the bytes of a PNG unread, which the thread of the work reads
 * rather than the main process, and reads any other picture as the decoder does.
 */
export type PictureDecoder = ((src: string) => Pixels | null) & {
  readonly source?: (src: string) => PassSource | null;
};

const PNG_URL = "data:image/png;base64,";

/**
 * The pixels of a picture by its data URL: a PNG by Promptline's own codec, any other,
 * such as a JPEG, by Electron's where there is one, its blue and red swapped back.
 */
export function pictureDecoder(codec?: PassCodec): PictureDecoder {
  const decode = (src: string) => {
    const source = sourceOf(src);
    return source && "png" in source ? decodePng(source.png) : source;
  };
  const sourceOf = (src: string): PassSource | null => {
    if (src.startsWith(PNG_URL)) {
      return {
        png: new Uint8Array(Buffer.from(src.slice(PNG_URL.length), "base64")),
      };
    }
    const image = codec?.createFromDataURL(src);
    if (!image || image.isEmpty()) {
      return null;
    }
    const { width, height } = image.getSize();
    const rgba = new Uint8Array(image.toBitmap());
    for (let at = 0; at < rgba.length; at += 4) {
      const blue = rgba[at] as number;
      rgba[at] = rgba[at + 2] as number;
      rgba[at + 2] = blue;
    }
    return { width, height, rgba };
  };
  return Object.assign(decode, { source: sourceOf });
}

/** One print of a plate for xTool Studio: its number, from 0, the pass that names it, its document and its inks. */
export interface PassPrint {
  readonly at: number;
  /** The pass of its first picture, which names its file; none for a print without one. */
  readonly pass?: PrintPass;
  readonly document: Document;
  readonly inks: PassInks;
}

/** Whether a plate prints in passes: one of the O1 whose pictures have them. */
export function printsInPasses(document: Document): boolean {
  return isO1(document.artboard.machine) && hasPasses(document);
}

/**
 * The prints of a plate of the O1, each a document of its own, the pictures of its
 * passes made as they print, in the order they go; `only` the print of that number.
 * A picture that can't be read is named.
 */
export async function passPrints(
  document: Document,
  work: Work,
  decode: PictureDecoder,
  only?: number,
): Promise<PassPrint[] | { readonly unreadable: string }> {
  const prints = platePasses(document).filter(
    (print) => only === undefined || print.at === only,
  );
  // Every print made side by side, its pictures each in a thread of its own.
  const made = await Promise.all(
    prints.map((print) => madePrint(document, print, work, decode)),
  );
  const out: PassPrint[] = [];
  for (const [at, print] of prints.entries()) {
    const pictures = made[at] as Awaited<ReturnType<typeof madePrint>>;
    if ("unreadable" in pictures) {
      return pictures;
    }
    const first = print.pictures[0]?.pass;
    out.push({
      at: print.at,
      ...(first ? { pass: first } : {}),
      document: passDocument(document, print, pictures.pictures),
      inks: pictures.inks,
    });
  }
  return out;
}

/**
 * How many pictures of print passes are read and in the threads of the work at once:
 * one for each thread side by side and one more, so that the threads always have the
 * next, while a plate of many pictures doesn't hold all of them in memory at once.
 */
export const PASS_PICTURES_AT_ONCE = SIDE_THREADS + 1;

/** How many pictures of print passes are being made, and those that wait for their turn. */
let making = 0;
const turns: (() => void)[] = [];

/** What `make` makes, once fewer than PASS_PICTURES_AT_ONCE pictures are being made. */
async function inTurn<T>(make: () => Promise<T>): Promise<T> {
  if (making >= PASS_PICTURES_AT_ONCE) {
    await new Promise<void>((go) => turns.push(go));
  } else {
    making += 1;
  }
  try {
    return await make();
  } finally {
    // Handed on to the one that waits longest, so that no other comes in between.
    const next = turns.shift();
    if (next) {
      next();
    } else {
      making -= 1;
    }
  }
}

/** The pictures of a print made as they print, and its inks. */
async function madePrint(
  document: Document,
  print: PlatePass,
  work: Work,
  decode: PictureDecoder,
): Promise<
  | { readonly pictures: Map<Id, string>; readonly inks: PassInks }
  | { readonly unreadable: string }
> {
  const pictures = new Map<Id, string>();
  const passes = new Map<Id, PrintPass>();
  const depths = new Map<Id, { src: string; inverted: boolean }>();
  // A picture read here, a PNG unread, which the thread reads, and made there in turn.
  const madeOf = (
    src: string,
    job: (pixels: PassSource) => Promise<Uint8Array | null>,
  ) =>
    inTurn(async () => {
      const pixels = (decode.source ?? decode)(src);
      return pixels && job(pixels);
    });
  // Each picture and its depth map side by side, then taken in their order.
  const all = print.pictures.map(({ id, pass }) => {
    const picture = document.objects[id] as Picture;
    const mirror = picture.passes?.mirror === true;
    const depth = pass.ink === "relief" ? depthMapOf(document, picture) : null;
    return {
      id,
      pass,
      picture,
      depth,
      made: Promise.all([
        madeOf(picture.src, (pixels) =>
          work.run("passPicture", {
            pixels,
            size: placedSize(picture),
            mask: pass.mask,
            ink: pass.ink,
            mirror,
          }),
        ),
        // The depth map as its picture prints, mirrored with it.
        depth &&
          madeOf(depth.src, (pixels) =>
            work.run("passPicture", {
              pixels,
              size: placedSize(depth),
              mask: { start: "all" },
              ink: "color",
              mirror,
            }),
          ),
      ]),
    };
  });
  const made = await Promise.all(all.map((each) => each.made));
  for (const [at, { id, pass, picture, depth }] of all.entries()) {
    const [bytes, mirrored] = made[at] as Awaited<(typeof all)[number]["made"]>;
    if (!bytes) {
      return { unreadable: picture.name };
    }
    pictures.set(id, pngUrl(bytes));
    passes.set(id, pass);
    if (depth) {
      if (!mirrored) {
        return { unreadable: depth.name };
      }
      depths.set(id, {
        src: pngUrl(mirrored),
        inverted: depth.depth?.invert === true,
      });
    }
  }
  return { pictures, inks: { passes, depths } };
}

/**
 * The print of the passes that a step of the O1 makes, counted from 0 as the passes
 * number them, which a print that nothing prints in leaves out of the steps; 0 for a
 * step without passes.
 */
export function printOfStep(document: Document, step: DeviceStep): number {
  const ids = projectSteps(document)
    .filter((each) => each.plate === step.plate && each.device === step.device)
    .flatMap((each) => each.ids);
  return (
    stepPrints(withoutHelpers(document), ids, INK_LAYER)?.[step.pass ?? 0]
      ?.at ?? 0
  );
}

/** The step of the O1 that makes a print of the passes of a plate, both counted from 0; null where none does. */
export function stepOfPrint(
  document: Document,
  plate: number,
  at: number,
): DeviceStep | null {
  return (
    projectSteps(document).find(
      (each) =>
        each.plate === plate &&
        isO1(each.device) &&
        printOfStep(document, each) === at,
    ) ?? null
  );
}

/** A PNG as a data URL. */
export function pngUrl(bytes: Uint8Array): string {
  return `${PNG_URL}${Buffer.from(bytes).toString("base64")}`;
}

/** Why a picture couldn't be laid onto its print: no scan, a picture unread, or nothing like it. */
export type AlignProblem = "scan" | "unreadable" | "none";

/**
 * Where a picture lies best on what the O1 printed of it, as the scan of the board
 * under the drawing shows it (pass-register.ts), in the thread of the work; or why not.
 */
export async function alignedToScan(
  document: Document,
  picture: Picture,
  decode: PictureDecoder,
  work: Work,
): Promise<Registered | { readonly problem: AlignProblem }> {
  const photo = document.bed?.photo;
  if (photo?.camera !== "board") {
    return { problem: "scan" };
  }
  // A PNG unread, which the thread reads and makes small: a picture at 500 PPI held the
  // main process for a second or more.
  const read = decode.source ?? decode;
  const source = read(picture.src);
  const scan = read(photo.src);
  if (!source || !scan) {
    return { problem: "unreadable" };
  }
  const size = placedSize(picture);
  const found = await work.run("registerPrint", {
    source,
    // At most 8 pixels for each mm of the picture, which the search needs no more of.
    side: Math.max(64, Math.ceil(Math.max(size.width, size.height) * 8)),
    picture: {
      transform: picture.transform,
      width: picture.width,
      height: picture.height,
    },
    mirror: picture.passes?.mirror === true,
    scan,
    box: { x: photo.x, y: photo.y, width: photo.width, height: photo.height },
  });
  return found === "unreadable"
    ? { problem: found }
    : (found ?? { problem: "none" });
}
