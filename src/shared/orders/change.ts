/**
 * A new order and the changes of one, as the sheet of the orders, the chat's agent and a
 * short request ask for them: each value checked, and what is wrong said in words, where
 * the reading of a file only leaves it out (book.ts). Plain functions, for the window,
 * the main process and the tests.
 */
import { DocumentError } from "../document/model.ts";
import {
  type BookedOrder,
  type FilePlace,
  isDay,
  MAX_ORDER_NAME,
  MAX_PRICE,
  MAX_QUANTITY,
  ORDER_STATES,
  type OrderState,
  orderText,
} from "./book.ts";

/** What of an order changes; null takes a value away, and what isn't named stays. */
export interface OrderChanges {
  readonly name?: string | undefined;
  readonly customer?: string | undefined;
  readonly contact?: string | undefined;
  readonly due?: string | null | undefined;
  readonly quantity?: number | undefined;
  /** In cents. */
  readonly price?: number | null | undefined;
  readonly paid?: boolean | undefined;
  readonly note?: string | undefined;
  readonly state?: OrderState | undefined;
  readonly picture?: string | null | undefined;
  readonly project?: FilePlace | null | undefined;
}

/** The number of the next order: one after the highest, so that none comes again. */
export function nextNumber(orders: readonly BookedOrder[]): number {
  return orders.reduce((most, { number }) => Math.max(most, number), 0) + 1;
}

/**
 * The number of each order as the window shows it: its own, and with a dash and a count
 * where two computers gave the same one before they heard of each other, the older of
 * them without. No order ever changes its number, as it may stand on a parcel already.
 */
export function numbersOf(
  orders: readonly BookedOrder[],
): ReadonlyMap<string, string> {
  const same = new Map<number, BookedOrder[]>();
  for (const order of orders) {
    same.set(order.number, [...(same.get(order.number) ?? []), order]);
  }
  return new Map(
    [...same].flatMap(([number, those]) =>
      those
        .sort((a, b) =>
          a.created === b.created
            ? a.id.localeCompare(b.id)
            : a.created.localeCompare(b.created),
        )
        .map(({ id }, at) => [
          id,
          at === 0 ? `${number}` : `${number}-${at + 1}`,
        ]),
    ),
  );
}

/**
 * An amount of money as people type it, in cents: "49,90", "49.9", "1.234,50 €" or
 * "1,234.50"; a mark before three digits stands between thousands. Null for nothing
 * typed, undefined for what is no amount.
 */
export function typedPrice(typed: string): number | null | undefined {
  const digits = typed.replace(/[\s'’]|€|\$|£|[A-Za-z]{3}/g, "");
  if (digits === "") {
    return null;
  }
  const parts = /^(\d+|\d{1,3}(?:[.,]\d{3})+)(?:[.,](\d{1,2}))?$/.exec(digits);
  if (!parts) {
    return undefined;
  }
  const cents =
    Number((parts[1] as string).replace(/[.,]/g, "")) * 100 +
    Number((parts[2] ?? "").padEnd(2, "0"));
  return cents <= MAX_PRICE ? cents : undefined;
}

/** An order of nothing yet, the number and the time it comes with. */
export function newOrder(
  id: string,
  number: number,
  created: Date,
  changes: OrderChanges & { readonly name: string },
): BookedOrder {
  return changedOrder(
    {
      id,
      number,
      name: "",
      customer: "",
      contact: "",
      created: created.toISOString(),
      quantity: 1,
      paid: false,
      note: "",
      state: "offer",
      runs: [],
    },
    changes,
  );
}

/** The order with the changes; a DocumentError says what of them is wrong. */
export function changedOrder(
  order: BookedOrder,
  changes: OrderChanges,
): BookedOrder {
  const { name, due, quantity, price, state } = changes;
  if (name !== undefined && orderText(name, MAX_ORDER_NAME) === "") {
    throw new DocumentError("An order needs a title.", {
      key: "orders.needsName",
    });
  }
  if (due && !isDay(due)) {
    throw new DocumentError(
      `${due} is no day: say when the order is due as a year, a month and a day, such as 2026-12-24.`,
      { key: "orders.wrongDue" },
    );
  }
  if (
    quantity !== undefined &&
    !(Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY)
  ) {
    throw new DocumentError(
      `An order is of 1 to ${MAX_QUANTITY} pieces, a whole number.`,
      { key: "orders.wrongQuantity", values: { most: MAX_QUANTITY } },
    );
  }
  if (
    typeof price === "number" &&
    !(Number.isInteger(price) && price >= 0 && price <= MAX_PRICE)
  ) {
    throw new DocumentError(
      `The price of an order is 0 to ${MAX_PRICE / 100}.`,
      { key: "orders.wrongPrice", values: { most: MAX_PRICE / 100 } },
    );
  }
  if (state !== undefined && !ORDER_STATES.includes(state)) {
    throw new DocumentError(
      `An order is in one of the states ${ORDER_STATES.join(", ")}.`,
      { key: "orders.notSaved" },
    );
  }
  // What is named and undefined stays, and null takes away.
  const given = Object.entries(changes).filter(
    ([, value]) => value !== undefined,
  );
  return Object.fromEntries(
    Object.entries({ ...order, ...Object.fromEntries(given) }).filter(
      ([, value]) => value !== null,
    ),
  ) as unknown as BookedOrder;
}
