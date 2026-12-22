/**
 * The files that Promptline wrote beside a project for xTool Studio, each with a digest
 * of the design that it holds, so that the same design opens its file again, after a
 * start too, and a new state of a design knows the file, and so the tab of xTool
 * Studio, of the state before it. They live in a file of their own in the user's data,
 * as the recent projects do, since they are no choice of the user.
 */
import { createHash } from "node:crypto";
import { readKept, writeWholeSync } from "./write-whole.ts";

/** How many files the list keeps, the newest. */
export const MAX_WRITTEN = 500;

/** The files written, by their paths. */
export interface WrittenFiles {
  /** Each file that Promptline wrote, with the digest of its design, the oldest first. */
  entries(): (readonly [file: string, design: string])[];
  /** Notes the design that Promptline wrote to the file. */
  set(file: string, design: string): void;
}

/** The digest of some bytes, such as those of a design. */
export function digestOf(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The list held in memory alone, as a test or a window without a folder of data has it. */
export function memoryWritten(): WrittenFiles {
  const files = new Map<string, string>();
  return {
    entries: () => [...files],
    set: (file, design) => {
      files.delete(file);
      files.set(file, design);
    },
  };
}

/**
 * The list kept in a file: read at the first question, written at each change, the
 * oldest left out past MAX_WRITTEN. A file that is missing or no list is an empty
 * list, a broken one is put aside, and one that can't be written keeps the list in
 * memory.
 */
export function writtenFiles(file: string): WrittenFiles {
  let files: Map<string, string> | null = null;
  const read = (): Map<string, string> => {
    if (!files) {
      const raw = readKept(file, (text) => JSON.parse(text) as unknown, null);
      files = new Map(
        Object.entries(
          typeof raw === "object" && raw !== null ? raw : {},
        ).filter(([, design]) => typeof design === "string"),
      );
    }
    return files;
  };
  return {
    entries: () => [...read()],
    set: (path, design) => {
      const held = read();
      held.delete(path);
      held.set(path, design);
      for (const oldest of [...held.keys()].slice(
        0,
        Math.max(0, held.size - MAX_WRITTEN),
      )) {
        held.delete(oldest);
      }
      try {
        writeWholeSync(file, JSON.stringify(Object.fromEntries(held)));
      } catch {
        // The list stays in memory until the next change.
      }
    },
  };
}
