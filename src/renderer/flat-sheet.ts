/**
 * The sheet that takes a model of 3D apart into flat parts: the file of the model or
 * SolidCraft's body, how large it becomes, how thick the sheet is, and how its bodies
 * become boards or layers. With a file, one click takes it apart. As plain functions, so
 * that the tests run them without a page.
 */
import { KIT_NAME_KEYS } from "../shared/flat/edit.ts";
import type { KitWay, Up } from "../shared/flat/kit.ts";
import { type KitNote, note, noteText } from "../shared/flat/notes.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** Where the model comes from. */
export const FLAT_SOURCES = ["file", "solidcraft"] as const;
/** How large the model becomes. */
export const FLAT_FITS = ["file", "size", "sheet"] as const;
const WAYS = ["auto", "boards", "layers"] as const satisfies readonly KitWay[];
const ACROSS = ["auto", "z", "x", "y"] as const;
const UP = ["auto", "z", "y", "x"] as const;
const LETTERS = ["auto", "all", "none"] as const;

/** The least and the most of each number of the sheet, in mm, as the main process takes them. */
const LIMITS = { size: [5, 5000], sheet: [0.1, 50], pins: [0.5, 20] } as const;

/** What the sheet shows: each field as typed. */
export interface FlatSheetState {
  readonly source: (typeof FLAT_SOURCES)[number];
  /** The name of the file chosen; null before one is. */
  readonly file: string | null;
  readonly body: string;
  readonly fit: (typeof FLAT_FITS)[number];
  readonly size: string;
  readonly sheet: string;
  /** How thick the material of the drawing is, in mm; null where nothing says it. */
  readonly material: number | null;
  readonly way: KitWay;
  readonly across: "auto" | Up;
  readonly up: "auto" | Up;
  readonly fingers: boolean;
  /** Whether boards drawn for another sheet become as thick as this one, with their joints made anew. */
  readonly adapt: boolean;
  readonly pins: string;
  readonly letters: (typeof LETTERS)[number];
}

export const FLAT_SHEET_START: FlatSheetState = {
  source: "file",
  file: null,
  body: "",
  fit: "file",
  size: "",
  sheet: "",
  material: null,
  way: "auto",
  across: "auto",
  up: "auto",
  fingers: true,
  adapt: true,
  pins: "",
  letters: "auto",
};

/** Whether the boards of the model can be of another thickness than the sheet, as a model has them. */
function adapts({ way, fit }: FlatSheetState): boolean {
  return way !== "layers" && fit !== "sheet";
}

/** The form of the sheet as HTML, in the language. */
export function flatSheetHtml(
  state: FlatSheetState,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const row = (label: MessageKey, control: string) =>
    `<label class="setting"><span>${escapeHtml(text(label))}</span>${control}</label>`;
  const select = (
    name: "source" | "fit" | "way" | "across" | "up" | "letters",
    values: readonly string[],
  ) =>
    row(
      `flat.${name}` as MessageKey,
      `<select name="${name}">${values
        .map(
          (value) =>
            `<option value="${value}"${value === state[name] ? " selected" : ""}>${escapeHtml(text(`flat.${name}.${value}` as MessageKey))}</option>`,
        )
        .join("")}</select>`,
    );
  const check = (name: "fingers" | "adapt") =>
    row(
      `flat.${name}`,
      `<input type="checkbox" role="switch" name="${name}"${state[name] ? " checked" : ""}>`,
    );
  const mm = (name: "size" | "sheet" | "pins", hint: string) =>
    row(
      `flat.${name}` as MessageKey,
      `<span class="with-unit"><input name="${name}" value="${escapeHtml(state[name])}" placeholder="${escapeHtml(hint)}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span>`,
    );
  const model =
    state.source === "file"
      ? `<div class="setting"><span>${escapeHtml(text("papercraft.file"))}</span><span class="papercraft-pick"><span class="papercraft-file">${escapeHtml(state.file ?? text("papercraft.noFile"))}</span><button type="button" data-flat="file">${escapeHtml(text("papercraft.choose"))}</button></span></div>` +
        select("up", UP)
      : row(
          "papercraft.body",
          `<input name="body" value="${escapeHtml(state.body)}" placeholder="${escapeHtml(text("papercraft.bodyHint"))}" autocomplete="off">`,
        );
  return (
    `<div class="settings-group">${select("source", FLAT_SOURCES)}${model}</div>` +
    `<div class="settings-group">${select("fit", FLAT_FITS)}${state.fit === "size" ? mm("size", "") : ""}${mm(
      "sheet",
      state.material === null
        ? text("flat.sheetHint")
        : formatNumber(locale, state.material),
    )}${adapts(state) ? check("adapt") : ""}</div>` +
    `<div class="settings-group">${select("way", WAYS)}${
      state.way === "layers" ? "" : check("fingers")
    }${
      state.way === "boards"
        ? ""
        : select("across", ACROSS) + mm("pins", text("flat.pinsHint"))
    }${select("letters", LETTERS)}</div>` +
    `<p class="hint">${escapeHtml(text("flat.hint"))}</p>` +
    '<p class="refusal" role="alert" hidden></p>' +
    `<div class="alert-buttons"><button type="button" data-flat="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default">${escapeHtml(text("flat.make"))}</button></div>`
  );
}

