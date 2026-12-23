/**
 * The sheet of papercraft: the model, a shape of a few numbers, a file of a model of 3D,
 * SolidCraft's body or the drawing's 3D view, and the paper, its machine, its sheet,
 * its size, its folds and what is printed. It starts with a low-poly ball as large as
 * the C1's mat takes it: one click unfolds it. As plain functions, so that the tests
 * run them without a page.
 */
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import {
  MAX_FACES,
  MAX_SIZE,
  MIN_FACES,
  MIN_SIZE,
} from "../shared/papercraft/model.ts";
import {
  DEFAULT_SHEETS,
  FOLD_LINES,
  PAPER_MACHINES,
  PAPER_NAME_KEYS,
  PAPER_SHEETS,
  type PaperMachine,
  type PaperSheet,
  PRINTS,
} from "../shared/papercraft/paper.ts";
import {
  MAX_SHAPE,
  SHAPE_COUNTS,
  SHAPE_DEFAULTS,
  SHAPE_KINDS,
  SHAPE_NUMBERS,
  type ShapeKind,
  shapeTakes,
} from "../shared/papercraft/shapes.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** Where the model of the sheet comes from. */
export const PAPER_SOURCES = ["shape", "file", "solidcraft", "design"] as const;
export type PaperSourceKind = (typeof PAPER_SOURCES)[number];

/** What the sheet shows: each field as typed. */
export interface PaperSheetState {
  readonly source: PaperSourceKind;
  readonly shape: ShapeKind;
  /** The numbers of the shape as typed, by their names. */
  readonly numbers: Readonly<Record<string, string>>;
  /** The name of the file chosen; null before one is. */
  readonly file: string | null;
  readonly body: string;
  readonly part: string;
  readonly machine: PaperMachine;
  readonly sheet: PaperSheet;
  readonly size: string;
  readonly fit: boolean;
  readonly faces: string;
  readonly folds: (typeof FOLD_LINES)[number];
  readonly print: (typeof PRINTS)[number];
  readonly color: string;
  readonly tabs: boolean;
  readonly marks: boolean;
}

export const PAPER_SHEET_START: PaperSheetState = {
  source: "shape",
  shape: "ball",
  numbers: {},
  file: null,
  body: "",
  part: "",
  machine: "c1",
  sheet: "mat",
  size: "",
  fit: true,
  faces: "",
  folds: "score",
  print: "none",
  color: "#74c0fc",
  tabs: true,
  marks: true,
};

/** A select of a few values, each with its label. */
function select(
  name: string,
  values: readonly string[],
  chosen: string,
  label: (value: string) => string,
): string {
  return `<select name="${name}">${values
    .map(
      (value) =>
        `<option value="${value}"${value === chosen ? " selected" : ""}>${escapeHtml(label(value))}</option>`,
    )
    .join("")}</select>`;
}

