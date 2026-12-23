/**
 * The rulers beside the canvas, and what of a drawing it shows.
 */

import type { Document } from "../../../shared/document/model.ts";
import { formatNumber } from "../../../shared/i18n.ts";
import { LINE_PIXELS, type Shown } from "../../canvas/draw.ts";
import { rulerTicks, type Tick } from "../../canvas/grid.ts";
import { objectsWithin } from "../../canvas/redraw.ts";
import type { View } from "../../canvas/view.ts";
import { locale } from "../../language.ts";
import { accentOf } from "../../page.ts";
import { canvas } from "../elements/index.ts";
import { appearance } from "../kit/index.ts";
import { wholeArea } from "../plates/index.ts";
import { nearBox } from "../state/index.ts";

/** The pointer on the artboard in mm, which the rulers and the status bar show. */
export let pointer: [number, number] | null = null;
export function setPointer(value: [number, number] | null): void {
  pointer = value;
}

export const accent = accentOf(appearance);

// The field of the zoom in the status bar, which shows the zoom unless the user typed
// into it since: the wheel then leaves what they type alone.
export const zoomField = document.querySelector("#zoom") as HTMLInputElement;

export let zoomTypedIn = false;
export function setZoomTypedIn(value: typeof zoomTypedIn): void {
  zoomTypedIn = value;
}

export const cursorX = document.querySelector("#cursor-x") as HTMLOutputElement;

export const cursorY = document.querySelector("#cursor-y") as HTMLOutputElement;

/**
 * Draws a ruler with its ticks and labels in mm, and the pointer as a line in the
 * accent colour. Its canvas is in pixels of the screen, sharp on every display.
 */
function drawRuler(element: HTMLCanvasElement, axis: "x" | "y", shown: View) {
  const ratio = window.devicePixelRatio;
  const box = element.getBoundingClientRect();
  element.width = Math.round(box.width * ratio);
  element.height = Math.round(box.height * ratio);
  const context = element.getContext("2d");
  if (!context) {
    return;
  }
  context.scale(ratio, ratio);
  const across = axis === "x" ? box.width : box.height;
  const thick = axis === "x" ? box.height : box.width;
  // The view in pixels of the screen, from the start of this ruler.
  const local: View = {
    scale: shown.scale / ratio,
    offsetX: shown.offsetX / ratio - box.left,
    offsetY: shown.offsetY / ratio - box.top,
  };
  const ink =
    getComputedStyle(element).getPropertyValue("--ruler-text").trim() || "#888";
  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = 1;
  context.font = "9px ui-monospace, Menlo, Consolas, monospace";
  const lengths: Record<Tick["size"], number> = {
    label: thick,
    half: thick * 0.45,
    tick: thick * 0.25,
  };
  for (const tick of rulerTicks(local, axis, across)) {
    const at = Math.round(tick.at) + 0.5;
    const length = lengths[tick.size];
    context.beginPath();
    if (axis === "x") {
      context.moveTo(at, thick);
      context.lineTo(at, thick - length);
    } else {
      context.moveTo(thick, at);
      context.lineTo(thick - length, at);
    }
    context.stroke();
    if (tick.label !== undefined) {
      context.save();
      if (axis === "x") {
        context.fillText(formatNumber(locale, tick.label), at + 3, 9);
      } else {
        context.translate(9, at - 3);
        context.rotate(-Math.PI / 2);
        context.fillText(formatNumber(locale, tick.label), 0, 0);
      }
      context.restore();
    }
  }
  if (pointer) {
    const offset = axis === "x" ? local.offsetX : local.offsetY;
    const along = axis === "x" ? pointer[0] : pointer[1];
    const at = Math.round(offset + along * local.scale) + 0.5;
    context.strokeStyle = accent;
    context.beginPath();
    if (axis === "x") {
      context.moveTo(at, 0);
      context.lineTo(at, thick);
    } else {
      context.moveTo(0, at);
      context.lineTo(thick, at);
    }
    context.stroke();
  }
}

export const rulerX = document.querySelector("#ruler-x") as HTMLCanvasElement;

export const rulerY = document.querySelector("#ruler-y") as HTMLCanvasElement;

export function drawRulers(shown: View) {
  drawRuler(rulerX, "x", shown);
  drawRuler(rulerY, "y", shown);
}

/**
 * How the canvas draws: "whole" draws the document anew with the inspector and the
 * panels that follow the document and the selection; "view", for a view that moves,
 * draws the canvas alone, a large document as the picture of its last drawing; "sharp"
 * draws the canvas alone anew, once a moving view rests; and "part" draws the next part
 * of a project that was just opened.
 */
export type Frame = "whole" | "view" | "sharp" | "part";

/** How long the last drawing of the canvas took to reach the screen, in ms. */
export let lastFlush = 0;
export function setLastFlush(value: typeof lastFlush): void {
  lastFlush = value;
}

/** Whether the canvas shows the picture of a drawing, scaled, until it draws it sharp. */
export let blurred = false;
export function setBlurred(value: typeof blurred): void {
  blurred = value;
}

/**
 * The objects that the canvas shows of a document, where it shows a part of it only,
 * as one plate of many or zoomed in: the drawing leaves out the others, which would
 * draw nothing on it. Null where it shows the whole, as after opening, which needs no
 * box of every object.
 */
export function shownOnly(document: Document, shown: View): Shown | null {
  const area = wholeArea(document);
  const left = -shown.offsetX / shown.scale;
  const top = -shown.offsetY / shown.scale;
  if (
    area.x >= left &&
    area.y >= top &&
    area.x + area.width <= left + canvas.width / shown.scale &&
    area.y + area.height <= top + canvas.height / shown.scale
  ) {
    return null;
  }
  return {
    within: objectsWithin(
      document,
      { x: 0, y: 0, width: canvas.width, height: canvas.height },
      shown,
      nearBox,
      LINE_PIXELS * window.devicePixelRatio,
    ),
    drawable: (object) => nearBox(object) !== null,
  };
}
