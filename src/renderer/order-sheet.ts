/**
 * The sheet that prepares an order: the rows of a table of orders, each as often as
 * ordered, made into copies of the design and laid out on as many plates as they take,
 * with the time of the laser and the price; its button saves a file of xTool Studio
 * for each plate. Plain functions, so that the tests run them.
 */
import {
  type DrawnNames,
  namesMissing,
} from "../shared/document/drawn-names.ts";
import { spokenTime } from "../shared/document/job.ts";
import { LETTERING_FIELD } from "../shared/document/lettering-edit.ts";
import type {
  Document,
  Id,
  Text as TextObject,
} from "../shared/document/model.ts";
import type { Operation } from "../shared/document/operations.ts";
import {
  NoPlateError,
  type Order,
  orderPlan,
  orderRows,
} from "../shared/document/order.ts";
import type { Rates } from "../shared/document/price.ts";
import { MAX_SERIES, placeholders } from "../shared/document/series.ts";
import { deviceName } from "../shared/document/steps.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { amount } from "./price-view.ts";

/** The text of a file of orders, read as the chat reads it. */
export { orderFileText } from "../shared/document/table.ts";

/** The largest table of orders that the sheet loads from a file, in bytes. */
export const MAX_ORDER_FILE = 1024 * 1024;

/** What the sheet asks: the rows, how many of each, the gap between copies, and whether they may turn. */
export interface OrderForm {
  readonly rows: string;
  readonly each: number;
  readonly gap: number;
  readonly turn: boolean;
}

/** The size of the artboard, which each plate has, as the sheet says it. */
function plateSize(document: Document, locale: Locale): string {
  const { width, height } = document.artboard;
  return `${formatNumber(locale, width)} × ${formatNumber(locale, height)} mm`;
}

/** The columns that fill a design: the name drawn into its outline, where it has some, and the placeholders of its texts. */
export function orderFields(
  document: Document,
  ids: readonly Id[],
  drawn: DrawnNames | null,
): string[] {
  return [
    ...new Set([
      ...(drawn ? [LETTERING_FIELD] : []),
      ...placeholders(document, ids),
    ]),
  ];
}

/** How many names that aren't drawn yet the sheet says before it counts the rest. */
const SAID_NAMES = 5;

/**
 * The order that the sheet makes of the design, or why it makes none, in the language.
 * `drawn` are the names drawn into the design, one of which each row takes.
 */
export function orderOf(
  document: Document,
  ids: readonly Id[],
  form: OrderForm,
  outline: (text: TextObject, words: string) => string | null,
  rates: Rates,
  locale: Locale = "en",
  drawn: DrawnNames | null = null,
): Order | string {
  const text = textOf(locale);
  const each = Number.isFinite(form.each) ? form.each : 1;
  const gap = Number.isFinite(form.gap) ? Math.max(0, form.gap) : 2;
  const rows = orderRows(form.rows, orderFields(document, ids, drawn), each);
  if (ids.length === 0 || rows.length === 0) {
    return text("order.nothing");
  }
  if (rows.length > MAX_SERIES) {
    return text("order.tooMany", { max: MAX_SERIES });
  }
  const missing = drawn ? namesMissing(drawn, rows) : [];
  if (missing.length > 0) {
    const more = missing.length - SAID_NAMES;
    return text("order.notDrawn", {
      names: [
        ...missing.slice(0, SAID_NAMES),
        ...(more > 0 ? [text("series.more", { count: more })] : []),
      ].join(", "),
    });
  }
  try {
    return orderPlan(
      document,
      ids,
      rows,
      outline,
      rates,
      gap,
      form.turn,
      drawn ?? undefined,
    );
  } catch (error) {
    // Anything else is a fault, for the report of problems.
    if (error instanceof NoPlateError) {
      return text("order.tooLarge", { size: plateSize(document, locale) });
    }
    throw error;
  }
}

/**
 * The font of a text of the design that holds a placeholder, which the page can't
 * read: its copies would keep the outline of the placeholder. Null where it reads all.
 */
export function unreadFont(
  document: Document,
  ids: readonly Id[],
  read: (family: string) => boolean,
): string | null {
  for (const id of ids) {
    const object = document.objects[id];
    if (
      object?.kind === "text" &&
      placeholders(document, [id]).length > 0 &&
      !read(object.fontFamily)
    ) {
      return object.fontFamily;
    }
  }
  return null;
}

/**
 * What the canvas shows while the sheet is open: the plates in rows from the artboard,
 * as the plates of a drawing lie, and nothing else of the drawing, as the files will
 * hold them.
 */
export function orderPreview(document: Document, order: Order): Operation[] {
  const kept = new Set(
    order.operations.flatMap((operation) =>
      operation.type === "update-object" ? [operation.id] : [],
    ),
  );
  // The rest of the drawing goes after the copies are made, whose places in their
  // layers count it.
  return [
    ...order.operations,
    ...Object.keys(document.objects)
      .filter((id) => !kept.has(id))
      .map((id): Operation => ({ type: "remove-object", id })),
  ];
}

/** What the order makes, as HTML, or why it makes nothing. */
export function orderSummaryHtml(
  order: Order | string,
  document: Document,
  locale: Locale = "en",
  currency = "EUR",
): string {
  if (typeof order === "string") {
    return `<p class="order-refused" role="alert">${escapeHtml(order)}</p>`;
  }
  const text = textOf(locale);
  const size = plateSize(document, locale);
  const rows: [string, string][] = [
    [text("order.copies"), String(order.copies)],
    [text("order.plates"), `${order.plates.length} (${size})`],
    // The time of each device where the O1 or the C1 makes any of it, as "O1 12 min · X1 3 min".
    order.devices
      ? [
          text("order.timeDevices"),
          order.devices
            .map(
              (device) =>
                `${deviceName(device.device) || text("price.laser")} ${spokenTime(device.seconds)}`,
            )
            .join(" · "),
        ]
      : [text("order.time"), spokenTime(order.seconds)],
    [
      text("order.price"),
      order.total === null
        ? text("order.noPrice")
        : text("order.priceEach", {
            total: amount(order.total, currency, locale),
            each: amount(order.each as number, currency, locale),
          }),
    ],
  ];
  const plates = order.plates
    .map(
      (plate, at) =>
        `<li>${escapeHtml(
          text("order.plate", {
            at: at + 1,
            copies: plate.copies,
            time: spokenTime(plate.seconds),
          }),
        )}</li>`,
    )
    .join("");
  const left =
    order.left > 0
      ? `<p class="hint order-left" role="alert">${escapeHtml(
          text("order.left", { count: order.left, size }),
        )}</p>`
      : "";
  return (
    `<dl class="order-summary">${rows
      .map(
        ([label, value]) =>
          `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`,
      )
      .join("")}</dl>` + `<ol class="order-plates">${plates}</ol>${left}`
  );
}
