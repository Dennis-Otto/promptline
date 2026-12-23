/**
 * What a project knows of its file as it last read or wrote it, which tells whether
 * someone else wrote it since: another computer through a synced folder, another
 * program, or another tab that saved its project under the same name. A save over such a
 * file took what they wrote away without a word.
 */
import { webcrypto } from "node:crypto";
import { readFile, stat } from "node:fs/promises";

/** The time of the last change of a file and its size, in one text; null where there is none to read. */
async function stampOf(file: string): Promise<string | null> {
  return stat(file).then(
    ({ mtimeMs, size }) => `${mtimeMs} ${size}`,
    () => null,
  );
}

/** The checksum of bytes, worked out beside the main process. */
async function sumOf(bytes: Uint8Array): Promise<string> {
  const sum = await webcrypto.subtle.digest(
    "SHA-256",
    bytes as Uint8Array<ArrayBuffer>,
  );
  return Buffer.from(sum).toString("hex");
}

/** The file of a project as Promptline last read or wrote it. */
export class SeenFile {
  #stamp: string | null = null;
  /** The checksum of what Promptline wrote; none of a file that it only read. */
  #sum: Promise<string> | null = null;
  /** How many saves of it run, which change it themselves. */
  #writing = 0;

  /** The file is about to be read: what changes it from now on came from someone else. */
  async read(file: string): Promise<void> {
    this.#stamp = await stampOf(file);
    this.#sum = null;
  }

  /** Writes the file, which is then known as it was written. */
  async written(
    file: string,
    bytes: Uint8Array,
    write: (file: string, bytes: Uint8Array) => Promise<void>,
  ): Promise<void> {
    this.#writing += 1;
    try {
      await write(file, bytes);
      this.#sum = sumOf(bytes);
      this.#stamp = await stampOf(file);
    } finally {
      this.#writing -= 1;
    }
  }

  /**
   * Whether someone else wrote the file since. A file that is gone, or that Promptline
   * never saw, has nothing to lose. A drive of the network or a program that syncs may
   * give a file another time later on: one that still holds what Promptline wrote is no
   * change.
   */
  async changed(file: string): Promise<boolean> {
    if (this.#stamp === null || this.#writing > 0) {
      return false;
    }
    const now = await stampOf(file);
    if (now === null || now === this.#stamp) {
      return false;
    }
    const sum = await this.#sum;
    const bytes = sum === null ? null : await readFile(file).catch(() => null);
    if (bytes === null || (await sumOf(bytes)) !== sum) {
      return true;
    }
    this.#stamp = now;
    return false;
  }
}
