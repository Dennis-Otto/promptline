/**
 * The sheet of a series of names: the names, one per line, or a table such as a CSV;
 * the text of the design that each column goes into; how a name fits, into the width
 * of the words of the design, into a shape around them or at their size; and what
 * becomes of the names before anything is made: those that shrink a lot, and those
 * with characters that the font lacks. Plain functions, for the tests.
 */
import { boxOf } from "../shared/document/check.ts";
import type { Document, DrawObject, Id } from "../shared/document/model.ts";
import type { PersonalLayout } from "../shared/document/personal-job.ts";
import {
  columnHints,
  designTexts,
  NAME_COLUMN,
  type NameTable,
  nameTable,
  type PersonalAsk,
  type PersonalFit,
  type PersonalLine,
  planProblems,
  shapesAround,
} from "../shared/document/personalize.ts";
import { MAX_SERIES, placeholders } from "../shared/document/series.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** How many names that need a look the sheet lists; the rest it counts. */
export const PLAN_LINES = 8;

/** How long the sheet waits after a change before it asks what becomes of the names, in ms. */
export const PLAN_DELAY = 250;

/** The longest words of a text that a choice shows, before it shortens them. */
const LABEL_LENGTH = 28;

/**
 * The names of the sheet as a table: the words of the design's texts the hints of its
 * columns, and a first line of one word its column only where it is Name or a
 * placeholder of the design.
 */
export function sheetTable(
  document: Document,
  design: readonly Id[],
  input: string,
): NameTable {
  return nameTable(input, columnHints(document, design), [
    NAME_COLUMN,
    ...placeholders(document, design),
  ]);
}

/** A text of the design as a choice shows it: its words in quotes, shortened, else its name. */
export function textLabel(
  document: Document,
  id: Id,
  locale: Locale = "en",
): string {
  const object = document.objects[id];
  const words =
    object?.kind === "text" ? object.text.replace(/\s+/g, " ").trim() : "";
  if (!words) {
    return object?.name ?? id;
  }
  const short =
    words.length > LABEL_LENGTH
      ? `${words.slice(0, LABEL_LENGTH - 1)}…`
      : words;
  return textOf(locale)("series.quoted", { words: short });
}

/**
 * The text that each column goes into at first: the text whose words name the column,
 * or whose placeholders do; the first column, which holds the names, else the only
 * text, or the first that no other column took. Null for a column without a text.
 */
export function columnTexts(
  document: Document,
  design: readonly Id[],
  columns: readonly string[],
): Record<string, Id | null> {
  const texts = designTexts(document, design);
  const taken = new Set<Id>();
  const chosen: Record<string, Id | null> = {};
  for (const column of columns) {
    const lower = column.toLowerCase();
    const found = texts.find(
      (object) =>
        !taken.has(object.id) &&
        (object.text.trim().toLowerCase() === lower ||
          placeholders(document, [object.id]).includes(column)),
    );
    chosen[column] = found?.id ?? null;
    if (found) {
      taken.add(found.id);
    }
  }
  const first = columns[0];
  if (first !== undefined && chosen[first] === null) {
    const free = texts.find((object) => !taken.has(object.id));
    chosen[first] = free?.id ?? null;
  }
  return chosen;
}

/**
 * The texts of the series as the choices of the sheet say them: the column that each
 * text takes, by its id, each text once, the first column first; and the text that
 * takes the names, that of the first column with a text. Null where no column has one.
 */
export function chosenTexts(
  columns: readonly string[],
  chosen: Readonly<Record<string, Id | null>>,
): { text: Id; texts: Record<Id, string> } | null {
  const texts: Record<Id, string> = {};
  let text: Id | null = null;
  for (const column of columns) {
    const id = chosen[column];
    if (id && !(id in texts)) {
      texts[id] = column;
      text ??= id;
    }
  }
  return text === null ? null : { text, texts };
}

/**
 * The choices of the texts as HTML: for a plain list, the text that the names go
 * into; for a table, a text for each column, or none.
 */
export function columnsHtml(
  document: Document,
  design: readonly Id[],
  columns: readonly string[],
  chosen: Readonly<Record<string, Id | null>>,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const texts = designTexts(document, design);
  return columns
    .map((column) => {
      const options =
        (columns.length > 1
          ? `<option value="">${escapeHtml(text("series.noText"))}</option>`
          : "") +
        texts
          .map(
            (object) =>
              `<option value="${escapeHtml(object.id)}"${chosen[column] === object.id ? " selected" : ""}>${escapeHtml(textLabel(document, object.id, locale))}</option>`,
          )
          .join("");
      const label =
        columns.length > 1
          ? text("series.column", { column })
          : text("series.namesInto");
      return `<label class="series-option"><span>${escapeHtml(label)}</span><select name="column" data-column="${escapeHtml(column)}">${options}</select></label>`;
    })
    .join("");
}

/**
 * The choices of the fit as HTML: into the width of the text, into each closed shape
 * of the design around it, the smallest first, or at its size; `value` the chosen one.
 */
