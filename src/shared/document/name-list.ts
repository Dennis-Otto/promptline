/**
 * A list of names for a design that holds a marked name: typed one per line or in one
 * line with commas, pasted from a table, or read from a CSV with a column of the
 * quantity, as orders take it (orderTable). Each row is a piece, or as many as it says,
 * and fills the texts of the design too where it has their columns. A name that comes
 * twice is one name to draw. Plain functions, for the window, the main process and the
 * tests.
 */
import { letteringText, MAX_LETTERING } from "./lettering.ts";
import { LETTERING_FIELD } from "./lettering-edit.ts";
import { orderTable, QUANTITY, records } from "./order.ts";
import { MAX_SERIES, type SeriesRow } from "./series.ts";

/** A name of a list, and how many pieces it takes. */
export interface CountedName {
  readonly text: string;
  readonly count: number;
}

/** A row that a list leaves out: its number, counted from 1, and why. */
export interface SkippedRow {
  readonly row: number;
  readonly why: "empty" | "long";
}

/** A list of names as it was read. */
export interface NameList {
  /** A row for each piece, its name tidied in the column Name. */
  readonly rows: readonly SeriesRow[];
  /** Each name once, in the order that they come. */
  readonly names: readonly CountedName[];
  readonly skipped: readonly SkippedRow[];
  /** Whether it asks for more pieces than a series makes. */
  readonly tooMany: boolean;
}

/** The headings of a column of names as people write them, in English and in German. */
const NAME_HEADING =
  /^(?:names?|namen|vornamen?|wunschnamen?|first ?names?|given ?names?|personali[sz]ation|personalisierung|gravur|text|aufschrift)$/i;

/** The last two names of a line of names, such as Ben und Clara. */
const LAST_TWO = /^(.+?)\s+(?:und|and|&|\+)\s+(.+)$/i;

/** "2x Anna" and "Anna x2": how many of a name, written beside it. */
const TIMES_BEFORE = /^(\d{1,6})\s*[x×]\s+(.+)$/i;
const TIMES_AFTER = /^(.+?)\s+[x×]\s*(\d{1,6})$/i;

/** A cell that says how many alone: "3", "x3" or "3x". */
const TIMES_ALONE = /^(?:[x×]\s*)?(\d{1,3})(?:\s*[x×])?$/i;

/** "Anna, 2" and "Anna, x2": how many behind the comma. */
const TIMES_LISTED = /^(.+?)\s*,\s*(?:[x×]\s*)?(\d{1,3})(?:\s*[x×])?$/i;

/** A line or a name without the commas and semicolons behind it, as a list of lines may have them. */
const bare = (line: string) => line.trim().replace(/[\s,;]+$/, "");

/**
 * The names of a line that lists several, such as "Anna, Ben und Clara": split at the
 * commas or semicolons, and the last two at their "und" where no other of them holds
 * one, as a couple such as "Anna und Ben" is one name for a cake. The line itself where
 * it lists none.
 */
export function namesInLine(line: string): string[] {
  const names = line
    .split(/[,;]/)
    .map((name) => letteringText(name))
    .filter(Boolean);
  const last = LAST_TWO.exec(names.at(-1) ?? "");
  // "Anna, Ben, und Clara" leaves the word before the last name.
  if (names.length > 1 && !last) {
    names.push((names.pop() as string).replace(/^(?:und|and|&|\+)\s+/i, ""));
  }
  return last &&
    names.length > 1 &&
    !names.slice(0, -1).some((name) => LAST_TWO.test(name))
    ? [...names.slice(0, -1), last[1] as string, last[2] as string]
    : names;
}

/**
 * The names of a line that says how many behind them, such as "Anna, 2, Ben, 3", each as a
 * line of its own; none for a line that is one row of a table, or says no number so.
 */
function countedInLine(line: string, fields: readonly string[]): string[] {
  const cells = line.split(/[\t,;]/).map((cell) => letteringText(cell));
  const counts = cells.map((cell) => TIMES_ALONE.test(cell));
  return cells.length <= fields.length + 1 ||
    !counts.includes(true) ||
    // A number that follows no name says something else.
    counts.some((count, at) => count && counts[at - 1] !== false)
    ? []
    : cells.flatMap((cell, at) =>
        counts[at] || cell === ""
          ? []
          : [counts[at + 1] ? `${cell};${cells[at + 1]}` : cell],
      );
}

