/**
 * A series of one design: a copy for each line of a list of names, or each row of a
 * table of orders, whose texts take the values of the line where they say {Name} or
 * the name of another column. The design itself takes the first line; the copies
 * are nested on the artboard with it, each a group of its own.
 */
import { boxOf } from "./check.ts";
import { relatedCopy } from "./copied-relations.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  IDENTITY,
  type Id,
  type Text as TextObject,
} from "./model.ts";
import { nestEdit } from "./nest.ts";
import { newIds } from "./new-ids.ts";
import type { ObjectPatch, Operation } from "./operations.ts";
import { cellsOf } from "./table.ts";

/** The most copies that a series makes at once. */
export const MAX_SERIES = 500;

const PLACEHOLDER = /\{([^{}\n]+)\}/g;

/** The names of the placeholders of the texts of the design, in the order they come. */
export function placeholders(document: Document, ids: readonly Id[]): string[] {
  const found = ids.flatMap((id) => {
    const object = document.objects[id];
    return object?.kind === "text"
      ? [...object.text.matchAll(PLACEHOLDER)].map(
          (match) => match[1] as string,
        )
      : [];
  });
  return [...new Set(found)];
}

/**
 * The lines of a list or a table that say something. In a table split by tabs, a line
 * keeps those that it begins with: a row copied from a spreadsheet whose first cell is
 * empty begins with one, and without it its second cell came first, such as a date in
 * place of the name.
 */
export function tableLines(input: string): string[] {
  const lines = input.split(/\r?\n/).filter((line) => line.trim() !== "");
  const tabbed = lines.some((line) => line.trim().includes("\t"));
  return lines.map((line) =>
    tabbed ? line.replace(/^[^\S\t]+/, "").trimEnd() : line.trim(),
  );
}

/**
 * The lines of a list or a table: a table where its first line names a placeholder
 * as a column, split by tabs, semicolons or commas; else each line is the value of
 * the first placeholder.
 */
export function seriesRows(
  input: string,
  fields: readonly string[],
): Record<string, string>[] {
  const lines = tableLines(input);
  const first = lines[0] ?? "";
  const separator = first.includes("\t")
    ? "\t"
    : first.includes(";")
      ? ";"
      : ",";
  const header = cellsOf(first, separator);
  if (lines.length > 1 && header.some((cell) => fields.includes(cell))) {
    return lines.slice(1).map((line) => {
      const cells = cellsOf(line, separator);
      return Object.fromEntries(
        header.map((name, at) => [name, cells[at] ?? ""]),
      );
    });
  }
  const field = fields[0] ?? "Name";
  return lines.map((line) => ({ [field]: line.trim() }));
}

/** A text with the values of a line in place of its placeholders; one it doesn't name stays. */
export function filled(
  text: string,
  row: Readonly<Record<string, string>>,
): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => row[name] ?? whole);
}

/** The name of a line of a series, as its group and a report say it: its values, or its number. */
export function rowName(
  row: Readonly<Record<string, string>>,
  at: number,
): string {
  return Object.values(row).join(" ").trim() || String(at + 1);
}

/** A line of a series: the value of each column, by the name of the column. */
export type SeriesRow = Readonly<Record<string, string>>;

/** The copies of a series as they are made: the operations, the document after them, and the objects of each line. */
export interface SeriesMade {
  readonly operations: Operation[];
  readonly working: Document;
  readonly copies: Id[][];
}

/**
 * How a series fills each copy: the change of an object of the design for a line, such as
 * a text, none where it stays, and the name of the group of a line; with `keepGroup`, a
 * design that is a group of its own takes the first line in that group, renamed, rather
 * than in a new one; with `alone`, a design of one object that is in no group makes
 * copies without a group, each named as its line.
 */
export interface SeriesFill {
  change(object: DrawObject, row: SeriesRow, at: number): ObjectPatch;
  name(row: SeriesRow, at: number): string;
  readonly keepGroup?: boolean;
  readonly alone?: boolean;
}

/**
 * The copies of a series where they are made, one line after the other: the design
 * takes the first line, a copy takes each other, each a group of its own, its texts
 * changed as the fill says. After each line come the operations of that line, so that
 * the window can show each copy as it comes; at the end, all that it made.
 */
