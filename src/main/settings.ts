/**
 * The file of the settings in the user's data: read at the start, where a missing or
 * broken file gives the defaults, and written after each change, readable only by
 * the user.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  checkSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from "../shared/settings.ts";

/** The settings in the file, each value checked, the defaults for what is missing or wrong. */
export function readSettings(file: string): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return DEFAULT_SETTINGS;
  }
  return checkSettings(DEFAULT_SETTINGS, raw).settings;
}

/** Writes the settings, readable and writable by the user alone. */
export function writeSettings(file: string, settings: Settings): void {
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`, {
    mode: 0o600,
  });
}