/** A cell as a table with tabs keeps it. */
const quoted = (cell: string) =>
  /["\t\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;

/** Rows of cells as a table with tabs, which orderTable reads. */
const tableText = (rows: readonly (readonly string[])[]) =>
  rows.map((cells) => cells.map(quoted).join("\t")).join("\n");

/** The column of the quantity as this module writes it, which QUANTITY knows. */
const COUNT = "Quantity";

/**
 * The cells of a line without a heading: its name, the values of the other fields in
 * their order, and how many, where a number follows them.
 */
function plainCells(line: string, fields: readonly string[]): string[] {
  const separator = ["\t", ";"].find((each) => line.includes(each)) ?? null;
  const cells = separator ? (records(line, separator)[0] ?? []) : [line];
  const counted = TIMES_LISTED.exec(line);
  if (!separator && counted) {
    cells.splice(0, 1, counted[1] as string);
    cells[fields.length] = counted[2] as string;
  }
  const before = TIMES_BEFORE.exec(cells[0] as string);
  const after = TIMES_AFTER.exec(cells[0] as string);
  if (before) {
    cells[0] = before[2] as string;
    cells[fields.length] = before[1] as string;
  } else if (after) {
    cells[0] = after[1] as string;
    cells[fields.length] = after[2] as string;
  }
  // "Anna;2" of a design with a date too: the number is how many, where it is the last.
  if (
    separator &&
    cells.length <= fields.length &&
    cells.length > 1 &&
    TIMES_ALONE.test(cells.at(-1) as string)
  ) {
    cells[fields.length] = cells.pop() as string;
  }
  return Array.from({ length: fields.length + 1 }, (_, at) => cells[at] ?? "");
}

/**
 * The text of a list as the table that orderTable reads: its heading written as the
 * fields of the design are, or one put above lines without one.
 */
function asTable(input: string, fields: readonly string[]): string {
  const lines = input.split("\n").filter((line) => line.trim() !== "");
  const first = (lines[0] as string).trim();
  const separator =
    ["\t", ";", ","].find((each) => first.includes(each)) ?? null;
  const table = records(input, separator);
  const header = table[0] ?? [];
  const known = (cell: string) =>
    fields.find((field) => field.toLowerCase() === cell.toLowerCase());
  // A heading names the column of the names or of the quantity, or a field of the design.
  if (
    table.length > 1 &&
    header.some(
      (cell) => QUANTITY.test(cell) || NAME_HEADING.test(cell) || known(cell),
    )
  ) {
    const own = header.findIndex((cell) => known(cell) === LETTERING_FIELD);
    const like = header.findIndex((cell) => NAME_HEADING.test(cell));
    const names =
      own >= 0
        ? own
        : like >= 0
          ? like
          : header.findIndex((cell) => !(QUANTITY.test(cell) || known(cell)));
    return tableText([
      header.map((cell, at) =>
        at === names ? LETTERING_FIELD : (known(cell) ?? cell),
      ),
      ...table.slice(1),
    ]);
  }
  // One line may list several names; "Anna, 2" is one of them with how many.
  const several =
    lines.length === 1 && !first.includes("\t") ? namesInLine(first) : [];
  const counted = lines.length === 1 ? countedInLine(bare(first), fields) : [];
  const plain =
    counted.length > 0
      ? counted
      : several.length > 0 && !several.some((name) => TIMES_ALONE.test(name))
        ? several
        : lines.map(bare);
  const cells = plain.map((line) => plainCells(line, fields));
  // A field that no line fills stays out, so that its text says that it is missing.
  const filled = fields.flatMap((field, at) =>
    at === 0 || cells.some((row) => row[at] !== "") ? [{ field, at }] : [],
  );
  return tableText([
    [...filled.map(({ field }) => field), COUNT],
    ...cells.map((row) => [
      ...filled.map(({ at }) => row[at] as string),
      row[fields.length] || "1",
    ]),
  ]);
}

/**
 * The names of a list, each row as often as it is ordered, times `each`. `fields` are
 * the placeholders of the texts of the same design, which the rows fill too.
 */
export function nameList(
  text: string,
  fields: readonly string[] = [],
  each = 1,
): NameList {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (input.trim() === "") {
    return { rows: [], names: [], skipped: [], tooMany: false };
  }
  const columns = [
    LETTERING_FIELD,
    ...fields.filter((field) => field !== LETTERING_FIELD),
  ];
  const times = Math.max(1, Math.round(each));
  const rows: SeriesRow[] = [];
  const counts = new Map<string, number>();
  const skipped: SkippedRow[] = [];
  let tooMany = false;
  for (const [at, ordered] of orderTable(
    asTable(input, columns),
    columns,
  ).entries()) {
    const name = letteringText(bare(ordered.row[LETTERING_FIELD] ?? ""));
    if (name === "" || name.length > MAX_LETTERING) {
      skipped.push({ row: at + 1, why: name === "" ? "empty" : "long" });
      continue;
    }
    const count = ordered.times * times;
    if (rows.length + count > MAX_SERIES) {
      tooMany = true;
      continue;
    }
    for (let made = 0; made < count; made += 1) {
      rows.push({ ...ordered.row, [LETTERING_FIELD]: name });
    }
    if (count > 0) {
      counts.set(name, (counts.get(name) ?? 0) + count);
    }
  }
  return {
    rows,
    names: [...counts].map(([name, count]) => ({ text: name, count })),
    skipped,
    tooMany,
  };
}

/** The list without some of its names, as the user left them out. */
export function withoutNames(list: NameList, out: readonly string[]): NameList {
  const gone = new Set(out);
  return {
    ...list,
    rows: list.rows.filter((row) => !gone.has(row[LETTERING_FIELD] as string)),
    names: list.names.filter((name) => !gone.has(name.text)),
  };
}

/**
 * The rows of a list as the table that an order takes: the same rows together with how
 * many of each.
 */
export function orderText(
  rows: readonly SeriesRow[],
  quantity: string,
): string {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const line = columns.map((column) => quoted(row[column] ?? "")).join("\t");
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return [
    [...columns.map(quoted), quantity].join("\t"),
    ...[...counts].map(([line, count]) => `${line}\t${count}`),
  ].join("\n");
}
