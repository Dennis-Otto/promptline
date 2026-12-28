/**
 * The orders in the window: their sheet, the order of the project that shows in the
 * status bar, and the bar that asks whether the file just opened in xTool Studio ran.
 */

import type { BookedOrder, Run } from "../../../shared/orders/book.ts";
import { typedCents } from "../../../shared/orders/for-job.ts";
import {
  dayOf,
  ORDER_FILTERS,
  type OrderFilter,
} from "../../../shared/orders/list.ts";
import type {
  OpenOrder,
  OrderDraft,
  OrderFields,
  OrderHere,
  OrderSaved,
  OrdersView,
} from "../../../shared/orders/page.ts";
import { askPage, tell } from "../../alerts/index.ts";
import { showNote } from "../../canvas-note/index.ts";
import { locale, text } from "../../language.ts";
import { oneAtATime } from "../../one-at-a-time.ts";
import {
  againText,
  askedHtml,
  newOrderHtml,
  noOrderHtml,
  orderChipHtml,
  orderDetailHtml,
  orderFilterHtml,
  orderListHtml,
  ordersSheetHtml,
  runValuesText,
} from "../../orders-sheet.ts";
import { keepProblem } from "../kit/index.ts";
import { fitStatusBarSoon } from "../plates/index.ts";
import { askRun, wasAsked } from "../results/index.ts";
import { orderDone, orderPlaces } from "./places.ts";

const sheet = document.querySelector("#orders-sheet") as HTMLDialogElement;
const form = document.querySelector("#orders-form") as HTMLFormElement;
const chip = document.querySelector("#order-here") as HTMLElement;
const bar = document.querySelector("#order-bar") as HTMLElement;

let view: OrdersView = { orders: [], currency: "EUR" };
let filter: OrderFilter = "open";
/** The order that the details show, or what a new one starts from; null for neither. */
let shown: OpenOrder | null = null;
let draft: OrderDraft | null = null;
/** The order of the project that shows, and the file that the user said *Not now* to. */
let here: OrderHere | null = null;
let later: string | null = null;

const today = () => dayOf(new Date());
const part = (name: string) => form.querySelector(name) as HTMLElement;

/** Says what came of something at the foot of the sheet, or why it didn't happen; "" takes both away. */
function say(words: string, refused = false) {
  const said = part(".orders-said");
  const refusal = part(".refusal");
  said.textContent = refused ? "" : words;
  said.hidden = said.textContent === "";
  refusal.textContent = refused ? words : "";
  refusal.hidden = refusal.textContent === "";
}

function showList() {
  const list = part(".orders-list");
  const held = (document.activeElement as HTMLElement | null)?.dataset;
  const search = (part(".orders-search") as HTMLInputElement).value;
  part(".orders-filter").innerHTML = orderFilterHtml(
    view.orders,
    filter,
    locale,
  );
  list.innerHTML = orderListHtml(
    view.orders,
    filter,
    search,
    shown?.order.id ?? null,
    today(),
    locale,
  );
  // The keyboard stays on the row that it was on.
  for (const key of ["orderOpen", "orderShow"] as const) {
    if (held?.[key]) {
      const name = key === "orderOpen" ? "order-open" : "order-show";
      list
        .querySelector<HTMLElement>(`[data-${name}="${CSS.escape(held[key])}"]`)
        ?.focus();
    }
  }
}

/** What the details were written of last: the same is never written again, over what is typed. */
let written = "";

