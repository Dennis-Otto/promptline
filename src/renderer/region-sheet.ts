/**
 * The sheet of "Change only this", in the window and on the phone: a bar with the brush,
 * the lasso and the eraser, their widths, undo and clear; the picture with the marked
 * region over it; the field that says what changes there; and the buttons. Plain
 * markup, so that the tests run it without a page; src/renderer/region/index.ts marks
 * on it.
 */
import { Brush, Eraser, type IconNode, Lasso, Trash, Undo2 } from "lucide";
import type { Text } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { sketchIcon } from "./sketch-sheet.ts";

/** The tools that mark a region: a brush, a lasso that fills what it rings, an eraser. */
export const REGION_TOOLS = ["brush", "lasso", "eraser"] as const;
export type RegionTool = (typeof REGION_TOOLS)[number];

/** The widths of the brush and the eraser, as shares of the longer side of the picture. */
export const REGION_WIDTHS = [0.025, 0.06, 0.12] as const;

/** The icon of Lucide of each tool. */
const TOOL_ICONS: Record<RegionTool, IconNode> = {
  brush: Brush,
  lasso: Lasso,
  eraser: Eraser,
};

/** The names of the widths, thin to thick. */
const WIDTH_NAMES = ["sketch.thin", "sketch.medium", "sketch.thick"] as const;

/** A button of the bar with an icon, its name as its tooltip. */
function iconButton(
  data: string,
  name: string,
  icon: IconNode,
  pressed?: boolean,
): string {
  const label = escapeHtml(name);
  const state = pressed === undefined ? "" : ` aria-pressed="${pressed}"`;
  return `<button type="button" class="sketch-button" ${data} title="${label}" aria-label="${label}"${state}>${sketchIcon(icon)}</button>`;
}

/**
 * The sheet as HTML: its bar, the picture of two layers, the picture and the marks
 * over it, the field and the buttons, Change waiting until a region is marked and the
 * field says what changes.
 */
export function regionSheetHtml(text: Text): string {
  const tools = REGION_TOOLS.map((tool, at) =>
    iconButton(
      `data-region-tool="${tool}"`,
      text(`region.${tool}`),
      TOOL_ICONS[tool],
      at === 0,
    ),
  ).join("");
  const widths = REGION_WIDTHS.map((width, at) => {
    const name = escapeHtml(
      text(WIDTH_NAMES[at] as (typeof WIDTH_NAMES)[number]),
    );
    return `<button type="button" class="sketch-button" data-region-width="${width}" title="${name}" aria-label="${name}" aria-pressed="${at === 1}"><span class="sketch-dot sketch-dot-${at + 1}"></span></button>`;
  }).join("");
  const prompt = escapeHtml(text("region.prompt"));
  return (
    `<div class="sketch-bar" role="toolbar" aria-label="${escapeHtml(text("region.tools"))}">` +
    `<div class="sketch-group">${tools}</div>` +
    `<div class="sketch-group">${widths}</div>` +
    `<div class="sketch-group">${iconButton('data-region="undo"', text("sketch.undo"), Undo2)}${iconButton('data-region="clear"', text("sketch.clear"), Trash)}</div>` +
    "</div>" +
    `<p class="region-hint">${escapeHtml(text("region.hint"))}</p>` +
    `<div class="sketch-paper region-paper"><canvas class="sketch-back region-back"></canvas><canvas class="sketch-ink region-ink" aria-label="${escapeHtml(text("region.paper"))}"></canvas></div>` +
    `<textarea class="region-prompt" rows="2" maxlength="2000" aria-label="${prompt}" placeholder="${prompt}"></textarea>` +
    `<p class="region-problem" role="alert" hidden></p>` +
    `<div class="sketch-foot"><div class="alert-buttons"><button type="button" class="sketch-action" data-region="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="sketch-action default" data-region="send" disabled>${escapeHtml(text("region.send"))}</button></div></div>`
  );
}
