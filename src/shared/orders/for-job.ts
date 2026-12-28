/**
 * What the other parts of the app take from an order: how many times its drawing was made,
 * for what it took out of the stock, the words that a booking names it by, and what the
 * page for the customer starts from. Plain functions, for the window and for the tests.
 */
import { blankPlates } from "../document/document-blank.ts";
import type { Document } from "../document/model.ts";
import { plateCount } from "../document/plate-objects.ts";
import { MAX_WHY, type StockRecord } from "../stock/stock-record.ts";
import type { BookedOrder } from "./book.ts";

/**
 * How many times an order had its drawing made, 1 at least. On blanks, each plate is one
 * piece, so the pieces of the order say it; from sheets, the plate that ran most often
 * does, a part of a plate, such as the step of one device, counted by itself.
 */
export function timesMade(order: BookedOrder, document: Document): number {
  const pieces = blankPlates(document).filter(
    (at) => plateCount(document, at) > 0,
  ).length;
  if (pieces > 0) {
    return Math.max(1, order.quantity / pieces);
  }
  const ran = new Map<string, number>();
  for (const { plate, part, ran: at } of order.runs) {
    if (at) {
      const key = JSON.stringify([plate, part ?? null]);
      ran.set(key, (ran.get(key) ?? 0) + 1);
    }
  }
  return Math.max(1, ...ran.values());
}

/** What a booking says that it was for: the order, by its number and its name. */
export const orderWhy = (numbered: string, { name }: BookedOrder): string =>
  `${numbered} · ${name}`.slice(0, MAX_WHY).trim();

/**
 * Whether anything was booked out for this order already, so that nobody is asked twice: it
 * says so itself, as what it took may be used up and gone from the stock, and so does a
 * booking of its name, as an agent makes one.
 */
export const bookedFor = (
  stock: readonly StockRecord[],
  why: string,
  { booked }: Pick<BookedOrder, "booked"> = {},
): boolean =>
  booked !== undefined ||
  stock.some(({ bookings }) => bookings?.some((each) => each.why === why));

/** An amount of cents as a field takes it, with the comma of German. */
export function typedCents(cents: number, locale: string): string {
  const amount = (cents / 100).toFixed(2);
  return locale === "de" ? amount.replace(".", ",") : amount;
}

/** What the page that the customer approves starts from, each as its field has it. */
export interface ApprovalStart {
  readonly title: string;
  readonly customer: string;
  readonly quantity: string;
  readonly price: "" | "own";
  readonly own: string;
  readonly due: string;
}

/** What an order says on the page that its customer approves. */
export const approvalStart = (
  { name, customer, quantity, price, due }: BookedOrder,
  locale: string,
): ApprovalStart => ({
  title: name.slice(0, 80),
  customer: customer.slice(0, 100),
  quantity: String(quantity),
  price: price === undefined ? "" : "own",
  own: price === undefined ? "" : typedCents(price, locale),
  due: due ?? "",
});
