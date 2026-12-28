/**
 * An order: the rows of a table of orders, each as many times as it says, made into
 * copies of one design, laid out on as many plates of the size of the artboard as they
 * take, each plate a file of its own for xTool Studio, with the time of the laser and
 * the price of each plate and of all. Plain functions, so that the sheet shows what
 * the files will hold before one is written.
 */
import { boxOf } from "./check.ts";
import { type DrawnNames, drawnFill } from "./drawn-names.ts";
import { followOperations } from "./follow.ts";
import { jobTime } from "./job.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  MAX_PLATES,
  type Matrix,
  plateCornerOf,
  type Text as TextObject,
  withOnly,
} from "./model.ts";
import { NEST_GAP, nestEdit } from "./nest.ts";
import { applyAll, type Operation } from "./operations.ts";
import { type DevicePrice, priceOf, type Rates } from "./price.ts";
import { MAX_SERIES, seriesCopies } from "./series.ts";

/** An order of a design that no plate takes, as it is larger than the artboard. */
export class NoPlateError extends DocumentError {}

/** A column that says how many of a row are ordered, in English or in German. */
export const QUANTITY =
  /^(?:anzahl|menge|stück|stückzahl|stk\.?|quantity|qty|count|amount)$/i;

/** The cells of the records of a table: a quoted cell keeps its separators and lines, "" a quote. */
export function records(input: string, separator: string | null): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < input.length; at += 1) {
    const char = input[at] as string;
    if (quoted) {
      if (char !== '"') {
        cell += char;
      } else if (input[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else {
        quoted = false;
      }
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === separator) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((each) => each.some(Boolean));
}

/** How many a cell of the column of the quantity orders, also as "x3": a whole number, else one. */
function ordered(cell: string | undefined): number {
  const count = Number.parseInt((cell ?? "").replace(/^[x×]\s*/i, ""), 10);
  return Number.isInteger(count) ? Math.max(0, count) : 1;
}

/** A row of a table of orders, and how many times it is ordered. */
export interface OrderedRow {
  readonly row: Record<string, string>;
  readonly times: number;
}

/**
 * The rows of a table of orders with how many of each: a table where its first line
 * names a placeholder or a column of the quantity, such as Anzahl or Quantity, split by
 * tabs, semicolons or commas, with quotes kept together; else each line is the value of
 * the first placeholder, once. None without a line.
 */
export function orderTable(
  text: string,
  fields: readonly string[],
): OrderedRow[] {
  // The lines of Windows, of old Macs and of the rest alike, without the mark of a BOM.
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = input
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  // A first line without a separator is a table of one column, whose cells keep commas.
  const first = lines[0] ?? "";
  const separator =
    ["\t", ";", ","].find((each) => first.includes(each)) ?? null;
  const table = records(input, separator);
  const header = table[0] ?? [];
  const count = header.findIndex((cell) => QUANTITY.test(cell));
  return table.length > 1 &&
    (count >= 0 || header.some((cell) => fields.includes(cell)))
    ? table.slice(1).map((cells) => ({
        row: Object.fromEntries(
          header.flatMap((name, at) =>
            at === count ? [] : [[name, cells[at] ?? ""]],
          ),
        ),
        times: count >= 0 ? ordered(cells[count]) : 1,
      }))
    : lines.map((line) => ({
        row: { [fields[0] ?? "Name"]: line },
        times: 1,
      }));
}

/**
 * The rows of an order, each as many times as it is ordered, times `each`, as orderTable
 * reads them. Without a line, the design alone, `each` times.
 */
export function orderRows(
  text: string,
  fields: readonly string[],
  each = 1,
): Record<string, string>[] {
  const times = Math.max(0, Math.round(each));
  const table = orderTable(text, fields);
  // One past the most that a series makes is enough to say that there are too many.
  const all: Record<string, string>[] = [];
  for (const { row, times: ordered } of table.length > 0
    ? table
    : [{ row: {}, times: 1 }]) {
    for (
      let at = 0;
      at < ordered * times && all.length <= MAX_SERIES;
      at += 1
    ) {
      all.push({ ...row });
    }
  }
  return all;
}

/** One plate of an order: its copies, alone in a document of the size of the artboard. */
export interface Plate {
  readonly copies: number;
  readonly document: Document;
  /** How long the laser runs it, in seconds, and what its material and time cost, in €. */
  readonly seconds: number;
  readonly cost: number;
  /** What each device takes of it, where the O1 or the C1 makes any of it. */
  readonly devices?: readonly DevicePrice[];
}

/** An order laid out on its plates. */
export interface Order {
  readonly label: string;
  /** The copies, plate by plate in rows from the artboard as plates lie, to show on the canvas. */
  readonly operations: Operation[];
  readonly plates: Plate[];
  readonly copies: number;
  /** The copies that no plate takes: larger than the artboard, or past MAX_PLATES. */
  readonly left: number;
  readonly seconds: number;
  /** The time of each device over all plates, where the O1 or the C1 makes any of it, in seconds. */
  readonly devices?: readonly {
    readonly device: string;
    readonly seconds: number;
  }[];
  /** The price of all, with the setup once and the markup, and of a copy; null where nothing is made. */
  readonly total: number | null;
  readonly each: number | null;
}

/** A transform moved to the right. */
function shifted(
  [a, b, c, d, e, f]: Matrix,
  [by, down]: readonly [number, number],
): Matrix {
  return [a, b, c, d, e + by, f + down];
}

/**
 * The order of a design, one copy for each row: the copies nested on the artboard as
 * tightly as they fit, then those left over on a second plate, and so on, each copy
 * whole on one plate; each plate a document of its own, without the photo of the bed.
 * With `drawn`, the outline of the design takes the drawn name of each row.
 */
export function orderPlan(
  document: Document,
  ids: readonly Id[],
  rows: readonly Readonly<Record<string, string>>[],
  outline: (text: TextObject, words: string) => string | null,
  rates: Rates,
  gap = NEST_GAP,
  turn = false,
  drawn?: DrawnNames,
): Order {
  const made = seriesCopies(
    document,
    ids,
    rows,
    outline,
    drawn && drawnFill(document, drawn),
  );
  // A text that keeps to the centre of its tag where the history puts it, with the
  // width of its new words, before the copies are measured for the plates.
  let working = applyAll(made.working, followOperations(made.working)).document;
  const operations = [...made.operations];
  const plates: Plate[] = [];
  let remaining = made.copies;
  while (remaining.length > 0 && plates.length < MAX_PLATES) {
    const nested = nestEdit(
      working,
      remaining.flat(),
      (object) => boxOf(object),
      gap,
      turn,
      false,
    );
    // The nesting moves the objects that it places, and nothing else.
    const moved = new Set(
      (nested?.operations ?? []).map(
        (operation) =>
          (operation as Extract<Operation, { type: "update-object" }>).id,
      ),
    );
    const onPlate = remaining.filter((copy) =>
      copy.some((id) => moved.has(id)),
    );
    if (onPlate.length === 0) {
      break;
    }
    const laid = applyAll(
      working,
      (nested as { operations: Operation[] }).operations,
    ).document;
    const settled = applyAll(laid, followOperations(laid)).document;
    const { bed: _bed, ...alone } = withOnly(settled, onPlate.flat());
    const plate: Document = alone;
    const price = priceOf(plate, { ...rates, setupCost: 0, margin: 0 }, 1);
    plates.push({
      copies: onPlate.length,
      document: plate,
      // The time of all its devices, where the O1 or the C1 makes any of it.
      seconds: price?.seconds ?? jobTime(plate).seconds,
      cost: price?.total ?? 0,
      ...(price?.devices ? { devices: price.devices } : {}),
    });
    const by = plateCornerOf(document, plates.length - 1);
    for (const id of onPlate.flat()) {
      const { transform, formulas } = settled.objects[id] as DrawObject;
      operations.push({
        type: "update-object",
        id,
        patch: {
          transform: shifted(transform, by),
          // Without those of its place, which the nesting let go.
          ...(formulas ? { formulas } : {}),
        },
      });
    }
    working = settled;
    remaining = remaining.filter((copy) => !onPlate.includes(copy));
  }
  if (plates.length === 0) {
    throw new NoPlateError(
      "The design is larger than the artboard, so no plate takes a copy.",
    );
  }
  const copies = plates.reduce((all, plate) => all + plate.copies, 0);
  const cost = plates.reduce((all, plate) => all + plate.cost, 0);
  // The time of each device over the plates, in the order that they first make something.
  const times = new Map<string, number>();
  for (const device of plates.flatMap((plate) => plate.devices ?? [])) {
    times.set(device.device, (times.get(device.device) ?? 0) + device.seconds);
  }
  const total =
    cost > 0 ? (rates.setupCost + cost) * (1 + rates.margin / 100) : null;
  return {
    label: `Prepare an order of ${copies} on ${plates.length === 1 ? "1 plate" : `${plates.length} plates`}`,
    operations,
    plates,
    copies,
    left: remaining.length,
    seconds: plates.reduce((all, plate) => all + plate.seconds, 0),
    ...(times.size > 0
      ? {
          devices: [...times].map(([device, seconds]) => ({
            device,
            seconds,
          })),
        }
      : {}),
    total,
    each: total === null ? null : total / copies,
  };
}
