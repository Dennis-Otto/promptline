/**
 * The sheet that makes a picture into a drawing for the laser: outlines, middle lines or
 * an area for each of its colours, 2 to 16 with the paper, how smooth, how dark is dark,
 * how small a speck stays out, whether the AI
 * prepares the picture first, whether the picture stays, and whether an SVG file is
 * saved too, with the drawing over the picture as it will be, which follows each change,
 * and how many shapes the laser gets to make. With the AI, the sheet asks the assistant
 * of the chat, which has the picture model. Plain functions, so that the tests run them
 * without a page.
 */
import { TRACED_WHATS, type TracedWhat } from "../shared/document/ink.ts";
import { MAX_SPECK, PLAIN_THRESHOLD } from "../shared/document/trace.ts";
import {
  MAX_TRACE_COLORS,
  MIN_TRACE_COLORS,
} from "../shared/document/trace-colors.ts";
import {
  drawnSize,
  MANY_SHAPES,
  SMOOTHNESS,
  type Smoothness,
  VECTOR_WORKS,
  VECTORIZE_MODES,
  type VectorizeMode,
  type VectorWork,
} from "../shared/document/vectorize.ts";
import {
  formatNumber,
  type Locale,
  type MessageKey,
  textOf,
} from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** How the AI prepares the picture first: not at all, as a line drawing or a silhouette. */
export const PREPARATIONS = ["none", "line-art", "silhouette"] as const;
export type Preparation = (typeof PREPARATIONS)[number];

/** What a picture becomes: one drawing of its outlines or its middle lines, or an area for each of its colours. */
export const VECTOR_RESULTS = [...VECTORIZE_MODES, "colors"] as const;
export type VectorResult = (typeof VECTOR_RESULTS)[number];

/** How many colours a picture is traced in unless the user says, the paper among them. */
export const TRACE_COLORS = 6;

/** What the sheet asks for of a picture in colours. */
export interface ColorsChoice {
  readonly mode: "colors";
  /** At most so many colours, the paper among them. */
  readonly colors: number;
  /** The area in mm² below which a shape or a hole is a speck and stays out. */
  readonly speck: number;
  readonly keepPicture: boolean;
  readonly svg: boolean;
}

/** What the sheet asks for. */
export interface VectorizeChoice {
  readonly mode: VectorizeMode;
  readonly prepare: Preparation;
  /** What of the picture is traced: what is dark, its whole shape, or as it looks. */
  readonly what: TracedWhat;
  /** What the outlines are for: to engrave the area, or to cut along them. */
  readonly work: VectorWork;
  /** Whether round and straight edges come out exact; as the picture looks where undefined. */
  readonly exact: boolean | undefined;
  /** Null as the picture looks. */
  readonly smoothness: Smoothness | null;
  /** The grey under which a pixel is dark; null as the picture says itself. */
  readonly threshold: number | null;
  /** The area in mm² below which a shape or a hole is a speck and stays out. */
  readonly speck: number;
  readonly keepPicture: boolean;
  readonly svg: boolean;
}

const MODE_KEYS: Record<VectorResult, MessageKey> = {
  outline: "vectorize.modeOutline",
  centerline: "vectorize.modeCenterline",
  colors: "vectorize.modeColors",
};
const PREPARE_KEYS: Record<Preparation, MessageKey> = {
  none: "vectorize.prepareNone",
  "line-art": "vectorize.prepareLineArt",
  silhouette: "vectorize.prepareSilhouette",
};

const WHAT_KEYS: Record<TracedWhat, MessageKey> = {
  auto: "vectorize.automatic",
  dark: "vectorize.whatDark",
  shape: "vectorize.whatShape",
};
const WORK_KEYS: Record<VectorWork, MessageKey> = {
  engrave: "vectorize.workEngrave",
  cut: "vectorize.workCut",
};

/** Whether a row of the sheet is for a result: how dark, how smooth and the AI are for one drawing, the count for colours. */
export function rowShows(row: string | undefined, result: string): boolean {
  return row === undefined || (row === "colors") === (result === "colors");
}

/**
 * The form of the sheet as HTML, starting at a threshold of grey, or at the one that
 * the picture says itself, and with room for the picture and the drawing over it; for
 * the result that the user chose, whose rows alone show.
 */
