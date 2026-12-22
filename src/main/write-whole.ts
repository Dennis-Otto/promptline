/**
 * Files of the user written whole, or not at all: a project, and the small files of the
 * app's data, such as the settings and the library of materials. Written over in place,
 * a file is empty first and then grows, so that a crash, a full disk or a power cut in
 * between leaves neither the file before nor the new one. So the new file is written
 * beside the old one, brought to the disk, and then takes its place in one step. And a
 * file of the data that can't be read is put aside rather than written over, as it may
 * hold what someone can still save.
 */
import {
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { open, realpath, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

/**
 * The errors of a system that takes no file beside or doesn't let one take the place of
 * another, as a synced folder, a virus scanner or a share does for a moment or for good.
 */
const REFUSED = new Set([
  "EACCES",
  "EBUSY",
  "EINVAL",
  "ENAMETOOLONG",
  "ENOTSUP",
  "EPERM",
  "EROFS",
]);

/** How long each further try to put the file in its place waits, in milliseconds. */
export const PLACE_WAITS: readonly number[] = [20, 50, 100, 200, 400];

/** What putting a file in its place takes, which the tests give as fakes. */
export interface Placing {
  readonly rename: (from: string, to: string) => Promise<void>;
  readonly wait: (ms: number) => Promise<void>;
}

const PLACING: Placing = { rename, wait: setTimeout };

function refused(error: unknown): boolean {
  return REFUSED.has(String((error as NodeJS.ErrnoException).code));
}

/** The saves of each file that still run, which a second save of it waits for. */
const writing = new Map<string, Promise<void>>();

/**
 * Writes a file whole: beside it first, then in its place, so that the file before stays
 * until the new one is there. Two writes of one file go one after the other. Where the
 * system lets no other file take the place, it is written in place as the last way, and
 * the copy beside it stays until that is done.
 */
export function writeWhole(
  file: string,
  bytes: Uint8Array,
  placing: Placing = PLACING,
): Promise<void> {
  const key = path.resolve(file);
  const before = writing.get(key) ?? Promise.resolve();
  const mine = before
    .catch(() => {})
    .then(() => written(file, bytes, placing))
    .finally(() => {
      if (writing.get(key) === mine) {
        writing.delete(key);
      }
    });
  writing.set(key, mine);
  return mine;
}

/** Who may read a file, as the user set it; null where there is none. */
async function modeOf(file: string): Promise<number | null> {
  const opened = await open(file).catch(() => null);
  if (!opened) {
    return null;
  }
  try {
    return (await opened.stat()).mode;
  } finally {
    await opened.close();
  }
}

/** Writes a file that is there in place, its bytes over the ones before. */
async function writtenOver(file: string, bytes: Uint8Array): Promise<void> {
  const opened = await open(file, "r+");
  try {
    await opened.writeFile(bytes);
    await opened.truncate(bytes.length);
    await opened.sync();
  } finally {
    await opened.close();
  }
}

/**
 * Writes a new file, whole or not at all: where a full disk breaks it off, what was
 * written of it goes again. Throws EEXIST where there is a file of the name, which stays.
 */
export async function writeNew(file: string, bytes: Uint8Array): Promise<void> {
  const opened = await open(file, "wx");
  try {
    try {
      await opened.writeFile(bytes);
    } finally {
      await opened.close();
    }
  } catch (error) {
    await rm(file, { force: true });
    throw error;
  }
}

async function written(
  file: string,
  bytes: Uint8Array,
  placing: Placing,
): Promise<void> {
  // The file that a link names is written, not the link.
  const target = await realpath(file).catch(() => file);
  const part = `${target}.part`;
  // Who may read it stays as the user set it.
  const mode = await modeOf(target);
  try {
    await writeFile(part, bytes, { mode: mode ?? undefined, flush: true });
    await placed(part, target, placing);
  } catch (error) {
    if (mode === null || !refused(error)) {
      await rm(part, { force: true });
      throw error;
    }
    // In place as the last way. The copy beside it stays where that breaks off.
    await writtenOver(target, bytes);
    await rm(part, { force: true });
  }
}

/** Puts the file beside in its place, tried again after each wait where the system refuses. */
async function placed(
  part: string,
  target: string,
  placing: Placing,
  waits: readonly number[] = PLACE_WAITS,
): Promise<void> {
  try {
    await placing.rename(part, target);
  } catch (error) {
    const [wait, ...more] = waits;
    if (wait === undefined || !refused(error)) {
      throw error;
    }
    await placing.wait(wait);
    await placed(part, target, placing, more);
  }
}

/**
 * A step with a small file of the app's data, tried again a few times where the system
 * refuses for a moment; it waits here meanwhile, as these files are read and written at
 * once.
 */
function triedSync<T>(step: () => T, tries: number): T {
  try {
    return step();
  } catch (error) {
    if (tries === 1 || !refused(error)) {
      throw error;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    return triedSync(step, tries - 1);
  }
}

/**
 * Writes a small text file of the app's data whole, readable and writable by the user
 * alone, as writeWhole writes a project; with fewer and shorter tries, as the window
 * waits for it.
 */
export function writeWholeSync(
  file: string,
  text: string,
  place: (from: string, to: string) => void = renameSync,
): void {
  let target = file;
  try {
    target = realpathSync(file);
  } catch {
    // Not there yet.
  }
  const part = `${target}.part`;
  try {
    writeFileSync(part, text, { mode: 0o600, flush: true });
    triedSync(() => place(part, target), 4);
  } catch (error) {
    rmSync(part, { force: true });
    if (!refused(error)) {
      throw error;
    }
    writeFileSync(target, text, { mode: 0o600 });
  }
}

/** The names of the files put aside since the window last asked, which it says once. */
const aside: string[] = [];

/** The files put aside as broken since the last ask, by the names that they have now. */
export function filesPutAside(): string[] {
  return aside.splice(0);
}

/** How often a small file that the system doesn't let read is tried, 10 ms apart. */
export const READ_TRIES = 20;

/**
 * What a small file of the app's data holds, as `read` takes it from its text; `empty`
 * for a file that isn't there. One that a virus scanner or a backup holds for a moment is
 * tried again, or the next change would write over what it holds. One that is there and
 * can't be read, as a crash cut it off, is put aside under a name with the time, so that the next change doesn't write
 * over it.
 */
export function readKept<T>(
  file: string,
  read: (text: string) => T,
  empty: T,
  now: () => Date = () => new Date(),
  open: (file: string) => string = (name) => readFileSync(name, "utf8"),
): T {
  try {
    return read(triedSync(() => open(file), READ_TRIES));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      const time = now().toISOString().slice(0, 19).replace(/:/g, "-");
      const broken = `${file}.broken-${time}`;
      try {
        renameSync(file, broken);
        aside.push(path.basename(broken));
      } catch {
        // It can't be moved either: the app goes on without it.
      }
    }
    return empty;
  }
}
