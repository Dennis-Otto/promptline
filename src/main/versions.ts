/**
 * The earlier versions of each project, for the save that turns out to be a mistake: what
 * each save wrote, and what lay in the file before where Promptline didn't write it, such
 * as the changes of another computer that the user saves over. They lie in the user's
 * data, a folder for each project, so that nothing comes into the folder of the project.
 * The last saves all stay, of older ones the last of each hour and then of each day, up to
 * a gigabyte in all, and those of a project that nobody saves for a month go.
 */
import { createHash } from "node:crypto";
import { constants, readdirSync } from "node:fs";
import { copyFile, mkdir, readdir, rm, rmdir, stat } from "node:fs/promises";
import path from "node:path";
import { EXTENSION } from "../shared/document/file.ts";
import { writeWhole } from "./write-whole.ts";

/** A version of a project: its file, and when it was saved, in ms since 1970. */
export interface Version {
  readonly file: string;
  readonly saved: number;
}

/** The earlier versions of the projects. One that can't be kept or read is none: it never stops a save. */
export interface Versions {
  /** Keeps what is in the file of a project, which a save is about to write over, where no version has it. */
  before(project: string): Promise<void>;
  /** Keeps what a save wrote into the file of a project. */
  saved(project: string, bytes: Uint8Array): Promise<void>;
  /** The versions of the project of a file, the newest first. */
  of(project: string): readonly Version[];
}

/** How many of the last saves of a project all stay. */
export const LAST_SAVES = 5;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** How long the versions of a project stay after its last save, in ms. */
export const LONGEST_KEPT = 30 * DAY;

/** The most bytes that the versions of all projects take together. */
export const MOST_KEPT = 1024 ** 3;

/** How far the time that a file has may lie from that of the version of it, in ms, as FAT rounds it to two seconds. */
const SAME_TIME = 2000;

/** No versions, as in a window without a folder of data. */
export const NO_VERSIONS: Versions = {
  before: async () => {},
  saved: async () => {},
  of: () => [],
};

/**
 * The versions that stay, of those of a project, the newest first: the last ones all, of
 * the day before now the last of each hour, of the month the last of each day, and the
 * last one older than that, such as what an old project was before someone went on with
 * it. None of a project whose last save is a month ago.
 */
export function stay<Each extends Version>(
  versions: readonly Each[],
  now: number,
): Each[] {
  const [newest] = versions;
  if (!newest || now - newest.saved >= LONGEST_KEPT) {
    return [];
  }
  const taken = new Set<string>();
  return versions.filter(({ saved }, at) => {
    const age = now - saved;
    const slot =
      age < DAY
        ? `hour ${Math.floor(saved / HOUR)}`
        : age < LONGEST_KEPT
          ? `day ${Math.floor(saved / DAY)}`
          : "older";
    const last = !taken.has(slot);
    taken.add(slot);
    return at < LAST_SAVES || last;
  });
}

/** The name of the file of a version, by the time of its save. */
function nameOf(saved: number): string {
  return `${new Date(saved).toISOString().replace(/:/g, ".")}.${EXTENSION}`;
}

/** When the version of a file was saved, by its name; null for any other file. */
function savedOf(name: string): number | null {
  const [, day, hour, minute, second] =
    /^(\d{4}-\d{2}-\d{2}T)(\d{2})\.(\d{2})\.(\d{2}\.\d{3}Z)\.promptline$/.exec(
      name,
    ) ?? [];
  const saved = Date.parse(`${day}${hour}:${minute}:${second}`);
  return Number.isNaN(saved) ? null : saved;
}

/** The versions in a folder by the names of its files, the newest first. */
function versionsOf(folder: string, names: readonly string[]): Version[] {
  return names
    .flatMap((name) => {
      const saved = savedOf(name);
      return saved === null ? [] : [{ file: path.join(folder, name), saved }];
    })
    .sort((a, b) => b.saved - a.saved);
}

/**
 * The versions kept in a folder of the user's data.
 *
 * @param root the folder, which is made at the first save.
 * @param most how many bytes they may take together.
 */
export function versionsIn(
  root: string,
  platform: NodeJS.Platform = process.platform,
  now: () => number = Date.now,
  most: number = MOST_KEPT,
): Versions {
  /** The folder of a project: by its name, for someone who looks for it, and by its whole path. */
  const folderOf = (project: string) => {
    // Windows and macOS take a name in capitals for the same file.
    const whole =
      platform === "linux"
        ? path.resolve(project)
        : path.resolve(project).toLowerCase();
    const key = createHash("sha256").update(whole).digest("hex").slice(0, 16);
    const name = path
      .basename(whole, path.extname(whole))
      .replace(/[^\p{L}\p{N} _-]+/gu, "_")
      .slice(0, 40);
    return path.join(root, `${name}-${key}`);
  };
  const of = (project: string) => {
    const folder = folderOf(project);
    try {
      return versionsOf(folder, readdirSync(folder));
    } catch {
      return [];
    }
  };
  /** Takes away what no longer stays, of every project, and the oldest where they take too much. */
  const tidy = async () => {
    const kept: (Version & { readonly bytes: number })[] = [];
    for (const name of await readdir(root)) {
      const folder = path.join(root, name);
      // Anything that isn't a folder of versions stays as it is.
      const names = await readdir(folder).catch(() => []);
      const versions = versionsOf(folder, names);
      const left = new Set(stay(versions, now()));
      for (const version of versions) {
        if (left.has(version)) {
          const { size } = await stat(version.file);
          kept.push({ ...version, bytes: size });
        } else {
          await rm(version.file, { force: true });
        }
      }
      if (left.size === 0) {
        // Only an empty one goes; what someone else put there stays.
        await rmdir(folder).catch(() => {});
      }
    }
    // The newest of all, just saved, stays however large it is.
    let room = most;
    for (const [at, { file, bytes }] of kept
      .sort((a, b) => b.saved - a.saved)
      .entries()) {
      room -= bytes;
      if (room < 0 && at > 0) {
        await rm(file, { force: true });
      }
    }
  };
  /** Does a part of keeping versions, which a full disk or a file held by a scanner only leaves out. */
  const quietly = (part: () => Promise<void>) => part().catch(() => {});
  return {
    of,
    before: (project) =>
      quietly(async () => {
        const { size, mtimeMs } = await stat(project);
        const [newest] = of(project);
        if (
          newest &&
          Math.abs(newest.saved - mtimeMs) <= SAME_TIME &&
          (await stat(newest.file)).size === size
        ) {
          return;
        }
        const folder = folderOf(project);
        await mkdir(folder, { recursive: true, mode: 0o700 });
        await copyFile(
          project,
          path.join(folder, nameOf(mtimeMs)),
          constants.COPYFILE_FICLONE,
        );
      }),
    saved: (project, bytes) =>
      quietly(async () => {
        // By the time that the file has, which the clock of another disk may have given.
        const { mtimeMs } = await stat(project);
        const folder = folderOf(project);
        await mkdir(folder, { recursive: true, mode: 0o700 });
        await writeWhole(path.join(folder, nameOf(mtimeMs)), bytes);
        await tidy();
      }),
  };
}
