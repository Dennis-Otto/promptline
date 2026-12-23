/**
 * A nesting as the app runs it, in a worker beside the main process: what the window,
 * the chat and the phone ask it, what it tells as it searches, and what it gives at the
 * end. The same parts give the same layout each time: the search tries a fixed number
 * of ways in a fixed order, and its time limit is only a guard that a search never
 * reaches. Plain functions, so that the worker and the tests run the same.
 */
import type { NestLook } from "../nest-look.ts";
import { boxOf } from "./check.ts";
import {
  bedPlate,
  type Document,
  type DrawObject,
  type Id,
  plateAt,
  plateLeft,
  plateTop,
} from "./model.ts";
import { NEST_GAP, NEST_MARGIN } from "./nest.ts";
import { leastGap } from "./nest-gap.ts";
import { applyAll, type Operation } from "./operations.ts";
import { type PlatesNest, plateNestSteps } from "./plates.ts";
import { type NestTry, shapeNestSteps } from "./shape-nest.ts";
import {
  type Filled,
  type FillOptions,
  fillEdit,
  largestSize,
  type SvgFile,
} from "./svg-files.ts";

/** How often a nesting tells the way that it tries, in ms, so that the window can follow. */
export const PROGRESS_EVERY = 120;

/** The longest that a nesting searches, in ms, before it keeps the best so far. */
export const NEST_BUDGET = 60_000;

/** What a nesting is asked: the drawing, its parts, and how to lay them. */
export interface NestRequest {
  readonly document: Document;
  /** The parts, each the ids that move together (nestParts). */
  readonly parts: readonly (readonly Id[])[];
  /** The space between the parts, in mm; no less than their kerf leaves (leastGap). */
  readonly gap?: number | undefined;
  readonly margin?: number | undefined;
  /** Whether a part may turn by the degree rather than only half round. */
  readonly turn?: boolean | undefined;
  /** How many plates it may lay onto; all of them unless given. */
  readonly limit?: number | undefined;
  /** The first plate that it lays onto, counted from 0; the first unless given. */
  readonly from?: number | undefined;
  /** The longest that it searches, in ms; NEST_BUDGET unless given. */
  readonly budget?: number | undefined;
  /**
   * A sheet that two machines share, such as the O1's board and the X1, in mm from
   * each plate's corner: the parts lie within it as well as within the plate.
   */
  readonly sheet?:
    | { readonly width: number; readonly height: number }
    | undefined;
}

/** A plate's drawing as a nesting sees it, its artboard no larger than a sheet. */
export function onSheet(view: Document, sheet: NestRequest["sheet"]): Document {
  return sheet
    ? {
        ...view,
        artboard: {
          ...view.artboard,
          width: Math.min(view.artboard.width, sheet.width),
          height: Math.min(view.artboard.height, sheet.height),
        },
      }
    : view;
}

/**
 * The drawings of SVG files at the largest size at which they all fit onto the
 * material, nested there, as import_svg with fill asks: the search for the size and the
 * nesting at it run beside the main process too.
 */
export interface FillRequest {
  readonly fill: true;
  readonly document: Document;
  readonly files: readonly SvgFile[];
  readonly options: FillOptions;
}

/**
 * Finds the largest size of a FillRequest and nests the drawings at it, and shows each
 * size that it tries and each way that it lays them at the size found.
 */
export async function runFill(
  request: FillRequest,
  show: (look: NestLook) => void,
): Promise<Filled> {
  const { document, files, options } = request;
  const size = await largestSize(document, files, options, async (look) =>
    show(look),
  );
  return fillEdit(document, files, size, options, (laid) =>
    show({ kind: "placing", document: laid, size }),
  );
}

/** A nesting as the window and the chat ask it, of the drawing as it is when it starts. */
export type NestAsk = Omit<NestRequest, "document">;

/** A way that a nesting tried, as it tells it while it searches. */
export interface NestProgress {
  /** The plate that it lays now, counted from 0. */
  readonly plate: number;
  /** The how-manyth way of laying that plate, of how many it plans. */
  readonly tried: number;
  readonly planned: number;
  /** The largest free rectangle of the best way of that plate so far, as a share of its room. */
  readonly best: number;
  /** The steps of all that it laid so far, this way included, on the drawing. */
  readonly operations: Operation[];
}

/** Where a part went: its plate, counted from 0, the corner of its box on that plate, and its turn. */
export interface NestPlaced {
  /** The id of its group where the part is a group, else of its object. */
  readonly id: Id;
  readonly plate: number;
  readonly x: number;
  readonly y: number;
  /** How far it turned, in whole degrees clockwise from 0 to 359. */
  readonly degrees: number;
}

/** What a nesting gives: its step, and where each part went. */
export interface NestResult extends PlatesNest {
  readonly placed: NestPlaced[];
  /** The space that it kept between the parts, in mm: what it was asked, or more where their kerf needs it. */
  readonly gap: number;
}

/** The angle of a transform, in degrees. */
function angleOf(object: DrawObject): number {
  const [a, b] = object.transform;
  return (Math.atan2(b, a) * 180) / Math.PI;
}

