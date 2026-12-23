/**
 * The frame of the window on each system: its title bar and the accent colour.
 */

import type * as Electron from "electron";

/** How far the buttons of macOS stand from the corner of the window, in pixels. */
export const TRAFFIC_LIGHTS = 18;

/** The height of the title bar that the page draws, in pixels. */
export const TITLE_BAR = 52;

/**
 * The window draws its own title bar, as the toolbar of the guidelines: on macOS the
 * traffic lights sit in it, elsewhere the buttons of the window lie over its right end.
 */
export function windowChrome(
  platform: NodeJS.Platform,
): Electron.BrowserWindowConstructorOptions {
  return platform === "darwin"
    ? {
        titleBarStyle: "hidden",
        trafficLightPosition: { x: TRAFFIC_LIGHTS, y: TRAFFIC_LIGHTS },
      }
    : {
        titleBarStyle: "hidden",
        titleBarOverlay: {
          color: "#00000000",
          symbolColor: "#808080",
          height: TITLE_BAR,
        },
      };
}

/** The accent colour of the system as #rrggbb, where the system has one. */
export function accentColor(
  preferences: Pick<typeof Electron.systemPreferences, "getAccentColor">,
): string | null {
  try {
    const color = preferences.getAccentColor();
    return /^[0-9a-f]{6}/i.test(color)
      ? `#${color.slice(0, 6).toLowerCase()}`
      : null;
  } catch {
    // Linux has no accent colour that Electron reads.
    return null;
  }
}
