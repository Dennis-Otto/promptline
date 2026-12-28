/**
 * What joins the parts of the workshop in the window: an open order offers the picture of
 * its product and the page that its customer approves, filled in from the order, and one
 * that is done offers to book what it took out of the stock.
 */
import type { BookedOrder } from "../../../shared/orders/book.ts";
import {
  approvalStart,
  bookedFor,
  orderWhy,
  timesMade,
} from "../../../shared/orders/for-job.ts";
import { bookOut } from "../../../shared/stock/book-out.ts";
import { askPage } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { documents } from "../documents/index.ts";
import { keepProblem } from "../kit/index.ts";
import { closeOrders, openOrder } from "../orders/index.ts";
import { orderDone, orderPlaces } from "../orders/places.ts";
import { openApprovalSheet, openProductSheet } from "../product/index.ts";
import { current, currentTab, library } from "../state/index.ts";
import { openStockSheet } from "../stock/index.ts";
import { tabList } from "../tabs/index.ts";

/** How often the page looks whether the project of an order is there, and for how long, in ms. */
const LOOK = 40;
const LONGEST = 15_000;

/** Shows the project of an order in its tab, once the page has its drawing; false where it isn't there. */
async function showProject(id: string): Promise<boolean> {
  if (!(await window.app.orders.show(id))) {
    return false;
  }
  documents.flush();
  const until = performance.now() + LONGEST;
  while (tabList?.active !== currentTab && performance.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, LOOK));
  }
  return tabList?.active === currentTab;
}

/** Opens a sheet about the drawing of an order in place of the orders. */
async function withProject(order: BookedOrder, open: () => void) {
  if (await showProject(order.id)) {
    closeOrders();
    open();
  } else {
    // Its order says that the project isn't there, with what finds it.
    await openOrder(order.id);
  }
}

/** An order has the picture and the page once it has a project to draw them from. */
const offered = (order: BookedOrder) => order.project !== undefined;

/** Books what a done order took out of the stock, once the user looked at it; asks before it opens a project for that. */
async function bookDone(order: BookedOrder): Promise<void> {
  const [stock, open] = await Promise.all([
    window.app.stock(),
    window.app.orders.open(order.id),
  ]);
  if ("refused" in open || stock.length === 0) {
    return;
  }
  const why = orderWhy(
    text("orders.numbered", { number: open.number }),
    open.order,
  );
  if (
    bookedFor(stock, why, open.order) ||
    (open.project !== "open" && open.project !== "there")
  ) {
    return;
  }
  if (
    open.project === "there" &&
    !(
      (await askPage(
        text("orders.bookAsk", { name: open.order.name }),
        text("orders.bookDetail"),
        text("orders.openProject"),
      )) && (await showProject(order.id))
    )
  ) {
    return;
  }
  if (!current) {
    return;
  }
  const times = timesMade(open.order, current);
  // A job that took nothing that the stock keeps needs no word about it.
  if (
    bookOut(current, stock, { library: library.materials, times }).lines
      .length > 0
  ) {
    closeOrders();
    await openStockSheet("book", { why, times, order: open.order.id });
  }
}

export function wireWorkshop(): void {
  orderPlaces.push(
    {
      id: "product",
      label: () => text("product.menu"),
      offered,
      run: (order) =>
        void withProject(order, () =>
          openProductSheet(approvalStart(order, locale)),
        ).catch(keepProblem),
    },
    {
      id: "approval",
      label: () => text("approval.menu"),
      offered,
      run: (order) =>
        void withProject(order, () =>
          openApprovalSheet(approvalStart(order, locale)),
        ).catch(keepProblem),
    },
  );
  orderDone.push(bookDone);
}
