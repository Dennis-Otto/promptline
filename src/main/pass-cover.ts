/**
 * What the masks of the print passes cover, kept with the passes for the ink of the
 * price (step-prints.ts): after a step that leaves a pass whose cover wasn't measured for
 * its picture and its mask as they are now, the share of the picture that the mask
 * prints on is measured on a smaller copy of the picture, as the window shows the mask,
 * in the thread of the work, and becomes part of the newest step, so that undo takes it
 * back with it. Nothing is kept while the user undoes, nor where the drawing changed
 * meanwhile: that is measured again, from what was measured already.
 * docs/decisions/0510-prints-on-the-o1-are-passes-of-one-picture-each-a-project-of-its-own.md
 */
import type { Transaction } from "../shared/document/history.ts";
import type { Document, Picture } from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { placedSize } from "../shared/document/pass-look.ts";
import { PREVIEW_SIDE } from "../shared/document/pass-mask.ts";
import type { PrintPass } from "../shared/document/print-passes.ts";
import {
  coverOperations,
  staleCovers,
} from "../shared/document/step-prints.ts";
import type { Pixels } from "../shared/png.ts";
import type { PictureDecoder } from "./print-passes.ts";
import type { Work } from "./work/jobs.ts";

/** How long after the last step the masks are measured, in ms: a drag of many steps measures once. */
export const COVER_SETTLE = 300;

/** How many measurements are remembered, by key, so that undo and redo measure nothing again. */
export const KNOWN_COVERS = 256;

/**
 * How many pictures are kept as their smaller copies, which a mask is measured on, the
 * one measured last kept longest: those that two plates print, 48 MB at most.
 */
export const SMALL_PICTURES = 12;

/** Measures the share of its picture, 0 to 1, that a pass's mask prints on; null where the picture can't be read. */
export type CoverMeasure = (
  picture: Picture,
  pass: PrintPass,
) => Promise<number | null>;

/** What keeping the covers needs of the app. */
export interface CoverHost {
  readonly history: {
    readonly document: Document;
    readonly steps: readonly Transaction[];
    readonly canRedo: boolean;
    extend(step: Transaction, operations: readonly Operation[]): boolean;
  };
  readonly measure: CoverMeasure;
  /** Tells the windows of the document after a change. */
  readonly changed: (document: Document) => void;
  readonly wait?: ((run: () => unknown, ms: number) => unknown) | undefined;
  readonly forget?: ((timer: unknown) => void) | undefined;
}

/** The keeper of what the masks cover. */
export interface CoverKeeper {
  /** Hears of a step that the history committed: the masks that it left unmeasured are measured soon. */
  committed(): void;
}

/**
 * The measure of the masks: the picture made small once, at most PREVIEW_SIDE pixels on
 * its longer side as the window shows the mask, and the mask made on it in the thread
 * of the work.
 */
export function coverMeasure(decode: PictureDecoder, work: Work): CoverMeasure {
  const small = new Map<string, Promise<Pixels | null>>();
  return async (picture, pass) => {
    let made = small.get(picture.src);
    if (made !== undefined) {
      // Asked again, it is the newest.
      small.delete(picture.src);
      small.set(picture.src, made);
    } else {
      // A PNG is read and made small in the thread, not here.
      const read = (decode.source ?? decode)(picture.src);
      made = read
        ? work.run("smallPicture", { pixels: read, side: PREVIEW_SIDE })
        : Promise.resolve(null);
      small.set(picture.src, made);
      // One that failed is made again when it is asked for again.
      const failed = made;
      failed.catch(() => {
        if (small.get(picture.src) === failed) {
          small.delete(picture.src);
        }
      });
      if (small.size > SMALL_PICTURES) {
        small.delete(small.keys().next().value as string);
      }
    }
    const pixels = await made;
    return pixels
      ? work.run("passShare", {
          pixels,
          size: placedSize(picture),
          mask: pass.mask,
        })
      : null;
  };
}

export function coverKeeper(host: CoverHost): CoverKeeper {
  const wait =
    host.wait ?? ((run: () => unknown, ms: number) => setTimeout(run, ms));
  const forget =
    host.forget ??
    ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const { history } = host;
  // What was measured, by key; null where the picture couldn't be read, which isn't tried again.
  const known = new Map<string, number | null>();
  let timer: unknown = null;
  let running = false;
  let again = false;

  const remember = (key: string, share: number | null) => {
    known.set(key, share);
    if (known.size > KNOWN_COVERS) {
      known.delete(known.keys().next().value as string);
    }
  };
  const schedule = () => {
    if (timer !== null) {
      forget(timer);
    }
    timer = wait(() => run(), COVER_SETTLE);
  };
  const run = async (): Promise<void> => {
    timer = null;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      const document = history.document;
      const measured = new Map<string, number>();
      for (const stale of staleCovers(document)) {
        let share: number | null;
        try {
          share = known.has(stale.key)
            ? (known.get(stale.key) as number | null)
            : await host.measure(stale.picture, stale.pass);
        } catch {
          // This mask keeps no cover for now, the others do; the next step tries it again.
          continue;
        }
        remember(stale.key, share);
        if (share !== null) {
          measured.set(stale.key, share);
        }
      }
      if (history.canRedo) {
        return;
      }
      // A drawing that changed meanwhile, such as by a picture made sharper, is measured again.
      if (history.document !== document) {
        again = true;
        return;
      }
      const operations = coverOperations(document, measured);
      const newest = history.steps.at(-1);
      if (
        operations.length > 0 &&
        newest &&
        history.extend(newest, operations)
      ) {
        host.changed(history.document);
      }
    } finally {
      running = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  };
  return {
    committed() {
      if (staleCovers(history.document).length > 0) {
        schedule();
      }
    },
  };
}
