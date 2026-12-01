/**
 * The copy of a project with changes that aren't saved, kept every two minutes in the
 * user's data, so that a crash or a power cut loses little: the next start offers it
 * back. A project saved or closed as the user wanted leaves no copy.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";

/** How often the copy is kept, in milliseconds. */
export const RECOVERY_INTERVAL = 2 * 60 * 1000;

/** Where the copy lives. A copy that can't be written or read is none. */
export interface RecoveryStore {
  save(bytes: Uint8Array): void;
  load(): Uint8Array | null;
  clear(): void;
}

/** The copy in a file, readable and writable by the user alone. */
export function recoveryFile(file: string): RecoveryStore {
  return {
    save: (bytes) => {
      try {
        writeFileSync(file, bytes, { mode: 0o600 });
      } catch {
        // A full disk or a folder that is gone keeps no copy, and the work goes on.
      }
    },
    load: () => {
      try {
        return new Uint8Array(readFileSync(file));
      } catch {
        return null;
      }
    },
    clear: () => rmSync(file, { force: true }),
  };
}

/** Keeps the copy of a project with changes, or drops it once there are none. */
export function keepRecovery(
  project: { readonly dirty: boolean; packed(): Uint8Array },
  store: RecoveryStore,
): void {
  if (project.dirty) {
    store.save(project.packed());
  } else {
    store.clear();
  }
}
