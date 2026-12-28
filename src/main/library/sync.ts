/**
 * Keeps the library of this computer and a shared folder the same. The folder lies in
 * one that a service such as Nextcloud, OneDrive or iCloud keeps the same on each
 * computer of the user: Promptline itself sends nothing anywhere. Each computer works
 * with its own copy, so that all of it goes on where the folder isn't there, and brings
 * both together once it is: an entry changed here goes into a file of the folder, one
 * that another computer changed comes from there, and of two that were changed apart the
 * later one holds, while the other is kept aside for the user to take back
 * (src/shared/library/entries.ts). A copy that the service makes of a file which two
 * computers wrote at once is one more version of its entry. docs/library.md
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { mkdir, open, readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  apart,
  type Entry,
  entryFrom,
  entryText,
  isEntryId,
  isKnownTime,
  isNewerEntry,
  nextVersion,
  SHELVES,
  type ShelfName,
  unknownTime,
  type Version,
} from "../../shared/library/entries.ts";
import type {
  AsideEntry,
  SharedLibraryState,
} from "../../shared/library/shared-library.ts";
import { readKept, writeWhole, writeWholeSync } from "../write-whole.ts";
import type { ShelfSource } from "./record-store.ts";

/** The file by which a folder is known as a library of Promptline's. */
export const MARKER = "promptline-library.json";

/** The most entries that are kept aside, the newest of them. */
export const MAX_ASIDE = 60;

/** How many files of the folder are looked at side by side. */
const AT_ONCE = 16;

/** For how long a file that can't be read may be one that the service still brings, in ms. */
export const BROKEN_FOR = 60 * 60 * 1000;

/** The version that this computer has of an entry, and the word for what it holds; null for one that is gone. */
interface Known extends Version {
  readonly mark: string | null;
  readonly deleted: boolean;
}

/** An entry of this computer: its version, and what it holds; undefined for one that is gone or can't be read. */
interface Mine {
  readonly known: Known;
  readonly value: unknown;
}

/**
 * What this computer remembers of the sharing: the folder, whether both met already, the
 * Promptline that noted it last, and each entry.
 */
interface Memory {
  readonly folder: string | null;
  readonly met: boolean;
  readonly app?: string | undefined;
  readonly entries: Readonly<Record<string, Known>>;
}

const NOTHING: Memory = { folder: null, met: false, entries: {} };

function memoryFrom(raw: unknown): Memory {
  const { folder, met, app, entries } = (raw ?? {}) as Record<string, unknown>;
  return typeof folder === "string" && folder !== ""
    ? {
        folder,
        met: met === true,
        ...(typeof app === "string" ? { app } : {}),
        entries: (entries ?? {}) as Memory["entries"],
      }
    : NOTHING;
}

const keyOf = (shelf: ShelfName, id: string) => `${shelf}/${id}`;

/** The name that an entry shows: of a template or a recipe as it is, of a material in both languages; its id for none. */
export function entryName(id: string, value: unknown): AsideEntry["name"] {
  const { name } = (value ?? {}) as { name?: unknown };
  if (typeof name === "string" && name !== "") {
    return { en: name, de: name };
  }
  const { en, de } = (name ?? {}) as { en?: unknown; de?: unknown };
  return typeof en === "string" && typeof de === "string"
    ? { en, de }
    : { en: id, de: id };
}

/** Runs a step for each of many, a few side by side. */
async function each<T>(all: readonly T[], run: (one: T) => Promise<void>) {
  const rest = [...all];
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, rest.length) }, async () => {
      for (let one = rest.pop(); one !== undefined; one = rest.pop()) {
        await run(one);
      }
    }),
  );
}

/** A file of the shared folder as it was read last, so that one that stayed isn't read again. */
interface Seen {
  readonly stamp: string;
  readonly entry: Entry | null;
  /** Of a file that is no entry: since when, or for good, as one of a newer Promptline. */
  readonly broken?: number;
}

/** What the shared folder holds. */
interface Shared {
  /** The latest version of each entry, by its key. */
  readonly entries: ReadonlyMap<string, Entry>;
  /** The files that hold one more version, as the service copies one that two computers wrote. */
  readonly extra: readonly { readonly file: string; readonly entry: Entry }[];
  /**
   * The entries whose file is there and can't be read now, as another program holds it,
   * the service has brought only a part of it, or a newer Promptline wrote it: nobody
   * knows what it says, so nothing is taken from it or written over it.
   */
  readonly unread: ReadonlySet<string>;
}