/** The form of the sheet as HTML, in the language. */
export function papercraftSheetHtml(
  state: PaperSheetState,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const row = (label: MessageKey, control: string) =>
    `<label class="setting"><span>${escapeHtml(text(label))}</span>${control}</label>`;
  const check = (label: MessageKey, name: string, on: boolean) =>
    row(
      label,
      `<input type="checkbox" role="switch" name="${name}"${on ? " checked" : ""}>`,
    );
  const start = SHAPE_DEFAULTS[state.shape] as unknown as Record<
    string,
    number
  >;
  const model =
    state.source === "shape"
      ? row(
          "papercraft.shape",
          select("shape", SHAPE_KINDS, state.shape, (kind) =>
            text(`papercraft.shape.${kind}` as MessageKey),
          ),
        ) +
        SHAPE_NUMBERS[state.shape]
          .map((key) =>
            row(
              `papercraft.${key}` as MessageKey,
              SHAPE_COUNTS[key]
                ? `<input name="${key}" value="${escapeHtml(state.numbers[key] ?? String(start[key]))}" inputmode="numeric" autocomplete="off">`
                : `<span class="with-unit"><input name="${key}" value="${escapeHtml(state.numbers[key] ?? formatNumber(locale, start[key] as number))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span>`,
            ),
          )
          .join("")
      : state.source === "file"
        ? `<div class="setting"><span>${escapeHtml(text("papercraft.file"))}</span><span class="papercraft-pick"><span class="papercraft-file">${escapeHtml(state.file ?? text("papercraft.noFile"))}</span><button type="button" data-papercraft="file">${escapeHtml(text("papercraft.choose"))}</button></span></div>`
        : state.source === "solidcraft"
          ? row(
              "papercraft.body",
              `<input name="body" value="${escapeHtml(state.body)}" placeholder="${escapeHtml(text("papercraft.bodyHint"))}" autocomplete="off">`,
            )
          : row(
              "papercraft.part",
              `<input name="part" value="${escapeHtml(state.part)}" placeholder="${escapeHtml(text("papercraft.partHint"))}" autocomplete="off">`,
            );
  const sheets = PAPER_SHEETS.filter(
    (sheet) => sheet !== "mat" || state.machine === "c1",
  );
  const prints = state.machine === "x1" ? ["none"] : PRINTS;
  const folds = state.machine === "o1" ? ["score"] : FOLD_LINES;
  return (
    `<div class="settings-group">${row(
      "papercraft.source",
      select("source", PAPER_SOURCES, state.source, (source) =>
        text(`papercraft.source.${source}` as MessageKey),
      ),
    )}${model}</div>` +
    `<div class="settings-group">${row(
      "papercraft.machine",
      select("machine", PAPER_MACHINES, state.machine, (machine) =>
        machine.toUpperCase(),
      ),
    )}${row(
      "papercraft.sheet",
      select("sheet", sheets, state.sheet, (sheet) =>
        text(`papercraft.sheet.${sheet}` as MessageKey),
      ),
    )}${check("papercraft.fit", "fit", state.fit)}${
      state.fit
        ? ""
        : row(
            "papercraft.size",
            `<span class="with-unit"><input name="size" value="${escapeHtml(state.size)}" placeholder="${escapeHtml(text("papercraft.sizeHint"))}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span>`,
          )
    }${row(
      "papercraft.faces",
      `<input name="faces" value="${escapeHtml(state.faces)}" placeholder="${escapeHtml(text("papercraft.facesHint"))}" inputmode="numeric" autocomplete="off">`,
    )}</div>` +
    `<div class="settings-group">${row(
      "papercraft.folds",
      select("folds", folds, state.folds, (each) =>
        text(`papercraft.folds.${each}` as MessageKey),
      ),
    )}${row(
      "papercraft.print",
      select("print", prints, state.print, (each) =>
        text(`papercraft.print.${each}` as MessageKey),
      ),
    )}${
      state.print === "none"
        ? ""
        : row(
            "papercraft.color",
            `<input type="color" name="color" value="${escapeHtml(state.color)}">`,
          )
    }${check("papercraft.tabs", "tabs", state.tabs)}${check("papercraft.numbers", "marks", state.marks)}</div>` +
    `<p class="hint">${escapeHtml(text("papercraft.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-papercraft="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("papercraft.make"))}</button></div>`
  );
}

/**
 * The state of the sheet from the values of its form, as typed: a machine that changes
 * takes its own sheet, and the print and the folds that it can't make fall back.
 */
export function paperSheetState(
  before: PaperSheetState,
  values: Readonly<Record<string, string>>,
): PaperSheetState {
  const among = <T extends string>(
    list: readonly T[],
    value: string | undefined,
    or: T,
  ): T => (list.includes(value as T) ? (value as T) : or);
  const machine = among(PAPER_MACHINES, values.machine, before.machine);
  const shape = among(SHAPE_KINDS, values.shape, before.shape);
  const sheet =
    machine === before.machine
      ? among(PAPER_SHEETS, values.sheet, before.sheet)
      : DEFAULT_SHEETS[machine];
  const numbers =
    shape === before.shape
      ? {
          ...before.numbers,
          ...Object.fromEntries(
            SHAPE_NUMBERS[shape].flatMap((key) =>
              values[key] === undefined ? [] : [[key, values[key]]],
            ),
          ),
        }
      : {};
  return {
    source: among(PAPER_SOURCES, values.source, before.source),
    shape,
    numbers,
    file: before.file,
    body: values.body ?? before.body,
    part: values.part ?? before.part,
    machine,
    sheet: sheet === "mat" && machine !== "c1" ? "a4" : sheet,
    size: values.size ?? before.size,
    fit: values.fit === undefined ? before.fit : values.fit === "true",
    faces: values.faces ?? before.faces,
    folds:
      machine === "o1"
        ? "score"
        : among(FOLD_LINES, values.folds, before.folds),
    print:
      machine === "x1" ? "none" : among(PRINTS, values.print, before.print),
    color: /^#[0-9a-f]{6}$/i.test(values.color ?? "")
      ? (values.color as string)
      : before.color,
    tabs: values.tabs === undefined ? before.tabs : values.tabs === "true",
    marks: values.marks === undefined ? before.marks : values.marks === "true",
  };
}

/** What the sheet asks of the main process, or why it can't. */
export function paperSheetAsk(
  state: PaperSheetState,
  locale: Locale = "en",
): Record<string, unknown> | string {
  const text = textOf(locale);
  const refused = (field: MessageKey, least: number, most: number) =>
    text("papercraft.refused", {
      field: text(field),
      least: formatNumber(locale, least),
      most: formatNumber(locale, most),
    });
  let source: Record<string, unknown>;
  if (state.source === "shape") {
    const start = SHAPE_DEFAULTS[state.shape] as unknown as Record<
      string,
      number
    >;
    const shape: Record<string, unknown> = { kind: state.shape };
    for (const key of SHAPE_NUMBERS[state.shape]) {
      const typed = state.numbers[key];
      const value = typed === undefined ? start[key] : parseMm(typed);
      // As the main process takes it, which would refuse it once the sheet is gone.
      if (value === null || !shapeTakes(key, value as number)) {
        const label = `papercraft.${key}` as MessageKey;
        const count = SHAPE_COUNTS[key];
        return count || key === "top"
          ? refused(label, ...(count ?? [0, MAX_SHAPE]))
          : text("papercraft.refusedAbove", {
              field: text(label),
              most: formatNumber(locale, MAX_SHAPE),
            });
      }
      shape[key] = value;
    }
    source = { kind: "shape", shape };
  } else if (state.source === "solidcraft") {
    source = state.body.trim()
      ? { kind: "solidcraft", body: state.body.trim() }
      : { kind: "solidcraft" };
  } else if (state.source === "design") {
    source = state.part.trim()
      ? { kind: "design", part: state.part.trim() }
      : { kind: "design" };
  } else {
    source = { kind: "file" };
  }
  const ask: Record<string, unknown> = {
    source,
    // The paper named in the language of the window: a shape by its own name.
    ...(state.source === "shape"
      ? { name: text(`papercraft.shape.${state.shape}` as MessageKey) }
      : {}),
    names: Object.fromEntries(
      PAPER_NAME_KEYS.map((key) => [
        key,
        text(`papercraft.name.${key}` as MessageKey, { name: "{name}" }),
      ]),
    ),
    machine: state.machine,
    sheet: state.sheet,
    folds: state.folds,
    print: state.print,
    color: state.color,
    tabs: state.tabs,
    numbers: state.marks,
    fit: state.fit,
  };
  if (!state.fit && state.size.trim()) {
    const size = parseMm(state.size);
    if (size === null || size < MIN_SIZE || size > MAX_SIZE) {
      return refused("papercraft.size", MIN_SIZE, MAX_SIZE);
    }
    ask.size = size;
  }
  if (state.faces.trim()) {
    const faces = parseMm(state.faces);
    if (
      faces === null ||
      !Number.isInteger(faces) ||
      faces < MIN_FACES ||
      faces > MAX_FACES
    ) {
      return refused("papercraft.faces", MIN_FACES, MAX_FACES);
    }
    ask.faces = faces;
  }
  return ask;
}

/** What the paper made, as the window says it: how many pieces, sheets, and what the user should know. */
export interface PaperMadeShown {
  readonly name: string;
  readonly sheets: number;
  /** The first sheet it lies on, counted from 0. */
  readonly plate: number;
  readonly stopped: boolean;
  readonly pictureLost: boolean;
  readonly report: {
    readonly pieces: number;
    readonly seams: number;
    readonly triangles: number;
    readonly simplified: number | null;
    readonly open: number;
    readonly crowded: number;
  };
}

/** The lines that the window says of the paper made, in the language. */
export function paperMadeLines(
  made: PaperMadeShown,
  locale: Locale = "en",
): string[] {
  const text = textOf(locale);
  const { report } = made;
  return [
    text("papercraft.made", {
      name: made.name,
      pieces:
        report.pieces === 1
          ? text("papercraft.pieceOne")
          : text("papercraft.pieces", { count: report.pieces }),
      seams:
        report.seams === 1
          ? text("papercraft.seamOne")
          : text("papercraft.seams", { count: report.seams }),
      sheets:
        made.sheets === 1
          ? text("papercraft.sheetOne")
          : text("papercraft.sheets", { count: made.sheets }),
    }),
    ...(made.plate > 0
      ? [text("papercraft.onSheet", { at: made.plate + 1 })]
      : []),
    ...(report.simplified === null
      ? []
      : [
          text("papercraft.simplified", {
            from: report.triangles,
            to: report.simplified,
          }),
        ]),
    ...(made.pictureLost ? [text("papercraft.pictureLost")] : []),
    ...(report.open > 0
      ? [text("papercraft.open", { count: report.open })]
      : []),
    ...(report.crowded > 0
      ? [text("papercraft.crowded", { count: report.crowded })]
      : []),
    ...(made.stopped ? [text("papercraft.stopped")] : []),
  ];
}
