/**
 * Another name in a design: the outline that holds one goes to the picture model as a
 * picture with the room of the name to draw in, each new picture is laid into that room
 * alone and traced, and the best of them takes the place of the outline at once, as one
 * step; the user chooses another of them in the slideshow. The window, the chat and the
 * agent ask alike. Plain functions, so that the tests run them without Electron.
 */

import type {
  LetteredOutline,
  withName,
} from "../shared/document/drawn-names.ts";
import type { LetteringDraft } from "../shared/document/lettering.ts";
import {
  askedLettering,
  letteredPath,
  letteringEdit,
} from "../shared/document/lettering-edit.ts";
import {
  type LetteringPath,
  letteringPrompt,
} from "../shared/document/lettering-picture.ts";
import {
  type Document,
  DocumentError,
  type Id,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import { NAME_DRAFTS } from "../shared/name-look.ts";
import type { JobHooks, JobRun, Made } from "./picture-jobs.ts";
import type { PictureOptions } from "./pictures.ts";
import { inlineWork, type Work } from "./work/jobs.ts";

/** How many pictures a name is drawn in unless asked otherwise. */
export const LETTERING_DRAFTS = NAME_DRAFTS;

/** What a new name needs of the app. */
export interface LetteringHost {
  /** The drawing as it is now. */
  document(): Document;
  /** Makes new pictures, as generate_pictures does. */
  generate(
    prompt: string,
    count: number,
    from: readonly string[],
    framed: undefined,
    options: PictureOptions,
  ): Promise<Made>;
  /** The bytes of a picture of the chat. */
  read(file: string): Uint8Array;
  /** Who draws and traces the outlines, off the main process in the app. */
  readonly work?: Work | undefined;
  /** Takes a step in the drawing. */
  step(label: string, operations: Operation[]): void;
  /** Keeps the drafts of a name with its design, so that a list of names has it already; none without it. */
  readonly keep?:
    | ((outline: LetteredOutline, drawn: DrawnDrafts) => void)
    | undefined;
}

/** The drafts of a name as they were drawn: in how many pieces the design was before, and how long they took. */
export type DrawnDrafts = Parameters<typeof withName>[2];

/** What came of a new name: its outline in the drawing, or why it isn't there. */
export interface LetteringDone {
  readonly id: Id;
  readonly text: string;
  /** How many pieces the design has with it, and had before. */
  readonly pieces: number;
  readonly before: number;
}

/** What a job of a name does as it goes, besides placing it. */
export interface LetteringTold {
  /** The name is in the drawing; null where its object went or changed meanwhile, or no picture came. */
  readonly done?:
    | ((done: LetteringDone | null, made: Made) => void)
    | undefined;
}

/** A name to draw: its pictures, and what their job does once they are there. */
export interface LetteringAsk {
  readonly count: number;
  readonly make: (run?: JobRun) => Promise<Made>;
  readonly hooks: JobHooks & { readonly ready: (made: Made) => void };
}

/** The outline of a picture of a name, traced off the main process; null for one without a shape. */
export async function tracedOf(
  host: Pick<LetteringHost, "read" | "work">,
  file: string,
  draft: Pick<LetteringDraft, "frame">,
): Promise<LetteringPath | null> {
  return (host.work ?? inlineWork).run("letteringPath", {
    bytes: host.read(file),
    frame: draft.frame,
  });
}

/**
 * What draws another name in the design of an object: its pictures, and the hook that
 * puts the best of them into the drawing, the first in as few pieces as the design had.
 * A DocumentError where the object holds no name, or the name is none.
 */
export async function letteringAsk(
  host: LetteringHost,
  ask: {
    readonly id: Id;
    readonly text: string;
    readonly count?: number | undefined;
  },
  told: LetteringTold = {},
): Promise<LetteringAsk> {
  const text = askedLettering(ask.text);
  const path = letteredPath(host.document(), ask.id);
  if (!path) {
    throw new DocumentError(
      "That object holds no name to change: mark_name says which name stands where in it.",
    );
  }
  const drawn = await (host.work ?? inlineWork).run("lettering", {
    d: path.d,
    lettering: path.lettering,
  });
  const { original, region, shape, frame, area, pieces: before } = drawn;
  const draft: LetteringDraft = { id: path.id, text, area, frame };
  const count = ask.count ?? LETTERING_DRAFTS;
  let best: LetteringPath | null = null;
  return {
    count,
    make: async (run) => {
      const from = Date.now();
      const made = await host.generate(
        letteringPrompt(path.lettering.text, text),
        count,
        [],
        undefined,
        {
          shape,
          region: { original, region, lettering: true },
          lettering: draft,
          run,
        },
      );
      const traced =
        "files" in made
          ? await Promise.all(
              made.files.map((file) => tracedOf(host, file, draft)),
            )
          : [];
      best = traced.reduce(
        (first, each) =>
          each && (!first || each.pieces < first.pieces) ? each : first,
        null,
      );
      const drafts = traced.filter((each) => each !== null);
      if (drafts.length > 0) {
        const seconds = Math.round((Date.now() - from) / 1000);
        host.keep?.(path, { text, drafts, before, seconds });
      }
      return made;
    },
    hooks: {
      ready: (made) => {
        const edit = best && letteringEdit(host.document(), draft, best.d);
        if (edit) {
          host.step(edit.label, edit.operations);
        }
        told.done?.(
          best && edit
            ? { id: path.id, text, pieces: best.pieces, before }
            : null,
          made,
        );
      },
    },
  };
}

/**
 * Puts a picture of a name that the user chose into the drawing, in the place of the
 * outline that its design has now. A DocumentError where the picture shows no shape, or
 * the object is gone.
 */
export async function letteringChosen(
  host: Pick<LetteringHost, "document" | "read" | "work" | "step">,
  file: string,
  draft: LetteringDraft,
): Promise<Omit<LetteringDone, "before">> {
  const traced = await tracedOf(host, file, draft);
  if (!traced) {
    throw new DocumentError("That picture shows no shape.");
  }
  const edit = letteringEdit(host.document(), draft, traced.d);
  if (!edit) {
    throw new DocumentError(
      "The design that this picture was made for isn't in the drawing any more, or holds no name.",
    );
  }
  host.step(edit.label, edit.operations);
  return { id: draft.id, text: draft.text, pieces: traced.pieces };
}
