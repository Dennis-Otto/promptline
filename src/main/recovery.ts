/**
 * The copy of a project with changes that aren't saved, kept every two minutes in the
 * user's data, so that a crash or a power cut loses little: the next start offers it
 * back. A project saved or closed as the user wanted leaves no copy. The copy is packed
 * and written beside the window's work, never in its way: a large project with its
 * pictures takes a second or more to pack, which would leave the window frozen. A copy
 * of what the last one holds already isn't packed again. A copy that the user didn't
 * want back, or that couldn't be read, stays under another name until the next such one.
 */
import { copyFileSync, readFileSync, renameSync, rmSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import path from "node:path";

/** How often the copy is kept, in milliseconds. */
export const RECOVERY_INTERVAL = 2 * 60 * 1000;

/** Where the copy lives. A copy that can't be written or read is none. */
export interface RecoveryStore {
  /**
   * Writes the copy that `bytes` makes, unless the copy is dropped meanwhile: a window
   * closed as the user wanted leaves none, even while its last copy is being packed.
   * Whether it wrote it.
   */
  save(bytes: () => Promise<Uint8Array>): Promise<boolean>;
  load(): Uint8Array | null;
  clear(): void;
  /**
   * Keeps the copy that is there under another name, in place of the one kept so
   * before; with `keep`, where it is too, as what was read of it isn't written again
   * yet. Where the copy lies now.
   */
  setAside(keep?: boolean): string;
  /** How often the copy was dropped, which a copy kept before it no longer is. */
  readonly clears: number;
}

/**
 * Removes a file. One that the system holds on to for a moment, as a virus scanner does
 * on Windows, stays: a copy too many is offered back once more, while an error here kept
 * the window from closing.
 */
function removed(file: string): void {
  try {
    rmSync(file, { force: true });
  } catch {
    // The next copy takes its place.
  }
}

/**
 * The copy in a file, readable and writable by the user alone: written beside it
 * first and then put in its place, so that a crash while it is written leaves the copy
 * before it whole.
 */
export function recoveryFile(file: string): RecoveryStore {
  const part = `${file}.part`;
  const { dir, name, ext } = path.parse(file);
  const old = path.join(dir, `${name}-old${ext}`);
  let cleared = 0;
  return {
    save: async (bytes) => {
      const since = cleared;
      let written = false;
      try {
        const made = await bytes();
        if (since !== cleared) {
          return false;
        }
        // Brought to the disk, so that a power cut leaves no empty file in its place.
        await writeFile(part, made, { mode: 0o600, flush: true });
        if (since === cleared) {
          await rename(part, file);
          written = true;
        }
      } catch {
        // A full disk or a folder that is gone keeps no copy, and the work goes on.
      }
      // Dropped while it was written: no copy, not even a part of one.
      if (since !== cleared) {
        removed(file);
        written = false;
      }
      removed(part);
      return written;
    },
    load: () => {
      try {
        return new Uint8Array(readFileSync(file));
      } catch {
        return null;
      }
    },
    clear: () => {
      cleared += 1;
      removed(file);
    },
    setAside: (keep = false) => {
      try {
        (keep ? copyFileSync : renameSync)(file, old);
        return old;
      } catch {
        return file;
      }
    },
    get clears() {
      return cleared;
    },
  };
}

/** A project with changes, or none, and the copy of them that it packs. */
export interface Recoverable {
  readonly dirty: boolean;
  /**
   * What the copy holds, such as the documents and the chats of the tabs with changes:
   * the same values as in the copy kept last make no new copy. Without them, each copy
   * is made.
   */
  readonly parts?: readonly unknown[];
  packed(): Promise<Uint8Array>;
}

/** Whether two lists hold the same values, each the very same. */
function sameParts(
  one: readonly unknown[],
  other: readonly unknown[],
): boolean {
  return (
    one.length === other.length && one.every((part, at) => part === other[at])
  );
}

/**
 * Keeps the copy of a project with changes, or drops it once there are none; a copy
 * still being kept when the next is due lets that one go. A copy that would hold what
 * the last one written holds isn't made again: a large project left with changes took a
 * core for seconds every two minutes to pack the same copy.
 */
export function recoveryKeeper(
  store: RecoveryStore,
): (project: Recoverable) => Promise<void> {
  let keeping = false;
  // What the copy on the disk holds, while it is there.
  let kept: { parts: readonly unknown[]; clears: number } | null = null;
  return async (project) => {
    if (keeping) {
      return;
    }
    if (!project.dirty) {
      store.clear();
      return;
    }
    const parts = project.parts;
    if (
      parts &&
      kept &&
      kept.clears === store.clears &&
      sameParts(kept.parts, parts)
    ) {
      return;
    }
    keeping = true;
    try {
      const clears = store.clears;
      const written = await store.save(() => project.packed());
      kept = written && parts ? { parts, clears } : null;
    } finally {
      keeping = false;
    }
  };
}
