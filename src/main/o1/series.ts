/**
 * The series on the O1's board as the window and the chat run them: a design onto
 * loose blanks, the prints onto the parts that the X1 cut, a jig made and filled. Each
 * takes the newest scan of the board where asked, lays it under the plate made on that
 * board, shows the outlines found and each print gliding onto its place, a frame at a
 * time, and then commits it all as one step that undo takes back, and shows that plate.
 * Run again for the next blanks, a series takes its design, not the prints of the round
 * before, which go (board-series.ts). Nothing is printed: the user prints in xTool Studio.
 */
import type { O1Board } from "../../shared/camera/board.ts";
import type { BedShape } from "../../shared/document/bed.ts";
import { onBlanksEdit } from "../../shared/document/blanks.ts";
import {
  boardScanned,
  scanUnderBoardPlate,
} from "../../shared/document/board-plate.ts";
import {
  type NextRound,
  nextRound,
  seriesKept,
} from "../../shared/document/board-series.ts";
import { cutPlate, ontoPartsEdit } from "../../shared/document/cut-parts.ts";
import {
  fillJigEdit,
  type JigBy,
  jigsOf,
  makeJigEdit,
} from "../../shared/document/jig.ts";
import {
  type Document,
  DocumentError,
  type Id,
  plateArtboard,
} from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
import { materialDesign } from "../../shared/document/pieces.ts";
import { plateOf } from "../../shared/document/plate-objects.ts";
import { outlinesOf, type Point } from "../../shared/document/region.ts";
import type { NestLook } from "../../shared/nest-look.ts";
import type { BoardScan } from "./printer.ts";

/** How long each frame of a glide shows, in ms: 25 a second. */
export const GLIDE_PAUSE = 40;

/** What a series on the board takes from the window or the chat. */
export interface SeriesDeps {
  /** The drawing as it is now. */
  document(): Document;
  /** The plate that the window shows, counted from 0. */
  shown(): number;
  /** The newest scan of the O1's board, from xTool Studio or Promptline's own. */
  lastScan?: (() => Promise<BoardScan>) | undefined;
  /** Commits the step, as one that undo takes back. */
  commit(label: string, operations: Operation[]): void;
  /** Shows the look of the glide, or nothing more. */
  show?: ((look: NestLook | null) => void) | undefined;
  /** Shows a plate, counted from 0. */
  showPlate?: ((at: number) => void) | undefined;
  /** Whether the window's own sheet started it, which the chat then doesn't show. */
  readonly window?: boolean | undefined;
  /** Waits between the frames of the glide. */
  wait?: (() => Promise<void>) | undefined;
}

/** A pause of GLIDE_PAUSE. */
export function gliding(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, GLIDE_PAUSE));
}

/**
 * The drawing with the newest scan of the board under it where asked: the operations,
 * and the drawing after them. A scan of another board than the one asked for, such as
 * the small one for a jig of the large one, stays out, as it can't show what lies there.
 */
async function scanFirst(
  deps: SeriesDeps,
  fetch: boolean | undefined,
  board?: O1Board,
): Promise<{ readonly operations: Operation[]; readonly document: Document }> {
  if (!fetch) {
    return { operations: [], document: deps.document() };
  }
  if (!deps.lastScan) {
    throw new DocumentError(
      "This takes the window of Promptline, which reads xTool Studio's scans of the O1.",
    );
  }
  const scan = await deps.lastScan();
  // The drawing as it is once the blanks are found, which takes seconds.
  const document = deps.document();
  return board && scan.board !== board
    ? { operations: [], document }
    : scanUnderBoardPlate(document, scan, deps.shown());
}

/** The board of the O1 that the scan under the drawing shows, null without one. */
function scannedBoard(document: Document): O1Board | null {
  const found = boardScanned(document);
  return found
    ? plateArtboard(document, found.plate).machine === "o1-small"
      ? "o1-small"
      : "o1"
    : null;
}

/**
 * Shows the frames of a glide, one after the other, then commits the step and shows its
 * plate; shows nothing more even where the commit fails. The step was made from the
 * drawing before the glide: where that changed meanwhile, nothing is committed.
 */
async function glided(
  deps: SeriesDeps,
  what: "blanks" | "parts" | "jig",
  count: number,
  frames: readonly Document[],
  label: string,
  operations: Operation[],
  plate: number,
): Promise<void> {
  const { show } = deps;
  const start = deps.document();
  try {
    if (show) {
      const wait = deps.wait ?? gliding;
      for (const [at, frame] of frames.entries()) {
        show({
          kind: "glide",
          document: frame,
          what,
          count,
          done: at,
          of: frames.length - 1,
          ...(deps.window ? { window: true } : {}),
        });
        await wait();
      }
    }
    if (deps.document() !== start) {
      throw new DocumentError(
        "The drawing changed while the prints glided into place: run it once more.",
      );
    }
    deps.commit(label, operations);
  } finally {
    show?.(null);
  }
  deps.showPlate?.(plate);
}

