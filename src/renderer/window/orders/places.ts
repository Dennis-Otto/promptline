/**
 * Where other parts of the window join an order: what follows once one is done, such as
 * the sheet that books the blanks it took out of the stock, and the buttons that an open
 * order offers besides its own, such as the pictures for the shop or the sheet that the
 * customer approves. Each part adds its own as the page starts; the sheet of the orders
 * knows none of them by name.
 */
import type { BookedOrder } from "../../../shared/orders/book.ts";
import type { OrderAction } from "../../orders-sheet.ts";

/** What an open order offers besides its own buttons. */
export interface OrderPlace extends Omit<OrderAction, "label"> {
  /** The words of the button, in the language of the moment. */
  readonly label: () => string;
  /** Whether an order offers it; every one unless given. */
  readonly offered?: (order: BookedOrder) => boolean;
  readonly run: (order: BookedOrder) => void;
}

/** The buttons of other parts in an open order, in the order that they show. */
export const orderPlaces: OrderPlace[] = [];

/** What follows once an order was set to done, by the user in its sheet; each hears of it one after the other. */
export const orderDone: ((order: BookedOrder) => Promise<void> | void)[] = [];
