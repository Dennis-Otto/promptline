/**
 * The file of the settings in the user's data: read at the start, where a missing file
 * gives the defaults, as a broken one does, which is put aside, and written after each
 * change, readable only by the user.
 */
import {
  checkSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from "../shared/settings.ts";
import { readKept, writeWholeSync } from "./write-whole.ts";

/** The settings in the file, each value checked, the defaults for what is missing or wrong. */
export function readSettings(file: string): Settings {
  return readKept(
    file,
    (text) => checkSettings(DEFAULT_SETTINGS, JSON.parse(text)).settings,
    DEFAULT_SETTINGS,
  );
}

/** Writes the settings, readable and writable by the user alone. */
export function writeSettings(file: string, settings: Settings): void {
  writeWholeSync(file, `${JSON.stringify(settings, null, 2)}\n`);
}
