/**
 * A series of one design: a copy for each line of a list of names, or each row of a
 * table of orders, whose texts take the values of the line where they say {Name} or
 * the name of another column. The design itself takes the first line; the copies
 * are nested on the artboard with it, each a group of its own.
 */
import { boxOf } from "./check.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Group,
  type Id,
  newId,
  type Text as TextObject,
} from "./model.ts";
import { nestEdit } from "./nest.ts";
import type { ObjectPatch, Operation } from "./operations.ts";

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
  const header = first.split(separator).map((cell) => cell.trim());
  if (lines.length > 1 && header.some((cell) => fields.includes(cell))) {
    return lines.slice(1).map((line) => {
      const cells = line.split(separator).map((cell) => cell.trim());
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
 * How a series fills each copy: the change of a text of the design for a line, none
 * where it stays, and the name of the group of a line; with `keepGroup`, a design that
 * is a group of its own takes the first line in that group, renamed, rather than in a
 * new one.
 */
export interface SeriesFill {
  text(object: TextObject, row: SeriesRow, at: number): ObjectPatch;
  name(row: SeriesRow, at: number): string;
  readonly keepGroup?: boolean;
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
  let working = document;
  const apply = (operation: Operation) => {
    operations.push(operation);
    if (operation.type === "add-object") {
      working = {
        ...working,
        objects: {
          ...working.objects,
          [operation.object.id]: operation.object,
        },
        layers: working.layers.map((layer) =>
          layer.id === operation.layer
            ? { ...layer, objects: [...layer.objects, operation.object.id] }
            : layer,
        ),
      };
    } else if (operation.type === "add-group") {
      working = {
        ...working,
        groups: { ...working.groups, [operation.group.id]: operation.group },
      };
    } else if (operation.type === "update-group") {
      const group = working.groups?.[operation.id] as Group;
      working = {
        ...working,
        groups: {
          ...working.groups,
          [operation.id]: { ...group, ...operation.patch } as Group,
        },
      };
    } else if (operation.type === "update-object") {
      working = {
        ...working,
        objects: {
          ...working.objects,
          [operation.id]: {
            ...(working.objects[operation.id] as DrawObject),
            ...operation.patch,
          } as DrawObject,
        },
      };
    }
  };
  // A text of the design changed for a line, as the fill says.
  const withText = (object: DrawObject, row: SeriesRow, at: number) =>
    object.kind === "text" ? fill.text(object, row, at) : {};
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
  // Ids that are taken before their objects are added.
  const reserved = new Set<Id>();
  const fresh = (prefix: string): Id => {
    let taken = working;
    let id = newId(taken, prefix);
    while (reserved.has(id)) {
      taken = {
        ...taken,
        objects: { ...taken.objects, [id]: {} as DrawObject },
      };
      id = newId(taken, prefix);
    }
    reserved.add(id);
    return id;
  };
  const all: Id[][] = [];
  for (const [at, row] of rows.entries()) {
    const from = operations.length;
    const line: Id[] = [];
    all.push(line);
    const group = at === 0 && kept !== null ? kept : newId(working, "group");
    apply(
      group === kept
        ? {
            type: "update-group",
            id: kept,
            patch: { name: fill.name(row, at) },
          }
        : { type: "add-group", group: { id: group, name: fill.name(row, at) } },
    );
    // The copies of the design, their references to each other kept among them.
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
      const relink = (other: Id) => copies.get(other) ?? other;
      // Each reference to another object of the design goes to its copy.
      const references = Object.fromEntries(
        (["follows", "centres", "along", "arcFrom"] as const).flatMap((key) => {
          const reference = (object as unknown as Record<string, { id: Id }>)[
            key
          ];
          return reference
            ? [[key, { ...reference, id: relink(reference.id) }]]
            : [];
        }),
      );
      if (at === 0) {
        apply({
          type: "update-object",
          id,
          patch: { ...withText(object, row, at), group },
        });
      } else {
        const layer = working.layers.find((each) =>
          each.objects.includes(id),
        ) as { id: Id; objects: readonly Id[] };
        apply({
          type: "add-object",
          layer: layer.id,
          index: layer.objects.length,
          object: {
            ...object,
            ...references,
            ...withText(object, row, at),
            id: copy,
            name: `${object.name} ${at + 1}`,
            group,
          } as DrawObject,
        });
      }
      line.push(copy);
    }
    yield { at, operations: operations.slice(from) };
  }
  return { operations, working, copies: all };
}

/**
 * The copies of a series where they are made, as seriesSteps makes them: the texts of
 * each say the values of its line where they say {Name} or the name of another column,
 * their outlines drawn anew, and each group is named by the number and the values of
 * its line.
 */
export function seriesCopies(
  document: Document,
  ids: readonly Id[],
  rows: readonly SeriesRow[],
  outline: (text: TextObject, words: string) => string | null,
): SeriesMade {
  const steps = seriesSteps(document, ids, rows, {
    text: (object, row) => {
      const words = filled(object.text, row);
      return words === object.text
        ? {}
        : { text: words, d: outline(object, words) ?? object.d };
    },
    name: (row, at) => `${at + 1}: ${rowName(row, at)}`,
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
  // All of them side by side on the artboard, as tightly as they fit.
  const nested = nestEdit(
    working,
    copies.flat(),
    (object) => boxOf(object),
    gap,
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
