/**
 * The user's stock: the sheets of a material that they have, how many there are of each of
 * their blanks, and the offcuts that jobs left, each with its real outline, so that the next
 * small job takes one of them before a new sheet. What a file or a call gives is taken
 * leniently: a detail that is wrong goes, and a record without what it is of is none. Plain
 * functions, so that the window, the chat and the computers that share the library reckon
 * alike.
 */
import {
  type BlankRecord,
  blankSize,
  namedOne,
  shapeFrom,
} from "../blanks/blank-record.ts";
import { zoneArea } from "../document/bed.ts";
import {
  type BlankShape,
  MAX_BLANK_NAME,
  MAX_BLANK_PRICE,
  MAX_BLANK_SIDE,
  MAX_BLANK_THICKNESS,
} from "../document/document-blank.ts";
import type { Material } from "../document/materials.ts";
import {
  type DocumentMaterial,
  documentMaterialProblem,
} from "../document/model.ts";
import { type Bounds, boundsOf } from "../document/region.ts";
import { formatNumber, type Locale, textOf } from "../i18n.ts";

/** What the stock holds: sheets, blanks by their number, and offcuts, each one of its own. */
export const STOCK_KINDS = ["sheet", "blank", "offcut"] as const;
export type StockKind = (typeof STOCK_KINDS)[number];

/** A booking of a record: when, how many came or went, how many there were then, and what for. */
export interface StockBooking {
  /** An ISO time. */
  readonly at: string;
  readonly by: number;
  readonly count: number;
  readonly why?: string | undefined;
}

/** A record of the stock. */
export interface StockRecord {
  readonly id: string;
  readonly kind: StockKind;
  /** A name of its own; without one it goes by its material or its blank. */
  readonly name?: string | undefined;
  /** What a sheet or an offcut is of, in the library of materials. */
  readonly material?: DocumentMaterial | undefined;
  /** The blank that a count is of, by its id on the shelf and its name there. */
  readonly blank?: { readonly id: string; readonly name: string } | undefined;
  /** The size of a sheet, or of the box of an offcut, in mm; 0 for a count of blanks. */
  readonly width: number;
  readonly height: number;
  readonly thickness?: number | undefined;
  /** The outline of an offcut that is no rectangle, in mm from the corner of its box. */
  readonly outline?: BlankShape | undefined;
  /** How many there are: whole ones, and always 1 of an offcut. */
  readonly count: number;
  /** The lowest number that is fine; below it, it is time to buy again. */
  readonly least?: number | undefined;
  /** What a sheet cost, or what an offcut is worth, in the currency of the settings; a blank has its own. */
  readonly price?: number | undefined;
  /** Where it lies, such as "Shelf 2". */
  readonly place?: string | undefined;
  /** Since when it lies there, as an ISO time. */
  readonly since?: string | undefined;
  /** The last bookings, the newest first. */
  readonly bookings?: readonly StockBooking[] | undefined;
}

/** The most of one record, and the most characters of where it lies and of what a booking was for. */
export const MAX_COUNT = 100_000;
export const MAX_PLACE = 60;
export const MAX_WHY = 80;

/** How many of its last bookings a record keeps. */
export const KEPT_BOOKINGS = 20;

const hundredth = (value: number) => Math.round(value * 100) / 100;

const within = (value: unknown, least: number, most: number): value is number =>
  typeof value === "number" && value >= least && value <= most;

const words = (raw: unknown, most: number): string | undefined =>
  (typeof raw === "string" ? raw.trim().slice(0, most).trim() : "") ||
  undefined;

const time = (raw: unknown): string | undefined =>
  typeof raw === "string" && !Number.isNaN(Date.parse(raw))
    ? new Date(raw).toISOString()
    : undefined;

/** The bookings of a record that are right, as many as it keeps. */
function bookingsFrom(raw: unknown): StockBooking[] {
  return (Array.isArray(raw) ? raw : [])
    .flatMap((each: unknown): StockBooking[] => {
      const given = (each ?? {}) as Record<string, unknown>;
      const at = time(given.at);
      const why = words(given.why, MAX_WHY);
      return at &&
        within(given.by, -MAX_COUNT, MAX_COUNT) &&
        within(given.count, 0, MAX_COUNT)
        ? [
            {
              at,
              by: Math.round(given.by),
              count: Math.round(given.count),
              ...(why ? { why } : {}),
            },
          ]
        : [];
    })
    .slice(0, KEPT_BOOKINGS);
}

/** The size of a sheet or of an offcut, with the outline of one that is no rectangle; null where it has none. */
function sizeFrom(
  kind: StockKind,
  raw: Record<string, unknown>,
): Pick<StockRecord, "width" | "height" | "outline"> | null {
  const shape = kind === "offcut" ? shapeFrom(raw.outline) : undefined;
  if (shape && zoneArea(shape) >= 1) {
    return cornered(shape);
  }
  const { width, height } = raw;
  return within(width, 1, MAX_BLANK_SIDE) && within(height, 1, MAX_BLANK_SIDE)
    ? { width: hundredth(width), height: hundredth(height) }
    : null;
}

