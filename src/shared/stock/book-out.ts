/**
 * A job booked out of the stock: from a drawing and its plates, which sheet, offcut or blank
 * it took and how many, and what it left that is worth keeping, as a plan that the user looks
 * at and changes first; then the records as they are after it. Nothing here writes, and
 * nothing is booked by itself: the window and the chat show the plan and wait for a yes.
 */
import { blankPlates } from "../document/document-blank.ts";
import { stockArea, stockOn } from "../document/document-stock.ts";
import type { Material } from "../document/materials.ts";
import {
  backAt,
  bedPlate,
  type Document,
  platesOf,
} from "../document/model.ts";
import { plateCount } from "../document/plate-objects.ts";
import { type Rest, restsOf } from "./rest.ts";
import {
  counted,
  recordArea,
  type StockBooking,
  type StockRecord,
} from "./stock-record.ts";
import { ofMaterial } from "./take-stock.ts";

/** What a job takes out of the stock: of one of some records, the one that fits best first, so many. */
export interface BookLine {
  /** The records that it may have been, of which the user chooses one. */
  readonly records: readonly StockRecord[];
  readonly count: number;
}

/** What booking a job out would change, for the user to look at first. */
export interface BookPlan {
  readonly lines: readonly BookLine[];
  /** What each plate left that is worth keeping, once for each plate. */
  readonly rests: readonly Rest[];
  /** What the drawing took and the stock has no record of: its blank or its material; none where it knows all. */
  readonly unknown?: { readonly name: string } | undefined;
}

/** What booking a drawing out goes by. */
export interface BookAround {
  readonly library: readonly Material[];
  /** How many times the job was made, as an order of several; once unless given. */
  readonly times?: number | undefined;
}

/** The plates that something is made on, a back being the other side of its front. */
function madePlates(document: Document): number[] {
  return Array.from({ length: platesOf(document) }, (_, at) => at).filter(
    (at) => !backAt(document, at) && plateCount(document, at) > 0,
  );
}

/**
 * The sheets that a drawing may be cut from: the one that it was laid onto, then those of its
 * material that a plate of it fits onto, the smallest first, then the others of it.
 */
function sheetsOf(
  document: Document,
  stock: readonly StockRecord[],
  library: readonly Material[],
): StockRecord[] {
  const on = stockOn(document)?.id;
  const { width, height } = document.artboard;
  const covers = (record: StockRecord) =>
    Math.max(record.width, record.height) >= Math.max(width, height) - 1 &&
    Math.min(record.width, record.height) >= Math.min(width, height) - 1;
  const rank = (record: StockRecord) =>
    record.id === on ? 0 : covers(record) ? 1 : 2;
  return stock
    .filter(
      (record) =>
        record.kind === "sheet" &&
        (record.id === on || ofMaterial(document, record, library)),
    )
    .sort(
      (one, other) =>
        rank(one) - rank(other) || recordArea(one) - recordArea(other),
    );
}

/** What booking out a drawing would take from the stock and put back, none of it done yet. */
export function bookOut(
  document: Document,
  stock: readonly StockRecord[],
  { library, times = 1 }: BookAround,
): BookPlan {
  const onBlank = blankPlates(document).filter(
    (at) => plateCount(document, at) > 0,
  );
  const blank = document.blank;
  if (blank && onBlank.length > 0) {
    const records = stock.filter((record) => record.blank?.id === blank.id);
    return {
      lines:
        records.length > 0
          ? [{ records, count: Math.round(onBlank.length * times) }]
          : [],
      rests: [],
      ...(records.length > 0 ? {} : { unknown: { name: blank.name } }),
    };
  }
  const plates = madePlates(document);
  const on = stockOn(document);
  const offcut =
    on?.kind === "offcut" && plates.includes(bedPlate(document))
      ? stock.find((record) => record.id === on.id)
      : undefined;
  const sheets = sheetsOf(document, stock, library);
  // The offcut is one of its own: an order of several took sheets for the others.
  const others = plates.length * times - (offcut ? 1 : 0);
  const material = document.material?.name;
  // An offcut of a material that nobody knows is of no use later.
  const known = material || offcut || sheets.length > 0;
  return {
    lines: [
      ...(offcut ? [{ records: [offcut], count: 1 }] : []),
      ...(sheets.length > 0 && others > 0
        ? [{ records: sheets, count: others }]
        : []),
    ],
    rests: known ? restsOf(document) : [],
    ...(sheets.length === 0 && others > 0 && material
      ? { unknown: { name: material } }
      : {}),
  };
}