function showDetail() {
  const detail = part(".orders-detail");
  const html = draft
    ? newOrderHtml(draft, view.currency, locale)
    : shown
      ? orderDetailHtml(
          shown,
          view.currency,
          new Date(),
          locale,
          orderPlaces
            .filter(
              ({ offered }) => offered?.(shown?.order as BookedOrder) ?? true,
            )
            .map(({ id, label }) => ({ id, label: label() })),
        )
      : noOrderHtml(view.orders.length === 0, locale);
  if (html === written) {
    return;
  }
  written = html;
  // What the user types meanwhile stays, and the keyboard stays in it.
  const focused = document.activeElement as HTMLInputElement | null;
  const field =
    focused && detail.contains(focused) && focused.name ? focused : null;
  const older = detail.querySelector("details")?.open ?? false;
  const scrolled = detail.scrollTop;
  detail.innerHTML = html;
  detail.scrollTop = scrolled;
  const details = detail.querySelector("details");
  if (details) {
    details.open = older;
  }
  const again = field
    ? (form.elements.namedItem(field.name) as HTMLInputElement | null)
    : null;
  if (field && again) {
    if (field.type !== "checkbox" && field.value !== field.defaultValue) {
      again.value = field.value;
    }
    again.focus();
  }
}

/** Shows an order after a change of it, or says why the change didn't happen. */
function took(answer: OrderSaved): OpenOrder | null {
  if ("refused" in answer) {
    say(answer.refused, true);
    return null;
  }
  shown = answer;
  draft = null;
  showDetail();
  return answer;
}

/** The list again, as main has it now; the order shown goes where it is no longer there. */
async function refresh() {
  view = await window.app.orders.list();
  if (!sheet.open) {
    return;
  }
  if (shown) {
    const open = await window.app.orders.open(shown.order.id);
    shown = "refused" in open ? null : open;
  }
  showList();
  showDetail();
}

/** Chooses an order of the list. */
export async function openOrder(id: string) {
  say("");
  written = "";
  if (took(await window.app.orders.open(id))) {
    part(".orders-detail").scrollTop = 0;
    showList();
  }
}