/**
 * The design that goes onto the board where none is chosen: the drawn objects of the
 * plate shown, else of the first plate that has any, helpers and jigs left out.
 */
export function chosenDesign(
  document: Document,
  ids: readonly Id[] | undefined,
  shown: number,
): Id[] {
  if (ids && ids.length > 0) {
    return [...ids];
  }
  const jigs = new Set(jigsOf(document).map((group) => group.id));
  const of = (plate: number) =>
    materialDesign(document, [], plate).filter((id) => {
      const group = document.objects[id]?.group;
      return !(group && jigs.has(group));
    });
  const own = of(shown);
  if (own.length > 0) {
    return own;
  }
  const plates = new Set(
    Object.keys(document.objects).map((id) => plateOf(document, id)),
  );
  for (const plate of [...plates].sort((one, two) => one - two)) {
    const found = of(plate);
    if (found.length > 0) {
      return found;
    }
  }
  return [];
}

/** What of the round before went, and what stays as somebody changed it, where a series ran again. */
export interface RoundBefore {
  readonly removed?: number;
  readonly stayed?: number;
}

/** What a series says of the round before: nothing where it is the first. */
const saidOf = ({ removed, stayed }: NextRound): RoundBefore => ({
  ...(removed > 0 ? { removed } : {}),
  ...(stayed > 0 ? { stayed } : {}),
});

/** What became of a design laid onto the blanks. */
export interface BlanksPlaced extends RoundBefore {
  readonly plate: number;
  readonly blanks: number;
  readonly from: number | null;
  readonly smaller: number;
  readonly copies: readonly (readonly Id[])[];
}

/** Lays a design onto each blank that the scan of the board found, as one step. */
export async function placeOnBlanks(
  deps: SeriesDeps,
  options: {
    readonly ids?: readonly Id[] | undefined;
    readonly margin?: number | undefined;
    readonly fetch?: boolean | undefined;
  },
): Promise<BlanksPlaced> {
  const scanned = await scanFirst(deps, options.fetch);
  const round = roundOf(scanned.document, options.ids, deps.shown());
  const edit = onBlanksEdit(
    round.document,
    round.ids,
    options.margin,
    round.blank,
  );
  const plate = boardScanned(scanned.document)?.plate as number;
  await glided(
    deps,
    "blanks",
    edit.blanks,
    edit.frames,
    edit.label,
    [
      ...scanned.operations,
      ...round.operations,
      ...edit.operations,
      seriesKept(
        edit.frames.at(-1) as Document,
        round.ids,
        edit.copies,
        edit.own,
      ),
    ],
    plate,
  );
  return {
    plate,
    blanks: edit.blanks,
    from: edit.from,
    smaller: edit.smaller,
    copies: edit.copies,
    ...saidOf(round),
  };
}

/** The design of a run on the board, and what of the round before goes: that chosen, else that of the plate shown. */
function roundOf(
  document: Document,
  ids: readonly Id[] | undefined,
  shown: number,
): NextRound {
  return nextRound(
    document,
    chosenDesign(document, ids, shown),
    !(ids && ids.length > 0),
  );
}

/** What became of the prints of a design laid onto the parts that the X1 cut. */
export interface PartsPrinted extends RoundBefore {
  readonly plate: number;
  readonly parts: number;
  readonly printed: number;
  readonly missing: readonly number[];
  readonly turned: readonly number[];
  readonly touching: readonly number[];
  readonly strangers: number;
  readonly copies: Readonly<Record<number, readonly Id[]>>;
}

/** Lays the print of each part of a design onto that part where the scan of the board found it, as one step. */
export async function printOntoCutParts(
  deps: SeriesDeps,
  options: {
    readonly plate?: number | undefined;
    readonly ids?: readonly Id[] | undefined;
    readonly mirrored?: boolean | undefined;
    readonly fetch?: boolean | undefined;
  },
): Promise<PartsPrinted> {
  const scanned = await scanFirst(deps, options.fetch);
  // The prints of the round before go, where they are of the parts of the same plate.
  const board = boardScanned(scanned.document)?.plate ?? 0;
  const from = options.plate ?? cutPlate(scanned.document, board);
  const before = (scanned.document.series?.design ?? []).filter(
    (id) =>
      scanned.document.objects[id] && plateOf(scanned.document, id) === from,
  );
  const round = nextRound(scanned.document, before, false);
  const edit = ontoPartsEdit(round.document, options);
  const plate = boardScanned(scanned.document)?.plate as number;
  await glided(
    deps,
    "parts",
    edit.printed,
    edit.frames,
    edit.label,
    [
      ...scanned.operations,
      ...round.operations,
      ...edit.operations,
      seriesKept(
        edit.frames.at(-1) as Document,
        edit.prints,
        Object.values(edit.copies),
      ),
    ],
    plate,
  );
  return {
    plate,
    parts: edit.parts,
    printed: edit.printed,
    missing: edit.missing,
    turned: edit.turned,
    touching: edit.touching,
    strangers: edit.strangers,
    copies: edit.copies,
    ...saidOf(round),
  };
}

