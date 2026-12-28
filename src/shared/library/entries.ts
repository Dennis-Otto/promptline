/**
 * What the computers of one user share through a folder that a service such as
 * Nextcloud keeps the same on each: every material, template, recipe, setting and so on
 * is an entry of its own, with the time of its last change and the times of the changes
 * before it. Of two versions of an entry the later one holds, on every computer alike, so
 * that the computers agree whatever order the files arrive in. An entry that was deleted
 * stays as a note that it is gone: a file that is merely missing, as the service has not
 * brought it yet, never deletes anything. The past of an entry tells whether the later
 * version knew of the other: where it didn't, both were changed apart, and the one that
 * loses is kept aside. Plain functions. docs/library.md
 */

/** The shelves of the library, each a folder of entries. */
export const SHELVES = [
  "materials",
  "templates",
  "recipes",
  "settings",
  "blanks",
  "stock",
  "orders",
  "results",
] as const;
export type ShelfName = (typeof SHELVES)[number];

/** Which version of an entry it is: the time of its change in ms, and those of the ones before, the last at the end. */
export interface Version {
  readonly changed: number;
  readonly past: readonly number[];
}

/** A version of an entry with what it holds, or that it is gone. */
export interface Entry extends Version {
  readonly shelf: ShelfName;
  readonly id: string;
  readonly deleted: boolean;
  readonly value: unknown;
}

/** How many versions before it an entry remembers: more than two computers are ever apart. */
export const MAX_PAST = 30;

/** The ids of entries, which name their files on every system alike. */
const ID = /^[\w-]{1,80}$/;

export function isEntryId(id: unknown): id is string {
  return typeof id === "string" && ID.test(id);
}

const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** What the file of an entry holds. */
export function entryText(entry: Entry): string {
  const { shelf, id, changed, past, deleted, value } = entry;
  return `${JSON.stringify({
    format: "promptline-entry",
    version: 1,
    shelf,
    id,
    changed,
    past,
    ...(deleted ? { deleted } : { value }),
  })}\n`;
}

/** Whether a file of the shared folder is an entry of a newer Promptline, which this one leaves as it is. */
export function isNewerEntry(text: string): boolean {
  try {
    const { format, version } = JSON.parse(text) as Record<string, unknown>;
    return format === "promptline-entry" && Number(version) > 1;
  } catch {
    return false;
  }
}

/** The entry of a file of a shelf; null for one of another kind, or that the service has brought only in part. */
export function entryFrom(shelf: ShelfName, text: string): Entry | null {
  let raw: Record<string, unknown>;
  try {
    raw = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  const { id, changed, past, value } = raw;
  const deleted = raw.deleted === true;
  if (
    raw.format !== "promptline-entry" ||
    raw.version !== 1 ||
    raw.shelf !== shelf ||
    !isEntryId(id) ||
    !isTime(changed) ||
    (!deleted && (value === undefined || value === null))
  ) {
    return null;
  }
  return {
    shelf,
    id,
    changed,
    past: Array.isArray(past) ? past.filter(isTime).slice(-MAX_PAST) : [],
    deleted,
    value,
  };
}

/**
 * The version after another one, or the first: later than it also where the clock of this
 * computer is behind, with the part of a ms of its own time, so that two computers which
 * go on from the same version never come to the same time.
 */
export function nextVersion(before: Version | undefined, now: number): Version {
  return before
    ? {
        changed: Math.max(now, before.changed + 1 + (now % 1)),
        past: [...before.past, before.changed].slice(-MAX_PAST),
      }
    : { changed: now, past: [] };
}

/**
 * The time of what a computer had before it shared, which nobody knows: before every real
 * change, and the later a computer comes, the earlier, so that what the shared folder has
 * comes first also where the service brings it only after this computer joined.
 */
export function unknownTime(now: number): number {
  return 1 / now;
}

/** Whether a time is a real one, not that of what a computer had before it shared. */
export function isKnownTime(changed: number): boolean {
  return changed >= 1;
}

/** Whether two versions were changed apart: the later one never saw the other. */
export function apart(later: Version, other: Version): boolean {
  return later.changed !== other.changed && !later.past.includes(other.changed);
}

/**
 * The names of a shelf whose names tell its entries apart, such as the templates, where
 * two computers gave the same name to two of them: the one whose id comes first keeps it,
 * each other gets a number, so that every computer comes to the same names by itself.
 * Only the names that change, by their ids.
 */
export function distinctNames(
  named: readonly { readonly id: string; readonly name: string }[],
  longest: number,
): Map<string, string> {
  const renamed = new Map<string, string>();
  const taken = new Set<string>();
  const byId = [...named].sort((one, two) => (one.id < two.id ? -1 : 1));
  const later: { id: string; name: string }[] = [];
  for (const each of byId) {
    const key = each.name.toLowerCase();
    if (taken.has(key)) {
      later.push(each);
    } else {
      taken.add(key);
    }
  }
  for (const { id, name } of later) {
    let number = 2;
    let free = name;
    do {
      const ending = ` (${number})`;
      free = `${name.slice(0, longest - ending.length).trimEnd()}${ending}`;
      number += 1;
    } while (taken.has(free.toLowerCase()));
    taken.add(free.toLowerCase());
    renamed.set(id, free);
  }
  return renamed;
}