/** The sheet, on the order named, else on the one of the project that shows, else on the first of the list. */
export async function openOrders(id?: string): Promise<void> {
  form.innerHTML = ordersSheetHtml(locale);
  shown = null;
  draft = null;
  written = "";
  view = await window.app.orders.list();
  const chosen = id ?? here?.id;
  const row = view.orders.find((order) => order.id === chosen);
  // The filter that has the order asked for in it.
  filter = row?.state === "delivered" ? "all" : "open";
  if (!sheet.open) {
    sheet.showModal();
  }
  showList();
  showDetail();
  if (row) {
    await openOrder(row.id);
    form
      .querySelector('.order-item[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }
}

/** Closes the sheet for another that takes its place. */
export const closeOrders = () => sheet.close();

/** Starts a new order from the drawing that is open. */
async function startOrder() {
  say("");
  draft = await window.app.orders.draft();
  shown = null;
  showList();
  showDetail();
  const name = form.elements.namedItem("name") as HTMLInputElement;
  name.focus();
  name.select();
}

/** The value of a field of the details as it is typed. */
function typed(field: HTMLInputElement): OrderFields {
  return field.type === "checkbox"
    ? { [field.name]: field.checked }
    : { [field.name]: field.value };
}

/** Every field of a new order. */
function allTyped(): OrderFields {
  return Object.assign(
    {},
    ...[
      ...part(".orders-detail").querySelectorAll<HTMLInputElement>(
        "[name]:is(input, select, textarea)",
      ),
    ].map(typed),
  ) as OrderFields;
}

/** Says of an order set to done what follows, such as what it took out of the stock. */
async function followDone(order: BookedOrder) {
  for (const next of orderDone) {
    await next(order);
  }
}

/** Notes that a file ran, or that it didn't; the order after it. */
export async function markRan(
  id: string,
  run: string,
  ran: boolean,
): Promise<OpenOrder | null> {
  const answer = await window.app.orders.ran(id, run, ran);
  if ("refused" in answer) {
    if (sheet.open) {
      say(answer.refused, true);
    } else {
      tell(text("orders.notSaved"), answer.refused);
    }
    return null;
  }
  if (sheet.open) {
    took(answer);
  }
  if (ran) {
    showNote(
      text("orders.ranNoted", {
        name: fileTitle(answer.order.runs.find((each) => each.id === run)),
      }),
    );
    await tellResult(answer.order, run);
  }
  return answer;
}

const fileTitle = (run: Run | undefined) =>
  (run?.file.here.split(/[\\/]/).pop() ?? "").replace(/\.xs$/i, "");

/** Asks how a file that ran came out; the bar asks no more about it. */
async function tellResult(order: BookedOrder, id: string): Promise<void> {
  const run = order.runs.find((each) => each.id === id);
  if (run) {
    const told = askRun(order, run);
    showOrderHere();
    await told;
  }
}

/** Makes what ran once more; a file that isn't what ran is only opened where the user says so. */
export async function doAgain(id: string, run?: string): Promise<void> {
  let said = await window.app.orders.again(id, run, false);
  if (said.result === "changed" || said.result === "missing") {
    const values = {
      name: said.run.file.here.split(/[\\/]/).pop() as string,
      values: runValuesText(said.run, locale),
    };
    const { result } = said;
    if (
      !(await askPage(
        text(`orders.${result}`, values),
        text(`orders.${result}Detail`, values),
        text(
          result === "changed" ? "orders.changedOpen" : "orders.openProject",
        ),
      ))
    ) {
      return;
    }
    if (result === "missing") {
      if (await window.app.orders.show(id)) {
        sheet.close();
      }
      return;
    }
    said = await window.app.orders.again(id, said.run.id, true);
  }
  const words = againText(said, locale);
  if (said.result === "opened") {
    sheet.close();
    showNote(words);
  } else if (sheet.open) {
    say(words, said.result === "failed");
  } else {
    await openOrders(id);
    say(words, said.result === "failed");
  }
}

/** What the buttons of the sheet do, by their act. */
const ACTS: Record<string, () => Promise<unknown> | unknown> = {
  close: () => sheet.close(),
  new: startOrder,
  discard: () => {
    draft = null;
    showDetail();
  },
  add: oneAtATime(async () => {
    say("");
    const answer = took(await window.app.orders.add(allTyped()));
    if (answer) {
      await refresh();
    }
  }),
  csv: async () => {
    const saved = await window.app.orders.csv();
    if (saved) {
      say(
        "name" in saved
          ? text("orders.exported", { name: saved.name })
          : saved.problem,
        "problem" in saved,
      );
    }
  },
  price: async () => {
    const quantity = form.elements.namedItem("quantity") as HTMLInputElement;
    const cents = await window.app.orders.price(Number(quantity.value));
    if (cents === null) {
      say(text("orders.noQuote"));
      return;
    }
    const price = form.elements.namedItem("price") as HTMLInputElement;
    price.value = typedCents(cents, locale);
    price.dispatchEvent(new Event("change", { bubbles: true }));
  },
  show: async () => {
    if (shown && (await window.app.orders.show(shown.order.id))) {
      sheet.close();
    }
  },
  take: async () => {
    if (shown) {
      took(await window.app.orders.project(shown.order.id, "open"));
    }
  },
  find: async () => {
    if (shown) {
      took(await window.app.orders.project(shown.order.id, "file"));
    }
  },
  picture: async () => {
    if (shown) {
      took(await window.app.orders.picture(shown.order.id));
    }
  },
  delete: async () => {
    const order = shown?.order;
    if (
      order &&
      (await askPage(
        text("orders.deleteAsk", { name: order.name }),
        text("orders.deleteDetail"),
        text("orders.deleteDo"),
      ))
    ) {
      await window.app.orders.remove(order.id);
      shown = null;
      await refresh();
    }
  },
};

form.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const act = target.closest<HTMLButtonElement>("[data-orders-act]");
  const row = target.closest<HTMLElement>("[data-order-open]");
  const show = target.closest<HTMLElement>("[data-order-show]");
  const run = target.closest<HTMLElement>("[data-order-run]");
  const place = target.closest<HTMLElement>("[data-order-action]");
  const done = act
    ? ACTS[act.dataset.ordersAct as string]?.()
    : row
      ? openOrder(row.dataset.orderOpen as string)
      : show
        ? window.app.orders
            .show(show.dataset.orderShow as string)
            .then(async (opened) =>
              opened
                ? sheet.close()
                : // It isn't there: its order says so, with what finds it.
                  openOrder(show.dataset.orderShow as string),
            )
        : run && shown
          ? run.dataset.runAct === "again"
            ? doAgain(shown.order.id, run.dataset.orderRun)
            : run.dataset.runAct === "result"
              ? tellResult(shown.order, run.dataset.orderRun as string)
              : markRan(
                  shown.order.id,
                  run.dataset.orderRun as string,
                  run.dataset.runAct === "ran",
                )
          : place && shown
            ? orderPlaces
                .find(({ id }) => id === place.dataset.orderAction)
                ?.run(shown.order)
            : undefined;
  Promise.resolve(done).catch(keepProblem);
});