export function fitHtml(
  document: Document,
  design: readonly Id[],
  text: Id | null,
  value: string,
  locale: Locale = "en",
): string {
  const words = textOf(locale);
  const shapes = text ? shapesAround(document, design, text) : [];
  const choices = [
    { value: "box", label: words("series.fitBox") },
    ...shapes.map((id) => ({
      value: `shape:${id}`,
      label: words("series.fitShape", {
        shape: (document.objects[id] as DrawObject).name,
      }),
    })),
    { value: "none", label: words("series.fitNone") },
  ];
  const chosen = choices.some((each) => each.value === value) ? value : "box";
  return choices
    .map(
      (each) =>
        `<option value="${escapeHtml(each.value)}"${each.value === chosen ? " selected" : ""}>${escapeHtml(each.label)}</option>`,
    )
    .join("");
}

/** The fit that the choice of the sheet and its width say; null where the width is no number above 0. */
export function sheetFit(value: string, width: string): PersonalFit | null {
  if (value === "none") {
    return { kind: "none" };
  }
  if (value.startsWith("shape:")) {
    return { kind: "shape", shape: value.slice("shape:".length) };
  }
  if (width.trim() === "") {
    return { kind: "box" };
  }
  const mm = parseMm(width);
  return mm !== null && mm > 0 ? { kind: "box", width: mm } : null;
}

/** The width of a text of the design, which the field of the width shows while it is empty: its box, to the tenth of a mm. */
export function widthHint(
  document: Document,
  text: Id | null,
  locale: Locale = "en",
): string {
  const object = text ? document.objects[text] : undefined;
  const box = object ? boxOf(object) : null;
  return box ? formatNumber(locale, Math.round(box.width * 10) / 10) : "";
}

/** What the sheet asks of the main process: a series, and how its copies are laid out. */
export type SheetAsk = PersonalAsk & { readonly layout: PersonalLayout };

/**
 * What the sheet asks with its names, its choices of the texts and its fit, or why it
 * can't ask yet, in the words of the window: no names, too many, no text for the
 * names, a row without a name, or a width that is no number above 0.
 */
export function sheetAsk(
  design: readonly Id[],
  table: NameTable,
  chosen: Readonly<Record<string, Id | null>>,
  fit: PersonalFit | null,
  layout: PersonalLayout,
  locale: Locale = "en",
): SheetAsk | string {
  const text = textOf(locale);
  if (table.rows.length === 0) {
    return text("series.empty");
  }
  if (table.rows.length > MAX_SERIES) {
    return text("series.tooMany", { max: MAX_SERIES });
  }
  const texts = chosenTexts(table.columns, chosen);
  if (!texts) {
    return text("series.chooseText");
  }
  const column = texts.texts[texts.text] as string;
  const empty = table.rows.findIndex(
    (row) => (row[column] ?? "").trim() === "",
  );
  if (empty >= 0) {
    return text("series.noName", { line: empty + 1, column });
  }
  if (!fit) {
    return text("series.badWidth");
  }
  return { design, ...texts, rows: table.rows, fit, layout };
}

/**
 * What the plan says as HTML: how many names, and those that need a look, at most
 * PLAN_LINES of them, each with the share of its size that it keeps, the characters
 * that the font lacks, and whether it missed its shape.
 */
export function planHtml(
  lines: readonly PersonalLine[],
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const problems = planProblems(lines);
  const counts = [
    [problems.shrunk.length, "series.planShrunk"],
    [problems.missing.length, "series.planMissing"],
    [problems.unfitted.length, "series.planUnfitted"],
  ] as const;
  const said = counts.filter(([count]) => count > 0);
  const summary =
    said.length === 0
      ? text("series.planFine", { count: problems.names })
      : [
          text("series.planCount", { count: problems.names }),
          ...said.map(([count, key]) => text(key, { count })),
        ].join(" · ");
  const shrunk = new Map(
    problems.shrunk.map((each) => [each.name, each.percent]),
  );
  const looks = lines.flatMap((line) => {
    const what = [
      ...(shrunk.has(line.name)
        ? [text("series.percent", { percent: shrunk.get(line.name) as number })]
        : []),
      ...(line.missing.length > 0
        ? [text("series.lacks", { characters: line.missing.join(" ") })]
        : []),
      ...(line.fits ? [] : [text("series.noFit")]),
    ];
    return what.length > 0
      ? [
          `<li><span class="series-name">${escapeHtml(line.name)}</span><span class="series-what">${escapeHtml(what.join(" · "))}</span></li>`,
        ]
      : [];
  });
  const more = looks.length - PLAN_LINES;
  return (
    `<p class="series-summary${said.length > 0 ? " warn" : ""}">${escapeHtml(summary)}</p>` +
    (looks.length > 0
      ? `<ul class="series-looks">${looks.slice(0, PLAN_LINES).join("")}${more > 0 ? `<li class="series-more">${escapeHtml(text("series.more", { count: more }))}</li>` : ""}</ul>`
      : "")
  );
}