/** The box round the objects of a part that the nesting laid, which has one, as it laid it. */
function partBox(document: Document, part: readonly Id[]) {
  const boxes = part.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [box] : [];
  });
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    right: Math.max(...boxes.map((box) => box.x + box.width)),
    bottom: Math.max(...boxes.map((box) => box.y + box.height)),
  };
}

const tidy = (value: number) => Math.round(value * 100) / 100 + 0;

/** Where each part that a nesting moved went, in the order of the parts, a whole group by its own id. */
export function placedOf(
  before: Document,
  after: Document,
  parts: readonly (readonly Id[])[],
  moved: ReadonlySet<Id>,
): NestPlaced[] {
  // How many of each group the nesting was given: a part that is all of it is the group.
  const members = new Map<Id, number>();
  for (const id of parts.flat()) {
    const group = after.objects[id]?.group;
    if (group) {
      members.set(group, (members.get(group) ?? 0) + 1);
    }
  }
  return parts.flatMap((part) => {
    const first = part[0] as Id;
    if (!moved.has(first)) {
      return [];
    }
    const box = partBox(after, part);
    const plate = plateAt(
      after,
      (box.x + box.right) / 2,
      (box.y + box.bottom) / 2,
    );
    const group = after.objects[first]?.group;
    // All of a group that the nesting was given, rather than one part of a kit.
    const whole =
      group &&
      part.length > 1 &&
      part.filter((id) => after.objects[id]?.group === group).length ===
        members.get(group)
        ? group
        : null;
    const turned =
      angleOf(after.objects[first] as DrawObject) -
      angleOf(before.objects[first] as DrawObject);
    return [
      {
        id: whole ?? first,
        plate,
        x: tidy(box.x - plateLeft(after, plate)),
        y: tidy(box.y - plateTop(after, plate)),
        degrees: ((Math.round(turned) % 360) + 360) % 360,
      },
    ];
  });
}

/**
 * The nesting of a request onto the plates by the shapes of its parts, each way that
 * it tries as it lays it, and the best at the end with where each part went; null
 * without parts. `now` tells the time, in ms, which only the guard reads.
 */
export function* nestJob(
  request: NestRequest,
  now: () => number = () => performance.now(),
): Generator<NestProgress, NestResult | null> {
  const { document, parts } = request;
  const gap = Math.max(
    request.gap ?? NEST_GAP,
    leastGap(document, parts.flat()),
  );
  const margin = request.margin ?? NEST_MARGIN;
  const ends = now() + (request.budget ?? NEST_BUDGET);
  const stop = () => now() > ends;
  const steps = plateNestSteps<NestTry>(
    document,
    parts,
    (view, _ids, at, around, onward, left) =>
      shapeNestSteps(
        onSheet(view, request.sheet),
        left,
        boxOf,
        gap,
        request.turn ?? false,
        at === bedPlate(view) ? view.bed?.zone : null,
        margin,
        false,
        around,
        stop,
        onward,
      ),
    request.limit,
    request.from,
  );
  for (;;) {
    const next = steps.next();
    if (next.done) {
      const made = next.value;
      if (!made) {
        return null;
      }
      const moved = new Set(
        made.operations.flatMap((operation) =>
          operation.type === "update-object" ? [operation.id] : [],
        ),
      );
      const after = applyAll(document, made.operations).document;
      return { ...made, gap, placed: placedOf(document, after, parts, moved) };
    }
    const { at, nested, operations } = next.value;
    yield {
      plate: at,
      tried: nested.tried,
      planned: nested.planned,
      best: nested.best,
      operations,
    };
  }
}

/**
 * What the window shows of a nesting of a drawing: the drawing as the way that it tried
 * lays it, the how-manyth way of how many, and the largest rest of the best so far;
 * the drawing as it was before the first way.
 */
export function lookOf(
  start: Document,
  progress: NestProgress | null,
): Extract<NestLook, { kind: "nesting" }> {
  return progress
    ? {
        kind: "nesting",
        document: applyAll(start, progress.operations).document,
        tries: progress.tried,
        of: progress.planned,
        best: progress.best,
        plate: progress.plate,
      }
    : { kind: "nesting", document: start, tries: 0 };
}

/**
 * A teller that passes on at most one value every `every` ms, the first at once: as
 * many ways as the window can follow, without a message for each.
 */
export function throttled<T>(
  report: (value: T) => void,
  every: number = PROGRESS_EVERY,
  now: () => number = () => performance.now(),
): (value: T) => void {
  let told = Number.NEGATIVE_INFINITY;
  return (value) => {
    const time = now();
    if (time - told >= every) {
      told = time;
      report(value);
    }
  };
}

/** Runs a nesting to its end and tells a way that it tries at most every `every` ms. */
export function driveNest<T, R>(
  steps: Generator<T, R>,
  report: (value: T) => void,
  every: number = PROGRESS_EVERY,
  now: () => number = () => performance.now(),
): R {
  const tell = throttled(report, every, now);
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return next.value;
    }
    tell(next.value);
  }
}
