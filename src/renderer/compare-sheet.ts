/**
 * The sheet Compare: a picture engraved in each raster method side by side, as the
 * laser burns it into the material, at the lines per mm that it is engraved at. Each
 * method shows whole, at its actual size or zoomed until its dots show, a drag moving
 * every method alike to another part, and a click on one takes it. A method shows a
 * turning ring until it is ready, and the methods appear one by one. Plain functions,
 * so that the tests run them without a page.
 */
import type { Area } from "../shared/document/compare.ts";
import type { RasterMode } from "../shared/document/dither.ts";
import { formatNumber, type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { formatMm } from "./inspector.ts";

/** How the methods show: whole, at their actual size, or zoomed until the dots show. */
export const TILE_VIEWS = ["fit", "real", "zoom"] as const;
export type TileView = (typeof TILE_VIEWS)[number];

/** The pixels of the page in a mm at the actual size: 96 to the inch, as the page counts them. */
export const CSS_PER_MM = 96 / 25.4;
/** The pixels of the page that each dot takes when zoomed. */
export const ZOOM_DOT = 3;
/** The width and the height of a method on the sheet, in pixels of the page. */
export const TILE = 184;

/** What the sheet says of the comparison. */
export interface CompareSheet {
  /** The name of the picture. */
  readonly name: string;
  readonly lines: number;
  /** The name of the material of the drawing, or null for none. */
  readonly material: string | null;
  readonly modes: readonly RasterMode[];
  /** The method that the picture is engraved with now, or null for none. */
  readonly chosen: RasterMode | null;
  readonly view: TileView;
  /** The middle of a large picture that is compared, in mm; null for all of it. */
  readonly part: { readonly width: number; readonly height: number } | null;
}

/** The hint and the bar of the views of the sheet, as HTML: what it shows, and where. */
export function compareHeadHtml(sheet: CompareSheet, locale: Locale): string {
  const text = textOf(locale);
  const number = (value: number) => formatNumber(locale, formatMm(value));
  const values = { name: sheet.name, lines: number(sheet.lines) };
  const hint = sheet.material
    ? text("compare.hint", { ...values, material: sheet.material })
    : text("compare.hintPlain", values);
  return (
    `<p class="hint">${escapeHtml(hint)}</p>` +
    (sheet.part
      ? `<p class="hint compare-part">${escapeHtml(text("compare.part", { width: number(sheet.part.width), height: number(sheet.part.height) }))}</p>`
      : "") +
    `<div class="compare-bar"><div class="compare-views" role="group" aria-label="${escapeHtml(text("compare.views"))}">` +
    TILE_VIEWS.map(
      (view) =>
        `<button type="button" class="compare-choice" data-view="${view}" aria-pressed="${view === sheet.view}">${escapeHtml(text(`compare.${view}`))}</button>`,
    ).join("") +
    `</div><span class="compare-status" aria-live="polite"><span class="ring"></span><span class="compare-count">${escapeHtml(text("compare.working", { done: 0, all: sheet.modes.length }))}</span></span></div>`
  );
}

/**
 * The sheet as HTML: its hint, the bar of the views, a tile for each method, still
 * turning, with its name below, the chosen one pressed, and the button Done.
 */
export function compareSheetHtml(sheet: CompareSheet, locale: Locale): string {
  const text = textOf(locale);
  const tiles = sheet.modes
    .map((mode) => {
      const name = escapeHtml(text(`raster.${mode}`));
      const hint = escapeHtml(text(HINTS[mode]));
      return (
        `<button type="button" class="compare-tile" data-mode="${mode}" aria-pressed="${mode === sheet.chosen}" title="${hint}">` +
        `<span class="compare-view"><span class="ring"></span></span>` +
        `<span class="compare-name">${name}</span>` +
        `<span class="compare-chosen">${escapeHtml(text("compare.chosen"))}</span></button>`
      );
    })
    .join("");
  return (
    `<div class="compare-head">${compareHeadHtml(sheet, locale)}</div>` +
    `<div class="compare-grid">${tiles}</div>` +
    `<p class="hint compare-pan"${sheet.view === "fit" ? " hidden" : ""}>${escapeHtml(text("compare.pan"))}</p>` +
    `<div class="compare-buttons"><button type="submit" class="compare-done" value="done">${escapeHtml(text("compare.done"))}</button></div>`
  );
}

/** What each method does, as its tooltip on the sheet says, as in the inspector. */
const HINTS = {
  grey: "hint.rasterGrey",
  threshold: "hint.rasterThreshold",
  "floyd-steinberg": "hint.rasterFloyd",
  atkinson: "hint.rasterAtkinson",
  jarvis: "hint.rasterJarvis",
  stucki: "hint.rasterStucki",
  ordered: "hint.rasterOrdered",
  halftone: "hint.rasterHalftone",
} as const satisfies Record<RasterMode, string>;

/** What the status of the sheet says: how many methods are ready. */
export function compareStatus(
  done: number,
  all: number,
  locale: Locale,
): string {
  return textOf(locale)(done < all ? "compare.working" : "compare.ready", {
    done,
    all,
  });
}

/** Where an engraving lies in its tile, in pixels of the page, and how many pixels it is drawn with. */
export interface TilePlace {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  /** The pixels of the engraving that are drawn: as many as the screen shows, no more than it has. */
  readonly drawn: { readonly width: number; readonly height: number };
}

/** The offset along one side that keeps the point at `at` of a length in the middle of the tile, the tile filled where it is larger. */
function along(length: number, at: number, tile: number): number {
  if (length <= tile) {
    return (tile - length) / 2;
  }
  return Math.min(0, Math.max(tile - length, tile / 2 - at * length));
}

/**
 * Where an engraving of so many dots, of a part of so many mm, lies in its tile in a
 * view: whole within the tile, at its size in mm, or each dot ZOOM_DOT pixels, with
 * the point `centre` (from 0 to 1 each way) in the middle as far as it fills the
 * tile; drawn with as many pixels as the screen shows at its ratio, at most its own.
 */
export function tilePlace(
  view: TileView,
  dots: { readonly width: number; readonly height: number },
  area: Pick<Area, "width" | "height">,
  centre: readonly [number, number],
  ratio: number,
  tile = TILE,
): TilePlace {
  const scale =
    view === "fit"
      ? Math.min(tile / dots.width, tile / dots.height)
      : view === "real"
        ? (area.width * CSS_PER_MM) / dots.width
        : ZOOM_DOT;
  const width = dots.width * scale;
  const height = dots.height * scale;
  return {
    width,
    height,
    left: along(width, centre[0], tile),
    top: along(height, centre[1], tile),
    drawn: {
      width: Math.max(1, Math.min(dots.width, Math.round(width * ratio))),
      height: Math.max(1, Math.min(dots.height, Math.round(height * ratio))),
    },
  };
}

/**
 * The point in the middle after a drag by so many pixels of the page, from 0 to 1 each
 * way, which a view that shows it all keeps in the middle.
 */
export function panned(
  centre: readonly [number, number],
  by: readonly [number, number],
  place: Pick<TilePlace, "width" | "height">,
): [number, number] {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clamp(centre[0] - by[0] / place.width),
    clamp(centre[1] - by[1] / place.height),
  ];
}
