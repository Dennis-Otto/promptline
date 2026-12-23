/**
 * What the app keeps of a paired device, the X1, the O1 or the C1: a record in a file
 * of the app's data, the token of its pairing sealed by the keychain of the system.
 * Where the system has none, as a Linux without a keyring, the token never reaches the
 * file: the pairing then holds until the app closes, and the device asks for its
 * button again after that. The file is written whole or not at all, as the other files
 * of the app's data are (write-whole.ts): one cut off lost the pairing.
 */
import { readKept, writeWholeSync } from "./write-whole.ts";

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
    const written = readKept(
      file,
      (text) => JSON.parse(text) as { readonly secret?: string } | null,
      null,
    );
    if (!written) {
      return null;
    }
    try {
      const { secret, ...record } = written;
      return {
        ...record,
        token: secret ? sealing.open(secret) : "",
      } as unknown as Kept;
    } catch {
      // The keychain doesn't open the token now: the file stays as it is.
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
        writeWholeSync(
          file,
          `${JSON.stringify({ ...rest, secret }, null, 2)}\n`,
        );
      } else {
        writeWholeSync(file, "null\n");
      }
      kept = { record };
    },
  };
}
