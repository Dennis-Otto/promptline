/**
 * A series of names as the app makes it, in the worker of the nesting beside the main
 * process, so that the window and the chat stay responsive however long the names take
 * to fit: the copies made one after the other, each told as it comes, then laid out,
 * nested by their shapes onto the plates with each way told, in rows on the artboard at
 * once, or onto the pieces that the camera found on the bed. At the end, one step of
 * all of it, which undo takes back as one. Plain functions, so that the worker and the
 * tests run the same.
 */
import { boxOf } from "./check.ts";
import { followOperations } from "./follow.ts";
import { type Document, type Id, platesOf } from "./model.ts";
import { NEST_GAP, nestEdit } from "./nest.ts";
import { type NestProgress, nestJob, throttled } from "./nest-job.ts";
import { applyAll, type Operation } from "./operations.ts";
import {
  type CopyProgress,
  type FontOf,
  nameOf,
  type PersonalLine,
  type PersonalRequest,
  personalCopies,
  personalLabel,
} from "./personalize.ts";
import { laidOnPieces, PIECE_MARGIN, piecesOnBed } from "./pieces.ts";
import { looseParts } from "./plates.ts";
import { singleLineFont } from "./single-line.ts";
import type { OutlineFont } from "./text.ts";

/** How the copies are laid out: nested by their shapes onto the plates, in rows on the artboard, or onto the pieces found on the bed. */
export type PersonalLayout = "nest" | "rows" | "pieces";

/** What the worker is asked: the drawing, the personalisation, how to lay it out, and the fonts it can't find by itself. */
export interface PersonalJob {
  readonly personal: true;
  readonly document: Document;
  readonly request: PersonalRequest;
  readonly layout: PersonalLayout;
  readonly gap?: number | undefined;
  readonly margin?: number | undefined;
  /** Whether a copy may turn by the degree rather than only half round. */
  readonly turn?: boolean | undefined;
  /** How many plates it may lay onto; all of them unless given. */
  readonly limit?: number | undefined;
  /** The longest that the nesting searches, in ms. */
  readonly budget?: number | undefined;
  /** The bytes of the fonts of the texts that neither Promptline nor the document brings, by family, such as Inter and those of this computer. */
  readonly fonts: Readonly<Record<string, Uint8Array>>;
}

/** What a personalisation gives: its step, the plan of each name, and where the copies went. */
export interface PersonalResult {
  readonly label: string;
  readonly operations: Operation[];
  readonly lines: readonly PersonalLine[];
  /** Each copy made: its name, and the id of its group, or of its object where it is one alone. */
  readonly copies: readonly {
    readonly name: string;
    readonly group?: Id;
    readonly id?: Id;
  }[];
  /** How many copies no plate took; on pieces, how many names found no piece. */
  readonly left: number;
  /** How many plates the drawing takes after it. */
  readonly plates: number;
  /** On pieces: the names that found no piece, how many pieces stay empty, and how many copies were made smaller. */
  readonly unplaced?: readonly string[];
  readonly empty?: number;
  readonly smaller?: number;
}

/** The bytes of a font that a document keeps, from its data URL. */
function keptBytes(src: string): Uint8Array {
  return Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (character) =>
    character.charCodeAt(0),
  );
}

/**
 * The fonts of a job, each read once: a single-line font of Promptline, one whose
 * bytes the job brings, or one that the document keeps; null for one that none has.
 */
export function jobFonts(
  job: Pick<PersonalJob, "document" | "fonts">,
  parse: (family: string, bytes: Uint8Array) => OutlineFont,
): FontOf {
  const read = new Map<string, OutlineFont | null>();
  return (family) => {
    if (!read.has(family)) {
      const brought = job.fonts[family];
      const kept = job.document.fonts?.[family];
      read.set(
        family,
        singleLineFont(family) ??
          (brought
            ? parse(family, brought)
            : kept
              ? parse(family, keptBytes(kept.src))
              : null),
      );
    }
    return read.get(family) as OutlineFont | null;
  };
}

