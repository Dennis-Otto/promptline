/**
 * A design personalised for a list of names, such as a Christmas bauble with another
 * name on each: the design once for each name, the name in place of the words of one
 * of its texts, fitted where those words were. A name takes their size, or a smaller
 * one where it is longer, so that it never runs over the width of the words of the
 * design, or over a shape of the design that it is fitted into; it keeps their middle
 * and their font. A table, such as a CSV of orders, fills several texts, a column each.
 * A text along a curve, or bent by a radius, stays on its curve. Before the copies are
 * made, a plan says which names shrink a lot and which have letters that the font
 * lacks. Plain functions, so that the window, the chat and the worker that makes the
 * copies fit alike.
 */
import { alongOutline, curveOf, straightLayout } from "./along.ts";
import { boxOf } from "./check.ts";
import { closedShape, fitTextEdit, fittableText } from "./fit-text.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  IDENTITY,
  type Id,
  type Matrix,
  type Text as TextObject,
} from "./model.ts";
import type { ObjectPatch, Operation } from "./operations.ts";
import {
  filled,
  MAX_SERIES,
  placeholders,
  rowName,
  type SeriesMade,
  type SeriesRow,
  seriesSteps,
} from "./series.ts";
import {
  capShare,
  LINE_HEIGHT,
  missingCharacters,
  type OutlineFont,
  type TextLayout,
  textOutline,
  textWidth,
} from "./text.ts";

/** A name that keeps less than this share of the size of the words of the design has shrunk a lot, which the plan says. */
export const SHRUNK = 0.7;

/** The column that a plain list of names fills, one name per line, where no text of the design names another. */
export const NAME_COLUMN = "Name";

/** The smallest size of font in mm that a name shrinks to. */
const SMALLEST = 0.01;

type Point = readonly [number, number];

/** How the names are fitted where the words of the design were. */
export type PersonalFit =
  /** Into the width of the words of the design, or into a width of its own in mm; never larger than they were. */
  | { readonly kind: "box"; readonly width?: number | undefined }
  /** Into a closed shape of the design, at a margin from its edge, no larger than the words of the design were. */
  | {
      readonly kind: "shape";
      readonly shape: Id;
      readonly margin?: number | undefined;
    }
  /** At the size of the words of the design, however long a name is. */
  | { readonly kind: "none" };

/** A table of names: its columns, and its rows, each a value for each column. */
export interface NameTable {
  readonly columns: readonly string[];
  readonly rows: readonly SeriesRow[];
}

/** What a personalisation does, as personalRequest checks it. */
export interface PersonalRequest {
  /** The objects of the design. */
  readonly design: readonly Id[];
  /** The text that takes the names: each copy and its group are named by it, and the fit into a shape is for it. */
  readonly text: Id;
  /** The column that each text of the design takes, by the id of the text. */
  readonly texts: Readonly<Record<Id, string>>;
  readonly rows: readonly SeriesRow[];
  readonly fit: PersonalFit;
}

/** What the window or the chat asks, before personalRequest checks it and fills in what it leaves out. */
export interface PersonalAsk {
  readonly design: readonly Id[];
  readonly text?: Id | undefined;
  readonly rows: readonly SeriesRow[];
  readonly texts?: Readonly<Record<Id, string>> | undefined;
  readonly fit?: PersonalFit | undefined;
}

/** A line of the plan: what becomes of a name. */
export interface PersonalLine {
  /** The name of the copy, the value of the column of the text that takes the names. */
  readonly name: string;
  /** The smallest share of their size that the texts of the copy keep, 1 where all keep it. */
  readonly scale: number;
  /** The characters of its words that the font of their text lacks, each once. */
  readonly missing: readonly string[];
  /** Whether its words fit into the shape that they are fitted into; false where they took the width of the design's words instead. */
  readonly fits: boolean;
}

/** The font of a family, as the caller has it; null for one that it can't read. */
export type FontOf = (family: string) => OutlineFont | null;

/**
 * The cells of a line of a table, split where the separator stands outside of double
 * quotes, as a spreadsheet writes a cell that holds the separator, such as
 * "Müller, Anna"; each trimmed, its quotes taken away.
 */
