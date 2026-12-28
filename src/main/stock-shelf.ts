/**
 * The shelf of the stock as those who write it take it, the window, an agent and an order
 * that is done, and what a booking makes of it.
 */
import { randomUUID } from "node:crypto";
import type { Booked } from "../shared/stock/book-out.ts";
import type { StockRecord } from "../shared/stock/stock-record.ts";
import type { RecordStore } from "./library/record-store.ts";

/** What they take of the shelf of the stock. */
export type StockShelf = Pick<
  RecordStore<StockRecord>,
  "list" | "find" | "save" | "remove"
>;

/** Writes what a booking makes of the stock, each new offcut with an id of its own; the offcuts kept. */
export function keepBooked(
  stock: StockShelf,
  { changed, gone, offcuts }: Booked,
): StockRecord[] {
  for (const record of changed) {
    stock.save(record);
  }
  for (const { id } of gone) {
    stock.remove(id);
  }
  return offcuts.map((offcut) => stock.save({ ...offcut, id: randomUUID() }));
}
