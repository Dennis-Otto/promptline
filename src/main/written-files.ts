/**
 * The files that Promptline wrote beside a project for xTool Studio, each with a digest
 * of what it wrote, so that the next one takes the place of its own file but never of a
 * file that xTool Studio or the user changed since. They live in a file of their own in
 * the user's data, as the recent projects do, since they are no choice of the user.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

/** How many files the list keeps, the newest. */
export const MAX_WRITTEN = 500;

/** The files written, by their paths. */
export interface WrittenFiles {
  /** The digest of what Promptline last wrote to the file, if it wrote it. */
  get(file: string): string | undefined;
  /** Notes what Promptline wrote to the file. */
  set(file: string, digest: string): void;
}

/** The digest of the bytes of a file. */
export function digestOf(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The list held in memory alone, as a test or a window without a folder of data has it. */
export function memoryWritten(): WrittenFiles {
  const files = new Map<string, string>();
  return {
    get: (file) => files.get(file),
    set: (file, digest) => {
      files.delete(file);
      files.set(file, digest);
    },
  };
}

/**
 * The list kept in a file: read at the first question, written at each change, the
 * oldest left out past MAX_WRITTEN. A file that is missing or no list is an empty
 * list, and one that can't be written keeps the list in memory.
 */
export function writtenFiles(file: string): WrittenFiles {
  let files: Map<string, string> | null = null;
  const read = (): Map<string, string> => {
    if (!files) {
      files = new Map();
      try {
        const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
        for (const [path, digest] of Object.entries(
          typeof raw === "object" && raw !== null ? raw : {},
        )) {
          if (typeof digest === "string") {
            files.set(path, digest);
          }
        }
      } catch {
        // None yet, or not a list: an empty one.
      }
    }
    return files;
  };
  return {
    get: (path) => read().get(path),
    set: (path, digest) => {
      const held = read();
      held.delete(path);
      held.set(path, digest);
      for (const oldest of [...held.keys()].slice(
        0,
        Math.max(0, held.size - MAX_WRITTEN),
      )) {
        held.delete(oldest);
      }
      try {
        writeFileSync(file, JSON.stringify(Object.fromEntries(held)));
      } catch {
        // The list stays in memory until the next change.
      }
    },
  };
}
