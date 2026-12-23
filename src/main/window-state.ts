/**
 * Where the window opens: maximized the first time, and afterwards as the user left
 * it, in its size and place, or maximized. A place on a display that is gone, or a
 * file that is broken, gives the window maximized again, so that it never opens
 * where no one can see it.
 */
import { readFileSync, writeFileSync } from "node:fs";

export interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Placement {
  /** The size and place of the window when it isn't maximized. */
  readonly bounds?: Rectangle;
  readonly maximized: boolean;
}

/** The smallest window, as the window of the app allows it. */
export const MIN_WIDTH = 900;
export const MIN_HEIGHT = 560;

/** How much of its top a window must show on a display, in pixels, to be taken by the title bar. */
const GRIP_WIDTH = 200;
const GRIP_HEIGHT = 40;

function isRectangle(value: unknown): value is Rectangle {
  const raw = (value ?? {}) as Record<string, unknown>;
  return ["x", "y", "width", "height"].every((key) =>
    Number.isInteger(raw[key]),
  );
}

/** Whether a display shows enough of the top of the window to take it by its title bar. */
function reachable(bounds: Rectangle, areas: readonly Rectangle[]): boolean {
  return areas.some((area) => {
    const width =
      Math.min(bounds.x + bounds.width, area.x + area.width) -
      Math.max(bounds.x, area.x);
    const height =
      Math.min(bounds.y + GRIP_HEIGHT, area.y + area.height) -
      Math.max(bounds.y, area.y);
    return width >= GRIP_WIDTH && height >= GRIP_HEIGHT;
  });
}

/**
 * The placement of the window from what was kept, on the work areas of the displays
 * of now; maximized where nothing fits.
 */
export function placement(
  kept: unknown,
  areas: readonly Rectangle[],
): Placement {
  const raw = (kept ?? {}) as Record<string, unknown>;
  const bounds =
    isRectangle(raw.bounds) &&
    raw.bounds.width >= MIN_WIDTH &&
    raw.bounds.height >= MIN_HEIGHT &&
    reachable(raw.bounds, areas)
      ? {
          x: raw.bounds.x,
          y: raw.bounds.y,
          width: raw.bounds.width,
          height: raw.bounds.height,
        }
      : undefined;
  const maximized = raw.maximized === true || !bounds;
  return bounds ? { bounds, maximized } : { maximized };
}

/** The placement kept in the file; maximized where there is none or it is broken. */
export function readPlacement(
  file: string,
  areas: readonly Rectangle[],
): Placement {
  let kept: unknown;
  try {
    kept = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    kept = null;
  }
  return placement(kept, areas);
}

/**
 * Keeps the placement of the window for its next start. Where the disk takes no file, as
 * a full one, the next start does without: an error here, in the event of a window that
 * closes, let it close without the question about its changes.
 */
export function writePlacement(file: string, kept: Placement): void {
  try {
    writeFileSync(file, `${JSON.stringify(kept, null, 2)}\n`, { mode: 0o600 });
  } catch {
    // It opens maximized again.
  }
}
