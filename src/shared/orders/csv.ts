/**
 * The orders as a table for a spreadsheet: a line each, with the separator and the
 * numbers of the language, as Excel opens it by a double click. A plain function, for the
 * main process and the tests.
 */
import { type Locale, textOf } from "../i18n.ts";
import type { BookedOrder } from "./book.ts";
import { numbersOf } from "./change.ts";
import { sortedOrders } from "./list.ts";
import { lastRan } from "./runs.ts";

/** A cell: quoted where it needs to be, and never read as a formula, which a text that begins with = or + would be. */
function cell(value: string, separator: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(safe) || safe.includes(separator)
    ? `"${safe.replaceAll('"', '""')}"`
    : safe;
}

/** The orders as CSV, with the mark that tells Excel it is UTF-8. */
export function ordersCsv(
  orders: readonly BookedOrder[],
  currency: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const separator = locale === "de" ? ";" : ",";
  const numbers = numbersOf(orders);
  const money = (cents: number | undefined) => {
    const amount = cents === undefined ? "" : (cents / 100).toFixed(2);
    return locale === "de" ? amount.replace(".", ",") : amount;
  };
  const lines = [
    [
      text("orders.number"),
      text("orders.name"),
      text("orders.customer"),
      text("orders.contact"),
      text("orders.created"),
      text("orders.due"),
      text("orders.quantity"),
      `${text("orders.price")} (${currency})`,
      text("orders.paid"),
      text("orders.state"),
      text("orders.lastRan"),
      text("orders.note"),
      text("orders.project"),
    ],
    ...sortedOrders(orders).map((order) => [
      numbers.get(order.id) as string,
      order.name,
      order.customer,
      order.contact,
      order.created.slice(0, 10),
      order.due ?? "",
      `${order.quantity}`,
      money(order.price),
      text(order.paid ? "orders.yes" : "orders.no"),
      text(`orders.state.${order.state}`),
      lastRan(order)?.ran?.slice(0, 10) ?? "",
      order.note,
      order.project?.here ?? "",
    ]),
  ];
  return `\uFEFF${lines
    .map((line) => line.map((each) => cell(each, separator)).join(separator))
    .join("\r\n")}\r\n`;
}
