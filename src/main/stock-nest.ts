/**
 * The parts of a drawing on the offcuts and the sheets of the stock, by the nesting that the
 * app has anyway: which offcuts take all of them, tried one after the other from the
 * smallest, and the drawing laid onto one that was chosen, all of it one step.
 */
import type { BlankShape } from "../shared/document/document-blank.ts";
import type { Document } from "../shared/document/model.ts";
import {
  lookOf,
  type NestProgress,
  type NestResult,
} from "../shared/document/nest-job.ts";
import { applyAll, type Operation } from "../shared/document/operations.ts";
import type { NestLook } from "../shared/nest-look.ts";
import type { StockRecord } from "../shared/stock/stock-record.ts";
import {
  laidParts,
  stockNest,
  type TakingStock,
  turnsFreely,
  waysToLie,
} from "../shared/stock/take-stock.ts";
import type { Nesting } from "./nesting.ts";

/** An offcut that all parts of the drawing fit onto, how it lies then, and the parts on it. */
export interface OffcutFit {
  readonly id: string;
  readonly turned: boolean;
  readonly parts: BlankShape;
}

/** What laying one of the records goes by, but how it lies. */
export type TakingOf = (record: StockRecord) => Omit<TakingStock, "turned">;

/** How many offcuts that fit are enough to choose from. */
export const ENOUGH_FITS = 3;

/** The longest that the parts are tried on one offcut, in ms, one way round. */
const FIT_BUDGET = 15_000;

/**
 * The offcuts that take all parts of a drawing, the smallest first, as many as are enough:
 * each is tried as it lies and then turned a quarter. `tell` hears before each which it is
 * and what was found so far. Null where the user ended it.
 */
export async function offcutsThatFit(
  nesting: Nesting,
  document: Document,
  offcuts: readonly StockRecord[],
  taking: TakingOf,
  tell: (at: number, fits: readonly OffcutFit[]) => void,
): Promise<OffcutFit[] | null> {
  const fits: OffcutFit[] = [];
  for (const [at, record] of offcuts.entries()) {
    if (fits.length >= ENOUGH_FITS) {
      break;
    }
    tell(at + 1, [...fits]);
    const free = turnsFreely(record, taking(record).free);
    for (const turned of waysToLie(record, document.artboard, free)) {
      const asked = stockNest(document, record, { ...taking(record), turned });
      const outcome = await nesting.run<NestResult | null>(
        { ...asked.ask, document: asked.document, budget: FIT_BUDGET },
        () => {},
        document,
      );
      if (outcome.kind === "cancelled") {
        return null;
      }
      const { result } = outcome;
      if (result?.left === 0) {
        fits.push({
          id: record.id,
          turned,
          parts: laidParts(
            applyAll(asked.document, result.operations).document,
          ),
        });
        break;
      }
    }
  }
  return fits;
}

/** What a nesting comes to that has no part to lay. */
const NOTHING_LAID = { left: 0, plates: 1, operations: [] } as const;

/** What laying a drawing onto a sheet or an offcut came to. */
export interface OnStock {
  /** How many parts have no room on it, and how many plates the drawing takes. */
  readonly left: number;
  readonly plates: number;
  readonly turned: boolean;
}

/**
 * Lays the drawing as the history has it now onto a sheet or an offcut and nests its parts
 * there, which it shows as it tries, and commits both as one step: the way round that takes
 * the most of them. Null where the user ended it or the drawing changed meanwhile, and then
 * nothing moves.
 */
export async function nestOnStock(
  nesting: Nesting,
  history: { readonly document: Document },
  record: StockRecord,
  taking: TakingOf,
  show: (look: NestLook | null) => void,
  commit: (label: string, operations: Operation[]) => void,
): Promise<OnStock | null> {
  const start = history.document;
  let best:
    | {
        asked: ReturnType<typeof stockNest>;
        operations: readonly Operation[];
        on: OnStock;
      }
    | undefined;
  try {
    const free = turnsFreely(record, taking(record).free);
    for (const turned of waysToLie(record, start.artboard, free)) {
      const asked = stockNest(start, record, { ...taking(record), turned });
      show(lookOf(asked.document, null));
      const outcome = await nesting.run<NestResult | null>(
        { ...asked.ask, document: asked.document },
        (told) => show(lookOf(asked.document, told as NestProgress)),
        start,
      );
      if (outcome.kind === "cancelled" || history.document !== start) {
        return null;
      }
      // Without a part to lay there is no result, and the piece lies there alone.
      const { left, plates, operations } = outcome.result ?? NOTHING_LAID;
      if (!best || left < best.on.left) {
        best = { asked, operations, on: { left, plates, turned } };
      }
      if (left === 0) {
        break;
      }
    }
    const { asked, operations, on } = best as NonNullable<typeof best>;
    commit(asked.label, [...asked.operations, ...operations]);
    return on;
  } finally {
    show(null);
  }
}
