/**
 * Where xTool Studio keeps the O1's scans of its board: each time it shows a board,
 * it keeps the picture that it stitched from the O1's scanner, as the board looks from
 * above, under the folder of the O1's serial number. Promptline only reads it.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { StudioScan } from "./printer.ts";

/** The kind of the O1 in xTool Studio's folders. */
const O1_FOLDER = "DT002";

/** The step of xTool Studio whose output is the board as it shows it. */
const SHOWN = /_getACBSImage$/;

/**
 * xTool Studio's folder of its devices: atomm in the app data of the user, on macOS
 * in its Application Support.
 */
export function studioRoot(
  platform: string,
  home: string,
  appData: string | undefined,
): string {
  return platform === "darwin"
    ? path.join(home, "Library", "Application Support", "xTool Studio", "atomm")
    : path.join(
        appData ?? path.join(home, "AppData", "Roaming"),
        "xTool Studio",
        "atomm",
      );
}

/** The folders in a folder, none where it can't be read. */
function folders(folder: string): string[] {
  try {
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(folder, entry.name));
  } catch {
    return [];
  }
}

/**
 * The newest scan of a board in xTool Studio's folder `root`, of the O1 of a serial
 * number where Studio keeps one of it, else of any O1; null where it keeps none.
 */
export function studioScan(
  root: string,
  serial: string | null,
): StudioScan | null {
  const serials = folders(path.join(root, O1_FOLDER, "diagnostic"));
  const own = serials.filter((folder) => path.basename(folder) === serial);
  const files = (own.length > 0 ? own : serials).flatMap((folder) =>
    folders(path.join(folder, "backup", "board-background"))
      .flatMap(folders)
      .flatMap(folders)
      .filter((step) => SHOWN.test(path.basename(step)))
      .map((step) => path.join(step, "output", "1.jpeg")),
  );
  let newest: { file: string; taken: Date } | null = null;
  for (const file of files) {
    try {
      const taken = statSync(file).mtime;
      if (!newest || taken > newest.taken) {
        newest = { file, taken };
      }
    } catch {
      // A step without its output.
    }
  }
  if (!newest) {
    return null;
  }
  const { file, taken } = newest;
  return { read: () => readFileSync(file), taken };
}
