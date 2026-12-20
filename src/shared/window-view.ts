/**
 * The view of the window as the agent reads and sets it, the same as the user sees it:
 * what is selected, how near the canvas is and which part of the drawing it shows, and
 * the switches of the status bar. The main process asks the page with a WindowAsk on the
 * channel agent-view; the page does what the click of the user would and answers how
 * the view stands then, which readView checks, as the page is no source to trust
 * blindly. Plain functions, which the page, the main process and the tests share.
 */
import type { Id } from "./document/model.ts";
import { GRID_CHOICES, type GridChoice } from "./settings.ts";

/** How the agent zooms the canvas, as the buttons of the title bar and the menu View do. */
export const ZOOMS = ["fit", "actual", "in", "out", "selection"] as const;
export type Zoom = (typeof ZOOMS)[number];

/** A box on the canvas, in mm from the top left corner of the first plate. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the agent asks of the view: each part that it names, the rest as it is. */
export interface WindowAsk {
  /** The objects that become the selection, in this order; empty for none. */
  readonly select?: readonly Id[];
  /** A zoom of the buttons and the menu View. */
  readonly zoom?: Zoom;
  /** A zoom in percent of the real size, as the field of the status bar takes it. */
  readonly percent?: number;
  /** A box in mm that the canvas fits, as the zoom to the selection fits its box. */
  readonly region?: Region;
  /** Whether the grid shows, its spacing, and whether moves snap to it. */
  readonly grid?: boolean;
  readonly spacing?: GridChoice;
  readonly snap?: boolean;
  /** Whether the canvas shows the outlines alone, or the design made of its material. */
  readonly outline?: boolean;
  readonly look?: boolean;
}

/** How the view of the window stands. */
export interface WindowView {
  /** The ids of the selected objects, in the order of their selection. */
  readonly selection: readonly Id[];
  /** How near the canvas is, in percent of the real size. */
  readonly zoom: number;
  /** The part of the canvas in sight between the controls, in mm. */
  readonly visible: Region;
  readonly grid: boolean;
  readonly spacing: GridChoice;
  readonly snap: boolean;
  readonly outline: boolean;
  readonly look: boolean;
  /** Whether the live video of the X1 shows under the drawing. */
  readonly live: boolean;
  /** The tool of the canvas and the panel of the sidebar that the user chose. */
  readonly tool: string;
  readonly panel: string;
}

/** Why the window can't answer, as the main process says it. */
export interface NoView {
  readonly unavailable: string;
}

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** A region as the page sent it, or null where it is no region. */
function regionOf(raw: unknown): Region | null {
  const region = (raw ?? {}) as Record<string, unknown>;
  const { x, y, width, height } = region;
  return finite(x) && finite(y) && finite(width) && finite(height)
    ? { x, y, width, height }
    : null;
}

/**
 * The view as the page answered it, each part checked; a text that the page sent says
 * why it couldn't, and an answer of another shape counts as none.
 */
export function readView(answer: unknown): WindowView | NoView {
  if (typeof answer === "string") {
    return { unavailable: answer };
  }
  const raw = (answer ?? {}) as Record<string, unknown>;
  const visible = regionOf(raw.visible);
  const flags = ["grid", "snap", "outline", "look", "live"] as const;
  if (
    !(
      Array.isArray(raw.selection) &&
      raw.selection.every((id) => typeof id === "string") &&
      finite(raw.zoom) &&
      visible &&
      GRID_CHOICES.includes(raw.spacing as GridChoice) &&
      flags.every((flag) => typeof raw[flag] === "boolean") &&
      typeof raw.tool === "string" &&
      typeof raw.panel === "string"
    )
  ) {
    return { unavailable: "the window answered with no view" };
  }
  return {
    selection: raw.selection as Id[],
    zoom: raw.zoom,
    visible,
    grid: raw.grid as boolean,
    spacing: raw.spacing as GridChoice,
    snap: raw.snap as boolean,
    outline: raw.outline as boolean,
    look: raw.look as boolean,
    live: raw.live as boolean,
    tool: raw.tool,
    panel: raw.panel,
  };
}

/**
 * The part of a canvas of width × height pixels in sight between the controls, in mm,
 * for a view whose millimetre takes `scale` pixels and whose origin lies at `offsetX`,
 * `offsetY`, each to a tenth of a millimetre.
 */
export function visibleRegion(
  view: {
    readonly scale: number;
    readonly offsetX: number;
    readonly offsetY: number;
  },
  width: number,
  height: number,
  insets: {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
  },
): Region {
  const tenth = (value: number) => Math.round(value * 10) / 10 + 0;
  const left = (insets.left - view.offsetX) / view.scale;
  const top = (insets.top - view.offsetY) / view.scale;
  return {
    x: tenth(left),
    y: tenth(top),
    width: tenth(Math.max(0, width - insets.left - insets.right) / view.scale),
    height: tenth(
      Math.max(0, height - insets.top - insets.bottom) / view.scale,
    ),
  };
}
