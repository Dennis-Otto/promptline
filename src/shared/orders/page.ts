/**
 * What the window and the main process say to each other about the orders: the list, one
 * of them open, what a field of its sheet changes, and what came of making it again.
 */
import type { MessageKey } from "../i18n.ts";
import type { BookedOrder, OrderState, Run } from "./book.ts";
import { type OrderChanges, typedPrice } from "./change.ts";
import type { OrderRow } from "./list.ts";

/** The order of the project that the window shows: a word of the status bar, and the file it asks about. */
export interface OrderHere {
  readonly id: string;
  readonly number: string;
  readonly name: string;
  readonly state: OrderState;
  readonly due?: string;
  /** The file opened in xTool Studio last, of which nobody said yet whether it ran. */
  readonly asked?: { readonly id: string; readonly name: string };
  /** The file that ran last, of which nobody said yet how it came out; none while one is asked about. */
  readonly untold?: { readonly id: string; readonly name: string };
}

/** The list as the sheet shows it. */
export interface OrdersView {
  readonly orders: readonly OrderRow[];
  /** The currency of the settings, as ISO 4217 names it. */
  readonly currency: string;
}

/** An order open in the sheet, with where its project lies here. */
export interface OpenOrder {
  readonly order: BookedOrder;
  readonly number: string;
  /** None, there (and shown now), or not to be found. */
  readonly project: "none" | "there" | "open" | "missing";
}

/** What a new order starts from: the drawing that is open. */
export interface OrderDraft {
  readonly name: string;
  readonly price?: number;
  readonly picture?: string;
}

/** What the fields of the sheet say, each as it is typed. */
export interface OrderFields {
  readonly name?: string;
  readonly customer?: string;
  readonly contact?: string;
  readonly due?: string;
  readonly quantity?: string;
  readonly price?: string;
  readonly paid?: boolean;
  readonly note?: string;
  readonly state?: string;
}

/** What came of *Do it again*, as the sheet says it. */
export type AgainSaid =
  | {
      readonly result: "opened";
      readonly run: Run;
      readonly same: boolean;
      readonly project: "open" | "later" | "missing" | "none" | "closed";
      readonly design: "same" | "changed" | "unknown";
    }
  | { readonly result: "changed" | "missing"; readonly run: Run }
  | { readonly result: "choose" | "never" }
  | { readonly result: "failed"; readonly why: string };

/** A change of an order as the sheet hears of it: the order after it, or why not. */
export type OrderSaved = OpenOrder | { readonly refused: string };

/**
 * The changes that the fields of the sheet ask for, or the text that says what is wrong
 * of them: a day and a price are typed, and an empty one is taken away.
 */
export function fieldChanges(
  raw: unknown,
): { readonly changes: OrderChanges } | { readonly wrong: MessageKey } {
  const { price, quantity, due, paid, state, ...rest } = (raw ?? {}) as Record<
    string,
    unknown
  >;
  const texts = Object.fromEntries(
    (["name", "customer", "contact", "note"] as const).flatMap((key) =>
      typeof rest[key] === "string" ? [[key, rest[key]]] : [],
    ),
  );
  const cents = typeof price === "string" ? typedPrice(price) : undefined;
  if (typeof price === "string" && cents === undefined) {
    return { wrong: "orders.wrongPrice" };
  }
  return {
    changes: {
      ...texts,
      ...(typeof due === "string" ? { due: due === "" ? null : due } : {}),
      ...(typeof quantity === "string"
        ? { quantity: Number(quantity.trim() || Number.NaN) }
        : {}),
      ...(cents === undefined ? {} : { price: cents }),
      ...(typeof paid === "boolean" ? { paid } : {}),
      ...(typeof state === "string" ? { state: state as OrderState } : {}),
    },
  };
}
