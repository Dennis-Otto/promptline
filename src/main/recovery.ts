/**
 * The copy of a project with changes that aren't saved, kept every two minutes in the
 * user's data, so that a crash or a power cut loses little: the next start offers it
 * back. A project saved or closed as the user wanted leaves no copy. The copy is packed
 * and written beside the window's work, never in its way: a large project with its
 * pictures takes a second or more to pack, which would leave the window frozen.
 */
import { readFileSync, rmSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";

/** How often the copy is kept, in milliseconds. */
export const RECOVERY_INTERVAL = 2 * 60 * 1000;

/** Where the copy lives. A copy that can't be written or read is none. */
export interface RecoveryStore {
  /**
   * Writes the copy that `bytes` makes, unless the copy is dropped meanwhile: a window
   * closed as the user wanted leaves none, even while its last copy is being packed.
   */
  save(bytes: () => Promise<Uint8Array>): Promise<void>;
  load(): Uint8Array | null;
  clear(): void;
}

/**
 * The copy in a file, readable and writable by the user alone: written beside it
 * first and then put in its place, so that a crash while it is written leaves the copy
 * before it whole.
 */
export function recoveryFile(file: string): RecoveryStore {
  const part = `${file}.part`;
  let cleared = 0;
  return {
    save: async (bytes) => {
      const since = cleared;
      try {
        const made = await bytes();
        if (since !== cleared) {
          return;
        }
        await writeFile(part, made, { mode: 0o600 });
        if (since === cleared) {
          await rename(part, file);
        }
      } catch {
        // A full disk or a folder that is gone keeps no copy, and the work goes on.
      }
      // Dropped while it was written: no copy, not even a part of one.
      if (since !== cleared) {
        rmSync(file, { force: true });
      }
      rmSync(part, { force: true });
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
      rmSync(file, { force: true });
    },
  };
}

/** A project with changes, or none, and the copy of them that it packs. */
export interface Recoverable {
  readonly dirty: boolean;
  packed(): Promise<Uint8Array>;
}

/**
 * Keeps the copy of a project with changes, or drops it once there are none; a copy
 * still being kept when the next is due lets that one go.
 */
export function recoveryKeeper(
  store: RecoveryStore,
): (project: Recoverable) => Promise<void> {
  let keeping = false;
  return async (project) => {
    if (keeping) {
      return;
    }
    if (!project.dirty) {
      store.clear();
      return;
    }
    keeping = true;
    try {
      await store.save(() => project.packed());
    } finally {
      keeping = false;
    }
  };
}
