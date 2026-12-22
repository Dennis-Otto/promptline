/**
 * What the app keeps of a paired device, the X1, the O1 or the C1: a record in a file
 * of the app's data, the token of its pairing sealed by the keychain of the system.
 * Where the system has none, as a Linux without a keyring, the token never reaches the
 * file: the pairing then holds until the app closes, and the device asks for its
 * button again after that.
 */
import { readFileSync, writeFileSync } from "node:fs";

/** Seals the token of a pairing where the system can, and opens it again. */
export interface Sealing {
  /** The token sealed, or null where the system can't seal it: then no file keeps it. */
  seal(text: string): string | null;
  /** The token, or "" where the system can't open it. */
  open(sealed: string): string;
}

/** Where a record lives: null while no device is paired. */
export interface RecordStore<Kept> {
  read(): Kept | null;
  write(record: Kept | null): void;
}

/**
 * The record in a file, its token sealed where the system can, otherwise not kept
 * there. The file is read once, and a record written stays with its token while the
 * app runs: the status of a device asks for it each time a phone looks, many times a
 * second while the agent writes.
 */
export function recordStore<Kept extends { readonly token: string }>(
  file: string,
  sealing: Sealing,
): RecordStore<Kept> {
  let kept: { readonly record: Kept | null } | null = null;
  const read = (): Kept | null => {
    try {
      const { secret, ...record } = JSON.parse(readFileSync(file, "utf8")) as {
        readonly secret?: string;
      };
      return {
        ...record,
        token: secret ? sealing.open(secret) : "",
      } as unknown as Kept;
    } catch {
      return null;
    }
  };
  return {
    read() {
      kept ??= { record: read() };
      return kept.record;
    },
    write(record) {
      if (record) {
        const { token, ...rest } = record;
        const secret = token ? (sealing.seal(token) ?? undefined) : undefined;
        writeFileSync(
          file,
          `${JSON.stringify({ ...rest, secret }, null, 2)}\n`,
          { mode: 0o600 },
        );
      } else {
        writeFileSync(file, "null\n", { mode: 0o600 });
      }
      kept = { record };
    },
  };
}
