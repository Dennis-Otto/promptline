/**
 * The price of a job: the material that its parts take, the box around them on the
 * sheet, the time that the laser runs at the rate of an hour of the machine, the
 * setup once per order, and a markup on all of it, for one piece and for a quantity.
 */
import { DEFAULT_SETTINGS } from "../settings.ts";
import { boxAround } from "./dimension.ts";
import { jobTime } from "./job.ts";
import { type Document, withoutHelpers } from "./model.ts";

/** What a job costs: an hour of the machine, the setup of an order, a m² of material, all in €, and the markup in percent. */
export interface Rates {
  readonly hourlyRate: number;
  readonly setupCost: number;
  readonly materialPrice: number;
  readonly margin: number;
}

/** The rates as a new installation starts with them, for a small workshop. */
export const DEFAULT_RATES: Rates = {
  hourlyRate: DEFAULT_SETTINGS.hourlyRate,
  setupCost: DEFAULT_SETTINGS.setupCost,
  materialPrice: DEFAULT_SETTINGS.materialPrice,
  margin: DEFAULT_SETTINGS.margin,
};

/** The most pieces that a price is reckoned for. */
export const MAX_QUANTITY = 100_000;

/** The price of a job in €, each part of it, of a quantity of pieces. */
export interface Price {
  readonly quantity: number;
  /** The area of the box around the parts, in mm², and the time of the laser of a piece, in seconds. */
  readonly area: number;
  readonly seconds: number;
  /** What a piece costs in material and in time of the laser, and the setup of the order. */
  readonly material: number;
  readonly laser: number;
  readonly setup: number;
  /** All of it with the markup, and that of a piece. */
  readonly total: number;
  readonly each: number;
}

type Box = ReturnType<typeof boxAround>;

/** The box around the parts of each document, which never changes once made. */
const boxes = new WeakMap<Document, Box>();

/** The box around what the machine makes of a document: no helper, no hidden layer, no layer without a process. */
function partsBox(document: Document): Box {
  const made = withoutHelpers(document);
  const ids = made.layers
    .filter((layer) => layer.visible && layer.process !== "none")
    .flatMap((layer) => layer.objects);
  return boxAround(made, ids);
}

/** The price of a quantity of the document's parts; null where nothing is made. */
export function priceOf(
  document: Document,
  rates: Rates,
  quantity: number,
): Price | null {
  if (!boxes.has(document)) {
    boxes.set(document, partsBox(document));
  }
  const box = boxes.get(document) as Box;
  if (!box) {
    return null;
  }
  const pieces = Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));
  const area = box.width * box.height;
  const seconds = jobTime(document).seconds;
  const material = (area / 1_000_000) * rates.materialPrice;
  const laser = (seconds / 3600) * rates.hourlyRate;
  const cost = rates.setupCost + pieces * (material + laser);
  const total = cost * (1 + rates.margin / 100);
  return {
    quantity: pieces,
    area,
    seconds,
    material,
    laser,
    setup: rates.setupCost,
    total,
    each: total / pieces,
  };
}
