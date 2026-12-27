/**
 * The price of a job: the material that its parts take, the box around them on the
 * sheet of each plate, or the blank that the drawing is for, the time that the laser runs
 * at the rate of an hour of the machine, the setup once per order, and a markup on all of
 * it, for one piece and for a quantity.
 * Where the O1 prints or the C1 cuts any of it, the time is that of each step on its
 * device, and the ink of the O1 counts as well (device-cost.ts).
 */
import { DEFAULT_SETTINGS } from "../settings.ts";
import { boxSeen } from "./check.ts";
import {
  bySteps,
  DEFAULT_INK_PRICES,
  type InkPrices,
  stepCosts,
} from "./device-cost.ts";
import { boxAround } from "./dimension.ts";
import { blankOn } from "./document-blank.ts";
import { stockSquareMetre } from "./document-stock.ts";
import { jobTime } from "./job.ts";
import { outlineLength } from "./length.ts";
import { outlineBox } from "./measure.ts";
import {
  backAt,
  type Document,
  type Id,
  platesOf,
  withoutHelpers,
} from "./model.ts";
import { plateOf } from "./plate-objects.ts";
import { plateDocument } from "./plates.ts";

/**
 * What a job costs: an hour of the machine, the setup of an order, a m² of material, all
 * in €, and the markup in percent; the prices of the inks of the O1 where they are
 * given, else those that xTool Studio starts with.
 */
export interface Rates extends Partial<InkPrices> {
  readonly hourlyRate: number;
  readonly setupCost: number;
  readonly materialPrice: number;
  readonly margin: number;
}

/** What one device takes of a piece: its time in seconds and what it costs in €, its ink included. */
export interface DevicePrice {
  /** The device, by the id of its machine, such as o1, x1 or c1. */
  readonly device: string;
  readonly seconds: number;
  /** What its time and its ink cost, and its ink alone. */
  readonly cost: number;
  readonly ink: number;
}

/** The rates as a new installation starts with them, for a small workshop. */
export const DEFAULT_RATES: Rates = {
  hourlyRate: DEFAULT_SETTINGS.hourlyRate,
  setupCost: DEFAULT_SETTINGS.setupCost,
  materialPrice: DEFAULT_SETTINGS.materialPrice,
  margin: DEFAULT_SETTINGS.margin,
  ...DEFAULT_INK_PRICES,
};

/** The prices of the inks of rates: those given, else those that xTool Studio starts with. */
export function inkPrices(rates: Partial<InkPrices>): InkPrices {
  return {
    colorInkPrice: rates.colorInkPrice ?? DEFAULT_INK_PRICES.colorInkPrice,
    whiteInkPrice: rates.whiteInkPrice ?? DEFAULT_INK_PRICES.whiteInkPrice,
    flexibleWhiteInkPrice:
      rates.flexibleWhiteInkPrice ?? DEFAULT_INK_PRICES.flexibleWhiteInkPrice,
    varnishInkPrice:
      rates.varnishInkPrice ?? DEFAULT_INK_PRICES.varnishInkPrice,
  };
}

/** The most pieces that a price is reckoned for. */
export const MAX_QUANTITY = 100_000;

/** The price of a job in €, each part of it, of a quantity of pieces. */
export interface Price {
  readonly quantity: number;
  /** The area of the boxes around the parts of each plate, in mm², and the time of the laser of a piece, in seconds. */
  readonly area: number;
  readonly seconds: number;
  /** What a piece costs in material and in time of the laser, or of all its devices, and the setup of the order. */
  readonly material: number;
  readonly laser: number;
  readonly setup: number;
  /** What the ink of the O1 costs of a piece; 0 where nothing is printed. */
  readonly ink: number;
  /**
   * What each device takes of a piece, in the order that they first make something,
   * where the O1 or the C1 makes any of it; none where a laser makes all.
   */
  readonly devices?: readonly DevicePrice[];
  /** The markup on all of it, in %. */
  readonly margin: number;
  /** All of it with the markup, and that of a piece. */
  readonly total: number;
  readonly each: number;
}

/** What the parts of a document take of their material: an area in mm², on so many plates. */
interface PartsArea {
  readonly area: number;
  readonly plates: number;
}

/** What the parts of each document take, which never changes once made. */
const areas = new WeakMap<Document, PartsArea | null>();

/**
 * The area of the material of a document in mm², of the box around what the machine
 * makes on each plate: no helper, no hidden layer, no layer without a process; null where
 * it makes nothing. A box around all plates would count the space between them. A back
 * is made of the material of its front, so it takes none of its own.
 */
