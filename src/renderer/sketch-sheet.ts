/**
 * The pad of a sketch for the chat, in the window and on the phone: a bar of its tools,
 * widths and colours, the paper with the drawing or a picture of the chat faint behind
 * it or blank, the field where a text or the value of a dimension is typed, and the
 * buttons that add the sketch to the message or cancel it. Plain markup, so that the
 * tests run it without a page; src/renderer/sketch/index.ts draws on it.
 */
import {
  Circle,
  Eraser,
  type IconNode,
  MoveHorizontal,
  Pencil,
  Slash,
  Square,
  Trash,
  Type,
  Undo2,
} from "lucide";
import type { Text } from "../shared/i18n.ts";
import {
  MAX_MARK_TEXT,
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
  text: Type,
  dimension: MoveHorizontal,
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

/**
 * What the pad may show behind the strokes: a part of the drawing, such as a plate, or
 * a picture, under the heading of its group, such as the pictures of the chat.
 */
export interface SketchPlace {
  readonly value: string;
  readonly label: string;
  readonly group?: string;
}

/** The options of a list of places, those of a group under its heading, in their order. */
function placeOptions(
  places: readonly SketchPlace[],
  chosen: string | undefined,
): string {
  const option = (place: SketchPlace) =>
    `<option value="${escapeHtml(place.value)}"${place.value === chosen ? " selected" : ""}>${escapeHtml(place.label)}</option>`;
  const groups: string[] = [];
  let html = "";
  for (const place of places) {
    if (place.group === undefined) {
      html += option(place);
    } else if (!groups.includes(place.group)) {
      groups.push(place.group);
      html += `<optgroup label="${escapeHtml(place.group)}">${places
        .filter((each) => each.group === place.group)
        .map(option)
        .join("")}</optgroup>`;
    }
  }
  return html;
}

/**
 * The pad as HTML: its bar, its paper of two layers, the background and the strokes,
 * with the field for a text or a value, hidden until a tap asks for one, and its
 * buttons; the choice between what lies behind and blank paper where something can
 * show, named as `ground` says, the drawing by default, and, of more than one thing
 * that may show, such as the plates of a drawing or the pictures of the chat, which.
 */
export function sketchSheetHtml(
  text: Text,
  options: {
    readonly drawing: boolean;
    readonly places?: readonly SketchPlace[];
    readonly place?: string;
    readonly ground?: string;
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
      `<button type="button" class="sketch-choice" data-ground="drawing" aria-pressed="true">${escapeHtml(options.ground ?? text("sketch.drawing"))}</button>` +
      `<button type="button" class="sketch-choice" data-ground="blank" aria-pressed="false">${escapeHtml(text("sketch.blank"))}</button></div>`
    : "";
  const places =
    options.drawing && (options.places?.length ?? 0) > 1
      ? `<select class="sketch-place" data-sketch-place aria-label="${escapeHtml(text("sketch.place"))}" title="${escapeHtml(text("sketch.place"))}">${placeOptions(
          options.places as readonly SketchPlace[],
          options.place,
        )}</select>`
      : "";
  // The field of a text or of the value of a dimension, which the pad shows where it is
  // typed, with the hint of the tool.
  const field = `<input type="text" class="sketch-type" maxlength="${MAX_MARK_TEXT}" autocomplete="off" spellcheck="false" enterkeyhint="done" hidden data-hint-text="${escapeHtml(text("sketch.textHint"))}" data-hint-dimension="${escapeHtml(text("sketch.valueHint"))}">`;
  return (
    `<div class="sketch-bar" role="toolbar" aria-label="${escapeHtml(text("sketch.tools"))}">` +
    `<div class="sketch-group">${tools}</div>` +
    `<div class="sketch-group">${widths}</div>` +
    `<div class="sketch-group">${colors}</div>` +
    `<div class="sketch-group">${iconButton('data-sketch="undo"', text("sketch.undo"), Undo2)}${iconButton('data-sketch="clear"', text("sketch.clear"), Trash)}</div>` +
    `</div>` +
    `<div class="sketch-paper"><canvas class="sketch-back"></canvas><canvas class="sketch-ink" aria-label="${escapeHtml(text("sketch.paper"))}"></canvas>${field}</div>` +
    `<div class="sketch-foot">${ground}${places}` +
    `<div class="alert-buttons"><button type="button" class="sketch-action" data-sketch="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="sketch-action default" data-sketch="send" disabled>${escapeHtml(text("sketch.send"))}</button></div></div>`
  );
}