/** Whether an outline is just the rectangle of a size. */
function isRectangle(
  shape: BlankShape,
  { x, y, width, height }: Bounds,
): boolean {
  const [loop, ...more] = shape;
  return (
    more.length === 0 &&
    loop?.length === 4 &&
    loop.every(
      ([px, py]) =>
        (Math.abs(px - x) < 0.02 || Math.abs(px - x - width) < 0.02) &&
        (Math.abs(py - y) < 0.02 || Math.abs(py - y - height) < 0.02),
    )
  );
}

/** An outline from the corner of its box, with the size of that; no outline for a plain rectangle. */
export function cornered(
  shape: BlankShape,
): Pick<StockRecord, "width" | "height" | "outline"> {
  const box = boundsOf(shape) as Bounds;
  const size = { width: hundredth(box.width), height: hundredth(box.height) };
  return isRectangle(shape, box)
    ? size
    : {
        ...size,
        outline: shape.map((loop) =>
          loop.map(
            ([x, y]) => [hundredth(x - box.x), hundredth(y - box.y)] as const,
          ),
        ),
      };
}

/**
 * A record of the stock as a file, a call or the window gives it, its wrong details left
 * out; null where its id or its kind is wrong, or it isn't said what it is of or how large.
 */
export function stockFrom(raw: unknown): StockRecord | null {
  const given = (raw ?? {}) as Record<string, unknown>;
  const { id } = given;
  if (
    typeof id !== "string" ||
    !/^[\w-]{1,80}$/.test(id) ||
    !(STOCK_KINDS as readonly unknown[]).includes(given.kind)
  ) {
    return null;
  }
  const kind = given.kind as StockKind;
  const material = given.material as DocumentMaterial | undefined;
  const of = (given.blank ?? {}) as Record<string, unknown>;
  const blank =
    kind === "blank" &&
    typeof of.id === "string" &&
    /^[\w-]{1,80}$/.test(of.id) &&
    words(of.name, MAX_BLANK_NAME)
      ? { id: of.id, name: words(of.name, MAX_BLANK_NAME) as string }
      : undefined;
  const size =
    kind === "blank" ? { width: 0, height: 0 } : sizeFrom(kind, given);
  const known =
    kind !== "blank" && material && !documentMaterialProblem(material)
      ? { id: material.id, name: material.name.trim() }
      : undefined;
  if (!size || !(blank || known)) {
    return null;
  }
  const least =
    kind !== "offcut" && within(given.least, 1, MAX_COUNT)
      ? Math.round(given.least)
      : undefined;
  const details = {
    name: words(given.name, MAX_BLANK_NAME),
    material: known,
    blank,
    thickness:
      kind !== "blank" && within(given.thickness, 0.01, MAX_BLANK_THICKNESS)
        ? hundredth(given.thickness)
        : undefined,
    least,
    price:
      kind !== "blank" && within(given.price, 0.01, MAX_BLANK_PRICE)
        ? hundredth(given.price)
        : undefined,
    place: words(given.place, MAX_PLACE),
    since: time(given.since),
  };
  const bookings = bookingsFrom(given.bookings);
  return {
    id,
    kind,
    ...size,
    count:
      kind === "offcut"
        ? 1
        : within(given.count, 0, MAX_COUNT)
          ? Math.round(given.count)
          : 0,
    ...Object.fromEntries(
      Object.entries(details).filter(([, value]) => value !== undefined),
    ),
    ...(bookings.length > 0 ? { bookings } : {}),
  };
}

/** What the words of a record go by: the user's blanks, the library of materials, and the language. */
export interface StockWords {
  readonly blanks: readonly BlankRecord[];
  readonly library: readonly Material[];
  readonly locale: Locale;
}

/** The blank that a record counts, as the shelf has it; none for a sheet, an offcut and a blank deleted since. */
export function blankOf(
  { blank }: Pick<StockRecord, "blank">,
  blanks: readonly BlankRecord[],
): BlankRecord | undefined {
  return blanks.find((each) => each.id === blank?.id);
}

/**
 * What a record goes by: its own name, that of its blank as the shelf has it now, or of its
 * material as the library names it, and what the record kept of either once that is gone.
 */
export function stockName(
  record: StockRecord,
  { blanks, library, locale }: StockWords,
): string {
  const { name, blank, material } = record;
  return (
    name ??
    blankOf(record, blanks)?.name ??
    library.find((each) => each.id === material?.id)?.name[locale] ??
    ((blank ?? material) as { readonly name: string }).name
  );
}

