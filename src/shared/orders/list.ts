/**
 * The list of the orders as a workshop works through it: what is late or due soon on
 * top, by its day; then what has no day; what is handed over last. With 500 orders a
 * filter and a search find one. What the window lists has no contact data, nor what went
 * to xTool Studio, which only an open order shows. Plain functions, for the window, the
 * main process and the tests.
 */
import type { Locale } from "../i18n.ts";
import type { BookedOrder, OrderState } from "./book.ts";
import { ORDER_STATES } from "./book.ts";
import { numbersOf } from "./change.ts";
import { lastRan } from "./runs.ts";

/** How many days before its day an order is due soon. */
export const SOON_DAYS = 7;

/** An order as the list has it. */
export interface OrderRow
  extends Pick<
    BookedOrder,
    | "id"
    | "name"
    | "customer"
    | "created"
    | "due"
    | "quantity"
    | "price"
    | "paid"
    | "note"
    | "state"
    | "picture"
  > {
  /** Its number as numbersOf shows it. */
  readonly number: string;
  /** Whether it has contact data, which the list leaves out. */
  readonly contact: boolean;
  /** The project's file name without its ending; none without a project. */
  readonly project?: string;
  /** When the last of its files ran, as an ISO time. */
  readonly ran?: string;
}

/** What the list shows: what isn't handed over, one state, what isn't paid, or all. */
export const ORDER_FILTERS = [
  "open",
  ...ORDER_STATES,
  "unpaid",
  "all",
] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

/** How an order stands to its day. */
export type DueWord = "late" | "today" | "soon" | "later" | "none";

/** The day of a time where the user is, as 2026-12-24. */
export function dayOf(time: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
}

/** How many days a day is after another; less than 0 for one before. */
export function daysAfter(day: string, from: string): number {
  return Math.round(
    (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

/** Whether an order still needs doing: not handed over yet. */
export function isOpen({ state }: { readonly state: OrderState }): boolean {
  return state !== "delivered";
}

/** How an order stands to its day; none where it has no day or is handed over. */
export function dueWord(
  order: Pick<BookedOrder, "due" | "state">,
  today: string,
): DueWord {
  if (!(order.due && isOpen(order))) {
    return "none";
  }
  const days = daysAfter(order.due, today);
  return days < 0
    ? "late"
    : days === 0
      ? "today"
      : days <= SOON_DAYS
        ? "soon"
        : "later";
}

/** The base name of a path of any system, without its ending. */
export function fileTitle(path: string): string {
  return (path.split(/[\\/]/).pop() as string).replace(/\.[^.]*$/, "");
}

/** The orders as rows of the list, in the order that they were kept. */
export function orderRows(orders: readonly BookedOrder[]): OrderRow[] {
  const numbers = numbersOf(orders);
  return orders.map((order) => {
    const { runs: _runs, contact, project, ...rest } = order;
    const ran = lastRan(order)?.ran;
    return {
      ...rest,
      number: numbers.get(order.id) as string,
      contact: contact !== "",
      ...(project ? { project: fileTitle(project.here) } : {}),
      ...(ran ? { ran } : {}),
    };
  });
}

/** Whether a filter takes an order. */
export function takesOrder(
  filter: OrderFilter,
  order: Pick<OrderRow, "state" | "paid">,
): boolean {
  return filter === "all"
    ? true
    : filter === "open"
      ? isOpen(order)
      : filter === "unpaid"
        ? !order.paid
        : order.state === filter;
}

/** Whether an order has every word of a search in its number, its title, its customer, its note or its project; "#12" or "12" alone names a number. */
export function finds(order: OrderRow, search: string): boolean {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const number = /^(?:#|nr\.?\s*|no\.?\s*)(\d+(?:-\d+)?)$/i.exec(search.trim());
  if (number) {
    return order.number === number[1];
  }
  const text = [
    order.number,
    order.name,
    order.customer,
    order.note,
    order.project ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}

/** The orders in the order to work through them: by their day, then without one, the oldest first; what is handed over last, the newest first. */
export function sortedOrders<
  T extends Pick<BookedOrder, "due" | "state" | "created">,
>(orders: readonly T[]): T[] {
  const rank = (order: T) => (!isOpen(order) ? 2 : order.due ? 0 : 1);
  return [...orders].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 2
        ? b.created.localeCompare(a.created)
        : (a.due ?? "").localeCompare(b.due ?? "") ||
          a.created.localeCompare(b.created)),
  );
}

/** The orders that a filter and a search leave, in the order to work through them. */
export function listedOrders(
  orders: readonly OrderRow[],
  filter: OrderFilter,
  search = "",
): OrderRow[] {
  return sortedOrders(
    orders.filter((order) => takesOrder(filter, order) && finds(order, search)),
  );
}

/** A day as the list writes it, with its weekday: "Fr., 18.12." or "Fri 18 Dec", with the year where it is most of a year away. */
export function dayText(day: string, today: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    weekday: "short",
    day: "2-digit",
    month: locale === "de" ? "2-digit" : "short",
    ...(Math.abs(daysAfter(day, today)) < 300 ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}
