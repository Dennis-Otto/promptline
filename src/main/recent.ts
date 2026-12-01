/**
 * The projects opened or saved last, the newest first, which the menu File offers
 * under Open Recent. They live in a file of their own in the user's data, apart from
 * the settings, as they are no choice of the user.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/** How many projects the menu keeps. */
export const MAX_RECENT = 10;

/** Whether two paths name one file: without regard to case on Windows and macOS. */
function sameFile(a: string, b: string, platform: string): boolean {
  return platform === "linux" ? a === b : a.toLowerCase() === b.toLowerCase();
}

/** The list with a file at its top, once, and at most the most recent ones. */
export function withRecent(
  files: readonly string[],
  file: string,
  platform: string,
): string[] {
  return [
    file,
    ...files.filter((each) => !sameFile(each, file, platform)),
  ].slice(0, MAX_RECENT);
}

/** The list without a file, such as one that is gone. */
export function withoutRecent(
  files: readonly string[],
  file: string,
): string[] {
  return files.filter((each) => each !== file);
}

/** The list of a file, or none where it is missing or isn't a list of paths. */
export function readRecent(file: string): string[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return [];
  }
  return Array.isArray(raw)
    ? raw
        .filter(
          (each): each is string => typeof each === "string" && each !== "",
        )
        .slice(0, MAX_RECENT)
    : [];
}

/** Writes the list, readable and writable by the user alone. */
export function writeRecent(file: string, files: readonly string[]): void {
  writeFileSync(file, `${JSON.stringify(files, null, 2)}\n`, { mode: 0o600 });
}

/**
 * The labels of the menu: the name of each file, and its folder beside it where two
 * files share a name.
 */
export function recentLabels(files: readonly string[]): string[] {
  const names = files.map((file) => path.basename(file));
  return files.map((file, at) =>
    names.filter((name) => name === names[at]).length > 1
      ? `${names[at]} — ${path.dirname(file)}`
      : (names[at] as string),
  );
}