export class LibrarySync {
  readonly #file: string | null;
  readonly #aside: string | null;
  readonly #sources: () => readonly ShelfSource[];
  readonly #now: () => number;
  readonly #app: string;
  readonly #heard: (state: SharedLibraryState) => void;
  #memory: Memory;
  #entries: Map<string, Known>;
  #state: SharedLibraryState["state"];
  #at: number | null = null;
  #seen = new Map<string, Seen>();
  /**
   * The time of each entry that its shelf didn't take, such as one of a newer Promptline
   * or one too many: it waits in the folder, and a later start, as after an update, tries
   * it again.
   */
  readonly #refused = new Map<string, number>();
  #running: Promise<void> | null = null;
  #again = false;
  /** Whether the file has what this computer remembers, which a full disk may have refused. */
  #kept = true;
  /** Whether the sharing runs already, so that what goes missing was deleted by the user. */
  #begun = false;

  constructor({
    file,
    aside,
    sources,
    now = () => Date.now() + Math.random(),
    app = "",
    heard = () => {},
  }: {
    /** The file of what this computer remembers, and the folder of what was kept aside; null for memory alone. */
    readonly file: string | null;
    readonly aside: string | null;
    readonly sources: () => readonly ShelfSource[];
    /** The time of a change, in ms with a part of one, so that no two are the same. */
    readonly now?: () => number;
    /** The version of Promptline, which may read what is there in another way than the one before. */
    readonly app?: string;
    readonly heard?: (state: SharedLibraryState) => void;
  }) {
    this.#file = file;
    this.#aside = aside;
    this.#sources = sources;
    this.#now = now;
    this.#app = app;
    this.#heard = heard;
    this.#memory = file
      ? readKept(file, (text) => memoryFrom(JSON.parse(text)), NOTHING)
      : NOTHING;
    this.#entries = new Map(Object.entries(this.#memory.entries));
    this.#state = this.#memory.folder ? "waiting" : "off";
  }

  get folder(): string | null {
    return this.#memory.folder;
  }

  /** How the sharing stands, for the window. */
  view(): SharedLibraryState {
    const counts: Partial<Record<ShelfName, number>> = {};
    if (this.#memory.folder) {
      for (const source of this.#sources()) {
        const marks = source.marks();
        counts[source.shelf] = [...marks.keys()].filter(
          (id) => !source.untouched?.(id),
        ).length;
      }
    }
    return {
      state: this.#state,
      folder: this.#memory.folder,
      at: this.#at,
      counts,
      aside: this.asides(),
    };
  }

  #keepMemory(change: Partial<Memory>): void {
    this.#memory = {
      ...this.#memory,
      ...change,
      app: this.#app,
      entries: Object.fromEntries(this.#entries),
    };
    if (this.#file) {
      this.#kept = false;
      writeWholeSync(this.#file, `${JSON.stringify(this.#memory)}\n`);
      this.#kept = true;
    }
  }

  /**
   * Shares the library through a folder: one that holds a library already is joined, any
   * other becomes one. What both have goes together at once.
   */
  async join(folder: string): Promise<void> {
    await this.#running;
    await mkdir(folder, { recursive: true });
    const marker = path.join(folder, MARKER);
    const there = await stat(marker).catch(() => null);
    if (!there) {
      await writeWhole(
        marker,
        Buffer.from(
          `${JSON.stringify({ format: "promptline-library", version: 1 })}\n`,
        ),
      );
    }
    this.#entries.clear();
    this.#seen.clear();
    this.#refused.clear();
    this.#begun = false;
    this.#keepMemory({ folder, met: false });
    await this.sync();
  }

  /** Shares no more: this computer keeps what it has, and the folder as well. */
  async leave(): Promise<void> {
    await this.#running;
    this.#entries.clear();
    this.#seen.clear();
    this.#refused.clear();
    this.#begun = false;
    this.#state = "off";
    this.#at = null;
    this.#keepMemory({ folder: null, met: false });
    this.#heard(this.view());
  }