// Each field keeps the order as it changes; a new one is kept once it is made.
form.addEventListener("change", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "filter") {
    filter =
      ORDER_FILTERS.find((each) => each === field.value) ?? ("open" as const);
    showList();
    return;
  }
  const open = shown;
  if (!open || field.name === "search" || !field.name) {
    return;
  }
  say("");
  void window.app.orders
    .save(open.order.id, typed(field))
    .then(async (answer) => {
      const taken = took(answer);
      if (
        taken &&
        field.name === "state" &&
        field.value === "done" &&
        open.order.state !== "done"
      ) {
        await followDone(taken.order);
      }
    })
    .catch(keepProblem);
});

form.addEventListener("input", (event) => {
  if ((event.target as HTMLInputElement).name === "search") {
    showList();
  }
});

// Enter in a field keeps it, or makes the new order; it never closes the sheet.
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (draft) {
    void Promise.resolve(ACTS.add?.()).catch(keepProblem);
  } else {
    (document.activeElement as HTMLElement | null)?.dispatchEvent(
      new Event("change", { bubbles: true }),
    );
  }
});

/** The order of the project that shows, in the status bar, and the bar that asks about its newest file; also in another language. */
export function showOrderHere(): void {
  chip.innerHTML = here ? orderChipHtml(here, today(), locale) : "";
  chip.hidden = here === null;
  const asks = here?.asked
    ? here.asked.id !== later
    : here?.untold && here.untold.id !== later && !wasAsked(here.untold.id);
  bar.innerHTML = here && asks ? askedHtml(here, locale) : "";
  bar.hidden = !asks;
  fitStatusBarSoon();
}

chip.addEventListener("click", () => {
  void openOrders(here?.id).catch(keepProblem);
});

bar.addEventListener("click", (event) => {
  const answer = (event.target as HTMLElement).closest<HTMLElement>(
    "[data-order-asked]",
  )?.dataset.orderAsked;
  const asked = here?.asked ?? here?.untold;
  if (!(answer && asked && here)) {
    return;
  }
  if (answer === "later") {
    later = asked.id;
    showOrderHere();
    return;
  }
  const { id } = here;
  void (
    answer === "tell"
      ? window.app.orders
          .open(id)
          .then((order) =>
            "refused" in order ? null : tellResult(order.order, asked.id),
          )
      : markRan(id, asked.id, true)
  ).catch(keepProblem);
});

export function wireOrders(): void {
  const heard = (order: OrderHere | null) => {
    here = order;
    showOrderHere();
  };
  void window.app.orders.here().then(heard);
  window.app.orders.onHere(heard);
  window.app.orders.onChanged(() => {
    if (sheet.open) {
      void refresh().catch(keepProblem);
    }
  });
}
