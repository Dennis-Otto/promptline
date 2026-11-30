/**
 * The settings of the app, which hold for every project of the user: the appearance,
 * the defaults of the canvas and of the tools by hand, the agent of the chat, the MCP
 * server and the updates. The main process keeps them in a file of the user's data
 * and checks every value, from the file as from the page, with `checkSettings`.
 */

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** The spacings of the grid that the settings offer, in mm, or by the zoom. */
export const GRID_CHOICES = [
  "auto",
  "0.1",
  "0.5",
  "1",
  "2",
  "5",
  "10",
] as const;
export type GridChoice = (typeof GRID_CHOICES)[number];

export interface Settings {
  /** Light, dark, or as the system is. */
  readonly theme: Theme;
  /** Whether the canvas starts with the grid shown, its spacing, and snapping. */
  readonly gridShown: boolean;
  readonly gridSpacing: GridChoice;
  readonly snapping: boolean;
  /** How far an arrow key moves the selection, and with Shift, in mm. */
  readonly nudge: number;
  readonly bigNudge: number;
  /** How far a duplicate or a pasted copy lies from its original, in mm. */
  readonly copyOffset: number;
  /** The command that starts Claude Code, such as `claude` or the path of its program. */
  readonly claudeCommand: string;
  /** The port of the MCP server on this computer, which a restart takes up. */
  readonly mcpPort: number;
  /** Whether an installed app looks for a newer release by itself. */
  readonly checkForUpdates: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  gridShown: true,
  gridSpacing: "auto",
  snapping: true,
  nudge: 1,
  bigNudge: 10,
  copyOffset: 5,
  claudeCommand: "claude",
  mcpPort: 47321,
  checkForUpdates: true,
};

/** A length in mm that a setting takes: from 0.01 to 1000, rounded to a hundredth. */
function length(value: unknown, minimum: number): number | null {
  const number =
    typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) {
    return null;
  }
  const rounded = Math.round(number * 100) / 100;
  return rounded >= minimum && rounded <= 1000 ? rounded : null;
}

function flag(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

/** Each setting with the check of its value: the value as the app keeps it, or null. */
const CHECKS: {
  [K in keyof Settings]: (value: unknown) => Settings[K] | null;
} = {
  theme: (value) => (THEMES.includes(value as Theme) ? (value as Theme) : null),
  gridShown: flag,
  gridSpacing: (value) =>
    GRID_CHOICES.includes(value as GridChoice) ? (value as GridChoice) : null,
  snapping: flag,
  nudge: (value) => length(value, 0.01),
  bigNudge: (value) => length(value, 0.01),
  copyOffset: (value) => length(value, 0),
  // A command without quotes or line breaks, which the command line of Windows quotes.
  claudeCommand: (value) =>
    typeof value === "string" &&
    value.trim() !== "" &&
    value.length <= 500 &&
    !/["\r\n]/.test(value)
      ? value.trim()
      : null,
  // A port that a user's program may open, above those of the system.
  mcpPort: (value) => {
    const port = typeof value === "string" ? Number(value) : value;
    return Number.isInteger(port) &&
      (port as number) >= 1024 &&
      (port as number) <= 65535
      ? (port as number)
      : null;
  },
  checkForUpdates: flag,
};

/** The labels of the settings, for the messages that say what a value takes. */
const TAKES: Record<keyof Settings, string> = {
  theme: "system, light or dark",
  gridShown: "on or off",
  gridSpacing: "auto, or 0.1, 0.5, 1, 2, 5 or 10 mm",
  snapping: "on or off",
  nudge: "a length from 0.01 to 1000 mm",
  bigNudge: "a length from 0.01 to 1000 mm",
  copyOffset: "a length from 0 to 1000 mm",
  claudeCommand: "a command without quotes, such as claude",
  mcpPort: "a port from 1024 to 65535",
  checkForUpdates: "on or off",
};

/**
 * The settings with the changes that pass their checks, and a message for each that
 * doesn't, which names the setting and what it takes. Unknown names are ignored, so
 * that a file of a newer app opens in an older one.
 */
export function checkSettings(
  base: Settings,
  changes: unknown,
): { settings: Settings; refused: string[] } {
  const settings: Record<string, unknown> = { ...base };
  const refused: string[] = [];
  if (changes && typeof changes === "object") {
    for (const [name, value] of Object.entries(changes)) {
      if (!(name in CHECKS)) {
        continue;
      }
      const key = name as keyof Settings;
      const checked = CHECKS[key](value);
      if (checked === null) {
        refused.push(`${name} takes ${TAKES[key]}.`);
      } else {
        settings[key] = checked;
      }
    }
  }
  return { settings: settings as unknown as Settings, refused };
}
