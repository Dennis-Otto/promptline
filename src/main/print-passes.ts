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
import { placedSize, shrunkPixels } from "../shared/document/pass-look.ts";
import { smallerSize } from "../shared/document/pass-mask.ts";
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
  const out: PassPrint[] = [];
  for (const print of prints) {
    const made = await madePrint(document, print, work, decode);
    if ("unreadable" in made) {
      return made;
    }
    const first = print.pictures[0]?.pass;
    out.push({
      at: print.at,
      ...(first ? { pass: first } : {}),
      document: passDocument(document, print, made.pictures),
      inks: made.inks,
    });
  }
  return out;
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
  for (const { id, pass } of print.pictures) {
    const picture = document.objects[id] as Picture;
    const mirror = picture.passes?.mirror === true;
    // A PNG goes to the thread unread, which reads it there.
    const pixels = (decode.source ?? decode)(picture.src);
    const bytes =
      pixels &&
      (await work.run("passPicture", {
        pixels,
        size: placedSize(picture),
        mask: pass.mask,
        ink: pass.ink,
        mirror,
      }));
    if (!bytes) {
      return { unreadable: picture.name };
    }
    pictures.set(id, pngUrl(bytes));
    passes.set(id, pass);
    const depth = pass.ink === "relief" ? depthMapOf(document, picture) : null;
    if (depth) {
      // The depth map as its picture prints, mirrored with it.
      const depthPixels = (decode.source ?? decode)(depth.src);
      const mirrored =
        depthPixels &&
        (await work.run("passPicture", {
          pixels: depthPixels,
          size: placedSize(depth),
          mask: { start: "all" },
          ink: "color",
          mirror,
        }));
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
  const source = decode(picture.src);
  const scan = decode(photo.src);
  if (!source || !scan) {
    return { problem: "unreadable" };
  }
  const size = placedSize(picture);
  // At most 8 pixels for each mm of the picture, which the search needs no more of.
  const most = smallerSize(
    source.width,
    source.height,
    Math.max(64, Math.ceil(Math.max(size.width, size.height) * 8)),
  );
  const found = await work.run("registerPrint", {
    source: shrunkPixels(source, most.width, most.height),
    picture: {
      transform: picture.transform,
      width: picture.width,
      height: picture.height,
    },
    mirror: picture.passes?.mirror === true,
    scan,
    box: { x: photo.x, y: photo.y, width: photo.width, height: photo.height },
  });
  return found ?? { problem: "none" };
}
