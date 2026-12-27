/** What the stock and the page to approve take from an order: how often its drawing was made, its name in a booking, and the fields it fills in. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Document } from "../src/shared/document/model.ts";
import { type BookedOrder, orderFrom } from "../src/shared/orders/book.ts";
import {
  approvalStart,
  bookedFor,
  orderWhy,
  timesMade,
  typedCents,
} from "../src/shared/orders/for-job.ts";
import { bookOut } from "../src/shared/stock/book-out.ts";
import { drawing, NOW, part, record, words } from "./stock-scenes.ts";

const run = (plate: number, more: object = {}) => ({
  id: `run-${plate}-${JSON.stringify(more)}`,
  file: { here: "C:\\Work\\Sign.xs" },
  hash: "ab12",
  plate,
  name: "Sign",
  device: "X1",
  opened: NOW,
  ran: NOW,
  values: [],
  ...more,
});

const order = (more: Partial<BookedOrder> = {}): BookedOrder => ({
  ...(orderFrom({
    id: "one",
    number: 12,
    name: "20 coasters",
    created: NOW,
  }) as BookedOrder),
  ...more,
});

const parts = [part("a", 3, 3, 60, 40)];

/** A drawing on so many plates, each one of a blank of 100 mm. */
const onBlanks = (plates: number): Document => {
  const made = drawing(
    Array.from({ length: plates }, (_, at) =>
      part(`p${at}`, at * 1000 + 10, 10, 20, 20),
    ),
    { plates },
  );
  return {
    ...made,
    blank: {
      id: "slate",
      name: "Slate",
      kind: "flat",
      width: made.artboard.width,
      height: made.artboard.height,
    },
  };
};

describe("what an order says to the other parts", () => {
  it("is how many times its drawing was made: once at least, else as often as a plate ran", () => {
    assert.equal(timesMade(order(), drawing(parts)), 1);
    const runs = [
      run(0),
      run(0, { opened: "2026-12-28T10:00:00.000Z" }),
      run(1),
      // Opened, yet nobody said that it ran.
      run(1, { ran: undefined }),
      // The steps of a plate for two devices are one time together.
      run(2, { part: { step: "c1" } }),
      run(2, { part: { step: "x1" } }),
    ] as unknown as BookedOrder["runs"];
    assert.equal(timesMade(order({ runs }), drawing(parts)), 2);
  });

  it("is the pieces of the order where each plate is a blank, whatever ran", () => {
    const one = onBlanks(1);
    const stock = [
      record({
        id: "slates",
        kind: "blank",
        blank: { id: "slate", name: "Slate" },
        count: 30,
      }),
    ];
    const taken = (document: Document, quantity: number) => {
      const times = timesMade(order({ quantity }), document);
      return bookOut(document, stock, { library: words.library, times })
        .lines[0]?.count;
    };
    assert.equal(taken(one, 20), 20);
    // A set of three drawn once each, and seven pieces ordered, are seven.
    assert.equal(taken(onBlanks(3), 7), 7);
    // More blanks drawn than the order says pieces: what is drawn counts.
    assert.equal(taken(onBlanks(3), 1), 3);
  });

  it("names a booking by the order, so that it is asked about once only", () => {
    const why = orderWhy("No. 12", order());
    assert.equal(why, "No. 12 · 20 coasters");
    assert.equal(
      orderWhy("No. 12", order({ name: "x".repeat(200) })).length,
      80,
    );
    const booked = record({ bookings: [{ at: NOW, by: -1, count: 4, why }] });
    assert.equal(bookedFor([record(), booked], why), true);
    assert.equal(bookedFor([record(), booked], "No. 1 · 20 coasters"), false);
    // What it took is used up and gone, or the user wrote another name: the order knows.
    assert.equal(bookedFor([record()], why, order({ booked: NOW })), true);
    assert.equal(bookedFor([record()], why, order()), false);
  });

  it("fills in the page to approve, with the price as the language writes it", () => {
    assert.equal(typedCents(4950, "de"), "49,50");
    assert.equal(typedCents(4950, "en"), "49.50");
    assert.deepEqual(approvalStart(order(), "de"), {
      title: "20 coasters",
      customer: "",
      quantity: "1",
      price: "",
      own: "",
      due: "",
    });
    assert.deepEqual(
      approvalStart(
        order({
          customer: "Muster",
          quantity: 20,
          price: 9900,
          due: "2026-12-30",
        }),
        "de",
      ),
      {
        title: "20 coasters",
        customer: "Muster",
        quantity: "20",
        price: "own",
        own: "99,00",
        due: "2026-12-30",
      },
    );
  });
});