  /**
   * Notes what the user changed here since the last time, each with its time, whether or
   * not the folder can be reached, so that a change made on the way counts from when it
   * was made.
   */
  note(): void {
    if (!this.#memory.folder || !this.#memory.met) {
      return;
    }
    // The first look after an update: what differs then is read in another way, as by a
    // field more, and nobody changed it. As a change of now, it would win over what
    // another computer really changed meanwhile.
    const updated = !this.#begun && this.#memory.app !== this.#app;
    let changed = updated;
    for (const source of this.#sources()) {
      const marks = source.marks();
      for (const [id, mark] of marks) {
        const known = this.#entries.get(keyOf(source.shelf, id));
        if (known?.mark === mark || (!known && source.untouched?.(id))) {
          continue;
        }
        changed = true;
        if (known && !known.deleted && updated) {
          this.#entries.set(keyOf(source.shelf, id), { ...known, mark });
          continue;
        }
        this.#entries.set(keyOf(source.shelf, id), {
          ...nextVersion(known, this.#now()),
          mark,
          deleted: false,
        });
      }
      for (const [key, known] of this.#entries) {
        const [shelf, id] = key.split("/") as [ShelfName, string];
        if (shelf !== source.shelf || marks.has(id) || known.deleted) {
          continue;
        }
        changed = true;
        if (this.#begun) {
          this.#entries.set(key, {
            ...nextVersion(known, this.#now()),
            mark: null,
            deleted: true,
          });
        } else {
          // Gone while Promptline didn't run, as from a broken file: no one deleted it,
          // so it comes back from the folder.
          this.#entries.delete(key);
        }
      }
    }
    this.#begun = true;
    if (changed || !this.#kept) {
      this.#keepMemory({});
    }
  }

  /** Brings both together; one that is asked for while it runs comes right after. */
  sync(): Promise<void> {
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    this.#running = (async () => {
      do {
        this.#again = false;
        await this.#once();
      } while (this.#again);
    })().finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  async #once(): Promise<void> {
    const { folder } = this.#memory;
    if (!folder) {
      return;
    }
    this.note();
    const before = this.#state;
    let moved = false;
    try {
      this.#state = await this.#reach(folder);
      if (this.#state === "ready") {
        moved = await this.#together(folder);
        this.#at = Math.round(this.#now());
      }
    } catch {
      // The folder went in between, or takes no file: what is here stays as it is.
      this.#state = "refused";
    }
    if (this.#state !== before || moved) {
      this.#heard(this.view());
    }
  }

  /** Whether the folder is there and holds a library that this version of Promptline reads. */
  async #reach(folder: string): Promise<SharedLibraryState["state"]> {
    const text = await readFile(path.join(folder, MARKER), "utf8").catch(
      () => null,
    );
    if (text === null) {
      return "missing";
    }
    const { version } = JSON.parse(text) as { version?: unknown };
    return version === 1 ? "ready" : "newer";
  }

  /** Reads the files of the folder, those that changed since the last time. */
  async #read(folder: string): Promise<Shared> {
    const files: { shelf: ShelfName; file: string }[] = [];
    for (const { shelf } of this.#sources()) {
      const inside = path.join(folder, shelf);
      // A folder that is there and can't be listed now doesn't hold nothing.
      const names = await readdir(inside).catch((error: { code?: string }) => {
        if (error.code === "ENOENT") {
          return [];
        }
        throw error;
      });
      files.push(
        ...names
          .filter((name) => name.endsWith(".json"))
          .map((name) => ({ shelf, file: path.join(inside, name) })),
      );
    }
    const seen = new Map<string, Seen>();
    const now = this.#now();
    const unread = new Set<string>();
    await each(files, async ({ shelf, file }) => {
      let look: Seen;
      try {
        look = await this.#look(shelf, file, now);
        seen.set(file, look);
      } catch {
        // Held by another program, or gone in between: the next look reads it.
        look = { stamp: "", entry: null, broken: now };
      }
      if (look.broken !== undefined && now - look.broken < BROKEN_FOR) {
        unread.add(keyOf(shelf, path.basename(file, ".json")));
      }
    });
    this.#seen = seen;
    const entries = new Map<string, Entry>();
    const extra: { file: string; entry: Entry }[] = [];
    for (const [file, { entry }] of seen) {
      if (!entry) {
        continue;
      }
      const key = keyOf(entry.shelf, entry.id);
      const other = entries.get(key);
      if (!other || entry.changed > other.changed) {
        entries.set(key, entry);
      }
      if (path.basename(file) !== `${entry.id}.json`) {
        extra.push({ file, entry });
      }
    }
    return {
      entries,
      extra: extra.filter(({ entry: { shelf, id } }) => {
        return !unread.has(keyOf(shelf, id));
      }),
      unread,
    };
  }

  /** What a file of the folder holds, read again only where it changed; an error where it can't be read. */
  async #look(shelf: ShelfName, file: string, now: number): Promise<Seen> {
    // Its time and what it holds come of the same file, also where the service puts
    // another in its place in between.
    const handle = await open(file, "r");
    try {
      const { size, mtimeMs } = await handle.stat();
      const stamp = `${size} ${mtimeMs}`;
      const before = this.#seen.get(file);
      if (before?.stamp === stamp) {
        return before;
      }
      const text = await handle.readFile("utf8");
      const entry = entryFrom(shelf, text);
      return {
        stamp,
        entry,
        ...(entry
          ? {}
          : { broken: isNewerEntry(text) ? Number.POSITIVE_INFINITY : now }),
      };
    } finally {
      await handle.close();
    }
  }

  /** Brings the entries of both together, and says whether any of them moved. */
  async #together(folder: string): Promise<boolean> {
    const { entries, extra, unread } = await this.#read(folder);
    // From here to the end of the taking, nothing else runs, so that no change of the
    // user comes in between.
    this.note();
    const writes: Entry[] = [];
    let taken = 0;
    for (const source of this.#sources()) {
      const { shelf } = source;
      const marks = source.marks();
      const takes = new Map<string, Entry>();
      const within = `${shelf}/`;
      const ids = new Set([
        ...marks.keys(),
        ...[...this.#entries.keys(), ...entries.keys()]
          .filter((key) => key.startsWith(within))
          .map((key) => key.slice(within.length)),
      ]);
      for (const id of [...ids].filter(isEntryId)) {
        const there = entries.get(within + id);
        if (unread.has(within + id)) {
          continue;
        }
        const mine = this.#mine(source, id, marks.get(id), there);
        if (there && (!mine || there.changed > mine.known.changed)) {
          if (
            this.#refused.get(within + id) !== there.changed &&
            this.#later(there, mine, marks.get(id))
          ) {
            takes.set(id, there);
          }
        } else if (mine && (!there || mine.known.changed > there.changed)) {
          writes.push(...this.#earlier(shelf, id, mine, there));
        }
      }
      if (takes.size > 0) {
        taken += takes.size;
        this.#take(source, takes);
      }
    }
    this.#keepMemory({ met: true });
    this.#begun = true;
    await this.#write(folder, writes, entries, extra);
    return taken + writes.length + extra.length > 0;
  }

  /** What this computer has of an entry, with its version; null for nothing, or only what Promptline starts with. */
  #mine(
    source: ShelfSource,
    id: string,
    mark: string | undefined,
    there: Entry | undefined,
  ): Mine | null {
    const known = this.#entries.get(keyOf(source.shelf, id));
    if (!known && (mark === undefined || source.untouched?.(id))) {
      return null;
    }
    const value = mark === undefined ? undefined : source.value(id);
    if (
      known &&
      (isKnownTime(known.changed) || !there?.deleted || !apart(there, known))
    ) {
      return { known, value };
    }
    // Before both met, no one knows when this was changed: what the folder has comes
    // first, also where the service brings it later, and this is kept aside where it is
    // another. A note there that it is gone was not about this one.
    return value === undefined
      ? null
      : {
          known: {
            changed: !there
              ? unknownTime(this.#now())
              : there.deleted
                ? this.#now()
                : 0,
            past: [],
            mark: mark as string,
            deleted: false,
          },
          value,
        };
  }

  /** What another computer changed later: whether it is to be taken here, or is here already. */
  #later(there: Entry, mine: Mine | null, mark: string | undefined): boolean {
    const value = mine?.value;
    const same =
      value === undefined
        ? there.deleted
        : isDeepStrictEqual(plain(value), there.value);
    if (same) {
      this.#entries.set(
        keyOf(there.shelf, there.id),
        knownOf(there, mark ?? null),
      );
      return false;
    }
    if (mine && value !== undefined && apart(there, mine.known)) {
      this.#putAside({
        ...there,
        changed: mine.known.changed,
        past: mine.known.past,
        deleted: false,
        value,
      });
    }
    return true;
  }

  /** What was changed here later: the entry that goes into the folder; none for one that can't be read here. */
  #earlier(
    shelf: ShelfName,
    id: string,
    { known, value }: Mine,
    there: Entry | undefined,
  ): Entry[] {
    this.#entries.set(keyOf(shelf, id), known);
    if (value === undefined && !known.deleted) {
      return [];
    }
    if (
      there &&
      !there.deleted &&
      apart(known, there) &&
      !isDeepStrictEqual(plain(value ?? null), there.value)
    ) {
      this.#putAside(there);
    }
    const { changed, past, deleted } = known;
    return [{ shelf, id, changed, past, deleted, value }];
  }

  /** Gives a shelf what other computers changed, and remembers what it made of it. */
  #take(source: ShelfSource, takes: ReadonlyMap<string, Entry>): void {
    const before = source.marks();
    source.take(
      new Map(
        [...takes].map(([id, entry]) => [
          id,
          entry.deleted ? undefined : entry.value,
        ]),
      ),
    );
    const after = source.marks();
    for (const [id, entry] of takes) {
      const key = keyOf(source.shelf, id);
      if (!entry.deleted && after.get(id) === before.get(id)) {
        this.#refused.set(key, entry.changed);
      } else {
        this.#entries.set(key, knownOf(entry, after.get(id) ?? null));
      }
    }
  }

  /** Writes what is newer here, and puts what a copy of the service holds into the file of its entry. */
  async #write(
    folder: string,
    writes: readonly Entry[],
    entries: Shared["entries"],
    extra: Shared["extra"],
  ): Promise<void> {
    const all = new Map(
      extra.map(({ entry }) => {
        const key = keyOf(entry.shelf, entry.id);
        return [key, entries.get(key) as Entry] as const;
      }),
    );
    for (const entry of writes) {
      all.set(keyOf(entry.shelf, entry.id), entry);
    }
    for (const shelf of new Set([...all.values()].map((one) => one.shelf))) {
      await mkdir(path.join(folder, shelf), { recursive: true });
    }
    await each([...all.values()], (entry) =>
      writeWhole(
        path.join(folder, entry.shelf, `${entry.id}.json`),
        Buffer.from(entryText(entry)),
      ),
    );
    for (const { file, entry } of extra) {
      const holds = entries.get(keyOf(entry.shelf, entry.id)) as Entry;
      if (
        !entry.deleted &&
        apart(holds, entry) &&
        !isDeepStrictEqual(holds.value, entry.value)
      ) {
        this.#putAside(entry);
      }
      await rm(file, { force: true });
    }
  }

  /** Keeps a version aside that another one took the place of, the newest MAX_ASIDE of them. */
  #putAside(entry: Entry): void {
    if (!this.#aside) {
      return;
    }
    mkdirSync(this.#aside, { recursive: true });
    // What was there before both met counts from now, as nobody knows since when it was.
    const changed = isKnownTime(entry.changed) ? entry.changed : this.#now();
    // The whole time, as two versions of one entry may be a part of a ms apart.
    const name = `${entry.shelf}.${entry.id}.${String(changed).replace(".", "-")}.json`;
    writeWholeSync(
      path.join(this.#aside, name),
      entryText({ ...entry, changed }),
    );
    for (const old of this.#asideFiles().slice(MAX_ASIDE)) {
      rmSync(path.join(this.#aside, old), { force: true });
    }
  }

  /** The files kept aside, the newest first. */
  #asideFiles(): string[] {
    const time = (name: string) =>
      Number(name.split(".")[2]?.replace("-", "."));
    try {
      return this.#aside
        ? readdirSync(this.#aside)
            .filter((name) => /^[a-z]+\.[\w-]+\.\d+(?:-\d+)?\.json$/.test(name))
            .sort((one, two) => time(two) - time(one))
        : [];
    } catch {
      return [];
    }
  }

  /** What a file kept aside holds, which never changes. */
  readonly #asideSeen = new Map<string, AsideEntry | null>();

  #asideEntry(name: string): Entry | null {
    const shelf = SHELVES.find((each) => name.startsWith(`${each}.`));
    try {
      return shelf
        ? entryFrom(
            shelf,
            readFileSync(path.join(this.#aside as string, name), "utf8"),
          )
        : null;
    } catch {
      return null;
    }
  }

  /** What was kept aside, for the window to list. */
  asides(): readonly AsideEntry[] {
    return this.#asideFiles().flatMap((file) => {
      if (!this.#asideSeen.has(file)) {
        const entry = this.#asideEntry(file);
        this.#asideSeen.set(
          file,
          entry && {
            file,
            shelf: entry.shelf,
            name: entryName(entry.id, entry.value),
            changed: entry.changed,
          },
        );
      }
      const seen = this.#asideSeen.get(file);
      return seen ? [seen] : [];
    });
  }

  /** Takes a version that was kept aside back, on every computer; false where it is gone. */
  async takeBack(file: string): Promise<boolean> {
    const entry = this.#asideFiles().includes(file)
      ? this.#asideEntry(file)
      : null;
    const source = this.#sources().find(({ shelf }) => shelf === entry?.shelf);
    if (!entry || !source) {
      return false;
    }
    source.take(new Map([[entry.id, entry.value]]));
    this.forget(file);
    await this.sync();
    return true;
  }

  /** Throws a version away that was kept aside. */
  forget(file: string): void {
    if (this.#asideFiles().includes(file)) {
      rmSync(path.join(this.#aside as string, file), { force: true });
    }
  }
}

/** A value as a file keeps it, without what JSON leaves out. */
function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

function knownOf(entry: Entry, mark: string | null): Known {
  const { changed, past, deleted } = entry;
  return { changed, past, mark, deleted };
}
