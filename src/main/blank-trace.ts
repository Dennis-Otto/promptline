/**
 * A blank traced on the scan under the drawing, as the window's Trace blank and the
 * agent's trace_blank do it: the scan's pixels searched in the thread of the work, the
 * blank at a point or every blank on it, each stage shown on the canvas as it is done,
 * then its outline added as a traced helper and made a piece of the bed, as one step.
 */
import type { BlankStage, BlanksFound } from "../shared/camera/blank.ts";
import { type BlankFacts, factsOf } from "../shared/camera/blank-bed.ts";
import { boardColour } from "../shared/camera/board.ts";
import type { Rgba } from "../shared/camera/lens.ts";
import { matColour } from "../shared/camera/scan.ts";
import type { Point } from "../shared/document/bed.ts";
import {
  scanCorner,
  TRACE_NAMES,
  type TraceNames,
  tracedEdit,
  tracedScan,
} from "../shared/document/blank-trace.ts";
import {
  bedPlate,
  type Document,
  DocumentError,
  type Id,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import type { NestLook } from "../shared/nest-look.ts";
import { traceLook } from "../shared/trace-look.ts";
import type { BlankSearch } from "./work/jobs.ts";

/** Finds the blanks on a scan, each stage as it is done. */
export type BlankSearcher = (
  search: BlankSearch,
  progress?: (stage: BlankStage) => void,
) => Promise<BlanksFound>;

/** What tracing a blank takes from the window or the chat. */
export interface TraceDeps {
  /** The drawing as it is now. */
  document(): Document;
  /** The pixels of a picture that a data URL holds, such as the scan under the drawing. */
  pixels(src: string): Rgba | null;
  readonly search: BlankSearcher;
  /** Commits the step, as one that undo takes back. */
  commit(label: string, operations: Operation[]): void;
  /** Shows the look of the search, or nothing more. */
  show?: ((look: NestLook | null) => void) | undefined;
  /** Whether the window's own button started it, which the chat then doesn't show. */
  readonly window?: boolean | undefined;
  readonly names?: TraceNames | undefined;
  /** The layer that takes the outlines; the top one that isn't locked unless given. */
  readonly layer?: Id | undefined;
}

/** A blank traced: its outline's id, where it lies on the canvas, its area and how exactly it was found. */
export interface TracedBlank extends BlankFacts {
  readonly id: Id;
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly area: number;
}

/** What tracing gave: the blanks, and how long the search took, in ms. */
export interface Traced {
  readonly blanks: readonly TracedBlank[];
  readonly time: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * Traces the blank at a point of the canvas in mm on the scan under the drawing, or
 * every blank on it without one, and adds their outlines as one step to the drawing as
 * it is once they are found; a DocumentError says why where no scan lies there, the
 * point lies off it, nothing was found or another scan lies there by then.
 */
export async function traceBlanks(
  deps: TraceDeps,
  point?: Point,
): Promise<Traced> {
  const document = deps.document();
  const photo = tracedScan(document);
  const image = deps.pixels(photo.src);
  if (!image) {
    throw new DocumentError(
      "The scan under the drawing is no picture that Promptline reads: fetch it again.",
    );
  }
  const corner = scanCorner(document);
  const at: Point | undefined = point && [
    point[0] - corner[0],
    point[1] - corner[1],
  ];
  if (
    at &&
    !(at[0] >= 0 && at[1] >= 0 && at[0] <= photo.width && at[1] <= photo.height)
  ) {
    throw new DocumentError(
      `${point?.[0]}, ${point?.[1]} lies off the scan under the drawing, which spans ${round(corner[0])} to ${round(corner[0] + photo.width)} across and ${round(corner[1])} to ${round(corner[1] + photo.height)} down.`,
    );
  }
  const scale = image.width / photo.width;
  const board =
    photo.camera === "scan"
      ? (matColour(image, scale) ?? boardColour(image, scale))
      : boardColour(image, scale);
  const plate = bedPlate(document);
  const { show } = deps;
  let found: BlanksFound;
  try {
    found = await deps.search(
      { photo: image, scale, board, point: at },
      show &&
        ((stage) =>
          show(traceLook(document, photo, stage, plate, deps.window))),
    );
  } finally {
    show?.(null);
  }
  if (found.blanks.length === 0) {
    throw new DocumentError(
      at
        ? `No blank's rim closes round ${point?.[0]}, ${point?.[1]} on the scan: give a point well inside the blank, or ask the user where it lies.`
        : "The scan shows no blank that the search finds: give a point on the blank, or ask the user where it lies.",
    );
  }
  // The drawing as it is by now, as the search takes seconds: made of the one before, the
  // step brought back its bed and gave ids that another object has by now.
  const now = deps.document();
  if (now.bed?.photo !== photo) {
    throw new DocumentError(
      "The scan under the drawing changed while the blank was traced: trace it on the scan that lies there now.",
    );
  }
  const edit = tracedEdit(
    now,
    found.blanks,
    deps.names ?? TRACE_NAMES,
    deps.layer,
  );
  deps.commit(edit.label, edit.operations);
  const [left, top] = scanCorner(now);
  return {
    blanks: found.blanks.map((blank, index) => ({
      id: edit.ids[index] as Id,
      box: {
        x: round(blank.box.x + left),
        y: round(blank.box.y + top),
        width: round(blank.box.width),
        height: round(blank.box.height),
      },
      area: Math.round(blank.area),
      ...factsOf(blank),
    })),
    time: Math.round(found.times.total),
  };
}
