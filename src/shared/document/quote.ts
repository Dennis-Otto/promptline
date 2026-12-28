/**
 * The quote of a job: what a piece of the design and an order of pieces cost to make,
 * and what to charge for them, by the figures of the business in the settings and the
 * price of the material in the library. Per plate it takes the material that the
 * plate's parts take and the time of each machine that makes something on it, the
 * ink of the O1 included; per piece the minutes of assembly; once per order the extra
 * minutes of the job, such as setting up, sanding and packing; then the margin on all
 * of it, and the VAT on that. Every amount is in cents, each line rounded to a cent
 * as a quote says it, so that its sums add up. A figure that is missing is never made
 * up: the quote names what it needs instead of a price. Plain functions, so that the
 * window, the chat and the tests reckon the same. docs/xtool-devices.md
 */

import { objectSheets } from "../solid/sheets.ts";
import { zoneArea } from "./bed.ts";
import { boardScanned } from "./board-plate.ts";
import { type InkPrices, stepCosts } from "./device-cost.ts";
import { boxAround } from "./dimension.ts";
import { blankOn } from "./document-blank.ts";
import { stockPrice } from "./document-stock.ts";
import { documentMaterial } from "./look.ts";
import type { Material, MaterialPrice } from "./materials.ts";
import { type Document, type Id, plateNameOf } from "./model.ts";
import { MIN_PIECE_AREA } from "./pieces.ts";
import { plateObjects } from "./plate-objects.ts";
import { MAX_QUANTITY } from "./price.ts";

/**
 * The strip of material that a plate takes around the box of its parts, on each side,
 * in mm: the edge that the laser cuts the parts out of and the offcut too narrow to use.
 */
export const WASTE_MARGIN = 5;

/** The most minutes of assembly that a piece takes, a week of work. */
export const MAX_ASSEMBLY_MINUTES = 10_080;

/** What a machine makes of a plate: its time in seconds and the cost of its ink, which only the O1 lays. */
export interface QuoteMachine {
  /** The machine, by its id, such as x1, c1 or o1; "" for a plate without one. */
  readonly device: string;
  readonly seconds: number;
  /** The ink of the O1, in the currency of the ink prices; 0 for any other. */
  readonly ink: number;
}

/** What a plate of the design takes: the time of each machine, the material and the blanks. */
export interface QuotePlate {
  /** The plate, counted from 0, and its name; "" for none. */
  readonly plate: number;
  readonly name: string;
  readonly machines: readonly QuoteMachine[];
  /** The rectangle of material that its parts take, the waste around them included, in mm. */
  readonly width: number;
  readonly height: number;
  /** Whether its parts would fit on a sheet of that size, each way round, without the waste. */
  readonly parts: { readonly width: number; readonly height: number };
  /**
   * How many blanks it takes, for a material priced by the piece: the outlines traced
   * from blanks on it, else the blanks that the scan of the O1's board under it found,
   * else one.
   */
  readonly blanks: number;
  /**
   * How thick its parts are, in mm, where they are cut from other sheets than the
   * material: the quote reckons them at the price of the material all the same, and says so.
   */
  readonly sheets?: readonly number[];
}

/** The material of the design, as the library names and prices it, or the blank that it is for. */
export interface QuoteMaterial {
  readonly id: string;
  readonly name: { readonly en: string; readonly de: string };
  /** Its price in the library; null where it has none, or the library lacks the material. */
  readonly price: MaterialPrice | null;
}

/** What the design takes, before any figure of the business: its material and each plate that makes something. */
export interface QuoteJob {
  readonly material: QuoteMaterial | null;
  readonly plates: readonly QuotePlate[];
}

/** The blanks that a plate takes, as QuotePlate says. */
function blanksOf(document: Document, at: number): number {
  const traced = plateObjects(document, at).filter(
    (id) => document.objects[id]?.traced === true,
  ).length;
  if (traced > 0) {
    return traced;
  }
  const scanned = boardScanned(document);
  const found =
    scanned?.plate === at
      ? scanned.shapes.filter((shape) => zoneArea(shape) >= MIN_PIECE_AREA)
          .length
      : 0;
  return Math.max(1, found);
}

/**
 * What a design takes, plate by plate: each machine's time and the ink of the O1, by
 * the prices of the inks, and the material of its parts; plates that make nothing are
 * left out, and a back counts with its front, whose material it is made of. The material
 * is that of the drawing, priced as the library has it; a drawing for a blank that has a
 * price takes the blank itself, by the piece, and one laid onto a sheet or an offcut of the
 * stock what that cost.
 */
