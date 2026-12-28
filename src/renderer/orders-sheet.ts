/**
 * The sheet of the orders: on the left the list, what is late or due soon on top, with a
 * filter and a search; on the right the order chosen, its fields, its project and the
 * files that went to xTool Studio for it, of which the user says which one ran. Each
 * change of a field keeps the order. And the order of the project that shows, as a word
 * of the status bar and as a bar that asks whether the file just opened ran. As plain
 * functions, so that the tests run them without a page.
 * docs/orders.md
 */
import {
  ClipboardList,
  Download,
  FolderOpen,
  Image,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  plateTitle,
  textOf,
  timeText,
} from "../shared/i18n.ts";
import {
  type BookedOrder,
  MAX_CONTACT,
  MAX_CUSTOMER,
  MAX_ORDER_NAME,
  MAX_ORDER_NOTE,
  MAX_QUANTITY,
  ORDER_STATES,
  type Run,
} from "../shared/orders/book.ts";
import { workText } from "../shared/orders/job-values.ts";
import {
  daysAfter,
  dayText,
  dueWord,
  listedOrders,
  ORDER_FILTERS,
  type OrderFilter,
  type OrderRow,
  takesOrder,
} from "../shared/orders/list.ts";
import type {
  AgainSaid,
  OpenOrder,
  OrderDraft,
  OrderHere,
} from "../shared/orders/page.ts";
import { askedRun, ranRuns, shownRuns } from "../shared/orders/runs.ts";
import { escapeHtml } from "./html.ts";
import { iconOfSize } from "./page.ts";

/** A button that another part of the window adds to an open order, such as its approval sheet. */
export interface OrderAction {
  readonly id: string;
  readonly label: string;
}

/** The parts of the sheet that stay: the search, the filter, the list and its buttons, the details, what it says, and the button that closes it. */
export function ordersSheetHtml(locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey) => escapeHtml(text(key));
  return (
    '<div class="orders-body">' +
    '<div class="orders-side">' +
    '<div class="orders-find">' +
    `<input type="search" class="material-input orders-search" name="search" placeholder="${say("orders.search")}" aria-label="${say("orders.search")}" autocomplete="off" spellcheck="false">` +
    `<select class="material-input orders-filter" name="filter" aria-label="${say("orders.filter")}"></select>` +
    "</div>" +
    `<ul class="orders-list" aria-label="${say("orders.title")}"></ul>` +
    '<div class="orders-list-buttons">' +
    `<button type="button" class="material-button" data-orders-act="new">${iconOfSize(Plus, 14)}<span>${say("orders.new")}</span></button>` +
    `<button type="button" class="material-button" data-orders-act="csv" title="${say("orders.exportHint")}">${iconOfSize(Download, 14)}<span>${say("orders.export")}</span></button>` +
    "</div></div>" +
    '<div class="orders-detail"></div>' +
    "</div>" +
    '<p class="orders-said" role="status" hidden></p>' +
    '<p class="refusal" role="alert" hidden></p>' +
    '<div class="alert-buttons">' +
    `<button type="button" class="default" data-orders-act="close">${say("orders.close")}</button>` +
    "</div>"
  );
}

/** The filters as options, each with how many orders it takes. */
export function orderFilterHtml(
  orders: readonly OrderRow[],
  chosen: OrderFilter,
  locale: Locale,
): string {
  const text = textOf(locale);
  return ORDER_FILTERS.map((filter) => {
    const count = orders.filter((order) => takesOrder(filter, order)).length;
    return `<option value="${filter}"${filter === chosen ? " selected" : ""}>${escapeHtml(`${text(`orders.filter.${filter}`)} (${count})`)}</option>`;
  }).join("");
}

/** When an order is due, in the words of the list, with how it stands to its day; empty without one. */
export function dueText(
  order: Pick<BookedOrder, "due" | "state">,
  today: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const word = dueWord(order, today);
  if (word === "none") {
    return "";
  }
  const due = order.due as string;
  const days = daysAfter(due, today);
  return word === "late"
    ? text("orders.late", { days: -days })
    : word === "today"
      ? text("orders.today")
      : days === 1
        ? text("orders.tomorrow")
        : text("orders.dueOn", { day: dayText(due, today, locale) });
}

