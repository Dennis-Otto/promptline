/**
 * The projects opened or saved last, the newest first, which the menu File offers
 * under Open Recent. They live in a file of their own in the user's data, apart from
 * the settings, as they are no choice of the user.
 */
import path from "node:path";
import { readKept, writeWholeSync } from "./write-whole.ts";

/** How many projects the menu keeps. */
export const MAX_RECENT = 10;

/** Whether two paths name one file: without regard to case on Windows and macOS. */
export function sameFile(a: string, b: string, platform: string): boolean {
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

/** The folder of a disk or a share that a system puts beside the others, such as a stick. */
const MOUNTED =
  /^\/(?:Volumes\/[^/]+|media\/[^/]+\/[^/]+|run\/media\/[^/]+\/[^/]+|mnt\/[^/]+)(?=\/)/;

/**
 * Whether the disk or the share that a file lies on is there. A stick that isn't plugged
 * in, or a server that is off, comes back with its projects: they stay on the list, where
 * a file that is gone from its disk leaves it.
 */
export function placeIsThere(
  file: string,
  platform: string,
  exists: (path: string) => boolean,
): boolean {
  const place =
    platform === "win32"
      ? path.win32.parse(file).root
      : MOUNTED.exec(file)?.[0];
  return !place || exists(place);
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
  const raw = readKept(file, (text) => JSON.parse(text) as unknown, []);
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
  writeWholeSync(file, `${JSON.stringify(files, null, 2)}\n`);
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
