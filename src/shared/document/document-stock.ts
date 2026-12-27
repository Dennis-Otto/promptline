/**
 * The sheet or the offcut that the parts of a drawing are cut from, as it was in the user's
 * stock when it was taken: what the document keeps of it, so that a quote reckons with what
 * it cost and booking the job out knows where the material came from. An older Promptline
 * reads the file without it.
 */

import type { Locale } from "../i18n.ts";
import { zoneArea } from "./bed.ts";
import {
  type BlankShape,
  blankOn,
  MAX_BLANK_NAME,
  MAX_BLANK_PRICE,
  MAX_BLANK_SIDE,
  shapeProblem,
} from "./document-blank.ts";
import { MATERIALS, type MaterialPrice } from "./materials.ts";
import type { Document } from "./model.ts";

/** What parts can be cut from: a sheet as it was bought, or what was left of one. */
export const STOCK_BASES = ["sheet", "offcut"] as const;
export type StockBase = (typeof STOCK_BASES)[number];

/** What a document keeps of the sheet or the offcut that it is cut from. */
export interface DocumentStock {
  /** The record of the user's stock, by its id. */
  readonly id: string;
  readonly kind: StockBase;
  readonly name: string;
  /** Its size in mm, of an offcut that of its box, as it lies under the drawing. */
  readonly width: number;
  readonly height: number;
  /** The outline of an offcut that is no rectangle, from the corner of its box. */
  readonly outline?: BlankShape | undefined;
  /** The id of its material, whose drawing it is for: another material ends it. */
  readonly material?: string | undefined;
  /** What the sheet cost, or what the offcut is worth, in the currency of the settings. */
  readonly price?: number | undefined;
}

const within = (value: unknown, least: number, most: number): boolean =>
  typeof value === "number" && value >= least && value <= most;

/** Why what a document says of its sheet or offcut is wrong, or null where it is right. */
export function documentStockProblem(raw: unknown): string | null {
  const stock = (raw ?? {}) as Record<string, unknown>;
  if (typeof stock.id !== "string" || !/^[\w-]{1,80}$/.test(stock.id)) {
    return "its id is of 1 to 80 letters, digits, dashes and underscores";
  }
  if (!(STOCK_BASES as readonly unknown[]).includes(stock.kind)) {
    return `its kind is ${STOCK_BASES.join(" or ")}`;
  }
  if (
    typeof stock.name !== "string" ||
    stock.name.trim() === "" ||
    stock.name.length > MAX_BLANK_NAME
  ) {
    return `its name has 1 to ${MAX_BLANK_NAME} characters`;
  }
  if (
    !(
      within(stock.width, 1, MAX_BLANK_SIDE) &&
      within(stock.height, 1, MAX_BLANK_SIDE)
    )
  ) {
    return `its width and height are 1 to ${MAX_BLANK_SIDE} mm`;
  }
  if (stock.material !== undefined && typeof stock.material !== "string") {
    return "its material is the id of one";
  }
  if (stock.price !== undefined && !within(stock.price, 0, MAX_BLANK_PRICE)) {
    return `its price is 0 to ${MAX_BLANK_PRICE}`;
  }
  const problem =
    stock.outline === undefined ? null : shapeProblem(stock.outline);
  return problem && `its outline is wrong: ${problem}`;
}

/**
 * The sheet or the offcut that the drawing is cut from: the one that it keeps, while it is
 * for no blank and of the same material still; null for a drawing of none.
 */
export function stockOn(document: Document): DocumentStock | null {
  const { stock, material } = document;
  return stock &&
    !blankOn(document) &&
    (!stock.material || !material || stock.material === material.id)
    ? stock
    : null;
}

/**
 * What the sheet or the offcut of a drawing goes by in a language: one that goes by its
 * material takes that name in the language, as an agent keeps it in English.
 */
export function stockCalled(
  { name, material }: DocumentStock,
  locale: Locale,
): string {
  const known = MATERIALS.find((each) => each.id === material);
  return known && Object.values(known.name).includes(name)
    ? known.name[locale]
    : name;
}

/** The area of a sheet or an offcut in mm², its holes left out. */
export function stockArea({
  width,
  height,
  outline,
}: Pick<DocumentStock, "width" | "height" | "outline">): number {
  return outline ? zoneArea(outline) : width * height;
}

/** What a m² of what the drawing is cut from costs; null where its price isn't known. */
export function stockSquareMetre(document: Document): number | null {
  const stock = stockOn(document);
  return stock?.price ? stock.price / (stockArea(stock) / 1_000_000) : null;
}

/**
 * How what the drawing is cut from prices its material: a sheet by what it cost, an offcut
 * by the m², as much as it is worth; null where its price isn't known.
 */
export function stockPrice(document: Document): MaterialPrice | null {
  const amount = stockSquareMetre(document);
  const { kind, price, width, height } = stockOn(document) ?? {};
  return amount === null
    ? null
    : kind === "sheet"
      ? {
          per: "sheet",
          amount: price as number,
          width: width as number,
          height: height as number,
        }
      : { per: "m2", amount };
}

/** What an agent reads of the sheet or the offcut that the drawing is cut from, without its points. */
export function stockSeen(document: Document) {
  const stock = stockOn(document);
  if (!stock) {
    return null;
  }
  const { outline, ...rest } = stock;
  return { ...rest, ...(outline ? { outlined: true } : {}) };
}
