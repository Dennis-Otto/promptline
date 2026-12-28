/**
 * The tools for the user's orders: what is open and due, one with what went to xTool
 * Studio for it, a new one, its changes, which file ran, and the same once more. The
 * contact data of a customer stays out of every answer but the one that asks for it.
 * docs/orders.md
 */
import { z } from "zod";
import { DocumentError } from "../../shared/document/model.ts";
import {
  type BookedOrder,
  isDay,
  MAX_CONTACT,
  MAX_CUSTOMER,
  MAX_ORDER_NAME,
  MAX_ORDER_NOTE,
  MAX_PRICE,
  MAX_QUANTITY,
  ORDER_STATES,
  type Run,
} from "../../shared/orders/book.ts";
import type { OrderChanges } from "../../shared/orders/change.ts";
import { workText } from "../../shared/orders/job-values.ts";
import {
  dayOf,
  dueWord,
  fileTitle,
  listedOrders,
  ORDER_FILTERS,
  type OrderRow,
  orderRows,
} from "../../shared/orders/list.ts";
import { shownRuns } from "../../shared/orders/runs.ts";
import {
  askToDelete,
  type OrdersHost,
  type Tool,
  tool,
  type Workspace,
} from "./workspace.ts";

/** How many orders an answer lists unless told, and how many files that went to xTool Studio one order names. */
const LISTED = 50;
const RUNS = 12;

/** The orders of the app; a DocumentError for a client without them. */
function ordersOf(workspace: Workspace): OrdersHost {
  if (!workspace.orders) {
    throw new DocumentError("This client has no orders.");
  }
  return workspace.orders;
}

/** The order named, else the one of the project that shows. */
function orderOf(orders: OrdersHost, ref: string | undefined): BookedOrder {
  const order =
    ref === undefined
      ? orders.book.orderOf(orders.projectFile())
      : orders.book.find(ref);
  if (!order) {
    throw new DocumentError(
      "The project that shows belongs to no order: name one of list_orders, or add one with add_order.",
    );
  }
  return order;
}

const orderInput = z
  .string()
  .min(1)
  .max(80)
  .optional()
  .describe(
    "The number of the order, such as 12, or its id; the order of the project that shows without it",
  );

/** The fields that a new order and a change share. */
const fields = {
  customer: z
    .string()
    .max(MAX_CUSTOMER)
    .optional()
    .describe("The customer's name"),
  contact: z
    .string()
    .max(MAX_CONTACT)
    .optional()
    .describe(
      "How to reach the customer, as free text; only what the user gave for it",
    ),
  due: z
    .string()
    .refine(isDay, "A day such as 2026-12-24")
    .nullable()
    .optional()
    .describe("The day it is due, such as 2026-12-24; null for none"),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).optional(),
  price: z
    .number()
    .min(0)
    .max(MAX_PRICE / 100)
    .nullable()
    .optional()
    .describe(
      "The price of the whole order in the currency of the settings, such as 45.5; null for none. quote_price reckons one",
    ),
  paid: z.boolean().optional(),
  note: z.string().max(MAX_ORDER_NOTE).optional(),
  state: z.enum(ORDER_STATES).optional(),
};

/** The changes that a call gives, its price in cents. */
function changesOf({
  price,
  ...rest
}: {
  readonly price?: number | null | undefined;
} & Readonly<Record<string, unknown>>): OrderChanges {
  return {
    ...(Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    ) as OrderChanges),
    ...(price === undefined
      ? {}
      : { price: price === null ? null : Math.round(price * 100) }),
  };
}

/** An order as an agent reads it in a list, without contact data and pictures. */
function rowEntry(order: OrderRow, today: string) {
  const { number, name, customer, due, quantity, price, paid, state } = order;
  const word = dueWord(order, today);
  return {
    order: number,
    title: name,
    ...(customer ? { customer } : {}),
    state,
    ...(due ? { due } : {}),
    ...(word === "late" || word === "today" || word === "soon"
      ? { dueIs: word }
      : {}),
    quantity,
    ...(price === undefined ? {} : { price: price / 100 }),
    paid,
    ...(order.project ? { project: order.project } : {}),
    ...(order.ran ? { lastRan: order.ran } : {}),
    ...(order.contact ? { hasContact: true } : {}),
  };
}