export function* seriesSteps(
  document: Document,
  ids: readonly Id[],
  rows: readonly SeriesRow[],
  fill: SeriesFill,
): Generator<{ at: number; operations: Operation[] }, SeriesMade> {
  if (ids.length === 0 || rows.length === 0) {
    throw new DocumentError("A series needs a design and at least one line.");
  }
  if (rows.length > MAX_SERIES) {
    throw new DocumentError(`A series makes at most ${MAX_SERIES} copies.`);
  }
  const operations: Operation[] = [];
  // The drawing so far, in records and lists of the series' own that change in place:
  // copied for each object, with its id counted up from 1 again, 500 copies of a tag
  // took half a minute.
  const objects: Record<Id, DrawObject> = { ...document.objects };
  const groups: Record<Id, Group> = { ...document.groups };
  const lists = new Map(
    document.layers.map((layer): [Id, Id[]] => [layer.id, [...layer.objects]]),
  );
  const { next: fresh } = newIds(document);
  // The group of the design that takes the first line, where the design is all of it.
  const own = document.objects[ids[0] as Id]?.group;
  const kept =
    fill.keepGroup &&
    typeof own === "string" &&
    document.groups?.[own] !== undefined &&
    ids.every((id) => document.objects[id]?.group === own) &&
    Object.values(document.objects).every(
      (object) => object.group !== own || ids.includes(object.id),
    )
      ? own
      : null;
  // One object is a piece by itself, which a group round it would only wrap up.
  const alone =
    fill.alone === true && ids.length === 1 && typeof own !== "string";
  // The layer of each object of the design, whose copies go on top of it.
  const layers = new Map(
    ids.map((id): [Id, Id | undefined] => [
      id,
      document.layers.find((layer) => layer.objects.includes(id))?.id,
    ]),
  );
  const all: Id[][] = [];
  for (const [at, row] of rows.entries()) {
    const from = operations.length;
    const line: Id[] = [];
    all.push(line);
    const name = fill.name(row, at);
    const group = at === 0 && kept !== null ? kept : fresh("group");
    // What each object of the line takes besides its change: its group, or its name.
    const placed = alone ? { name } : { group };
    if (group === kept) {
      operations.push({ type: "update-group", id: kept, patch: { name } });
      groups[kept] = { ...(groups[kept] as Group), name };
    } else if (!alone) {
      const made: Group = { id: group, name };
      operations.push({ type: "add-group", group: made });
      groups[group] = made;
    }
    // The copies of the objects of the design, by their originals.
    const copies = new Map<Id, Id>();
    for (const id of ids) {
      copies.set(
        id,
        at === 0 ? id : fresh((document.objects[id] as DrawObject).kind),
      );
    }
    for (const id of ids) {
      const object = document.objects[id] as DrawObject;
      const copy = copies.get(id) as Id;
      if (at === 0) {
        const patch = { ...fill.change(object, row, at), ...placed };
        operations.push({ type: "update-object", id, patch });
        objects[id] = { ...objects[id], ...patch } as DrawObject;
      } else {
        const layer = layers.get(id) as Id;
        const list = lists.get(layer) as Id[];
        const change = fill.change(object, row, at);
        const made = {
          // Each relation to another object of the design goes to its copy.
          ...relatedCopy(document.objects, object, {
            copyOf: (other) => copies.get(other),
            matrix: IDENTITY,
            stays: false,
          }),
          name: `${object.name} ${at + 1}`,
          ...change,
          ...placed,
          id: copy,
        } as DrawObject;
        operations.push({
          type: "add-object",
          layer,
          index: list.length,
          object: made,
        });
        objects[copy] = made;
        list.push(copy);
      }
      line.push(copy);
    }
    yield { at, operations: operations.slice(from) };
  }
  const working = {
    ...document,
    objects,
    groups,
    // A layer that took no copy stays the same.
    layers: document.layers.map((layer) => {
      const list = lists.get(layer.id) as Id[];
      return list.length === layer.objects.length
        ? layer
        : { ...layer, objects: list };
    }),
  };
  return { operations, working, copies: all };
}

/**
 * What a series changes besides its texts, such as the outline of a design that holds the
 * name of each line: the change of an object, null for one that it leaves to the texts,
 * and the name of each copy.
 */
export interface SeriesOwn {
  change(object: DrawObject, row: SeriesRow): ObjectPatch | null;
  name(row: SeriesRow, at: number): string;
}

/**
 * The copies of a series where they are made, as seriesSteps makes them: the texts of
 * each say the values of its line where they say {Name} or the name of another column,
 * their outlines drawn anew, and each group is named by the number and the values of
 * its line. With `own`, an object of the design may change with the lines too, and a
 * design of it alone makes pieces without a group.
 */
export function seriesCopies(
  document: Document,
  ids: readonly Id[],
  rows: readonly SeriesRow[],
  outline: (text: TextObject, words: string) => string | null,
  own?: SeriesOwn,
): SeriesMade {
  const steps = seriesSteps(document, ids, rows, {
    change: (object, row) => {
      const change = own?.change(object, row);
      if (change || object.kind !== "text") {
        return change ?? {};
      }
      const words = filled(object.text, row);
      return words === object.text
        ? {}
        : { text: words, d: outline(object, words) ?? object.d };
    },
    name: own
      ? (row, at) => own.name(row, at)
      : (row, at) => `${at + 1}: ${rowName(row, at)}`,
    alone: own !== undefined,
  });
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return next.value;
    }
  }
}

/**
 * The step that makes the series: the copies, as seriesCopies makes them, all nested
 * on the artboard; how many didn't fit.
 */
export function seriesEdit(
  document: Document,
  ids: readonly Id[],
  rows: readonly Readonly<Record<string, string>>[],
  outline: (text: TextObject, words: string) => string | null,
  gap = 3,
): { label: string; operations: Operation[]; left: number } {
  const { operations, working, copies } = seriesCopies(
    document,
    ids,
    rows,
    outline,
  );
  // All of them side by side on the artboard, as tightly as they fit, each as one, also
  // where a series of one line makes a single group.
  const nested = nestEdit(
    working,
    copies.flat(),
    (object) => boxOf(object),
    gap,
    false,
    false,
  );
  for (const operation of nested?.operations ?? []) {
    // An object that keeps to the centre of another, such as a name on its tag, goes
    // where the other goes at the end of the step, at the distance that it keeps.
    // Moved by the nesting, with the width of its new words, it would keep a distance
    // that it took from the place of the words of the design.
    if (
      operation.type === "update-object" &&
      working.objects[operation.id]?.centres
    ) {
      continue;
    }
    operations.push(operation);
  }
  return {
    label: `Make a series of ${rows.length}`,
    operations,
    left: nested?.left ?? 0,
  };
}
