/**
 * The grid and the rulers of the canvas, as a drawing program for machines needs
 * them: lines in mm on the artboard, which follow the zoom in decades, and rulers
 * whose zero is the top left corner of the artboard. As plain functions of the view,
 * so that the tests run them without a canvas.
 */
import type { View } from "./view.ts";

/** The spacing of the grid in mm: thin lines, and a thick one every tenth. */
export interface GridSpacing {
  readonly minor: number;
  readonly major: number;
}

/** How the user sets the grid: by the zoom, or one spacing in mm. */
export type GridSetting = "auto" | number;

/** The fixed spacings that the status bar offers, in mm. */
export const GRID_SPACINGS = [0.1, 0.5, 1, 2, 5, 10] as const;

/** Thin lines closer than this, in pixels of the screen, are left out. */
export const MIN_MINOR_PIXELS = 6;
/** From this spacing in pixels on, thin lines are drawn at their full strength. */
export const FULL_MINOR_PIXELS = 18;

/** A spacing as a round number of mm, without the drift of binary fractions. */
function round(value: number): number {
  return Number(value.toPrecision(12));
}

/**
 * The spacing of the grid at a scale in pixels per mm: by itself the smallest decade
 * from 0.1 mm whose thin lines lie at least MIN_MINOR_PIXELS apart.
 */
export function gridSpacing(setting: GridSetting, scale: number): GridSpacing {
  if (setting !== "auto") {
    return { minor: setting, major: round(setting * 10) };
  }
  let minor = 0.1;
  while (minor * scale < MIN_MINOR_PIXELS && minor < 1000) {
    minor = round(minor * 10);
  }
  return { minor, major: round(minor * 10) };
}

/**
 * How strong the thin lines are, from 0 to 1: they fade in as the zoom spreads them,
 * so that the grid doesn't jump from one decade to the next.
 */
export function minorStrength(spacing: GridSpacing, scale: number): number {
  const pixels = spacing.minor * scale;
  return Math.min(
    1,
    Math.max(
      0,
      (pixels - MIN_MINOR_PIXELS) / (FULL_MINOR_PIXELS - MIN_MINOR_PIXELS),
    ),
  );
}

/** The most lines that the grid draws along one side, so that a fine grid stays fast. */
export const MAX_LINES = 4000;

/**
 * The positions of the lines of the grid on one side of a sheet, in mm from its corner:
 * those of the part from one place to another that shows, the whole side unless given.
 */
export function gridLines(
  spacing: GridSpacing,
  extent: number,
  from = 0,
  to = extent,
): { minor: number[]; major: number[] } {
  const minor: number[] = [];
  const major: number[] = [];
  const first = Math.max(0, Math.ceil(from / spacing.minor - 1e-9));
  const last = Math.floor(Math.min(extent, to) / spacing.minor + 1e-9);
  const every = Math.round(spacing.major / spacing.minor);
  for (
    let index = first;
    index <= last && index <= first + MAX_LINES;
    index += 1
  ) {
    const at = round(index * spacing.minor);
    (index % every === 0 ? major : minor).push(at);
  }
  return { minor, major };
}

/** A point snapped to the nearest line of the grid, in mm. */
export function snapToGrid(
  point: readonly [number, number],
  step: number,
): [number, number] {
  return [
    round(Math.round(point[0] / step) * step) + 0,
    round(Math.round(point[1] / step) * step) + 0,
  ];
}

/** A tick of a ruler: where it is in pixels, how long, and the number of mm it shows. */
export interface Tick {
  readonly at: number;
  readonly size: "label" | "half" | "tick";
  readonly label?: string;
}

/** Labels of a ruler lie at least this far apart, in pixels of the screen. */
export const LABEL_PIXELS = 56;

/** The distance between the labels of a ruler in mm: 1, 2 or 5 times a power of ten. */
export function labelStep(scale: number): number {
  for (let power = -1; power <= 5; power += 1) {
    for (const digit of [1, 2, 5]) {
      const step = round(digit * 10 ** power);
      if (step * scale >= LABEL_PIXELS) {
        return step;
      }
    }
  }
  return 1_000_000;
}

/** A number of mm as a ruler shows it: without needless decimals. */
function label(mm: number): string {
  return String(round(mm) + 0);
}

/**
 * The ticks of a ruler along one axis of the view, from 0 to `length` pixels of the
 * screen: a label every labelStep, a longer tick half-way, and short ones between.
 */
export function rulerTicks(
  view: View,
  axis: "x" | "y",
  length: number,
): Tick[] {
  const offset = axis === "x" ? view.offsetX : view.offsetY;
  const step = labelStep(view.scale);
  const digit = Math.round(step / 10 ** Math.floor(Math.log10(step) + 1e-9));
  const parts = digit === 2 ? 4 : digit === 5 ? 5 : 10;
  const tick = step / parts;
  const first = Math.floor(-offset / view.scale / tick);
  const last = Math.ceil((length - offset) / view.scale / tick);
  const ticks: Tick[] = [];
  for (let index = first; index <= last; index += 1) {
    const mm = index * tick;
    const at = offset + mm * view.scale;
    const place = ((index % parts) + parts) % parts;
    if (place === 0) {
      ticks.push({ at, size: "label", label: label(mm) });
    } else {
      ticks.push({
        at,
        size: parts % 2 === 0 && place === parts / 2 ? "half" : "tick",
      });
    }
  }
  return ticks;
}

/** The zoom as the status bar shows it: the percentage of the real size on a screen of 96 dpi. */
export function zoomPercent(scale: number, ratio: number): number {
  return Math.round((scale / realScale(ratio)) * 100);
}

/** The scale of the zoom of 100 %, the real size: 96 pixels per inch are 96 / 25.4 per mm, times the density of the screen. */
export function realScale(ratio: number): number {
  return (ratio * 96) / 25.4;
}

/** A position in mm as the status bar shows it, with one decimal. */
export function formatPosition(mm: number): string {
  return (Math.round(mm * 10) / 10 + 0).toFixed(1);
}
