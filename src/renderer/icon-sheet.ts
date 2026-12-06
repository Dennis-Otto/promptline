/**
 * The sheet of the icons: a search field, the size and the layer, and a grid of the
 * icons that fit, a click on one putting it into the drawing. As plain functions, so
 * that the tests run them without a page.
 */
import {
  ICON_SIZE,
  type Icon,
  type IconNode,
} from "../shared/document/icons.ts";
import type { Layer } from "../shared/document/model.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { parseMm } from "./inspector.ts";

/** The largest icon that the sheet makes, in mm. */
export const MAX_ICON_SIZE = 1000;

/** The form of the sheet as HTML, in the language: the open layers to choose from, the given one chosen. */
export function iconSheetHtml(
  locale: Locale,
  layers: readonly Pick<Layer, "id" | "name">[],
  chosen: string | undefined,
): string {
  const text = textOf(locale);
  const options = layers
    .map(
      (layer) =>
        `<option value="${escapeHtml(layer.id)}"${layer.id === chosen ? " selected" : ""}>${escapeHtml(layer.name)}</option>`,
    )
    .join("");
  return (
    `<div class="icon-bar">` +
    `<input type="search" name="query" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(text("icons.search"))}" placeholder="${escapeHtml(text("icons.placeholder"))}">` +
    `<label class="icon-field"><span>${escapeHtml(text("icons.size"))}</span><span class="with-unit"><input name="size" value="${ICON_SIZE}" inputmode="decimal" autocomplete="off"><span class="unit">mm</span></span></label>` +
    `<label class="icon-field"><span>${escapeHtml(text("icons.layer"))}</span><select name="layer">${options}</select></label></div>` +
    `<div class="icon-grid" role="listbox" aria-label="${escapeHtml(text("icons.title"))}"><p class="icon-note">${escapeHtml(text("icons.loading"))}</p></div>` +
    '<p class="refusal" hidden></p>' +
    `<div class="alert-buttons"><span class="icon-credit">${escapeHtml(text("icons.credit"))}</span>` +
    `<button type="button" data-icon-sheet="cancel">${escapeHtml(text("file.cancel"))}</button></div>`
  );
}

/** The elements of SVG that icons are drawn with, and the attributes that they take. */
const ELEMENTS = new Set([
  "path",
  "circle",
  "ellipse",
  "rect",
  "line",
  "polyline",
  "polygon",
]);
const ATTRIBUTES = new Set([
  "d",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "width",
  "height",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "fill",
]);

/** An element of an icon as SVG, its attributes escaped; none of another kind. */
function nodeSvg([tag, attributes]: IconNode): string {
  const pairs = Object.entries(attributes)
    .filter(([name]) => ATTRIBUTES.has(name))
    .map(([name, value]) => ` ${name}="${escapeHtml(String(value))}"`)
    .join("");
  return ELEMENTS.has(tag) ? `<${tag}${pairs}/>` : "";
}

/** An icon as SVG, drawn in its lines as Lucide draws it, in the colour of the text. */
export function iconSvg(icon: Pick<Icon, "nodes">): string {
  return (
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icon.nodes.map(nodeSvg).join("") +
    "</svg>"
  );
}

/** The grid of the icons that a search found, each a button by its name; a line where none fits. */
export function iconGridHtml(
  icons: readonly Icon[],
  query: string,
  locale: Locale,
): string {
  if (icons.length === 0) {
    return `<p class="icon-note">${escapeHtml(textOf(locale)("icons.none", { query: query.trim() }))}</p>`;
  }
  return icons
    .map(
      (icon) =>
        `<button type="button" role="option" data-icon="${escapeHtml(icon.name)}" title="${escapeHtml(icon.name)}" aria-label="${escapeHtml(icon.name)}">${iconSvg(icon)}</button>`,
    )
    .join("");
}

/** The size typed into the sheet in mm, or why it is none. */
export function readIconSize(value: string, locale: Locale): number | string {
  const size = parseMm(value);
  return size !== null && size > 0 && size <= MAX_ICON_SIZE
    ? size
    : textOf(locale)("icons.refusedSize", { max: MAX_ICON_SIZE });
}