/**
 * Makes the copies of a job and lays them out, as the job says, telling each copy as
 * it comes and each way that the nesting tries; the step of all of it at the end.
 */
export function* personalJob(
  job: PersonalJob,
  parse: (family: string, bytes: Uint8Array) => OutlineFont,
): Generator<CopyProgress | NestProgress, PersonalResult> {
  const { document, request } = job;
  // Onto the pieces, as many names as there are pieces; the rest are named.
  const pieces = job.layout === "pieces" ? piecesOnBed(document) : null;
  const rows = pieces ? request.rows.slice(0, pieces.length) : request.rows;
  const made = yield* personalCopies(
    document,
    { ...request, rows },
    jobFonts(job, parse),
  );
  const label = personalLabel(rows.length);
  const lines = made.lines;
  const copies = made.copies.map((ids, at) => {
    const id = ids[0] as Id;
    const group = made.working.objects[id]?.group;
    return {
      name: (lines[at] as PersonalLine).name,
      ...(typeof group === "string" ? { group } : { id }),
    };
  });
  if (pieces) {
    const laid = laidOnPieces(
      document,
      made,
      request.rows,
      PIECE_MARGIN,
      (row, at) => nameOf(document, request, row, at),
    );
    return {
      label,
      operations: laid.operations,
      lines,
      copies,
      left: laid.unplaced.length,
      plates: platesOf(document),
      unplaced: laid.unplaced,
      empty: laid.empty,
      smaller: laid.smaller,
    };
  }
  // A text that keeps to the centre of its tag goes where the history puts it, with
  // the width of its name, before the copies are measured for the layout.
  const follow = followOperations(made.working);
  const settled = applyAll(made.working, follow).document;
  const head = [...made.operations, ...follow];
  if (job.layout === "rows") {
    const nested = nestEdit(
      settled,
      made.copies.flat(),
      boxOf,
      job.gap ?? NEST_GAP,
      false,
      false,
    );
    return {
      label,
      operations: [...head, ...(nested?.operations ?? [])],
      lines,
      copies,
      left: nested?.left ?? 0,
      plates: platesOf(document),
    };
  }
  // A design on a plate of two sides stays there, as its back is drawn onto it, and only
  // its copies are laid: none for a list of one name.
  const stays = looseParts(document, [[...request.design]]).kept > 0;
  const nested = yield* nestJob({
    document: settled,
    parts: stays ? made.copies.slice(1) : made.copies,
    gap: job.gap,
    margin: job.margin,
    turn: job.turn,
    limit: job.limit,
    budget: job.budget,
  });
  return {
    label,
    operations: [...head, ...(nested?.operations ?? [])],
    lines,
    copies,
    left: nested?.left ?? 0,
    plates: nested?.plates ?? platesOf(document),
  };
}

/**
 * What a job tells, at most once every `every` ms each, so that the window can follow
 * without a message for each step: the copies made since the last word together, and
 * the last of them at once, so that the window has them all before the nesting starts;
 * then the ways of the nesting, as the nesting tells them.
 */
export function personalTeller(
  tell: {
    copies(progress: CopyProgress): void;
    nest(progress: NestProgress): void;
  },
  every?: number,
  now?: () => number,
): (told: CopyProgress | NestProgress) => void {
  let pending: Operation[] = [];
  let last: CopyProgress | null = null;
  const flush = () => {
    if (last) {
      tell.copies({ ...last, operations: pending });
      pending = [];
      last = null;
    }
  };
  const copies = throttled(flush, every, now);
  const nest = throttled(tell.nest, every, now);
  return (told) => {
    if ("made" in told) {
      pending.push(...told.operations);
      last = told;
      if (told.made === told.of) {
        flush();
      } else {
        copies(undefined);
      }
    } else {
      flush();
      nest(told);
    }
  };
}