/** The outline of a blank: the largest closed loop of the objects given. */
function outlineOfObjects(
  document: Document,
  ids: readonly Id[],
): Point[] | null {
  const loops = ids.flatMap((id) => {
    const object = document.objects[id];
    return object ? outlinesOf(object).loops : [];
  });
  const area = (loop: readonly Point[]) => {
    let twice = 0;
    loop.forEach(([x, y], at) => {
      const [nx, ny] = loop[(at + 1) % loop.length] as Point;
      twice += x * ny - nx * y;
    });
    return Math.abs(twice);
  };
  return loops.length > 0
    ? [...loops.reduce((best, loop) => (area(loop) > area(best) ? loop : best))]
    : null;
}

/** A jig made. */
export interface JigMadeAnswer {
  readonly group: Id;
  readonly plate: number;
  readonly pockets: number;
  readonly width: number;
  readonly height: number;
  readonly corner: readonly [number, number];
  readonly clearance: number;
  readonly board: "o1" | "o1-small";
}

/**
 * Makes a jig for blanks of an outline, as one step: the largest closed outline of the
 * objects given, else the blank of the scan of the board by its number from 1, the
 * first unless given.
 */
export async function makeJig(
  deps: SeriesDeps,
  options: {
    readonly ids?: readonly Id[] | undefined;
    readonly piece?: number | undefined;
    readonly count?: number | undefined;
    readonly clearance?: number | undefined;
    readonly board?: "o1" | "o1-small" | undefined;
    readonly stop?: boolean | undefined;
    readonly fetch?: boolean | undefined;
  },
): Promise<JigMadeAnswer> {
  const given =
    options.ids && options.ids.length > 0
      ? outlineOfObjects(deps.document(), options.ids)
      : null;
  if (options.ids && options.ids.length > 0 && !given) {
    throw new DocumentError(
      "The objects given have no closed outline to make the pockets of the jig from.",
    );
  }
  const scanned = given
    ? { operations: [], document: deps.document() }
    : await scanFirst(deps, options.fetch);
  let outline = given;
  // The board of the scan under the drawing, where the jig is for the board in the O1.
  const board = options.board ?? scannedBoard(scanned.document) ?? undefined;
  if (!outline) {
    const found = boardScanned(scanned.document);
    const pieces: readonly BedShape[] = found?.shapes ?? [];
    const number = options.piece ?? 1;
    const piece = pieces[number - 1];
    if (!piece) {
      throw new DocumentError(
        found
          ? `The scan of the O1's board found ${pieces.length} blank(s), not number ${number}: lay a blank on the board and scan it again, or choose its outline.`
          : "Choose the outline of a blank, or lay a blank on the O1's board and fetch its scan (fetch: true), to make the pockets of the jig from.",
      );
    }
    outline = [...(piece[0] as Point[])];
  }
  const made = makeJigEdit(scanned.document, outline, deps.shown(), {
    count: options.count,
    clearance: options.clearance,
    board,
    stop: options.stop,
  });
  deps.commit(made.label, [...scanned.operations, ...made.operations]);
  deps.showPlate?.(made.plate);
  return {
    group: made.group,
    plate: made.plate,
    pockets: made.jig.pockets.length,
    width: made.jig.width,
    height: made.jig.height,
    corner: made.jig.corner,
    clearance: made.jig.clearance,
    board: made.jig.board,
  };
}

/** A jig filled. */
export interface JigFilledAnswer extends RoundBefore {
  readonly plate: number;
  readonly by: JigBy;
  readonly pockets: number;
  readonly smaller: number;
  readonly copies: readonly (readonly Id[])[];
}

/** Fills a jig with a design, one in each pocket, as one step. */
export async function fillJig(
  deps: SeriesDeps,
  options: {
    readonly ids?: readonly Id[] | undefined;
    readonly group?: Id | undefined;
    readonly by?: JigBy | undefined;
    readonly margin?: number | undefined;
    readonly fetch?: boolean | undefined;
  },
): Promise<JigFilledAnswer> {
  // The scan only where it is of the jig's board, which it may show the jig on.
  const jigs = jigsOf(deps.document());
  const jig = (
    options.group
      ? jigs.find((group) => group.id === options.group)
      : jigs.at(-1)
  )?.jig;
  const scanned = await scanFirst(deps, options.fetch, jig?.board);
  const round = roundOf(scanned.document, options.ids, deps.shown());
  const edit = fillJigEdit(round.document, round.ids, deps.shown(), options);
  await glided(
    deps,
    "jig",
    edit.pockets,
    edit.frames,
    edit.label,
    [
      ...scanned.operations,
      ...round.operations,
      ...edit.operations,
      seriesKept(edit.frames.at(-1) as Document, round.ids, edit.copies),
    ],
    edit.plate,
  );
  return {
    plate: edit.plate,
    by: edit.by,
    pockets: edit.pockets,
    smaller: edit.smaller,
    copies: edit.copies,
    ...saidOf(round),
  };
}