/** The orders that the filter and the search leave, as rows: each opens its order, and its small button its project. */
export function orderListHtml(
  orders: readonly OrderRow[],
  filter: OrderFilter,
  search: string,
  chosen: string | null,
  today: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const listed = listedOrders(orders, filter, search);
  if (listed.length === 0) {
    return `<li class="orders-none">${escapeHtml(text(orders.length === 0 ? "orders.empty" : "orders.emptyFilter"))}</li>`;
  }
  return listed
    .map((order) => {
      const id = escapeHtml(order.id);
      const due = dueText(order, today, locale);
      const owed = !order.paid && ["done", "delivered"].includes(order.state);
      const right = due || (owed ? text("orders.unpaid") : "");
      const below = [
        order.customer,
        text(`orders.state.${order.state}`),
        text("orders.pieces", { count: order.quantity }),
      ].filter(Boolean);
      const open = order.project
        ? `<button type="button" class="order-icon-button" data-order-show="${id}" title="${escapeHtml(text("orders.openProjectOf", { name: order.name }))}" aria-label="${escapeHtml(text("orders.openProjectOf", { name: order.name }))}">${iconOfSize(FolderOpen, 14)}</button>`
        : "";
      return (
        '<li class="order-row">' +
        `<button type="button" class="order-item" data-order-open="${id}" aria-current="${order.id === chosen}">` +
        (order.picture
          ? `<img class="order-thumb" src="${escapeHtml(order.picture)}" alt="" loading="lazy">`
          : `<span class="order-thumb none">${iconOfSize(Image, 16)}</span>`) +
        `<span class="order-words"><span class="order-name">${escapeHtml(order.name)}</span>` +
        `<span class="order-below">${escapeHtml([text("orders.numbered", { number: order.number }), ...below].join(" · "))}</span></span>` +
        `<span class="order-due ${dueWord(order, today)}">${escapeHtml(right)}</span>` +
        `</button>${open}</li>`
      );
    })
    .join("");
}

/** The fields of an order, or of a new one, whose values `order` gives. */
function fieldsHtml(
  order: Partial<BookedOrder> & Pick<BookedOrder, "name">,
  currency: string,
  locale: Locale,
  quotable: boolean,
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values?: Record<string, string | number>) =>
    escapeHtml(text(key, values));
  const price =
    order.price === undefined
      ? ""
      : formatNumber(locale, (order.price / 100).toFixed(2));
  const field = (key: MessageKey, input: string, wide = false) =>
    `<label class="order-field${wide ? " wide" : ""}"><span>${say(key)}</span>${input}</label>`;
  return (
    '<div class="order-fields">' +
    field(
      "orders.name",
      `<input class="material-input" name="name" value="${escapeHtml(order.name)}" maxlength="${MAX_ORDER_NAME}" autocomplete="off">`,
      true,
    ) +
    field(
      "orders.customer",
      `<input class="material-input" name="customer" value="${escapeHtml(order.customer ?? "")}" maxlength="${MAX_CUSTOMER}" autocomplete="off" spellcheck="false">`,
    ) +
    field(
      "orders.state",
      `<select class="material-input" name="state">${ORDER_STATES.map((state) => `<option value="${state}"${state === (order.state ?? "offer") ? " selected" : ""}>${say(`orders.state.${state}`)}</option>`).join("")}</select>`,
    ) +
    field(
      "orders.due",
      `<input type="date" class="material-input" name="due" value="${order.due ?? ""}">`,
    ) +
    field(
      "orders.quantity",
      `<input type="number" class="material-input" name="quantity" min="1" max="${MAX_QUANTITY}" step="1" value="${order.quantity ?? 1}">`,
    ) +
    '<div class="order-field"><span class="order-price-label" id="order-price-label">' +
    `${say("orders.price")}</span><span class="order-price"><input class="material-input order-amount" name="price" value="${escapeHtml(price)}" inputmode="decimal" autocomplete="off" aria-labelledby="order-price-label" title="${say("orders.priceHint", { currency })}"><span class="unit">${escapeHtml(currency)}</span></span>` +
    (quotable
      ? `<button type="button" class="order-link" data-orders-act="price" title="${say("orders.fromQuoteHint")}">${say("orders.fromQuote")}</button>`
      : "") +
    "</div>" +
    `<label class="order-paid"><input type="checkbox" name="paid"${order.paid ? " checked" : ""}> ${say("orders.paid")}</label>` +
    `<label class="order-field" title="${say("orders.contactHint")}"><span>${say("orders.contact")}</span><textarea class="material-input order-textarea" name="contact" rows="3" maxlength="${MAX_CONTACT}" spellcheck="false">${escapeHtml(order.contact ?? "")}</textarea></label>` +
    field(
      "orders.note",
      `<textarea class="material-input order-textarea" name="note" rows="3" maxlength="${MAX_ORDER_NOTE}">${escapeHtml(order.note ?? "")}</textarea>`,
    ) +
    "</div>"
  );
}

