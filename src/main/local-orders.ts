/**
 * The user's orders in the chat, which need no agent for a short question: "Welche
 * Aufträge sind offen?", "Was ist überfällig?" and, right after a file went to xTool
 * Studio, "Das ist gelaufen". Plain functions, so that the tests run them without the
 * chat.
 */
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import type { OrderState } from "../shared/orders/book.ts";
import { daysAfter, dayText } from "../shared/orders/list.ts";
import type { OrderHere } from "../shared/orders/page.ts";
import type { LocalRequest } from "./local-turn.ts";
import { MOST_WORDS, wordsOf } from "./local-words.ts";

/** What a message may have round its question, which asks nothing of its own. */
const ROUND = new Set(
  "bitte mal doch noch denn gerade jetzt aktuell zur zeit welche was wie viele zeig zeige mir gib liste list alle meine die der den es ich habe hab haben wir sind ist gibt show me my all the which what are is there do i have we please now still any".split(
    " ",
  ),
);

/** The orders by name; a question for what is late asks for them without it too. */
const ORDERS = new Set([
  "aufträge",
  "auftrag",
  "auftragsliste",
  "auftragsbuch",
  "orders",
  "order",
]);

/** What a question asks for, by its word. */
const ASKED: Readonly<Record<string, string>> = {
  offen: "open",
  offene: "open",
  offenen: "open",
  open: "open",
  überfällig: "late",
  überfällige: "late",
  überfälligen: "late",
  verspätet: "late",
  overdue: "late",
  late: "late",
  unbezahlt: "unpaid",
  unbezahlte: "unpaid",
  unbezahlten: "unpaid",
  unpaid: "unpaid",
};

/** Messages that say that the file just opened ran, each as its words. */
const RAN = new Set([
  "das ist gelaufen",
  "ist gelaufen",
  "ist so gelaufen",
  "das ist so gelaufen",
  "das ist jetzt gelaufen",
  "that ran",
  "this ran",
  "it ran",
  "that one ran",
]);

/** What a message asks of the orders here: a list of them, or to note that the file asked about ran; null for anything else. */
export function orderRequestOf(
  prompt: string,
  here: OrderHere | null,
): LocalRequest | null {
  const words = wordsOf(prompt);
  if (words.length > MOST_WORDS) {
    return null;
  }
  if (RAN.has(words.join(" "))) {
    // Without a file that waits for the answer, it means something else.
    return here?.asked
      ? {
          tool: "mark_run",
          input: { order: here.id, run: here.asked.id },
          picture: null,
        }
      : null;
  }
  const rest = words.filter((word) => !ROUND.has(word));
  const asked = [...new Set(rest.flatMap((word) => ASKED[word] ?? []))];
  const orders = rest.some((word) => ORDERS.has(word));
  const known = rest.every((word) => ORDERS.has(word) || word in ASKED);
  // "What is open?" could mean anything; "what is overdue?" means the orders.
  return known && asked.length === 1 && (orders || asked[0] === "late")
    ? { tool: "list_orders", input: { filter: asked[0] }, picture: null }
    : null;
}

/** An order as list_orders answers it. */
interface ListedOrder {
  readonly order: string;
  readonly title: string;
  readonly customer?: string;
  readonly state: OrderState;
  readonly due?: string;
  readonly quantity: number;
  readonly price?: number;
  readonly paid: boolean;
}

/** What the chat says of a request for the orders that ran here. */
export function ordersAnswer(
  locale: Locale,
  local: LocalRequest,
  result: unknown,
): string {
  const text = textOf(locale);
  if (local.tool === "mark_run") {
    return text("orders.ranNoted", {
      name: (result as { file: string }).file,
    });
  }
  const { orders, count, today, currency } = result as {
    orders: readonly ListedOrder[];
    count: number;
    today: string;
    currency: string;
  };
  const filter = local.input.filter as "open" | "late" | "unpaid";
  if (count === 0) {
    return text(`orders.local.none.${filter}`);
  }
  const line = (order: ListedOrder) => {
    const { due } = order;
    const days = due ? daysAfter(due, today) : 0;
    const when = !due
      ? []
      : filter !== "unpaid" && days < 0
        ? [text("orders.late", { days: -days })]
        : [text("orders.dueOn", { day: dayText(due, today, locale) })];
    return `- **${text("orders.numbered", { number: order.order })}** ${[
      [order.title, order.customer].filter(Boolean).join(", "),
      ...when,
      text(`orders.state.${order.state}`),
      ...(filter === "unpaid" && order.price !== undefined
        ? [`${formatNumber(locale, order.price)} ${currency}`]
        : []),
    ].join(" · ")}`;
  };
  return [
    text(`orders.local.${filter}`, { count }),
    [
      ...orders.map(line),
      ...(count > orders.length
        ? [`- ${text("orders.local.more", { count: count - orders.length })}`]
        : []),
    ].join("\n"),
  ].join("\n\n");
}
