/**
 * The orders of a small workshop: for whom, what, how many, until when and at what price,
 * how far it is, the project that makes it, and each file that went to xTool Studio for
 * it, of which the user says which one ran. Plain records, one file each on the shelf
 * `orders` of the user's library, which their computers share; read leniently, so that a
 * wrong part goes and the order stays. It is a list to work by, no accounting. Plain
 * functions, so that the window, the main process and the tests share them.
 * docs/orders.md
 */
import { type WorkValues, workFrom } from "./job-values.ts";

/** How far an order is, in the steps of a workshop, the first where it comes in. */
export const ORDER_STATES = [
  "offer",
  "approved",
  "making",
  "done",
  "delivered",
] as const;
export type OrderState = (typeof ORDER_STATES)[number];

/** The longest texts of an order. */
export const MAX_ORDER_NAME = 120;
export const MAX_CUSTOMER = 120;
export const MAX_CONTACT = 500;
export const MAX_ORDER_NOTE = 4000;
/** The most pieces and the highest price of an order. */
export const MAX_QUANTITY = 100_000;
export const MAX_PRICE = 10_000_000;
/** The most runs that an order keeps: those that never ran go first (withRun). */
export const MAX_RUNS = 60;
/** The longest small picture of the design, as a data URL. */
export const MAX_ORDER_PICTURE = 60_000;

/**
 * Where a file lies: its path on the computer that noted it, and, where it lies in the
 * same tree as the shared library, its path from the shared folder, with slashes, such as
 * `../Projekte/Box.promptline`: another computer has another drive letter.
 */
export interface FilePlace {
  readonly here: string;
  readonly shared?: string;
}

/** What of its plate a run holds. */
export interface RunPart {
  readonly step?: string;
  readonly print?: number;
  readonly some?: true;
}

/** A file that went to xTool Studio for an order, or was saved for it. */
export interface Run {
  readonly id: string;
  readonly file: FilePlace;
  /** The SHA-256 of the file, as it was written or as it ran. */
  readonly hash: string;
  /** The digest of its design, which tells whether the project changed since. */
  readonly design: string;
  /** Its plate, counted from 0, and what the file calls it. */
  readonly plate: number;
  /** What of the plate it holds, where that isn't all: a step for one device, a print of the O1's passes, or some objects alone. */
  readonly part?: RunPart;
  readonly name: string;
  /** X1, O1 or C1, or the name of another machine. */
  readonly device: string;
  /** When it was opened or saved last, as an ISO time. */
  readonly opened: string;
  /** When the user said that it ran; none while nobody did. */
  readonly ran?: string;
  /** Whether xTool Studio changed the file after Promptline wrote it, by whose values the run goes then. */
  readonly edited?: true;
  readonly material?: { readonly id: string; readonly name: string };
  readonly values: readonly WorkValues[];
}

export interface BookedOrder {
  readonly id: string;
  /** Its running number, from 1. */
  readonly number: number;
  /** What it is, such as "20 coasters". */
  readonly name: string;
  readonly customer: string;
  /** How to reach the customer, in free words. */
  readonly contact: string;
  /** When it came, as an ISO time, and until when it is due, as a day such as 2026-12-24. */
  readonly created: string;
  readonly due?: string;
  readonly quantity: number;
  /** The price of all of it, in cents of the currency of the settings; none until given. */
  readonly price?: number;
  readonly paid: boolean;
  readonly note: string;
  readonly state: OrderState;
  /** A small picture of the design, as a data URL. */
  readonly picture?: string;
  readonly project?: FilePlace;
  /** When what it took was booked out of the stock, as an ISO time; none while it wasn't. */
  readonly booked?: string;
  /** The files for xTool Studio, the oldest first. */
  readonly runs: readonly Run[];
}

const PICTURE = /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
const DIGEST = /^[0-9a-f]{1,128}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a word is a day that the calendar has, as 2026-12-24. */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !DAY.test(value)) {
    return false;
  }
  const time = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(time.getTime()) && time.toISOString().slice(0, 10) === value
  );
}

/** A text of an order on one line, or on several, cut short where it is long. */
export function orderText(
  raw: unknown,
  longest: number,
  lines = false,
): string {
  const text = typeof raw === "string" ? raw : "";
  return (
    lines
      ? text.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n\t]/gu, " ")
      : text.replace(/[\s\p{Cc}]+/gu, " ")
  )
    .trim()
    .slice(0, longest)
    .trimEnd();
}

/** An ISO time, or undefined where it is none. */
function timeFrom(raw: unknown): string | undefined {
  const time = typeof raw === "string" ? Date.parse(raw) : Number.NaN;
  return Number.isNaN(time) ? undefined : new Date(time).toISOString();
}