/** A picture of the design, or its place while there is none. */
function pictureHtml(
  picture: string | undefined,
  locale: Locale,
  button = "",
): string {
  return (
    '<div class="order-picture">' +
    (picture
      ? `<img src="${escapeHtml(picture)}" alt="${escapeHtml(textOf(locale)("orders.picture"))}">`
      : `<span class="order-thumb none">${iconOfSize(Image, 16)}</span>`) +
    `${button}</div>`
  );
}

/** What a new order starts from, to fill in, with the buttons that make it or leave it. */
export function newOrderHtml(
  draft: OrderDraft,
  currency: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  return (
    `<h3 class="order-title">${escapeHtml(text("orders.new"))}</h3>` +
    '<div class="order-top">' +
    pictureHtml(draft.picture, locale) +
    fieldsHtml(draft, currency, locale, true) +
    "</div>" +
    '<div class="order-buttons">' +
    `<button type="button" class="material-button" data-orders-act="discard">${escapeHtml(text("orders.discard"))}</button>` +
    `<button type="button" class="material-button default" data-orders-act="add">${escapeHtml(text("orders.add"))}</button>` +
    "</div>"
  );
}

/** The project of an order: its name with the button that opens it, that it isn't there, or none, with what gives it one. */
function projectHtml(open: OpenOrder, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values?: Record<string, string>) =>
    escapeHtml(text(key, values));
  const { order, project } = open;
  const name = order.project ? fileName(order.project.here) : "";
  const button = (act: string, key: MessageKey, hint?: MessageKey) =>
    `<button type="button" class="material-button" data-orders-act="${act}"${hint ? ` title="${say(hint)}"` : ""}>${say(key)}</button>`;
  const words =
    project === "none"
      ? say("orders.noProject")
      : project === "missing"
        ? say("orders.projectMissing", { name })
        : escapeHtml(name);
  return (
    `<section class="order-project"><div class="order-project-words"><h4 class="order-heading">${say("orders.project")}</h4>` +
    `<p class="order-project-name${project === "missing" ? " missing" : ""}"${order.project ? ` title="${escapeHtml(order.project.here)}"` : ""}>${words}</p></div>` +
    '<div class="order-project-buttons">' +
    (project === "there" || project === "open"
      ? button("show", "orders.openProject")
      : "") +
    (project === "open"
      ? ""
      : button("take", "orders.takeProject", "orders.takeProjectHint")) +
    button("find", "orders.findProject") +
    "</div></section>"
  );
}

/** The last part of a path, with its ending. */
const fileName = (path: string) => path.split(/[\\/]/).pop() as string;