function partsArea(document: Document): PartsArea | null {
  const made = withoutHelpers(document);
  const byPlate = new Map<number, Id[]>();
  for (const layer of made.layers) {
    if (!layer.visible || layer.process === "none") {
      continue;
    }
    for (const id of layer.objects) {
      const plate = plateOf(made, id);
      const ids = byPlate.get(plate);
      if (ids) {
        ids.push(id);
      } else {
        byPlate.set(plate, [id]);
      }
    }
  }
  const boxes = [...byPlate].flatMap(([plate, ids]) => {
    const box =
      backAt(made, plate) && byPlate.has(plate - 1)
        ? null
        : boxAround(made, ids);
    return box ? [box] : [];
  });
  return boxes.length === 0
    ? null
    : {
        area: boxes.reduce((area, box) => area + box.width * box.height, 0),
        plates: boxes.length,
      };
}

/**
 * The price of each document for the rates and the quantity asked last: the inspector
 * asks it at every paint, and a drawing of several devices reckons each step anew.
 */
const prices = new WeakMap<Document, { asked: string; price: Price | null }>();

/** The price of a quantity of the document's parts; null where nothing is made. */
export function priceOf(
  document: Document,
  rates: Rates,
  quantity: number,
): Price | null {
  // The rates alone, as the window passes all of its settings for them.
  const asked = JSON.stringify([
    rates.hourlyRate,
    rates.setupCost,
    rates.materialPrice,
    rates.margin,
    inkPrices(rates),
    quantity,
  ]);
  const known = prices.get(document);
  if (known?.asked === asked) {
    return known.price;
  }
  const price = priceAnew(document, rates, quantity);
  prices.set(document, { asked, price });
  return price;
}

/**
 * Works out what the frame and the price of a selection of all objects of a drawing ask of
 * each, and a move of all of them, an object for each step of what it returns: Select All
 * and the first move after it held up the window for them, half a second at 10,000 objects.
 */
export function* measuredAhead(document: Document): Generator<undefined, void> {
  for (const object of Object.values(document.objects)) {
    outlineBox(object);
    // The box of an object that has none yet, as one just moved, comes from its path data,
    // which is read here for it and kept: the thread that read the project told the boxes
    // of the objects alone.
    boxSeen({ ...object });
    yield;
  }
}

/**
 * Works out what the price of a drawing asks of each of its objects, an object for each
 * step of what it returns, so that the window goes on between them: for a drawing of
 * 10,000 objects that was just opened, the price held it up for most of a second.
 */
export function* pricedAhead(document: Document): Generator<undefined, void> {
  yield* measuredAhead(document);
  for (let at = 0; at < platesOf(document); at += 1) {
    for (const object of Object.values(plateDocument(document, at).objects)) {
      boxSeen(object);
      outlineLength(object);
      yield;
    }
  }
}

/** The price of a quantity of the document's parts, reckoned. */
function priceAnew(
  document: Document,
  rates: Rates,
  quantity: number,
): Price | null {
  if (!areas.has(document)) {
    areas.set(document, partsArea(document));
  }
  const parts = areas.get(document) as PartsArea | null;
  if (!parts) {
    return null;
  }
  const { area, plates } = parts;
  const pieces = Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));
  const devices = bySteps(document) ? devicePrices(document, rates) : undefined;
  const seconds = devices
    ? devices.reduce((sum, device) => sum + device.seconds, 0)
    : jobTime(document).seconds;
  // A drawing for a blank takes one on each plate, by what it costs; any other its area, by
  // what the sheet of the stock that it is cut from cost where that is known.
  const blank = blankOn(document)?.price;
  const material = blank
    ? plates * blank
    : (area / 1_000_000) * (stockSquareMetre(document) ?? rates.materialPrice);
  const laser = (seconds / 3600) * rates.hourlyRate;
  const ink = (devices ?? []).reduce((sum, device) => sum + device.ink, 0);
  const cost = rates.setupCost + pieces * (material + laser + ink);
  const total = cost * (1 + rates.margin / 100);
  return {
    quantity: pieces,
    area,
    seconds,
    material,
    laser,
    setup: rates.setupCost,
    ink,
    ...(devices ? { devices } : {}),
    margin: rates.margin,
    total,
    each: total / pieces,
  };
}

/** What each device takes of a piece, its steps together, in the order that they first make something. */
export function devicePrices(document: Document, rates: Rates): DevicePrice[] {
  const prices = inkPrices(rates);
  const by = new Map<string, DevicePrice>();
  for (const step of stepCosts(document, rates.hourlyRate, prices)) {
    const { device } = step.step;
    const known = by.get(device) ?? { device, seconds: 0, cost: 0, ink: 0 };
    by.set(device, {
      device,
      seconds: known.seconds + step.seconds,
      cost: known.cost + step.time + step.inkCost,
      ink: known.ink + step.inkCost,
    });
  }
  return [...by.values()];
}