export function cellsOf(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < line.length; at += 1) {
    const character = line[at] as string;
    if (quoted) {
      if (character !== '"') {
        cell += character;
      } else if (line[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else {
        quoted = false;
      }
    } else if (character === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (character === separator) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/**
 * The names of a list, one per line, or the rows of a table whose first line names
 * its columns, as a CSV or a range copied from a spreadsheet: split by tabs or
 * semicolons, and by commas where the first line names a column that the design
 * knows (`hints`, such as the words of its texts), as a name may hold a comma. A first
 * line of one word names a column only where it is one of `lone`, such as Name or a
 * placeholder of the design, as the first name of a list may well be the sample name
 * of the design itself. A plain list fills the first hint, else the column Name. Empty
 * lines are left out.
 */
export function nameTable(
  input: string,
  hints: readonly string[] = [],
  lone: readonly string[] = [NAME_COLUMN],
): NameTable {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const first = lines[0] ?? "";
  const separator = first.includes("\t")
    ? "\t"
    : first.includes(";")
      ? ";"
      : ",";
  const header = cellsOf(first, separator);
  const known = [...hints, NAME_COLUMN];
  const named = (names: readonly string[], cell: string) =>
    names.some((name) => name.toLowerCase() === cell.toLowerCase());
  const table =
    lines.length > 1 &&
    (separator !== "," ||
      (header.length > 1
        ? header.some((cell) => named(known, cell))
        : named(lone, header[0] as string)));
  if (table) {
    const columns = header.map((cell, at) => cell || `Column ${at + 1}`);
    return {
      columns,
      rows: lines.slice(1).map((line) => {
        const cells = cellsOf(line, separator);
        return Object.fromEntries(
          columns.map((column, at) => [column, cells[at] ?? ""]),
        );
      }),
    };
  }
  const column = hints[0] ?? NAME_COLUMN;
  return {
    columns: [column],
    rows: lines.map((line) => ({ [column]: line })),
  };
}

/**
 * The objects of a design with each group whole that it has a member of, in the order
 * of the layers: a text selected in its group stands for the group, so that each copy
 * takes the tag that the name is on.
 */
export function wholeDesign(document: Document, ids: readonly Id[]): Id[] {
  const groups = new Set(
    ids.flatMap((id) => {
      const group = document.objects[id]?.group;
      return group ? [group] : [];
    }),
  );
  return document.layers.flatMap((layer) =>
    layer.objects.filter((id) => {
      const group = document.objects[id]?.group;
      return (
        ids.includes(id) || (typeof group === "string" && groups.has(group))
      );
    }),
  );
}

/** The texts of a design, in its order. */
export function designTexts(
  document: Document,
  design: readonly Id[],
): TextObject[] {
  return design.flatMap((id) => {
    const object = document.objects[id];
    return object?.kind === "text" ? [object] : [];
  });
}

/**
 * The words that the design's texts give as hints of the columns of a table: their
 * placeholders, such as Name of {Name}, and the words of each text of one line.
 */
export function columnHints(
  document: Document,
  design: readonly Id[],
): string[] {
  return [
    ...new Set([
      ...placeholders(document, design),
      ...designTexts(document, design)
        .map((text) => text.text.trim())
        .filter((words) => words !== "" && !words.includes("\n")),
    ]),
  ];
}

/**
 * The column that each text of a design takes by itself: a text whose words are the
 * name of a column, such as a text "Datum" of a column Datum; and the text that takes
 * the names, the first column that no other text took, unless its placeholders take
 * their columns by their names.
 */
export function textColumns(
  document: Document,
  design: readonly Id[],
  text: Id,
  columns: readonly string[],
): Record<Id, string> {
  const taken: Record<Id, string> = {};
  for (const object of designTexts(document, design)) {
    const words = object.text.trim().toLowerCase();
    const column = columns.find((each) => each.toLowerCase() === words);
    if (column !== undefined) {
      taken[object.id] = column;
    }
  }
  const named = placeholders(document, [text]).some((name) =>
    columns.includes(name),
  );
  if (!(text in taken || named) && columns.length > 0) {
    const used = new Set(Object.values(taken));
    taken[text] =
      columns.find((column) => !used.has(column)) ?? (columns[0] as string);
  }
  return taken;
}

/**
 * The words of a text of the design for a row: its placeholders filled where the row
 * fills one, else the value of its column where it takes one, else its words as they are.
 */
export function wordsFor(
  object: TextObject,
  row: SeriesRow,
  column: string | undefined,
): string {
  const words = filled(object.text, row);
  return words !== object.text || column === undefined
    ? words
    : (row[column] ?? "");
}

/** The ids of the texts of a design that a request changes: those with a column, and those whose placeholders a column fills. */
export function personalTextIds(
  document: Document,
  request: Pick<PersonalRequest, "design" | "texts" | "rows">,
): Id[] {
  const columns = new Set(request.rows.flatMap((row) => Object.keys(row)));
  return designTexts(document, request.design)
    .filter(
      (object) =>
        request.texts[object.id] !== undefined ||
        placeholders(document, [object.id]).some((name) => columns.has(name)),
    )
    .map((object) => object.id);
}

/**
 * The closed shapes of a design that a text lies in, the middle of its box within the
 * box of the shape, the smallest first: those that its name can be fitted into.
 */
export function shapesAround(
  document: Document,
  design: readonly Id[],
  text: Id,
): Id[] {
  const words = document.objects[text];
  const box = words ? boxOf(words) : null;
  if (!box) {
    return [];
  }
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  return design
    .flatMap((id) => {
      const object = document.objects[id];
      const around =
        id !== text && closedShape(object) ? boxOf(object as DrawObject) : null;
      return around &&
        x >= around.x &&
        x <= around.x + around.width &&
        y >= around.y &&
        y <= around.y + around.height
        ? [{ id, area: around.width * around.height }]
        : [];
    })
    .sort((one, two) => one.area - two.area)
    .map((shape) => shape.id);
}

/**
 * The name of a row, as its copy, its group and the plan say it: the value of the
 * column of the text that takes the names, the values that fill its placeholders, or
 * the values of the row or its number where it takes none.
 */
export function nameOf(
  document: Document,
  request: Pick<PersonalRequest, "text" | "texts">,
  row: SeriesRow,
  at: number,
): string {
  const column = request.texts[request.text];
  const own =
    column === undefined
      ? placeholders(document, [request.text])
          .flatMap((name) => (row[name] === undefined ? [] : [row[name]]))
          .join(" ")
          .trim()
      : (row[column] ?? "").trim();
  return own || rowName(row, at);
}

/**
 * Checks what the window or the chat asks of a personalisation, and fills in what it
 * leaves out: the text that takes the names (the only text of the design, else the one
 * whose words name a column), the columns of the texts (textColumns), and the fit into
 * the width of the words. A DocumentError says what is wrong, such as a design without
 * a text, a line without a name, or a shape that is not closed.
 */
export function personalRequest(
  document: Document,
  ask: PersonalAsk,
): PersonalRequest {
  const design = wholeDesign(document, ask.design);
  const texts = designTexts(document, design);
  if (texts.length === 0) {
    throw new DocumentError(
      "The design has no text to take the names: select a design with a text, such as a group with a name on it.",
    );
  }
  const { rows } = ask;
  if (rows.length === 0) {
    throw new DocumentError("A series of names needs at least one name.");
  }
  if (rows.length > MAX_SERIES) {
    throw new DocumentError(
      `A series of names makes at most ${MAX_SERIES} copies at once.`,
    );
  }
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lower = columns.map((column) => column.toLowerCase());
  const named = texts.find((object) =>
    lower.includes(object.text.trim().toLowerCase()),
  );
  const text =
    ask.text ?? (texts.length === 1 ? texts[0]?.id : named?.id) ?? null;
  if (text === null) {
    throw new DocumentError(
      `The design has ${texts.length} texts: name the one that takes the names, ${texts.map((object) => `${object.name} (${object.id})`).join(", ")}.`,
    );
  }
  if (!texts.some((object) => object.id === text)) {
    throw new DocumentError(
      `${document.objects[text]?.name ?? text} is no text of the design: ${texts.map((object) => `${object.name} (${object.id})`).join(", ")} are.`,
    );
  }
  const taken = ask.texts
    ? Object.fromEntries(
        Object.entries(ask.texts).filter(
          ([id, column]) =>
            texts.some((object) => object.id === id) &&
            columns.includes(column),
        ),
      )
    : textColumns(document, design, text, columns);
  const request = { design, text, texts: taken, rows };
  if (!personalTextIds(document, request).includes(text)) {
    throw new DocumentError(
      `The text ${document.objects[text]?.name} takes no column of the names: ${columns.join(", ")}.`,
    );
  }
  const column = taken[text];
  const empty =
    column === undefined
      ? -1
      : rows.findIndex((row) => (row[column] ?? "").trim() === "");
  if (empty >= 0) {
    throw new DocumentError(
      `Line ${empty + 1} has no name in the column ${column}.`,
    );
  }
  const fit = ask.fit ?? { kind: "box" };
  if (fit.kind === "shape" && !closedShape(document.objects[fit.shape])) {
    throw new DocumentError(
      `${document.objects[fit.shape]?.name ?? fit.shape} is no closed shape that a name fits into.`,
    );
  }
  if (fit.kind === "box" && fit.width !== undefined && !(fit.width > 0)) {
    throw new DocumentError("The width that the names fit into is above 0.");
  }
  return { ...request, fit };
}

/** A text fitted for a copy: the change of the text, the share of its size it keeps, whether it fits its shape, and the characters its font lacks. */
interface Fitted {
  readonly patch: ObjectPatch;
  readonly scale: number;
  readonly fits: boolean;
  readonly missing: string[];
}

const tidy = (value: number) => Math.round(value * 10_000) / 10_000 + 0;

/** The words of a text laid out at a size: their outline in the text's own room, and how wide they are. */
interface Laid {
  readonly d: string | null;
  readonly width: number;
}

/**
 * A text with other words, fitted where its words are: the size of its font, as large
 * as it is or smaller where the words are wider than `room` mm (none: as large as it
 * is), its outline in that size, and its transform moved so that the middle of the
 * words stays where it was. A straight text measures the outline of its letters and
 * keeps the middle of its capitals; a bent one measures its words along their circle
 * and keeps the centre of the circle; one along a curve keeps its place on the curve.
 */
function fittedInBox(
  document: Document,
  object: TextObject,
  words: string,
  room: number | null,
  font: OutlineFont,
): { patch: ObjectPatch; size: number } {
  const layout: TextLayout = straightLayout(object);
  const arc = object.arc ?? 0;
  const curve = object.along ? curveOf(document, object.along) : null;
  const bent = curve !== null || Math.abs(arc) > 1e-9;
  const laid = (text: string, size: number): Laid => {
    const d = textOutline(font, text, size, {
      ...layout,
      ...(Math.abs(arc) > 1e-9 ? { arc } : {}),
    });
    const box = d ? localBox(d) : null;
    return {
      d,
      width: bent ? textWidth(font, text, size, layout) : (box?.width ?? 0),
    };
  };
  const before = object.fontSize;
  const original = laid(object.text, before);
  const at = (size: number) => laid(words, size);
  let size = before;
  let made = at(before);
  const limit = (room ?? Number.POSITIVE_INFINITY) + 1e-6;
  if (made.width > limit) {
    // The width grows in a straight line with the size, plus the space between the
    // letters, which doesn't: two sizes tell both, and so the size that fits.
    const half = at(before / 2);
    const grows = Math.max((made.width - half.width) / (before / 2), 1e-9);
    const fixed = made.width - grows * before;
    size = Math.min(
      before,
      Math.max(
        SMALLEST,
        Math.floor((((room as number) - fixed) / grows) * 100) / 100,
      ),
    );
    made = at(size);
    while (made.width > limit && size > SMALLEST) {
      size = Math.max(SMALLEST, Math.floor(size * 99) / 100);
      made = at(size);
    }
  }
  if (curve !== null && object.along) {
    return {
      size,
      patch: {
        text: words,
        fontSize: size,
        d:
          alongOutline(font, words, size, layout, curve, object.along) ??
          undefined,
        transform: [...IDENTITY],
      },
    };
  }
  const anchor = (text: string, laidOut: Laid, scale: number): Point => {
    if (bent) {
      return [
        textWidth(font, text, scale, layout) / 2,
        arc + (font.ascender * scale) / font.unitsPerEm,
      ];
    }
    const box = laidOut.d ? localBox(laidOut.d) : null;
    const lines = text.split("\n").length;
    return [
      box ? box.x + box.width / 2 : 0,
      (font.ascender * scale) / font.unitsPerEm +
        ((lines - 1) * scale * (layout.lineHeight ?? LINE_HEIGHT) -
          capShare(font) * scale) /
          2,
    ];
  };
  const [a, b, c, d, e, f] = object.transform;
  const [x0, y0] = anchor(object.text, original, before);
  const [x1, y1] = anchor(words, made, size);
  const transform: Matrix = [
    a,
    b,
    c,
    d,
    tidy(e + a * (x0 - x1) + c * (y0 - y1)),
    tidy(f + b * (x0 - x1) + d * (y0 - y1)),
  ];
  return {
    size,
    patch: { text: words, fontSize: size, d: made.d ?? undefined, transform },
  };
}

/** The box of an outline in the text's own room. */
function localBox(d: string) {
  return boxOf({
    id: "",
    name: "",
    kind: "path",
    d,
    transform: [...IDENTITY],
    style: { fill: null, stroke: null, strokeWidth: 0 },
    process: null,
  });
}

/**
 * A text of the design with the words of a copy, fitted as the request says: into a
 * shape where it is the text that takes the names and fits it, at most as large as it
 * is; else into the width of its words, or the width that the request gives it.
 */
export function fittedText(
  document: Document,
  object: TextObject,
  words: string,
  request: Pick<PersonalRequest, "text" | "fit">,
  font: OutlineFont,
): Fitted {
  const missing = missingCharacters(font, words);
  const { fit } = request;
  const main = object.id === request.text;
  let fits = true;
  if (main && fit.kind === "shape" && fittableText(object)) {
    const variant: Document = {
      ...document,
      objects: { ...document.objects, [object.id]: { ...object, text: words } },
    };
    const made = fitTextEdit(variant, object.id, fit.shape, font, {
      margin: fit.margin,
      most: object.fontSize,
    });
    if (typeof made !== "string") {
      const [update] = made.operations as Extract<
        Operation,
        { type: "update-object" }
      >[];
      return {
        patch: { ...update?.patch, text: words },
        scale: made.fontSize / object.fontSize,
        fits,
        missing,
      };
    }
    fits = false;
  }
  const room =
    fit.kind === "none"
      ? null
      : main && fit.kind === "box" && fit.width !== undefined
        ? fit.width
        : widthOf(document, object, font);
  const { patch, size } = fittedInBox(document, object, words, room, font);
  return { patch, scale: size / object.fontSize, fits, missing };
}

/**
 * The width of the words of a text of the design: of their letters where it is
 * straight, along their circle or curve where it bends; null where they draw nothing,
 * which leaves no width to keep to.
 */
function widthOf(
  document: Document,
  object: TextObject,
  font: OutlineFont,
): number | null {
  const layout = straightLayout(object);
  const curve = object.along ? curveOf(document, object.along) : null;
  const width =
    curve !== null || Math.abs(object.arc ?? 0) > 1e-9
      ? textWidth(font, object.text, object.fontSize, layout)
      : (() => {
          const d = textOutline(font, object.text, object.fontSize, layout);
          return d
            ? (localBox(d) as NonNullable<ReturnType<typeof localBox>>).width
            : 0;
        })();
  return width > 0 ? width : null;
}

/**
 * What becomes of the design for a row: the change of each text that the row changes,
 * and the line of the plan. A DocumentError where the font of a text can't be read.
 */
export function personalLine(
  document: Document,
  request: PersonalRequest,
  row: SeriesRow,
  at: number,
  fontOf: FontOf,
): { line: PersonalLine; patches: Map<Id, ObjectPatch> } {
  const patches = new Map<Id, ObjectPatch>();
  let scale = 1;
  let fits = true;
  const missing = new Set<string>();
  for (const id of personalTextIds(document, request)) {
    const object = document.objects[id] as TextObject;
    const words = wordsFor(object, row, request.texts[id]);
    if (words === object.text) {
      continue;
    }
    const font = fontOf(object.fontFamily);
    if (!font) {
      throw new DocumentError(
        `The font ${object.fontFamily} of ${object.name} can't be read here, so it can't take the names.`,
      );
    }
    const fitted = fittedText(document, object, words, request, font);
    patches.set(id, fitted.patch);
    scale = Math.min(scale, fitted.scale);
    fits &&= fitted.fits;
    for (const character of fitted.missing) {
      missing.add(character);
    }
  }
  return {
    line: {
      name: nameOf(document, request, row, at),
      scale: Math.round(scale * 1000) / 1000,
      missing: [...missing],
      fits,
    },
    patches,
  };
}

/** The plan of a personalisation: what becomes of each name, before anything is made. */
export function personalPlan(
  document: Document,
  request: PersonalRequest,
  fontOf: FontOf,
): PersonalLine[] {
  return request.rows.map(
    (row, at) => personalLine(document, request, row, at, fontOf).line,
  );
}

/** A copy made, as a personalisation tells it: how many of how many, and the steps of this one. */
export interface CopyProgress {
  readonly made: number;
  readonly of: number;
  readonly operations: Operation[];
}

/** The copies of a personalisation, with the line of the plan of each. */
export interface PersonalCopies extends SeriesMade {
  readonly lines: PersonalLine[];
}

/**
 * The copies of a personalisation, one for each row, as the series makes them: the
 * design takes the first row in its own group, renamed after the name, and a copy
 * takes each other row, a group of its own named after its name, its texts fitted.
 * After each copy come its steps, so that the window can show it as it comes.
 */
export function* personalCopies(
  document: Document,
  request: PersonalRequest,
  fontOf: FontOf,
): Generator<CopyProgress, PersonalCopies> {
  const lines: PersonalLine[] = [];
  // The line of a row, made once at its first ask: its name comes before its texts.
  const made = new Map<number, ReturnType<typeof personalLine>>();
  const of = (row: SeriesRow, at: number) => {
    let line = made.get(at);
    if (!line) {
      line = personalLine(document, request, row, at, fontOf);
      made.clear();
      made.set(at, line);
      lines.push(line.line);
    }
    return line;
  };
  const steps = seriesSteps(document, request.design, request.rows, {
    text: (object, row, at) => of(row, at).patches.get(object.id) ?? {},
    name: (row, at) => of(row, at).line.name,
    keepGroup: true,
  });
  for (;;) {
    const next = steps.next();
    if (next.done) {
      return { ...next.value, lines };
    }
    yield {
      made: next.value.at + 1,
      of: request.rows.length,
      operations: next.value.operations,
    };
  }
}

/** The label of the step of a personalisation, which the history lists. */
export function personalLabel(count: number): string {
  return count === 1
    ? "Make a series of 1 name"
    : `Make a series of ${count} names`;
}

/** What a plan says of its names, as the chat hears it: how many, and those that need a look. */
export interface PlanProblems {
  readonly names: number;
  /** The names that kept less than SHRUNK of their size, with the share they kept in percent. */
  readonly shrunk: { readonly name: string; readonly percent: number }[];
  /** The names with characters that the font lacks, and those characters. */
  readonly missing: { readonly name: string; readonly characters: string }[];
  /** The names that didn't fit into their shape and took the width of the design's words instead. */
  readonly unfitted: string[];
}

/** The names of a plan that need a look before they are made: those that shrank a lot, lack characters, or missed their shape. */
export function planProblems(lines: readonly PersonalLine[]): PlanProblems {
  return {
    names: lines.length,
    shrunk: lines
      .filter((line) => line.scale < SHRUNK)
      .map((line) => ({
        name: line.name,
        percent: Math.round(line.scale * 100),
      })),
    missing: lines
      .filter((line) => line.missing.length > 0)
      .map((line) => ({ name: line.name, characters: line.missing.join("") })),
    unfitted: lines.filter((line) => !line.fits).map((line) => line.name),
  };
}