/** The size of a record as one line, such as "600 × 400 × 3 mm"; of a blank as its shelf says it. */
export function stockSize(
  record: Pick<
    StockRecord,
    "kind" | "width" | "height" | "thickness" | "blank"
  >,
  { blanks, locale }: Pick<StockWords, "blanks" | "locale">,
): string {
  if (record.kind === "blank") {
    const blank = blankOf(record, blanks);
    return blank ? blankSize(blank, locale) : "";
  }
  return `${[record.width, record.height, record.thickness]
    .filter((each) => each !== undefined)
    .map((each) => formatNumber(locale, each))
    .join(" × ")} mm`;
}

/** The area of a sheet or an offcut in mm², its holes left out. */
export function recordArea({
  width,
  height,
  outline,
}: Pick<StockRecord, "width" | "height" | "outline">): number {
  return outline ? zoneArea(outline) : width * height;
}

/**
 * The records in the order that the list shows them: sheets, blanks, offcuts, each by its
 * name and then the smaller first.
 */
export function inOrder(
  records: readonly StockRecord[],
  by: StockWords,
): StockRecord[] {
  return [...records].sort(
    (one, other) =>
      STOCK_KINDS.indexOf(one.kind) - STOCK_KINDS.indexOf(other.kind) ||
      stockName(one, by).localeCompare(stockName(other, by), "de", {
        numeric: true,
      }) ||
      recordArea(one) - recordArea(other),
  );
}

/** The records whose name, kind, size, material or place has each word typed; all of them for nothing typed. */
export function stockFound(
  records: readonly StockRecord[],
  by: StockWords,
  typed: string,
): StockRecord[] {
  const text = textOf(by.locale);
  const sought = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((record) => {
    const all = [
      stockName(record, by),
      text(`stock.kind.${record.kind}`),
      stockSize(record, by),
      record.material?.name,
      record.place,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return sought.every((word) => all.includes(word));
  });
}

/** The record that a name or an id means; null where none or several may be meant. */
export function stockNamed(
  records: readonly StockRecord[],
  by: StockWords,
  named: string,
): StockRecord | null {
  const found = namedOne(
    records.map((record) => ({
      id: record.id,
      name: stockName(record, by),
      record,
    })),
    named,
  );
  return found?.record ?? null;
}

/**
 * A record with another number of it, and what that was for among its last bookings; the
 * same record where the number stays. No number goes below 0 or is of an offcut.
 */
export function counted(
  record: StockRecord,
  count: number,
  at: string,
  why?: string,
): StockRecord {
  const now = Math.min(MAX_COUNT, Math.max(0, Math.round(count)));
  const by = now - record.count;
  if (record.kind === "offcut" || by === 0) {
    return record;
  }
  const said = words(why, MAX_WHY);
  return {
    ...record,
    count: now,
    bookings: [
      { at, by, count: now, ...(said ? { why: said } : {}) },
      ...(record.bookings ?? []),
    ].slice(0, KEPT_BOOKINGS),
  };
}

/** How many of a record are missing to its lowest number; 0 for one that has enough or no lowest number. */
export function missing({ count, least = 0 }: StockRecord): number {
  return Math.max(0, least - count);
}

/** What is to be bought again: the records below their lowest number, in the order of the list. */
export function toBuy(
  records: readonly StockRecord[],
  by: StockWords,
): StockRecord[] {
  return inOrder(
    records.filter((record) => missing(record) > 0),
    by,
  );
}

/**
 * The list of what is to be bought again as plain text, a line each, with the number and the
 * address of a blank at its supplier, to copy into an order or a note.
 */
export function buyingList(
  records: readonly StockRecord[],
  by: StockWords,
): string {
  const text = textOf(by.locale);
  return toBuy(records, by)
    .map((record) => {
      const blank = blankOf(record, by.blanks);
      return [
        `${missing(record)} × ${stockName(record, by)}`,
        stockSize(record, by),
        [blank?.supplier, blank?.article].filter(Boolean).join(" "),
        blank?.link,
        text("stock.buyLeft", {
          count: record.count,
          least: record.least as number,
        }),
      ]
        .filter(Boolean)
        .join(", ");
    })
    .join("\n");
}

/**
 * A record as the user or an agent wants it kept, a new one or in place of another: with the
 * bookings that it has, one more where its number changed by hand, and since when it lies
 * there. A form says with `from` how many there were as it opened, so that what was booked
 * out meanwhile stays booked out. Null where it says too little.
 */
export function recordKept(
  before: StockRecord | null,
  given: unknown,
  at: string,
  from?: number,
): StockRecord | null {
  const record = stockFrom({
    ...(given as object),
    bookings: before?.bookings,
    since: (given as Partial<StockRecord>).since ?? before?.since ?? at,
  });
  return record && before && record.kind === before.kind
    ? counted(
        { ...record, count: before.count },
        before.count + record.count - (from ?? before.count),
        at,
      )
    : record;
}
