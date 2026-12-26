/**
 * The sheet of the name in a design: its outline with a frame that the user draws round
 * the name, what stands there now, another name to draw in its place, and the name of a
 * template to keep the design as. As plain functions, so that the tests run them
 * without a page.
 */
import {
  LEAST_AREA,
  letteringText,
  MAX_LETTERING,
  tidyArea,
} from "../shared/document/lettering.ts";
import { MAX_TEMPLATE_NAME } from "../shared/document/templates.ts";
import { type Locale, textOf } from "../shared/i18n.ts";
import type { RegionShare } from "../shared/region-edit.ts";
import { escapeHtml } from "./html.ts";

/** A box in the outline's own mm. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the sheet shows: the outline, its box, and the name marked in it, if one is. */
export interface LetteringShown {
  readonly d: string;
  readonly box: Box;
  readonly text: string;
  readonly area: RegionShare;
  /** Whether the outline holds a name already, whose mark the sheet can take away. */
  readonly marked: boolean;
}

/** Where a name is looked for first: across the lower half, as in a sign of two lines. */
export const FIRST_AREA: RegionShare = {
  x: 0.06,
  y: 0.5,
  width: 0.88,
  height: 0.35,
};

/** The room round the outline in its picture, as a share of its longer side. */
const MARGIN = 0.03;

const tidy = (value: number) => Math.round(value * 1000) / 1000;

/** The frame of an area over the outline, in its own mm. */
export function frameOf(area: RegionShare, box: Box): Box {
  return {
    x: tidy(box.x + area.x * box.width),
    y: tidy(box.y + area.y * box.height),
    width: tidy(area.width * box.width),
    height: tidy(area.height * box.height),
  };
}

/** The sheet as HTML: the outline with its frame, the three fields and the buttons. */
export function letteringSheetHtml(
  { d, box, text: name, area, marked }: LetteringShown,
  locale: Locale,
): string {
  const text = textOf(locale);
  const margin = MARGIN * Math.max(box.width, box.height);
  const view = [
    box.x - margin,
    box.y - margin,
    box.width + 2 * margin,
    box.height + 2 * margin,
  ]
    .map(tidy)
    .join(" ");
  const frame = frameOf(area, box);
  const field = (
    id: string,
    label: string,
    value: string,
    hint: string,
    most: number,
  ) =>
    `<label class="lettering-field"><span>${escapeHtml(label)}</span><input name="${id}" value="${escapeHtml(value)}" placeholder="${escapeHtml(hint)}" maxlength="${most}" autocomplete="off" spellcheck="false"></label>`;
  return (
    `<p class="lettering-hint">${escapeHtml(text("lettering.hint"))}</p>` +
    `<div class="lettering-paper"><svg viewBox="${view}" tabindex="0" role="application" aria-label="${escapeHtml(text("lettering.paper"))}">` +
    `<path d="${escapeHtml(d)}" fill-rule="evenodd"></path>` +
    `<rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"></rect></svg></div>` +
    field(
      "lettering-text",
      text("lettering.now"),
      name,
      text("lettering.nowHint"),
      MAX_LETTERING,
    ) +
    field(
      "lettering-new",
      text("lettering.new"),
      "",
      text("lettering.newHint"),
      MAX_LETTERING,
    ) +
    field(
      "lettering-template",
      text("lettering.template"),
      "",
      text("lettering.templateHint"),
      MAX_TEMPLATE_NAME,
    ) +
    '<p class="refusal" role="alert" hidden></p>' +
    '<div class="alert-buttons">' +
    (marked
      ? `<button type="button" class="lettering-remove" data-lettering="remove">${escapeHtml(text("lettering.remove"))}</button>`
      : "") +
    `<button type="button" data-lettering="cancel">${escapeHtml(text("file.cancel"))}</button>` +
    `<button type="submit" class="default" data-lettering="done">${escapeHtml(text("lettering.keep"))}</button></div>`
  );
}

/** The area between two points of the outline, in shares of its box, within it. */
export function areaBetween(
  from: readonly [number, number],
  to: readonly [number, number],
  box: Box,
): RegionShare {
  const share = (value: number, start: number, size: number) =>
    Math.min(1, Math.max(0, (value - start) / size));
  const span = (one: number, other: number) => {
    const low = Math.min(one, other, 1 - LEAST_AREA);
    return [low, Math.max(LEAST_AREA, Math.max(one, other) - low)] as const;
  };
  const [x, width] = span(
    share(from[0], box.x, box.width),
    share(to[0], box.x, box.width),
  );
  const [y, height] = span(
    share(from[1], box.y, box.height),
    share(to[1], box.y, box.height),
  );
  return tidyArea({ x, y, width, height });
}

/** How far an arrow key moves the frame or its lower right corner, as a share of the outline. */
const NUDGE = 0.01;

/** The area moved by an arrow key, or with Shift made larger or smaller; null for another key. */
export function areaNudged(
  area: RegionShare,
  key: string,
  shift: boolean,
): RegionShare | null {
  const steps: Readonly<Record<string, readonly [number, number]>> = {
    ArrowLeft: [-NUDGE, 0],
    ArrowRight: [NUDGE, 0],
    ArrowUp: [0, -NUDGE],
    ArrowDown: [0, NUDGE],
  };
  const step = steps[key];
  if (!step) {
    return null;
  }
  const [dx, dy] = step;
  const within = (value: number, least: number, most: number) =>
    Math.min(most, Math.max(least, value));
  return tidyArea(
    shift
      ? {
          ...area,
          width: within(area.width + dx, LEAST_AREA, 1 - area.x),
          height: within(area.height + dy, LEAST_AREA, 1 - area.y),
        }
      : {
          ...area,
          x: within(area.x + dx, 0, 1 - area.width),
          y: within(area.y + dy, 0, 1 - area.height),
        },
  );
}

/** What the fields of the sheet say, tidied, and what the button Done does then. */
export interface LetteringValues {
  readonly text: string;
  /** Another name to draw; none where it is empty or the one that stands there. */
  readonly next: string | null;
  readonly template: string | null;
}

/** The values of the fields, from the pairs of the form. */
export function letteringValues(
  read: (name: string) => FormDataEntryValue | null,
): LetteringValues {
  const said = (name: string) => letteringText(String(read(name) ?? ""));
  const text = said("lettering-text");
  const next = said("lettering-new");
  return {
    text,
    next: next && next !== text ? next : null,
    template: said("lettering-template") || null,
  };
}