/** The state of the sheet from the values of its form, as typed. */
export function flatSheetState(
  before: FlatSheetState,
  values: Readonly<Record<string, string>>,
): FlatSheetState {
  const among = <T extends string>(
    list: readonly T[],
    value: string | undefined,
    or: T,
  ): T => (list.includes(value as T) ? (value as T) : or);
  return {
    ...before,
    source: among(FLAT_SOURCES, values.source, before.source),
    body: values.body ?? before.body,
    fit: among(FLAT_FITS, values.fit, before.fit),
    size: values.size ?? before.size,
    sheet: values.sheet ?? before.sheet,
    way: among(WAYS, values.way, before.way),
    across: among(ACROSS, values.across, before.across),
    up: among(UP, values.up, before.up),
    fingers:
      values.fingers === undefined ? before.fingers : values.fingers === "true",
    adapt: values.adapt === undefined ? before.adapt : values.adapt === "true",
    pins: values.pins ?? before.pins,
    letters: among(LETTERS, values.letters, before.letters),
  };
}

/** What the sheet asks of the main process, or why it can't. */
export function flatSheetAsk(
  state: FlatSheetState,
  locale: Locale = "en",
): Record<string, unknown> | string {
  const text = textOf(locale);
  if (state.source === "file" && state.file === null) {
    return text("papercraft.noFile");
  }
  const body = state.body.trim();
  const ask: Record<string, unknown> = {
    source:
      state.source === "file"
        ? { kind: "file" }
        : { kind: "solidcraft", ...(body ? { body } : {}) },
    way: state.way,
    names: Object.fromEntries(
      KIT_NAME_KEYS.map((key) => [
        key,
        text(`flat.name.${key}` as MessageKey, {
          name: "{name}",
          thickness: "{thickness}",
        }),
      ]),
    ),
    ...(state.source === "file" && state.up !== "auto" ? { up: state.up } : {}),
    ...(state.fit === "sheet" ? { scale: true } : {}),
    ...(adapts(state) && !state.adapt ? { keep: true } : {}),
    ...(state.way === "layers" ? {} : { fingers: state.fingers }),
    ...(state.way === "boards" || state.across === "auto"
      ? {}
      : { across: state.across }),
    ...(state.letters === "auto" ? {} : { letters: state.letters === "all" }),
  };
  for (const [name, wanted, needed] of [
    ["size", state.fit === "size", true],
    ["sheet", true, false],
    ["pins", state.way !== "boards", false],
  ] as const) {
    const typed = state[name].trim();
    if (!wanted || (!typed && !needed)) {
      continue;
    }
    const value = parseMm(typed);
    const [least, most] = LIMITS[name];
    if (value === null || value < least || value > most) {
      return text("papercraft.refused", {
        field: text(`flat.${name}` as MessageKey),
        least: formatNumber(locale, least),
        most: formatNumber(locale, most),
      });
    }
    ask[name] = value;
  }
  return ask;
}

/** What came of a model, as the window says it. */
export interface FlatMadeShown {
  readonly name: string;
  readonly parts: readonly { readonly id: string }[];
  readonly bodies: readonly {
    readonly name: string;
    readonly kind: string;
    readonly thickness: number;
    readonly size: readonly number[];
  }[];
  readonly sheet: number;
  readonly plates: readonly { readonly at: number; readonly sheet: number }[];
  /** How many parts stand together in the 3D view. */
  readonly placed: number;
  readonly notes: readonly KitNote[];
}

/** The lines that the window says of the parts made, in the language. */
export function flatMadeLines(
  made: FlatMadeShown,
  locale: Locale = "en",
): string[] {
  const { name, parts, bodies, sheet, plates, notes } = made;
  return [
    note("flat.made", {
      name,
      parts: parts.length,
      // Those that the nesting left in a row lie on the first.
      plates: Math.max(1, plates.length),
      sheet,
    }),
    ...bodies.flatMap((body) =>
      body.kind === "rod"
        ? [
            note("flat.rod", {
              name: body.name,
              wide: body.thickness,
              long: Math.max(...body.size),
            }),
          ]
        : body.kind === "left"
          ? [note("flat.left", { name: body.name })]
          : [],
    ),
    ...plates.flatMap((plate) =>
      Math.abs(plate.sheet - sheet) > 0.1
        ? [
            note("flat.other", {
              at: plate.at + 1,
              thickness: plate.sheet,
            }),
          ]
        : [],
    ),
    ...notes,
  ].map((each) => noteText(each, locale));
}

/** Why the window made no parts, in the language. */
export function flatRefusal(
  answer: { readonly refused: string; readonly why?: KitNote | undefined },
  locale: Locale = "en",
): string {
  return noteText(
    note("flat.failed", {
      why: answer.why ? noteText(answer.why, locale) : answer.refused,
    }),
    locale,
  );
}