/** A file that went to xTool Studio: when, what it holds, its values, and whether it ran. */
function runHtml(run: Run, asked: boolean, locale: Locale): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values?: Record<string, string>) =>
    escapeHtml(text(key, values));
  const id = escapeHtml(run.id);
  const name = fileName(run.file.here);
  const time = (iso: string) => timeText(Date.parse(iso), locale);
  const of = [
    run.device,
    plateTitle(text, run.plate),
    run.material?.name ?? "",
  ].filter(Boolean);
  const values = run.values.map((work) => workText(work, run.device, locale));
  const button = (act: string, key: MessageKey, hint: MessageKey, main = "") =>
    `<button type="button" class="material-button${main}" data-order-run="${id}" data-run-act="${act}" title="${say(hint, { name })}">${say(key)}</button>`;
  return (
    `<li class="order-run${run.ran ? " ran" : ""}">` +
    `<p class="order-run-head"><span class="order-run-name" title="${escapeHtml(run.file.here)}">${escapeHtml(name)}</span>` +
    `<span class="order-run-when">${say(run.ran ? "orders.runRan" : "orders.runOpened", { time: time(run.ran ?? run.opened) })}</span></p>` +
    `<p class="order-run-of">${escapeHtml(of.join(" · "))}</p>` +
    `<ul class="order-run-values">${(values.length > 0 ? values : [text("orders.noValues")]).map((each) => `<li>${escapeHtml(each)}</li>`).join("")}</ul>` +
    (run.edited
      ? `<p class="order-run-edited">${say("orders.runEdited")}</p>`
      : "") +
    '<div class="order-run-buttons">' +
    (run.ran
      ? button("again", "orders.again", "orders.againHint") +
        (run.values.length > 0
          ? button("result", "results.open", "results.tellHint")
          : "") +
        button("not", "orders.notRan", "orders.notRanHint")
      : button(
          "ran",
          "orders.ran",
          "orders.ranHint",
          asked ? " default" : "",
        )) +
    "</div></li>"
  );
}

/** The files that went to xTool Studio for an order: the one it asks about, those that ran last, and the others folded away. */
function runsHtml(order: BookedOrder, now: Date, locale: Locale): string {
  const text = textOf(locale);
  const asked = askedRun(order, now);
  const last = new Set(ranRuns(order));
  const all = shownRuns(order);
  const first = all.filter((run) => run === asked || last.has(run));
  // Where none ran and none is asked about, the newest shows all the same.
  const top = first.length > 0 ? first : all.slice(0, 1);
  const rest = all.filter((run) => !top.includes(run));
  const items = (runs: readonly Run[]) =>
    `<ul class="order-runs">${runs.map((run) => runHtml(run, run === asked, locale)).join("")}</ul>`;
  return (
    `<section class="order-ran"><h4 class="order-heading">${escapeHtml(text("orders.runs"))}</h4>` +
    (all.length === 0
      ? `<p class="order-hint">${escapeHtml(text("orders.runsHint"))}</p>`
      : `${items(top)}<p class="order-hint">${escapeHtml(text("orders.runsElse"))}</p>`) +
    (rest.length > 0
      ? `<details class="order-older"><summary class="order-older-title">${escapeHtml(text("orders.runsMore", { count: rest.length }))}</summary>${items(rest)}</details>`
      : "") +
    "</section>"
  );
}