export function vectorizeSheetHtml(
  threshold: number | null = null,
  locale: Locale = "en",
  result: VectorResult = "outline",
): string {
  const text = textOf(locale);
  const options = <T extends string>(
    values: readonly T[],
    label: (value: T) => string,
    chosen: T,
  ) =>
    values
      .map(
        (value) =>
          `<option value="${value}"${value === chosen ? " selected" : ""}>${escapeHtml(label(value))}</option>`,
      )
      .join("");
  // A row of one kind of result, which the others hide.
  const only = (row: "drawing" | "colors") =>
    ` data-row="${row}"${rowShows(row, result) ? "" : " hidden"}`;
  const select = (
    name: string,
    title: MessageKey,
    body: string,
    hint = "",
    row = "",
  ) =>
    `<label class="setting"${row}><span${hint ? ` title="${escapeHtml(hint)}"` : ""}>${escapeHtml(text(title))}</span><select name="${name}">${body}</select></label>`;
  // The picture stays beside its colours unless the user says, as it always has.
  const check = (name: string, title: MessageKey, checked = false) =>
    `<label class="setting"><span>${escapeHtml(text(title))}</span><input type="checkbox" name="${name}"${checked ? " checked" : ""}></label>`;
  const count = escapeHtml(text("vectorize.colors"));
  const dark = escapeHtml(text("vectorize.threshold"));
  const shown = threshold ?? PLAIN_THRESHOLD;
  return (
    `<p class="hint">${escapeHtml(text("vectorize.hint"))}</p>` +
    `<div class="vector-columns"><div class="vector-look">` +
    `<div class="vector-preview" role="img" aria-label="${escapeHtml(text("vectorize.preview"))}"><img alt=""><svg class="vector-drawing" aria-hidden="true"></svg></div>` +
    `<ul class="vector-swatches" aria-label="${escapeHtml(text("vectorize.swatches"))}"${only("colors")}></ul>` +
    `<p class="hint vector-size" role="status"></p></div>` +
    `<div class="settings-group">` +
    select(
      "mode",
      "vectorize.mode",
      options(VECTOR_RESULTS, (mode) => text(MODE_KEYS[mode]), result),
    ) +
    `<div class="setting"${only("colors")}><span title="${escapeHtml(text("vectorize.colorsHint"))}">${count}</span>` +
    `<span class="vector-dark"><input type="range" name="colors" min="${MIN_TRACE_COLORS}" max="${MAX_TRACE_COLORS}" step="1" value="${TRACE_COLORS}" aria-label="${count}"><output class="vector-value">${TRACE_COLORS}</output></span></div>` +
    select(
      "work",
      "vectorize.work",
      options(VECTOR_WORKS, (work) => text(WORK_KEYS[work]), "engrave"),
      "",
      only("drawing"),
    ) +
    select(
      "what",
      "vectorize.what",
      options(TRACED_WHATS, (what) => text(WHAT_KEYS[what]), "auto"),
      text("vectorize.whatHint"),
      only("drawing"),
    ) +
    `<label class="setting"${only("drawing")}><span title="${escapeHtml(text("vectorize.exactHint"))}">${escapeHtml(text("vectorize.exact"))}</span><input type="checkbox" name="exact"></label>` +
    select(
      "prepare",
      "vectorize.prepare",
      options(PREPARATIONS, (each) => text(PREPARE_KEYS[each]), "none"),
      text("vectorize.prepareHint"),
      only("drawing"),
    ) +
    select(
      "smoothness",
      "vectorize.smoothness",
      options(
        // Not "automatic", the value by which the sheet finds the button of the threshold.
        ["auto", ...(Object.keys(SMOOTHNESS) as Smoothness[])] as const,
        (each) =>
          text(`vectorize.${each === "auto" ? "automatic" : each}` as const),
        "auto",
      ),
      "",
      only("drawing"),
    ) +
    `<div class="setting"${only("drawing")}><span title="${escapeHtml(text("vectorize.thresholdHint"))}">${dark}</span>` +
    `<span class="vector-dark"><input type="range" name="threshold" min="1" max="254" step="1" value="${shown}" aria-label="${dark}"><output class="vector-value">${shown}</output>` +
    `<button type="button" class="vector-automatic" value="automatic" aria-pressed="${threshold === null}" title="${escapeHtml(text("vectorize.automaticHint"))}">${escapeHtml(text("vectorize.automatic"))}</button></span></div>` +
    `<label class="setting"><span title="${escapeHtml(text("vectorize.speckHint"))}">${escapeHtml(text("vectorize.speck"))}</span><input name="speck" value="0" inputmode="decimal" autocomplete="off" class="short"></label>` +
    check("keepPicture", "vectorize.keep", result === "colors") +
    check("svg", "vectorize.svg") +
    `</div></div><p class="refusal" role="alert" hidden></p>` +
    `<div class="sheet-buttons"><button type="button" value="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="primary">${escapeHtml(text("vectorize.make"))}</button></div>`
  );
}

/**
 * What the sheet asks for, from the values of its form, or why it can't be; `automatic`
 * says that the picture gives the threshold itself, and `exactly` that the user set
 * whether edges come out exact.
 */