/** A file that went to xTool Studio, with its values as they read. */
function runEntry(run: Run) {
  return {
    run: run.id,
    file: fileTitle(run.file.here),
    device: run.device,
    plate: run.plate + 1,
    opened: run.opened,
    ...(run.ran ? { ran: run.ran } : {}),
    ...(run.edited ? { changedInXtoolStudio: true } : {}),
    ...(run.material ? { material: run.material.name } : {}),
    values: run.values.map((work) => workText(work, run.device, "en")),
  };
}

/** An order as an agent reads it alone. */
function orderEntry(orders: OrdersHost, order: BookedOrder, contact = false) {
  const row = orderRows(orders.book.list()).find(
    ({ id }) => id === order.id,
  ) as OrderRow;
  const runs = shownRuns(order);
  return {
    ...rowEntry(row, dayOf(new Date())),
    created: order.created,
    currency: orders.currency(),
    ...(order.note ? { note: order.note } : {}),
    ...(contact && order.contact ? { contact: order.contact } : {}),
    runs: runs.slice(0, RUNS).map(runEntry),
    ...(runs.length > RUNS ? { olderRuns: runs.length - RUNS } : {}),
  };
}

export const ORDER_TOOLS: readonly Tool[] = [
  tool({
    name: "list_orders",
    title: "List the orders",
    description:
      "The user's orders (Aufträge) of the workshop, those late or due soon first: each with its number, its title, the customer's name, its state (offer, approved, making, done, delivered), the day it is due and how it stands to it (dueIs: late, today, soon), its quantity, its price, whether it is paid, its project and when a file of it last ran. The contact data of a customer is left out: hasContact says where there is some, which get_order gives where the user's request needs it.",
    input: {
      filter: z
        .enum([...ORDER_FILTERS, "late"])
        .default("open")
        .describe(
          "open: not handed over yet; late: open and past their day; a state; unpaid; or all",
        ),
      search: z
        .string()
        .max(200)
        .default("")
        .describe(
          "Words of the number, the title, the customer, the note or the project",
        ),
      limit: z.number().int().min(1).max(200).default(LISTED),
    },
    readOnly: true,
    run: (workspace, { filter, search, limit }) => {
      const orders = ordersOf(workspace);
      const today = dayOf(new Date());
      const found = listedOrders(
        orderRows(orders.book.list()),
        filter === "late" ? "open" : filter,
        search,
      ).filter(
        (order) => filter !== "late" || dueWord(order, today) === "late",
      );
      const here = orders.book.orderOf(orders.projectFile());
      return {
        today,
        currency: orders.currency(),
        count: found.length,
        orders: found.slice(0, limit).map((order) => rowEntry(order, today)),
        ...(here ? { ofThisProject: orders.book.number(here) } : {}),
      };
    },
  }),
  tool({
    name: "get_order",
    title: "Read an order",
    description:
      "One order with its note and the files that went to xTool Studio for it, the newest first: each with its device, its plate, the material and the values of each layer, and with ran where the user marked that it ran. The contact data of the customer comes only with contact: true, which you give only where the user's request needs it, such as a letter to the customer.",
    input: {
      order: orderInput,
      contact: z
        .boolean()
        .default(false)
        .describe("Whether the contact data of the customer comes along"),
    },
    readOnly: true,
    run: (workspace, { order, contact }) => {
      const orders = ordersOf(workspace);
      return orderEntry(orders, orderOf(orders, order), contact);
    },
  }),
  tool({
    name: "add_order",
    title: "Add an order",
    description:
      "Adds an order to the user's list, for the project that shows unless project is false: Promptline saves the project first where it has no file, asking the user where, and keeps a small picture of the design. Each file that goes to xTool Studio from that project is noted with the order from then on. Give what the user said and leave the rest away: never make a customer, a day or a price up. Returns its number.",
    input: {
      title: z
        .string()
        .min(1)
        .max(MAX_ORDER_NAME)
        .describe("What is made, such as Door sign Muster"),
      ...fields,
      project: z
        .boolean()
        .default(true)
        .describe("Whether it belongs to the project that shows"),
    },
    readOnly: false,
    run: async (workspace, { title, project, ...rest }) => {
      const orders = ordersOf(workspace);
      const place = project ? await orders.saved() : null;
      const picture = project ? await orders.picture() : undefined;
      const order = orders.book.add({
        ...changesOf(rest),
        name: title,
        ...(place ? { project: orders.book.place(place) } : {}),
        ...(picture ? { picture } : {}),
      });
      return orderEntry(orders, order);
    },
  }),
  tool({
    name: "update_order",
    title: "Change an order",
    description:
      "Changes an order: its title, its customer, its state, the day it is due, its quantity, its price, whether it is paid, its note, or its project, which project: current sets to the one that shows, with a new picture of the design. note replaces the note, so give the old one with what comes to it. An order of the user is no invoice, and Promptline keeps no books: say so where they ask for one.",
    input: {
      order: orderInput,
      title: z.string().min(1).max(MAX_ORDER_NAME).optional(),
      ...fields,
      project: z
        .enum(["current", "none"])
        .optional()
        .describe("The project that shows, or none"),
    },
    readOnly: false,
    run: async (workspace, { order, title, project, ...rest }) => {
      const orders = ordersOf(workspace);
      const { id } = orderOf(orders, order);
      const place = project === "current" ? await orders.saved() : null;
      const picture = place ? await orders.picture() : undefined;
      return orderEntry(
        orders,
        orders.book.change(id, {
          ...changesOf(rest),
          ...(title === undefined ? {} : { name: title }),
          ...(place ? { project: orders.book.place(place) } : {}),
          ...(project === "none" ? { project: null } : {}),
          ...(picture ? { picture } : {}),
        }),
      );
    },
  }),
  tool({
    name: "mark_run",
    title: "Note which file ran",
    description:
      "Notes that a file of an order that went to xTool Studio really ran on the machine, as the user says, with what it holds now, as they may have changed its values there: the newest one opened, unless run names another of get_order. With ran: false it takes that back, of the one that ran last. Only on the user's word: opening a file doesn't mean that it ran.",
    input: {
      order: orderInput,
      run: z
        .string()
        .max(80)
        .optional()
        .describe("The id of the file, as get_order names it"),
      ran: z.boolean().default(true),
    },
    readOnly: false,
    run: async (workspace, { order, run, ran }) => {
      const orders = ordersOf(workspace);
      const noted = await orders.book.ran(orderOf(orders, order).id, run, ran);
      return {
        order: orders.book.number(noted.order),
        title: noted.order.name,
        ...runEntry(noted.run),
      };
    },
  }),
  tool({
    name: "make_again",
    title: "Make what ran once more",
    description:
      "Opens exactly the file that ran for an order in xTool Studio once more, with the values that it ran with, where it is still the very same, and its project in Promptline once you are done. Where several plates ran, it answers choose with them, and run takes the id of one. changed or missing says that the file isn't the one that ran any more, or is gone: tell the user, with the values that ran; with anyway it opens the changed file, only where they want that, and else open_in_xtool makes a new one from the project. It starts nothing: the user starts the machine in xTool Studio.",
    input: {
      order: orderInput,
      run: z.string().max(80).optional().describe("The id of the file"),
      anyway: z
        .boolean()
        .default(false)
        .describe(
          "Opens a file that was changed since it ran, as the user wants",
        ),
    },
    readOnly: false,
    run: async (workspace, { order: ref, run, anyway }) => {
      const orders = ordersOf(workspace);
      const { id } = orderOf(orders, ref);
      const made = await orders.book.again(id, run, { anyway, later: true });
      if (made.result === "failed") {
        throw new DocumentError(`xTool Studio didn't open it: ${made.why}`);
      }
      const order = {
        result: made.result,
        order: orders.book.number(made.order),
        title: made.order.name,
      };
      if (made.result === "never") {
        return order;
      }
      if (made.result === "choose") {
        return { ...order, runs: made.runs.map(runEntry) };
      }
      return {
        ...order,
        ...runEntry(made.run),
        ...(made.result === "opened"
          ? {
              sameFile: made.same,
              project: made.project,
              design: made.design,
            }
          : {}),
      };
    },
  }),
  tool({
    name: "delete_order",
    title: "Delete an order",
    description:
      "Deletes an order from the user's list for good, on all of their computers that share the library, with what it notes of its files; the project and the files for xTool Studio stay. Promptline asks the user in a window first. Only where the user asked to delete just that order: one that is done stays in the list as delivered.",
    input: {
      order: z.string().min(1).max(80).describe("Its number or its id"),
    },
    readOnly: false,
    run: async (workspace, { order: ref }) => {
      const orders = ordersOf(workspace);
      const order = orders.book.find(ref);
      const number = orders.book.number(order);
      await askToDelete(workspace, `${number} · ${order.name}`);
      orders.book.remove(order.id);
      return { deleted: number, title: order.name };
    },
  }),
];