export function quoteJob(
  document: Document,
  library: readonly Material[],
  inks: InkPrices,
): QuoteJob {
  const id = documentMaterial(document);
  const known = library.find((each) => each.id === id);
  const kept = document.material?.name ?? id;
  const blank = blankOn(document);
  const material: QuoteMaterial | null = blank?.price
    ? {
        id: blank.id,
        name: { en: blank.name, de: blank.name },
        price: { per: "piece", amount: blank.price },
      }
    : id
      ? {
          id,
          name: known ? known.name : { en: kept as string, de: kept as string },
          price: stockPrice(document) ?? known?.price ?? null,
        }
      : null;
  // The machines of each plate, in the order that they first make something on it,
  // and the objects that they make.
  const byPlate = new Map<
    number,
    { machines: Map<string, QuoteMachine>; ids: Id[] }
  >();
  const add = (
    machines: Map<string, QuoteMachine>,
    { device, seconds, ink }: QuoteMachine,
  ) => {
    const had = machines.get(device);
    machines.set(device, {
      device,
      seconds: (had?.seconds ?? 0) + seconds,
      ink: (had?.ink ?? 0) + ink,
    });
  };
  for (const cost of stepCosts(document, 0, inks)) {
    const { plate, device, ids } = cost.step;
    const made = byPlate.get(plate) ?? {
      machines: new Map<string, QuoteMachine>(),
      ids: [],
    };
    byPlate.set(plate, made);
    add(made.machines, { device, seconds: cost.seconds, ink: cost.inkCost });
    made.ids.push(...ids);
  }
  // A back is made of the material of its front, turned over: its time counts with that of
  // the front, and it takes no material of its own.
  for (const { plate } of document.plateBacks ?? []) {
    const [front, back] = [byPlate.get(plate - 1), byPlate.get(plate)];
    if (front && back) {
      for (const machine of back.machines.values()) {
        add(front.machines, machine);
      }
      byPlate.delete(plate);
    }
  }
  const thickness = blank?.thickness ?? known?.thickness ?? null;
  const sheets = objectSheets(document, thickness);
  const plates = [...byPlate]
    .sort(([a], [b]) => a - b)
    .flatMap(([at, made]): QuotePlate[] => {
      const own = new Set(
        made.ids.flatMap((id) => {
          const sheet = sheets.get(id);
          return sheet === undefined || sheet === thickness ? [] : [sheet];
        }),
      );
      // The box of what its machines make, which a step of nothing but empty outlines lacks.
      const box = boxAround(document, [...new Set(made.ids)]);
      return box
        ? [
            {
              plate: at,
              name: plateNameOf(document, at),
              machines: [...made.machines.values()],
              width: box.width + 2 * WASTE_MARGIN,
              height: box.height + 2 * WASTE_MARGIN,
              parts: { width: box.width, height: box.height },
              blanks: blanksOf(document, at),
              ...(own.size > 0
                ? { sheets: [...own].sort((a, b) => a - b) }
                : {}),
            },
          ]
        : [];
    });
  return { material, plates };
}

/** The figures of the business that a quote reckons with, as the settings keep them; null for one not given. */
export interface QuoteRates {
  /** An hour of the machine and of the user's work, in the currency. */
  readonly machineRate: number | null;
  readonly labourRate: number | null;
  /** The minutes of work once per order, such as setting up, sanding and packing. */
  readonly jobMinutes: number | null;
  /** The margin on the costs and the VAT on the net price, in percent. */
  readonly quoteMargin: number | null;
  readonly vatRate: number | null;
  /** The currency, as ISO 4217 names it, such as EUR. */
  readonly currency: string;
}

/** What a quote is asked for: how many pieces, and the minutes of assembly of each. */
export interface QuoteAsk {
  readonly count: number;
  /** The minutes of assembly and finishing of a piece; 0 or null for none. */
  readonly assemblyMinutes: number | null;
}

/** A figure that a quote needs and lacks, by the setting or the thing that gives it. */
export type QuoteNeed =
  | "parts"
  | "material"
  | "materialPrice"
  | "machineRate"
  | "labourRate"
  | "jobMinutes"
  | "quoteMargin"
  | "vatRate";

/** How much material a plate takes: a share of a sheet, an area in m², or blanks. */
export interface QuoteUse {
  readonly per: MaterialPrice["per"];
  /** Sheets (a share of one), m² or pieces. */
  readonly amount: number;
  /** What it costs, in cents; null where the material has no price. */
  readonly cost: number | null;
}