export function readVectorizeSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): VectorizeChoice | ColorsChoice | string {
  const text = textOf(locale);
  const pick = <T extends string | null>(
    all: readonly T[],
    value: unknown,
    or: T,
  ) => (all.includes(value as T) ? (value as T) : or);
  const number = (value: string | boolean | undefined) =>
    Number(String(value ?? "").replace(",", ".") || Number.NaN);
  const speck = values.speck === undefined ? 0 : number(values.speck);
  if (!(speck >= 0 && speck <= MAX_SPECK)) {
    return text("vectorize.refusedSpeck", { most: MAX_SPECK });
  }
  if (values.mode === "colors") {
    // The slider gives a whole number within its range.
    const colors = Math.round(number(values.colors) || TRACE_COLORS);
    return {
      mode: "colors",
      colors: Math.min(MAX_TRACE_COLORS, Math.max(MIN_TRACE_COLORS, colors)),
      speck,
      keepPicture: values.keepPicture === true,
      svg: values.svg === true,
    };
  }
  const automatic = values.automatic === true;
  const threshold = number(values.threshold);
  if (
    !(
      automatic ||
      (Number.isInteger(threshold) && threshold >= 1 && threshold <= 254)
    )
  ) {
    return text("vectorize.refusedThreshold");
  }
  return {
    mode: pick(VECTORIZE_MODES, values.mode, "outline"),
    prepare: pick(PREPARATIONS, values.prepare, "none"),
    what: pick(TRACED_WHATS, values.what, "auto"),
    work: pick(VECTOR_WORKS, values.work, "engrave"),
    exact: values.exactly === true ? values.exact === true : undefined,
    smoothness: pick(
      [...(Object.keys(SMOOTHNESS) as Smoothness[]), null],
      values.smoothness,
      null,
    ),
    threshold: automatic ? null : threshold,
    speck,
    keepPicture: values.keepPicture === true,
    svg: values.svg === true,
  };
}

/** The drawing over the picture as SVG, in the mm of the picture: filled where it is engraved, else as lines. */
export function vectorPreviewSvg(
  d: string,
  mode: VectorizeMode | "cut",
  width: number,
  height: number,
): string {
  const line = Math.max(width, height) / 250;
  return (
    `<svg class="vector-drawing" aria-hidden="true" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">` +
    `<path class="${mode}" stroke-width="${line}" d="${escapeHtml(d)}"></path></svg>`
  );
}

/** The areas of a picture in colours over it as SVG, in the mm of the picture, each in its colour. */
export function colorsPreviewSvg(
  drawings: readonly { readonly color: string; readonly d: string }[],
  width: number,
  height: number,
): string {
  return (
    `<svg class="vector-drawing" aria-hidden="true" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">` +
    drawings
      .map(
        ({ color, d }) =>
          `<path class="colors" fill="${escapeHtml(color)}" d="${escapeHtml(d)}"></path>`,
      )
      .join("") +
    "</svg>"
  );
}

/** The colours that a picture came apart into, each a swatch that names it, the largest first. */
export function swatchesHtml(
  drawings: readonly { readonly color: string }[],
): string {
  return drawings
    .map(
      ({ color }) =>
        `<li><svg class="vector-swatch" viewBox="0 0 1 1" aria-hidden="true"><rect width="1" height="1" fill="${escapeHtml(color)}"></rect></svg>${escapeHtml(color)}</li>`,
    )
    .join("");
}

/** What the sheet says of a picture in colours: how many layers of colour, shapes and points it makes. */
export function colorsSizeText(
  drawings: readonly { readonly color: string; readonly d: string }[],
  locale: Locale = "en",
): string {
  return `${textOf(locale)("vectorize.colorsMade", { count: drawings.length })} ${vectorSizeText(drawings.map(({ d }) => d).join(" "), locale)}`;
}

/**
 * What the sheet says of a drawing: how many shapes and points it has, and what helps
 * where a machine would be at them for hours.
 */
export function vectorSizeText(d: string, locale: Locale = "en"): string {
  const text = textOf(locale);
  const { shapes, points } = drawnSize(d);
  const size = text("vectorize.size", {
    shapes: formatNumber(locale, shapes),
    points: formatNumber(locale, points),
  });
  return shapes > MANY_SHAPES
    ? `${size} ${text("vectorize.manyShapes")}`
    : size;
}

/**
 * Does work again and again, one at a time: asked while it is at it, it does it once
 * more after, however often it was asked, so that a slider that is dragged leaves no
 * line of old work behind it.
 */
export function oneAtATime(work: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  const run = async () => {
    do {
      again = false;
      await work();
    } while (again);
  };
  return () => {
    again = running !== null;
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  };
}

/** The message to the chat that has the assistant prepare a picture and vectorize it. */
export function vectorizeAsk(
  name: string,
  choice: VectorizeChoice,
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  return text("vectorize.ask", {
    name,
    how: text(
      choice.prepare === "silhouette"
        ? "vectorize.howSilhouette"
        : "vectorize.howLineArt",
    ),
    options: [
      `mode ${choice.mode}`,
      `work ${choice.work}`,
      `what ${choice.what}`,
      ...(choice.exact === undefined ? [] : [`exact ${choice.exact}`]),
      ...(choice.smoothness ? [`smoothness ${choice.smoothness}`] : []),
      ...(choice.threshold === null ? [] : [`threshold ${choice.threshold}`]),
      ...(choice.speck > 0 ? [`specks ${choice.speck}`] : []),
      `keepPicture ${choice.keepPicture}`,
      `saveSvg ${choice.svg}`,
    ].join(", "),
  });
}
