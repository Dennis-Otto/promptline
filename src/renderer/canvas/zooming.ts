/**
 * How the user zooms the canvas: the wheel of a mouse a notch at a time, a pinch of the
 * trackpad as smoothly as the fingers move, the buttons and keys a level at a time,
 * and the field of the status bar, which offers the levels in a list and takes a
 * percent typed into it. Plain functions, which the page and the tests share.
 */

import { formatNumber, type Locale, type Text } from "../../shared/i18n.ts";
import { escapeHtml } from "../html.ts";
import { realScale } from "./grid.ts";
import { type Insets, MAX_SCALE, MIN_SCALE } from "./view.ts";

/** The levels in percent of the real size that the field offers, and that a step of the buttons goes to. */
export const ZOOM_LEVELS = [10, 25, 50, 75, 100, 150, 200, 300, 400, 800];

/** A notch of the wheel zooms 10 % nearer or farther. */
export const NOTCH_FACTOR = 1.1;
/** The pixels of a notch where the wheel names no ticks: 3 lines of 33⅓ pixels, as Chromium scrolls. */
export const NOTCH_PIXELS = 100;
/** The lines of a notch, where the wheel counts in lines. */
export const NOTCH_LINES = 3;
/** The pixels of a pinch that zoom by the factor e, as the pinch always zoomed. */
export const PINCH_PIXELS = 300;
/**
 * The fewest pixels of one tick of a wheel. Chromium sends a pinch of the trackpad as
 * the wheel with Ctrl, a tick of a few pixels per event; a notch of a mouse is 33
 * pixels and more, a third of it where the system scrolls one line per notch.
 */
export const LEAST_TICK_PIXELS = 25;

/** A turn of the wheel, as the page gets it. */
export interface Wheel {
  readonly deltaY: number;
  /** 0 in pixels, 1 in lines, 2 in pages. */
  readonly deltaMode: number;
  /** The ticks of the wheel times 120, as Chromium counts them besides; 0 where it names none. */
  readonly wheelDeltaY?: number;
}

/**
 * Whether a turn of the wheel zooms rather than pans: with Ctrl, which a pinch of the
 * trackpad comes with too, or with ⌘, as the sheet of the shortcuts names it on a Mac.
 */
export function wheelZooms(event: {
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}): boolean {
  return event.ctrlKey || event.metaKey;
}

/**
 * The factor that a turn of the wheel with Ctrl or ⌘, or a pinch, zooms by, above 1 nearer:
 * 1.1 for a notch of a mouse towards the screen, however many pixels the system makes
 * of it, and a part of that for a part of a notch, as fine wheels send; a pinch as
 * smoothly as before, in proportion to its small steps. A line is a third of a notch,
 * and a page a notch. The factors of turns one after the other multiply, so that turns
 * that the system sends as one zoom as far as the turns one by one.
 */
export function wheelZoom(wheel: Wheel): number {
  const { deltaY, deltaMode } = wheel;
  if (deltaMode === 1) {
    return NOTCH_FACTOR ** (-deltaY / NOTCH_LINES);
  }
  if (deltaMode === 2) {
    return NOTCH_FACTOR ** -deltaY;
  }
  const ticks = Math.abs(wheel.wheelDeltaY ?? 0) / 120;
  const pixels = Math.abs(deltaY);
  const perTick = ticks > 0 ? pixels / ticks : pixels;
  if (perTick < LEAST_TICK_PIXELS) {
    return Math.exp(-deltaY / PINCH_PIXELS);
  }
  const notches = ticks > 0 ? ticks : pixels / NOTCH_PIXELS;
  return NOTCH_FACTOR ** (-Math.sign(deltaY) * notches);
}

/** The least and the most zoom of the canvas, in percent of the real size on a screen of this density. */
export function zoomRange(ratio: number): { least: number; most: number } {
  return {
    least: percentOf(MIN_SCALE, ratio),
    most: percentOf(MAX_SCALE, ratio),
  };
}

/** The zoom of a scale, in percent of the real size, unrounded. */
export function percentOf(scale: number, ratio: number): number {
  return (scale / realScale(ratio)) * 100;
}

/** The scale of a zoom in percent of the real size. */
export function scaleOf(percent: number, ratio: number): number {
  return (percent / 100) * realScale(ratio);
}

/** A zoom within the least and the most of the canvas. */
export function clampZoom(
  percent: number,
  least: number,
  most: number,
): number {
  return Math.min(most, Math.max(least, percent));
}

/** How near to a level a zoom counts as that level, so that 99.8 %, which shows as 100 %, steps on past it. */
const NEAR = 1.005;

/**
 * The level that a step of the buttons or the keys goes to from a zoom in percent: the
 * next of the levels nearer (in) or farther (out); past the last level the levels go
 * on twice as near each, and before the first half as near, within the least and the
 * most zoom.
 */
export function steppedZoom(
  percent: number,
  way: "in" | "out",
  least: number,
  most: number,
): number {
  const from = clampZoom(percent, least, most);
  const above = from * NEAR;
  const below = from / NEAR;
  const first = ZOOM_LEVELS[0] as number;
  const last = ZOOM_LEVELS.at(-1) as number;
  let level: number;
  if (way === "in") {
    level = ZOOM_LEVELS.find((each) => each > above) ?? last * 2;
    while (level <= above && level < most) {
      level *= 2;
    }
    while (level <= first && level / 2 > above) {
      level /= 2;
    }
  } else {
    level = ZOOM_LEVELS.findLast((each) => each < below) ?? first / 2;
    while (level >= below && level > least) {
      level /= 2;
    }
    while (level >= last && level * 2 < below) {
      level *= 2;
    }
  }
  return clampZoom(level, least, most);
}

