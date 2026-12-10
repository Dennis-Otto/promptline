/**
 * The pad of a sketch for the chat, in the window and on the phone: a bar of its tools,
 * widths and colours, the paper with the drawing faint behind it or blank, and the
 * buttons that add the sketch to the message or cancel it. Plain markup, so that the
 * tests run it without a page; src/renderer/sketch/index.ts draws on it.
 */
import {
  Circle,
  Eraser,
  type IconNode,
  Pencil,
  Slash,
  Square,
  Trash,
  Undo2,
} from "lucide";
import type { Text } from "../shared/i18n.ts";
import {
  SKETCH_COLORS,
  SKETCH_TOOLS,
  SKETCH_WIDTHS,
  type SketchColor,
  type SketchTool,
} from "../shared/sketch.ts";
import { escapeHtml } from "./html.ts";

/** The icon of Lucide of each tool. */
const TOOL_ICONS: Record<SketchTool, IconNode> = {
  pen: Pencil,
  line: Slash,
  rect: Square,
  ellipse: Circle,
  eraser: Eraser,
};

/** The names of the widths, thin to thick. */
const WIDTH_NAMES = ["sketch.thin", "sketch.medium", "sketch.thick"] as const;

/** An icon of Lucide as inline SVG, as the phone has no script that puts them in. */
export function sketchIcon(node: IconNode): string {
  const children = node
    .map(
      ([tag, attributes]) =>
        `<${tag} ${Object.entries(attributes)
          .map(([name, value]) => `${name}="${escapeHtml(String(value))}"`)
          .join(" ")}/>`,
    )
    .join("");
  return `<svg class="lucide sketch-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`;
}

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

/** A part of the drawing that the pad may show behind the strokes, such as a plate. */
export interface SketchPlace {
  readonly value: string;
  readonly label: string;
}

/**
 * The pad as HTML: its bar, its paper of two layers, the background and the strokes,
 * and its buttons; the choice between the drawing behind and blank paper where the
 * drawing can show, and, for a drawing of several plates, which part of it shows.
 */
export function sketchSheetHtml(
  text: Text,
  options: {
    readonly drawing: boolean;
    readonly places?: readonly SketchPlace[];
    readonly place?: string;
  },
): string {
  const tools = SKETCH_TOOLS.map((tool, at) =>
    iconButton(
      `data-sketch-tool="${tool}"`,
      text(`sketch.${tool}`),
      TOOL_ICONS[tool],
      at === 0,
    ),
  ).join("");
  const widths = SKETCH_WIDTHS.map((width, at) => {
    const name = escapeHtml(
      text(WIDTH_NAMES[at] as (typeof WIDTH_NAMES)[number]),
    );
    return `<button type="button" class="sketch-button" data-width="${width}" title="${name}" aria-label="${name}" aria-pressed="${at === 1}"><span class="sketch-dot sketch-dot-${at + 1}"></span></button>`;
  }).join("");
  const colors = (Object.keys(SKETCH_COLORS) as SketchColor[])
    .map((color, at) => {
      const name = escapeHtml(text(`sketch.${color}`));
      return `<button type="button" class="sketch-button" data-color="${color}" title="${name}" aria-label="${name}" aria-pressed="${at === 0}"><span class="sketch-swatch sketch-${color}"></span></button>`;
    })
    .join("");
  const ground = options.drawing
    ? `<div class="segmented sketch-ground" role="group" aria-label="${escapeHtml(text("sketch.ground"))}">` +
      `<button type="button" class="sketch-choice" data-ground="drawing" aria-pressed="true">${escapeHtml(text("sketch.drawing"))}</button>` +
      `<button type="button" class="sketch-choice" data-ground="blank" aria-pressed="false">${escapeHtml(text("sketch.blank"))}</button></div>`
    : "";
  const places =
    options.drawing && (options.places?.length ?? 0) > 1
      ? `<select class="sketch-place" data-sketch-place aria-label="${escapeHtml(text("sketch.place"))}" title="${escapeHtml(text("sketch.place"))}">${(
          options.places as readonly SketchPlace[]
        )
          .map(
            (place) =>
              `<option value="${escapeHtml(place.value)}"${place.value === options.place ? " selected" : ""}>${escapeHtml(place.label)}</option>`,
          )
          .join("")}</select>`
      : "";
  return (
    `<div class="sketch-bar" role="toolbar" aria-label="${escapeHtml(text("sketch.tools"))}">` +
    `<div class="sketch-group">${tools}</div>` +
    `<div class="sketch-group">${widths}</div>` +
    `<div class="sketch-group">${colors}</div>` +
    `<div class="sketch-group">${iconButton('data-sketch="undo"', text("sketch.undo"), Undo2)}${iconButton('data-sketch="clear"', text("sketch.clear"), Trash)}</div>` +
    `</div>` +
    `<div class="sketch-paper"><canvas class="sketch-back"></canvas><canvas class="sketch-ink" aria-label="${escapeHtml(text("sketch.paper"))}"></canvas></div>` +
    `<div class="sketch-foot">${ground}${places}` +
    `<div class="alert-buttons"><button type="button" class="sketch-action" data-sketch="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="sketch-action default" data-sketch="send" disabled>${escapeHtml(text("sketch.send"))}</button></div></div>`
  );
}