/** An order open on the right: its picture, its fields, its project and what went to xTool Studio; `actions` are buttons of other parts. */
export function orderDetailHtml(
  open: OpenOrder,
  currency: string,
  now: Date,
  locale: Locale,
  actions: readonly OrderAction[] = [],
): string {
  const text = textOf(locale);
  const say = (key: MessageKey, values?: Record<string, string>) =>
    escapeHtml(text(key, values));
  const { order } = open;
  const newPicture =
    open.project === "open"
      ? `<button type="button" class="order-link" data-orders-act="picture" title="${say("orders.newPictureHint")}">${iconOfSize(RefreshCw, 12)}<span>${say("orders.newPicture")}</span></button>`
      : "";
  return (
    `<h3 class="order-title">${say("orders.numbered", { number: open.number })}<span class="order-created">${say("orders.created")} ${escapeHtml(timeText(Date.parse(order.created), locale))}</span></h3>` +
    '<div class="order-top">' +
    pictureHtml(order.picture, locale, newPicture) +
    fieldsHtml(order, currency, locale, open.project === "open") +
    "</div>" +
    projectHtml(open, locale) +
    runsHtml(order, now, locale) +
    '<div class="order-buttons">' +
    `<button type="button" class="material-button other" data-orders-act="delete">${iconOfSize(Trash2, 14)}<span>${say("orders.delete")}</span></button>` +
    actions
      .map(
        ({ id, label }) =>
          `<button type="button" class="material-button" data-order-action="${escapeHtml(id)}">${escapeHtml(label)}</button>`,
      )
      .join("") +
    "</div>"
  );
}

/** What the details show while no order is chosen. */
export function noOrderHtml(empty: boolean, locale: Locale): string {
  return `<p class="orders-choose">${escapeHtml(textOf(locale)(empty ? "orders.empty" : "orders.choose"))}</p>`;
}

/** The values of a run in one line, for a question about its file. */
export function runValuesText(run: Run, locale: Locale): string {
  return (
    run.values.map((work) => workText(work, run.device, locale)).join("; ") ||
    textOf(locale)("orders.noValues")
  );
}

/** What came of *Do it again*, once nothing is left to ask. */
export function againText(said: AgainSaid, locale: Locale): string {
  const text = textOf(locale);
  if (said.result === "failed") {
    return said.why;
  }
  if (said.result === "changed" || said.result === "missing") {
    return text(`orders.${said.result}`, {
      name: fileName(said.run.file.here),
    });
  }
  if (said.result !== "opened") {
    return text(
      said.result === "choose" ? "orders.againWhich" : "orders.runsHint",
    );
  }
  const { run, same, project, design } = said;
  const values = {
    name: fileName(run.file.here),
    time: timeText(Date.parse(run.ran ?? run.opened), locale),
  };
  return [
    text(same ? "orders.againSame" : "orders.againEdited", values),
    ...(design === "changed" ? [text("orders.againDesign")] : []),
    ...(project === "missing"
      ? [text("orders.againNoProject")]
      : project === "closed"
        ? [text("orders.againNotOpened")]
        : []),
  ].join(" ");
}

/** The order of the project that shows, as a small button of the status bar. */
export function orderChipHtml(
  order: OrderHere,
  today: string,
  locale: Locale,
): string {
  const text = textOf(locale);
  const number = text("orders.numbered", { number: order.number });
  const title = text("orders.chipTitle", {
    order: number,
    name: order.name,
    state: [text(`orders.state.${order.state}`), dueText(order, today, locale)]
      .filter(Boolean)
      .join(", "),
  });
  return `<button type="button" class="order-chip ${dueWord(order, today)}" data-order-chip title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${iconOfSize(ClipboardList, 14)}<span>${escapeHtml(number)}</span></button>`;
}

/** The bar that asks whether the file opened last ran, one click after the laser is done, and then how it came out. */
export function askedHtml(order: OrderHere, locale: Locale): string {
  const text = textOf(locale);
  const { asked, untold } = order;
  const of = asked ?? untold;
  if (!of) {
    return "";
  }
  return (
    `<span class="order-asked">${escapeHtml(text(asked ? "orders.asked" : "results.asked", { order: text("orders.numbered", { number: order.number }), name: of.name }))}</span>` +
    `<button type="button" class="order-asked-ran" data-order-asked="${asked ? "ran" : "tell"}">${escapeHtml(text(asked ? "orders.ran" : "results.tell"))}</button>` +
    `<button type="button" class="order-icon-button" data-order-asked="later" title="${escapeHtml(text("orders.askedClose"))}" aria-label="${escapeHtml(text("orders.askedClose"))}">${iconOfSize(X, 14)}</button>`
  );
}