/** A zoom as the field shows it: a whole percent, or with one decimal below 10 %, in the decimals of the language. */
export function zoomShown(percent: number, locale: Locale): string {
  const tenths = Math.round(percent * 10) / 10;
  return formatNumber(locale, tenths < 10 ? tenths : Math.round(percent));
}

/**
 * What the field keeps of a text typed or pasted into it: the digits and the first
 * decimal mark, a comma or a point, and where the cursor stands then, for one that
 * stood at `caret` before.
 */
export function zoomTyped(
  typed: string,
  caret: number,
): { text: string; caret: number } {
  let text = "";
  let kept = 0;
  let marked = false;
  for (let at = 0; at < typed.length; at += 1) {
    const char = typed[at] as string;
    const mark: boolean = (char === "," || char === ".") && !marked;
    if (!(mark || (char >= "0" && char <= "9"))) {
      continue;
    }
    marked ||= mark;
    text += char;
    if (at < caret) {
      kept += 1;
    }
  }
  return { text, caret: kept };
}

/** The zoom in percent that the text of the field asks for, with a comma or a point; null for none, nothing or 0. */
export function typedZoom(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

/** The middle of the part of a canvas of width × height pixels that the controls leave free, which a zoom of the buttons keeps in place. */
export function freeMiddle(
  width: number,
  height: number,
  insets: Insets,
): [number, number] {
  return [
    (insets.left + width - insets.right) / 2,
    (insets.top + height - insets.bottom) / 2,
  ];
}

/** An entry of the list of the field: a zoom of the menu View, or a level. */
export type ZoomChoice =
  | { readonly command: "zoom-fit" | "zoom-selection" }
  | { readonly level: number };

/** The entries of the list: fitting the artboard, the selection where there is one, and the levels. */
export function zoomChoices(selected: boolean): ZoomChoice[] {
  return [
    { command: "zoom-fit" },
    ...(selected ? [{ command: "zoom-selection" } as const] : []),
    ...ZOOM_LEVELS.map((level) => ({ level })),
  ];
}

/** Where the level of a zoom in percent stands in the list; -1 for a zoom between the levels. */
export function choiceAt(
  choices: readonly ZoomChoice[],
  percent: number,
): number {
  return choices.findIndex(
    (choice) => "level" in choice && choice.level === Math.round(percent),
  );
}

/**
 * The entry that the keys reach from the one at `active` (-1 for none yet) in a list
 * of `count`: the next and the previous within the list, from none the first and the
 * last, as the arrows go, and the first and the last of Home and End.
 */
export function movedChoice(
  active: number,
  way: "next" | "previous" | "first" | "last",
  count: number,
): number {
  switch (way) {
    case "next":
      return Math.min(count - 1, active + 1);
    case "previous":
      return active < 0 ? count - 1 : Math.max(0, active - 1);
    case "first":
      return 0;
    case "last":
      return count - 1;
  }
}

/**
 * The list of the field as options of a listbox, each with its id for the field to
 * point at: the one at `active` as the one that the keys reached, and the level that
 * the zoom stands at now with its dot.
 */
export function zoomChoicesHtml(
  choices: readonly ZoomChoice[],
  active: number,
  percent: number,
  text: Text,
): string {
  const current = choiceAt(choices, percent);
  return choices
    .map((choice, at) => {
      const attributes = `role="option" id="zoom-choice-${at}" class="zoom-choice${at === current ? " current" : ""}" aria-selected="${at === active}"`;
      if ("command" in choice) {
        const label = text(
          choice.command === "zoom-fit"
            ? "window.zoomFit"
            : "status.zoomSelection",
        );
        return `<div ${attributes} data-zoom-command="${choice.command}">${escapeHtml(label)}</div>`;
      }
      return `<div ${attributes} data-zoom-level="${choice.level}">${choice.level} %</div>`;
    })
    .join("");
}

/** What a key in the field does, with its list open or closed; null for one that types. */
export type ZoomKey =
  | "in"
  | "out"
  | "open"
  | "close"
  | "next"
  | "previous"
  | "first"
  | "last"
  | "apply"
  | "restore";

/**
 * What a key does in the field of the zoom, as a combobox does: closed, the arrows step
 * the zoom a level, Alt with the arrow down or F4 opens the list, Enter takes what was
 * typed and Escape puts the zoom back; open, the arrows, Home and End go through the
 * list, Enter takes the entry reached, and Escape or Alt with the arrow up closes it.
 */
export function zoomKey(
  key: string,
  alt: boolean,
  open: boolean,
): ZoomKey | null {
  if (open) {
    const keys: Record<string, ZoomKey> = {
      ArrowDown: "next",
      ArrowUp: alt ? "close" : "previous",
      Home: "first",
      End: "last",
      Enter: "apply",
      Escape: "close",
      F4: "close",
    };
    return keys[key] ?? null;
  }
  const keys: Record<string, ZoomKey> = {
    ArrowUp: "in",
    ArrowDown: alt ? "open" : "out",
    F4: "open",
    Enter: "apply",
    Escape: "restore",
  };
  return keys[key] ?? null;
}