/** A machine of a plate in a quote: its time and what it costs, in cents. */
export interface QuoteMachineLine {
  readonly device: string;
  readonly seconds: number;
  /** The time at the rate of the machine; null where the rate is missing. */
  readonly cost: number | null;
  readonly ink: number;
}

/** A plate of the design in a quote: its material and its machines, of one piece. */
export interface QuotePlateLine {
  readonly plate: number;
  readonly name: string;
  /** The rectangle of material with its waste, in mm. */
  readonly width: number;
  readonly height: number;
  /** Its material; null where the design has none. */
  readonly use: QuoteUse | null;
  /** How thick its parts are where they are of other sheets than the material, as QuotePlate says. */
  readonly sheets?: readonly number[];
  readonly machines: readonly QuoteMachineLine[];
}

/** What an order of so many pieces comes to, in cents. */
export interface QuoteTotals {
  readonly count: number;
  /** What making them costs: the setup once, and each piece. */
  readonly costs: number;
  readonly margin: number;
  /** The price without VAT, the VAT on it, and the price with it. */
  readonly net: number;
  readonly vat: number;
  readonly gross: number;
  /** The price with VAT of a piece. */
  readonly each: number;
}

/** A quote of a design: each line in cents, and the totals of one piece and of the order, or what it needs. */
export interface Quote {
  readonly currency: string;
  readonly count: number;
  readonly material: QuoteMaterial | null;
  readonly plates: readonly QuotePlateLine[];
  /** How long the machines run a piece, all plates together, in seconds. */
  readonly seconds: number;
  /** What a piece costs to make, each part in cents; null where a figure is missing. */
  readonly piece: {
    readonly material: number | null;
    readonly machines: number | null;
    readonly ink: number;
    /** The minutes of assembly of a piece, and their cost. */
    readonly assemblyMinutes: number;
    readonly assembly: number | null;
    readonly total: number | null;
  };
  /** The extra minutes once per order and their cost; null where either is missing. */
  readonly setup: {
    readonly minutes: number | null;
    readonly cost: number | null;
  };
  /** The margin and the VAT in percent, as the settings give them. */
  readonly margin: number | null;
  readonly vat: number | null;
  /** The totals of one piece and of the order; null while the quote needs a figure. */
  readonly one: QuoteTotals | null;
  readonly all: QuoteTotals | null;
  /** What the quote needs and lacks, in the order to give it; none for a whole quote. */
  readonly needs: readonly QuoteNeed[];
}

/**
 * A number of cents rounded to a whole cent, half up as a price is: a product that
 * comes to 12.5 cents as 12.4999… counts as 13.
 */
export function roundCents(cents: number): number {
  return Math.round(Number(cents.toFixed(6)));
}

/** An amount of money in cents, rounded to a whole cent as roundCents does. */
export function toCents(amount: number): number {
  return roundCents(amount * 100);
}

/** The pieces that a quote is for: a whole number from 1 to MAX_QUANTITY. */
export function quoteCount(count: number): number {
  return Number.isFinite(count)
    ? Math.min(MAX_QUANTITY, Math.max(1, Math.round(count)))
    : 1;
}

/** Whether parts of a size fit on a sheet, either way round. */
function fitsOn(
  parts: { readonly width: number; readonly height: number },
  sheet: { readonly width: number; readonly height: number },
): boolean {
  return (
    (parts.width <= sheet.width && parts.height <= sheet.height) ||
    (parts.width <= sheet.height && parts.height <= sheet.width)
  );
}

/**
 * How much of a material a plate takes, and its cost in cents: by the sheet, the share
 * of a sheet that the rectangle with its waste covers, never more than one sheet where
 * the parts fit on one; by the m², that rectangle; by the piece, its blanks. Without a
 * price, the rectangle in m², at no cost known.
 */
export function plateUse(
  plate: QuotePlate,
  price: MaterialPrice | null,
): QuoteUse {
  const area = plate.width * plate.height;
  if (price?.per === "piece") {
    return {
      per: "piece",
      amount: plate.blanks,
      cost: toCents(plate.blanks * price.amount),
    };
  }
  if (price?.per === "sheet") {
    const sheet = price.width * price.height;
    const share = fitsOn(plate.parts, price)
      ? Math.min(1, area / sheet)
      : area / sheet;
    return { per: "sheet", amount: share, cost: toCents(share * price.amount) };
  }
  const m2 = area / 1_000_000;
  return {
    per: "m2",
    amount: m2,
    cost: price ? toCents(m2 * price.amount) : null,
  };
}