/** What the user made of a plan: how many of which record, and which rests go into the stock. */
export interface BookChoice {
  readonly take: readonly { readonly id: string; readonly count: number }[];
  /** The rests to keep, by their plates, and where they lie. */
  readonly keep: readonly {
    readonly plate: number;
    readonly place?: string | undefined;
    /** Whether only the largest rectangle of it is kept, as cut off square. */
    readonly square?: boolean | undefined;
  }[];
  /** What the job was, as the bookings name it. */
  readonly why?: string | undefined;
}

/** What a booking makes of the stock: the records that change, those that are used up, and the new offcuts. */
export interface Booked {
  readonly changed: readonly StockRecord[];
  readonly gone: readonly StockRecord[];
  /** The new offcuts, without an id, which the one who keeps them gives. */
  readonly offcuts: readonly Omit<StockRecord, "id">[];
}

/** What a rest is worth: as much of the price of the sheet or the offcut as it is of its area. */
function worth(rest: Rest, from: StockRecord | undefined): number | undefined {
  const share = from?.price
    ? (from.price * stockArea(rest)) / recordArea(from)
    : 0;
  return share >= 0.01 ? Math.round(share * 100) / 100 : undefined;
}

/**
 * The records of the stock after a job is booked out as the user chose: fewer sheets or
 * blanks, never below 0, the offcut that was used up gone, and each rest that is kept a new
 * offcut of the same material. Records that are gone meanwhile change nothing.
 */
export function booked(
  document: Document,
  stock: readonly StockRecord[],
  { take, keep, why }: BookChoice,
  library: readonly Material[],
  at: string,
): Booked {
  // A record that is named twice goes as often as both say.
  const counts = new Map<string, number>();
  for (const { id, count } of take) {
    counts.set(id, (counts.get(id) ?? 0) + Math.max(0, Math.round(count)));
  }
  const taken = stock.flatMap((record) => {
    const count = counts.get(record.id) ?? 0;
    return count > 0 ? [{ record, count }] : [];
  });
  const changed = taken
    .filter(({ record }) => record.kind !== "offcut")
    .map(({ record, count }) => counted(record, record.count - count, at, why))
    .filter((record) => !stock.includes(record));
  const gone = taken
    .filter(({ record }) => record.kind === "offcut")
    .map(({ record }) => record);
  const [offcut] = gone;
  const sheet = taken.find(({ record }) => record.kind === "sheet")?.record;
  const rests = keep.length > 0 ? restsOf(document) : [];
  const offcuts = keep.flatMap(({ plate, place, square }, named) => {
    // Each plate left one rest, however often it is named.
    const again = keep.findIndex((each) => each.plate === plate) !== named;
    const rest = again ? undefined : rests.find((each) => each.plate === plate);
    // The first plate of an offcut left a piece of it, any other one of a sheet.
    const from =
      offcut && plate === bedPlate(document) ? offcut : (sheet ?? offcut);
    const material = from?.material ?? document.material;
    if (!rest || !material) {
      return [];
    }
    const shape: Rest = square
      ? { plate, ...rest.largest, largest: rest.largest }
      : rest;
    const thickness =
      from?.thickness ??
      library.find((each) => each.id === material.id)?.thickness;
    const price = worth(shape, from);
    const there = place?.trim() || undefined;
    const booking: StockBooking = {
      at,
      by: 1,
      count: 1,
      ...(why?.trim() ? { why: why.trim() } : {}),
    };
    return [
      {
        kind: "offcut" as const,
        material,
        width: shape.width,
        height: shape.height,
        ...(shape.outline ? { outline: shape.outline } : {}),
        ...(thickness ? { thickness } : {}),
        count: 1,
        ...(price ? { price } : {}),
        ...(there ? { place: there } : {}),
        since: at,
        bookings: [booking],
      },
    ];
  });
  return { changed, gone, offcuts };
}
