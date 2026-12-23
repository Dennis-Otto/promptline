/**
 * The sheet that makes a picture into a drawing for the laser: outlines or middle
 * lines, how smooth, how dark is dark, how small a speck stays out, whether the AI
 * prepares the picture first, whether the picture stays, and whether an SVG file is
 * saved too, with the drawing over the picture as it will be, which follows each change,
 * and how many shapes the laser gets to make. With the AI, the sheet asks the assistant
 * of the chat, which has the picture model. Plain functions, so that the tests run them
 * without a page.
 */
import { MAX_SPECK, PLAIN_THRESHOLD } from "../shared/document/trace.ts";
import {
  drawnSize,
  MANY_SHAPES,
  SMOOTHNESS,
  type Smoothness,
  VECTORIZE_MODES,
  type VectorizeMode,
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

/** What the sheet asks for. */
export interface VectorizeChoice {
  readonly mode: VectorizeMode;
  readonly prepare: Preparation;
  readonly smoothness: Smoothness;
  /** The grey under which a pixel is dark; null as the picture says itself. */
  readonly threshold: number | null;
  /** The area in mm² below which a shape or a hole is a speck and stays out. */
  readonly speck: number;
  readonly keepPicture: boolean;
  readonly svg: boolean;
}

const MODE_KEYS: Record<VectorizeMode, MessageKey> = {
  outline: "vectorize.modeOutline",
  centerline: "vectorize.modeCenterline",
};
const PREPARE_KEYS: Record<Preparation, MessageKey> = {
  none: "vectorize.prepareNone",
  "line-art": "vectorize.prepareLineArt",
  silhouette: "vectorize.prepareSilhouette",
};

/**
 * The form of the sheet as HTML, starting at a threshold of grey, or at the one that
 * the picture says itself, and with room for the picture and the drawing over it.
 */
export function vectorizeSheetHtml(
  threshold: number | null = null,
  locale: Locale = "en",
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
  const select = (name: string, title: MessageKey, body: string, hint = "") =>
    `<label class="setting"><span${hint ? ` title="${escapeHtml(hint)}"` : ""}>${escapeHtml(text(title))}</span><select name="${name}">${body}</select></label>`;
  const check = (name: string, title: MessageKey) =>
    `<label class="setting"><span>${escapeHtml(text(title))}</span><input type="checkbox" name="${name}"></label>`;
  const dark = escapeHtml(text("vectorize.threshold"));
  const shown = threshold ?? PLAIN_THRESHOLD;
  return (
    `<p class="hint">${escapeHtml(text("vectorize.hint"))}</p>` +
    `<div class="vector-preview" role="img" aria-label="${escapeHtml(text("vectorize.preview"))}"><img alt=""><svg class="vector-drawing" aria-hidden="true"></svg></div>` +
    `<p class="hint vector-size" role="status"></p>` +
    `<div class="settings-group">` +
    select(
      "mode",
      "vectorize.mode",
      options(VECTORIZE_MODES, (mode) => text(MODE_KEYS[mode]), "outline"),
    ) +
    select(
      "prepare",
      "vectorize.prepare",
      options(PREPARATIONS, (each) => text(PREPARE_KEYS[each]), "none"),
      text("vectorize.prepareHint"),
    ) +
    select(
      "smoothness",
      "vectorize.smoothness",
      options(
        Object.keys(SMOOTHNESS) as Smoothness[],
        (each) => text(`vectorize.${each}`),
        "medium",
      ),
    ) +
    `<div class="setting"><span title="${escapeHtml(text("vectorize.thresholdHint"))}">${dark}</span>` +
    `<span class="vector-dark"><input type="range" name="threshold" min="1" max="254" step="1" value="${shown}" aria-label="${dark}"><output class="vector-value">${shown}</output>` +
    `<button type="button" class="vector-automatic" value="automatic" aria-pressed="${threshold === null}" title="${escapeHtml(text("vectorize.automaticHint"))}">${escapeHtml(text("vectorize.automatic"))}</button></span></div>` +
    `<label class="setting"><span title="${escapeHtml(text("vectorize.speckHint"))}">${escapeHtml(text("vectorize.speck"))}</span><input name="speck" value="0" inputmode="decimal" autocomplete="off" class="short"></label>` +
    check("keepPicture", "vectorize.keep") +
    check("svg", "vectorize.svg") +
    `</div><p class="refusal" role="alert" hidden></p>` +
    `<div class="sheet-buttons"><button type="button" value="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="primary">${escapeHtml(text("vectorize.make"))}</button></div>`
  );
}

/**
 * What the sheet asks for, from the values of its form, or why it can't be; `automatic`
 * says that the picture gives the threshold itself.
 */
export function readVectorizeSheet(
  values: Readonly<Record<string, string | boolean>>,
  locale: Locale = "en",
): VectorizeChoice | string {
  const text = textOf(locale);
  const pick = <T extends string>(all: readonly T[], value: unknown, or: T) =>
    all.includes(value as T) ? (value as T) : or;
  const number = (value: string | boolean | undefined) =>
    Number(String(value ?? "").replace(",", ".") || Number.NaN);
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
  const speck = values.speck === undefined ? 0 : number(values.speck);
  if (!(speck >= 0 && speck <= MAX_SPECK)) {
    return text("vectorize.refusedSpeck", { most: MAX_SPECK });
  }
  return {
    mode: pick(VECTORIZE_MODES, values.mode, "outline"),
    prepare: pick(PREPARATIONS, values.prepare, "none"),
    smoothness: pick(
      Object.keys(SMOOTHNESS) as Smoothness[],
      values.smoothness,
      "medium",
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
  mode: VectorizeMode,
  width: number,
  height: number,
): string {
  const line = Math.max(width, height) / 250;
  return (
    `<svg class="vector-drawing" aria-hidden="true" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">` +
    `<path class="${mode}" stroke-width="${line}" d="${escapeHtml(d)}"></path></svg>`
  );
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
      `smoothness ${choice.smoothness}`,
      ...(choice.threshold === null ? [] : [`threshold ${choice.threshold}`]),
      ...(choice.speck > 0 ? [`specks ${choice.speck}`] : []),
      `keepPicture ${choice.keepPicture}`,
      `saveSvg ${choice.svg}`,
    ].join(", "),
  });
}