/** The sum of amounts in cents; null where any is missing. */
function sum(values: readonly (number | null)[]): number | null {
  return values.some((value) => value === null)
    ? null
    : (values as number[]).reduce((all, value) => all + value, 0);
}

/**
 * What so many pieces come to, from the cost of a piece and of the setup in cents, with
 * the margin and the VAT in percent.
 */
export function quoteTotals(
  count: number,
  piece: number,
  setup: number,
  margin: number,
  vat: number,
): QuoteTotals {
  const costs = setup + count * piece;
  const marginCents = roundCents((costs * margin) / 100);
  const net = costs + marginCents;
  const vatCents = roundCents((net * vat) / 100);
  const gross = net + vatCents;
  return {
    count,
    costs,
    margin: marginCents,
    net,
    vat: vatCents,
    gross,
    each: Math.round(gross / count),
  };
}

/**
 * The quote of a job for a count of pieces, by the figures of the business: each line
 * in cents, the totals of one piece and of all of them with the setup once, or what it
 * needs where a figure is missing. A rate is needed only where something takes it: the
 * rate of work only for minutes of work, that of the machine only for its time.
 */
export function quoteOf(
  job: QuoteJob,
  rates: QuoteRates,
  ask: QuoteAsk,
): Quote {
  const count = quoteCount(ask.count);
  const assemblyMinutes = Math.max(
    0,
    Math.min(MAX_ASSEMBLY_MINUTES, ask.assemblyMinutes ?? 0),
  );
  const price = job.material?.price ?? null;
  const plates = job.plates.map(
    (plate): QuotePlateLine => ({
      plate: plate.plate,
      name: plate.name,
      width: plate.width,
      height: plate.height,
      use: job.material ? plateUse(plate, price) : null,
      ...(plate.sheets ? { sheets: plate.sheets } : {}),
      machines: plate.machines.map((machine) => ({
        device: machine.device,
        seconds: machine.seconds,
        cost:
          rates.machineRate === null
            ? null
            : toCents((machine.seconds / 3600) * rates.machineRate),
        ink: toCents(machine.ink),
      })),
    }),
  );
  const seconds = job.plates
    .flatMap((plate) => plate.machines)
    .reduce((all, machine) => all + machine.seconds, 0);
  const lines = plates.flatMap((plate) => plate.machines);
  const ink = lines.reduce((all, line) => all + line.ink, 0);
  const material = sum(plates.map((plate) => plate.use?.cost ?? null));
  const machines = sum(lines.map((line) => line.cost));
  const labour = (minutes: number) =>
    minutes === 0
      ? 0
      : rates.labourRate === null
        ? null
        : toCents((minutes / 60) * rates.labourRate);
  const assembly = labour(assemblyMinutes);
  const setupCost = rates.jobMinutes === null ? null : labour(rates.jobMinutes);
  const total = sum([material, machines, ink, assembly]);
  const needs: QuoteNeed[] = [
    ...(plates.length === 0 ? (["parts"] as const) : []),
    ...(plates.length > 0 && !job.material ? (["material"] as const) : []),
    ...(plates.length > 0 && job.material && !price
      ? (["materialPrice"] as const)
      : []),
    ...(rates.machineRate === null && seconds > 0
      ? (["machineRate"] as const)
      : []),
    ...(rates.labourRate === null &&
    (assemblyMinutes > 0 || (rates.jobMinutes ?? 1) > 0)
      ? (["labourRate"] as const)
      : []),
    ...(rates.jobMinutes === null ? (["jobMinutes"] as const) : []),
    ...(rates.quoteMargin === null ? (["quoteMargin"] as const) : []),
    ...(rates.vatRate === null ? (["vatRate"] as const) : []),
  ];
  const whole =
    needs.length === 0 &&
    total !== null &&
    setupCost !== null &&
    rates.quoteMargin !== null &&
    rates.vatRate !== null;
  const totals = (pieces: number) =>
    whole
      ? quoteTotals(
          pieces,
          total,
          setupCost,
          rates.quoteMargin as number,
          rates.vatRate as number,
        )
      : null;
  return {
    currency: rates.currency,
    count,
    material: job.material,
    plates,
    seconds,
    piece: { material, machines, ink, assemblyMinutes, assembly, total },
    setup: { minutes: rates.jobMinutes, cost: setupCost },
    margin: rates.quoteMargin,
    vat: rates.vatRate,
    one: totals(1),
    all: totals(count),
    needs,
  };
}

