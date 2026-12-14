/**
 * What the 3D view shows round the model, in the window and on the phone alike: what
 * the hands do, a note where the parts lie flat or the thickness is a guess, the slider
 * that pulls the parts apart, a slider for each joint that moves its parts, and the
 * button that brings the view back. And how the marks of a face become a picture on
 * it. Plain functions, which the tests take without a page.
 */

import { formatNumber, type Locale, type Text } from "../../shared/i18n.ts";
import type { ModelJoint, SolidModel } from "../../shared/solid/model.ts";
import { escapeHtml } from "../html.ts";

/** How many pixels a mm of the marks of a face takes at most. */
export const MARK_DENSITY = 8;

/** The longest side of the picture of a face, in pixels: in the window, and on a phone. */
export const WINDOW_PIXELS = 2048;
export const PHONE_PIXELS = 1024;

/** How finely a joint's slider moves: by a degree for a hinge, half a mm for a slide. */
export function jointStep(joint: ModelJoint): number {
  return joint.kind === "hinge" ? 1 : 0.5;
}

/** Where a joint stands, as its slider says it: degrees or mm. */
export function jointValueText(
  joint: ModelJoint,
  value: number,
  locale: Locale,
): string {
  return joint.kind === "hinge"
    ? `${Math.round(value)}°`
    : `${formatNumber(locale, Math.round(value * 10) / 10)} mm`;
}

/** The controls under the model: the notes, the hint, the sliders and Reset. */
export function controlsHtml(
  model: SolidModel,
  text: Text,
  locale: Locale,
  touch: boolean,
): string {
  if (model.parts.length === 0) {
    return `<p class="model3d-note">${escapeHtml(text("model3d.empty"))}</p>`;
  }
  // Parts that lie flat, which the window assembles by their joints at a click.
  const assemble =
    model.assembled || touch
      ? ""
      : `<button type="button" class="model3d-assemble" data-assemble>${escapeHtml(text("model3d.assemble"))}</button>`;
  const notes = [
    ...(model.assembled ? [] : [text("model3d.flat")]),
    ...(model.thicknessKnown
      ? []
      : [
          text("model3d.thickness", {
            mm: formatNumber(locale, model.thickness),
          }),
        ]),
  ];
  const joints = model.joints
    .map(
      (joint) =>
        `<label class="model3d-slider"><span>${escapeHtml(joint.name)}</span><input type="range" data-joint="${escapeHtml(joint.name)}" min="${joint.min}" max="${joint.max}" step="${jointStep(joint)}" value="0"><output>${escapeHtml(jointValueText(joint, 0, locale))}</output></label>`,
    )
    .join("");
  return `${notes.map((note) => `<p class="model3d-note">${escapeHtml(note)}</p>`).join("")}${assemble}<p class="model3d-hint">${escapeHtml(text(touch ? "model3d.hintTouch" : "model3d.hint"))}</p><div class="model3d-bar"><label class="model3d-slider"><span>${escapeHtml(text("model3d.apart"))}</span><input type="range" data-apart min="0" max="100" step="1" value="0"></label>${joints}<button type="button" class="model3d-reset" data-reset>${escapeHtml(text("model3d.reset"))}</button></div>`;
}

/** The size of the picture of a face of a size in mm, in pixels, its longer side at most as given. */
export function facePixels(
  width: number,
  height: number,
  most: number,
): [number, number] {
  const density = Math.min(MARK_DENSITY, most / Math.max(width, height, 1e-3));
  return [
    Math.max(1, Math.round(width * density)),
    Math.max(1, Math.round(height * density)),
  ];
}

/**
 * The SVG of the marks of a face as large as its picture in pixels, so that the browser
 * draws it sharp at that size, not a small picture made large.
 */
export function sizedSvg(svg: string, width: number, height: number): string {
  return svg.replace(
    /^<svg([^>]*?) width="[^"]*" height="[^"]*"/,
    `<svg$1 width="${width}" height="${height}"`,
  );
}

/** The SVG as an address that a picture loads, within the rules of the window's page. */
export function svgUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