/** A whole number within limits, or undefined. */
function wholeFrom(
  raw: unknown,
  low: number,
  high: number,
): number | undefined {
  return Number.isInteger(raw) &&
    (raw as number) >= low &&
    (raw as number) <= high
    ? (raw as number)
    : undefined;
}

/** The place of a file with one of the endings, or null. */
export function placeFrom(raw: unknown, ending: RegExp): FilePlace | null {
  const { here, shared } = (raw ?? {}) as Record<string, unknown>;
  const path = (value: unknown): value is string =>
    typeof value === "string" &&
    value.length <= 1000 &&
    !value.includes("\0") &&
    ending.test(value);
  return path(here) ? { here, ...(path(shared) ? { shared } : {}) } : null;
}

/** The endings of a project and of a file of xTool Studio, which alone an order opens. */
export const PROJECT_ENDING = /\.promptline$/i;
export const XS_ENDING = /\.xs$/i;

/** What of its plate a run holds as a file has it; undefined for all of it. */
function partFrom(raw: unknown): RunPart | undefined {
  const { step, print, some } = (raw ?? {}) as Record<string, unknown>;
  const at = wholeFrom(print, 0, 100);
  const part: RunPart = {
    ...(typeof step === "string" ? { step: step.slice(0, 200) } : {}),
    ...(at === undefined ? {} : { print: at }),
    ...(some === true ? { some: true as const } : {}),
  };
  return Object.keys(part).length > 0 ? part : undefined;
}

/** A run as a file has it, or null where it is none. */
export function runFrom(raw: unknown): Run | null {
  const {
    id,
    file,
    hash,
    design,
    plate,
    part,
    name,
    device,
    opened,
    ran,
    edited,
    material,
    values,
  } = (raw ?? {}) as Record<string, unknown>;
  const place = placeFrom(file, XS_ENDING);
  const time = timeFrom(opened);
  if (
    typeof id !== "string" ||
    !place ||
    !time ||
    typeof hash !== "string" ||
    !DIGEST.test(hash)
  ) {
    return null;
  }
  const when = timeFrom(ran);
  const of = (material ?? {}) as Record<string, unknown>;
  const held = partFrom(part);
  return {
    id,
    file: place,
    hash,
    design: typeof design === "string" && DIGEST.test(design) ? design : "",
    plate: wholeFrom(plate, 0, 1000) ?? 0,
    ...(held ? { part: held } : {}),
    name: orderText(name, MAX_ORDER_NAME),
    device: orderText(device, 60),
    opened: time,
    ...(when ? { ran: when } : {}),
    ...(edited === true ? { edited } : {}),
    ...(typeof of.id === "string" && typeof of.name === "string"
      ? { material: { id: of.id, name: orderText(of.name, MAX_ORDER_NAME) } }
      : {}),
    values: Array.isArray(values)
      ? values.map(workFrom).filter((each) => each !== null)
      : [],
  };
}

/** An order as its file or the page has it, or null where it is none; a wrong part of it goes. */
export function orderFrom(raw: unknown): BookedOrder | null {
  const given = (raw ?? {}) as Record<string, unknown>;
  const { id, due, picture, project, runs, state } = given;
  const number = wholeFrom(given.number, 1, Number.MAX_SAFE_INTEGER);
  const created = timeFrom(given.created);
  const name = orderText(given.name, MAX_ORDER_NAME);
  if (typeof id !== "string" || !number || !created || !name) {
    return null;
  }
  const price = wholeFrom(given.price, 0, MAX_PRICE);
  const place = placeFrom(project, PROJECT_ENDING);
  const booked = timeFrom(given.booked);
  return {
    id,
    number,
    name,
    customer: orderText(given.customer, MAX_CUSTOMER),
    contact: orderText(given.contact, MAX_CONTACT, true),
    created,
    ...(isDay(due) ? { due } : {}),
    quantity: wholeFrom(given.quantity, 1, MAX_QUANTITY) ?? 1,
    ...(price === undefined ? {} : { price }),
    paid: given.paid === true,
    note: orderText(given.note, MAX_ORDER_NOTE, true),
    state: (ORDER_STATES as readonly unknown[]).includes(state)
      ? (state as OrderState)
      : "offer",
    ...(typeof picture === "string" &&
    picture.length <= MAX_ORDER_PICTURE &&
    PICTURE.test(picture)
      ? { picture }
      : {}),
    ...(place ? { project: place } : {}),
    ...(booked ? { booked } : {}),
    runs: Array.isArray(runs)
      ? runs.map(runFrom).filter((each) => each !== null)
      : [],
  };
}