/** The units of an hour and of a minute, in English and in German, as a guide writes its time. */
const HOURS = "(?:h|hrs?|hours?|std|stunden?)";
const MINUTES = "(?:m|min|mins|minutes?|minuten)";
const HOUR = new RegExp(`^${HOURS}$`);
const MINUTE = new RegExp(`^${MINUTES}$`);

/** The share of a whole that a sign of a fraction says. */
const FRACTIONS: Readonly<Record<string, number>> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
};

/** A range of numbers before a unit, such as 30–45 min. */
const RANGE =
  /\d+(?:\.\d+)?\s*(?:–|—|-|to|bis)\s*(?=\d+(?:\.\d+)?\s*[a-zäöü])/g;

/** Between the ends of a range that each have a unit, such as 30 min bis 1 h. */
const ENDS = new RegExp(
  `(?<=\\d\\s*(?:${HOURS}|${MINUTES})\\.?)\\s*(?:–|—|-|to|bis)\\s*(?=\\d)`,
);

/** The minutes after hours that have no unit of their own, such as 1 h 30. */
const LOOSE_MINUTES = new RegExp(
  `(\\d\\s*${HOURS}\\.?)\\s*(\\d{1,2})(?![\\d.]|\\s*[a-zäöü])`,
  "g",
);

/** A time as numbers with a point before their units: 1:30 h, 1½ h and 1/2 h too, and of a range of numbers its upper end. */
function plainTime(time: string): string {
  return time
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/(?:(\d+)\s*)?([¼½¾])/g, (_, whole, sign) =>
      String(Number(whole ?? 0) + (FRACTIONS[sign] as number)),
    )
    .replace(/(?:(\d+)\s+)?(\d+)\/([1-9]\d*)/g, (_, whole, part, of) =>
      String(Number(whole ?? 0) + Number(part) / Number(of)),
    )
    .replace(/(\d+):([0-5]\d)/g, (_, hours, minutes) =>
      String(Number(hours) + Number(minutes) / 60),
    )
    .replace(RANGE, "")
    .replace(LOOSE_MINUTES, "$1 $2 min");
}

/**
 * The minutes of an assembly guide's time, as its author wrote it, such as "45 min",
 * "1 h 30 min", "1:30 h", "1,5 Stunden" or "30–45 min", whose range counts its upper end:
 * the longer time, so that a quote never charges too little work. Null where it names no
 * time in hours or minutes.
 */
export function guideMinutes(time: string | undefined): number | null {
  if (!time) {
    return null;
  }
  const ends = plainTime(time)
    .split(ENDS)
    .map((end) => {
      let minutes = 0;
      for (const [, value, unit] of end.matchAll(
        /(\d+(?:\.\d+)?)\s*([a-zäöü]+)/g,
      )) {
        minutes += HOUR.test(unit as string)
          ? Number(value) * 60
          : MINUTE.test(unit as string)
            ? Number(value)
            : 0;
      }
      return minutes;
    });
  const whole = Math.round(Math.max(...ends));
  return whole > 0 ? Math.min(MAX_ASSEMBLY_MINUTES, whole) : null;
}

/** The time of an assembly guide that a quote takes: the guide by its name, its words and their minutes. */
export interface GuideTime {
  readonly guide: string;
  readonly time: string;
  readonly minutes: number;
}

/** The time of the newest guide, of those given oldest first, whose time names minutes or hours; null for none. */
export function newestGuideTime(
  guides: readonly {
    readonly name: string;
    readonly time?: string | undefined;
  }[],
): GuideTime | null {
  for (const guide of [...guides].reverse()) {
    const minutes = guideMinutes(guide.time);
    if (minutes !== null) {
      return { guide: guide.name, time: guide.time as string, minutes };
    }
  }
  return null;
}

/** The formats of money by the language and the currency, made once each. */
const formats = new Map<string, Intl.NumberFormat>();

/** An amount in cents as a quote writes it in a language, such as "1.234,50 €" or "€1,234.50". */
export function money(
  cents: number,
  currency: string,
  locale: "en" | "de",
): string {
  const key = `${locale} ${currency}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-GB", {
      style: "currency",
      currency,
    });
    formats.set(key, format);
  }
  return format.format(cents / 100);
}
