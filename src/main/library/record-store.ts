/**
 * A shelf of the user's library whose entries are plain records of JSON, such as the
 * blanks or the orders: a file for each in a folder of the app's data, readable and
 * writable by the user alone, read once it is first asked for and written with each
 * change. A file that is broken is put aside; without a folder, the records stay in
 * memory. It is a source of the library that computers share as well (sync.ts).
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DocumentError } from "../../shared/document/model.ts";
import { isEntryId, type ShelfName } from "../../shared/library/entries.ts";
import { readKept, writeWholeSync } from "../write-whole.ts";

/** What the sharing of the library takes from a shelf and gives it. */
export interface ShelfSource {
  readonly shelf: ShelfName;
  /** A word for what each entry holds now, by its id, another after each change of it. */
  marks(): ReadonlyMap<string, string>;
  /** What an entry holds, as its file in the shared folder keeps it. */
  value(id: string): unknown;
  /**
   * Takes what other computers changed: the value of each entry, undefined for one that
   * is gone. One that this version of Promptline can't read stays out, without a word.
   */
  take(changes: ReadonlyMap<string, unknown>): void;
  /** Whether an entry is only what Promptline starts with, which no one chose. */
  untouched?(id: string): boolean;
}

/** A short word for a value of JSON, the same for the same value. */
export function markOf(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 16);
}

export class RecordStore<T extends { readonly id: string }>
  implements ShelfSource
{
  readonly shelf: ShelfName;
  readonly #folder: string | null;
  readonly #from: (raw: unknown) => T | null;
  readonly #listeners = new Set<(records: readonly T[]) => void>();
  #records: Map<string, T> | null = null;

  /** `from` checks a record, of a file as of the page: the record as the app keeps it, or null. */
  constructor(
    shelf: ShelfName,
    folder: string | null,
    from: (raw: unknown) => T | null,
  ) {
    this.shelf = shelf;
    this.#folder = folder;
    this.#from = from;
  }

  /**
   * A record as the next start reads it from its file: one that a second reading would
   * change, as it rounds a number that was reckoned from one not yet rounded, would
   * otherwise count as changed by the user after each start.
   */
  #settled(raw: unknown): T | null {
    const record = this.#from(raw);
    return record && this.#from(JSON.parse(JSON.stringify(record)));
  }

  #all(): Map<string, T> {
    this.#records ??= new Map(
      this.#names().flatMap((name) => {
        const id = name.slice(0, -".json".length);
        const record = readKept(
          path.join(this.#folder as string, name),
          (text) => this.#from(JSON.parse(text)),
          null,
        );
        return record?.id === id ? [[id, record] as const] : [];
      }),
    );
    return this.#records;
  }

  #names(): string[] {
    try {
      return this.#folder
        ? readdirSync(this.#folder).filter(
            (name) =>
              name.endsWith(".json") &&
              isEntryId(name.slice(0, -".json".length)),
          )
        : [];
    } catch {
      // No folder yet.
      return [];
    }
  }

  #file(id: string): string | null {
    return this.#folder ? path.join(this.#folder, `${id}.json`) : null;
  }

  #write(record: T): void {
    const file = this.#file(record.id);
    if (file) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeWholeSync(file, `${JSON.stringify(record, null, 2)}\n`);
    }
    // Written first: where the disk takes no more, nothing changed.
    this.#all().set(record.id, record);
  }

  #delete(id: string): void {
    const file = this.#file(id);
    if (file) {
      rmSync(file, { force: true });
    }
    this.#all().delete(id);
  }

  #changed(): void {
    const records = this.list();
    for (const listener of this.#listeners) {
      listener(records);
    }
  }

  /** The records, in the order that they came. */
  list(): readonly T[] {
    return [...this.#all().values()];
  }

  find(id: string): T | undefined {
    return this.#all().get(id);
  }

  /** Keeps a record in place of the one of its id, or as a new one; a DocumentError where it is none. */
  save(raw: unknown): T {
    const record = this.#settled(raw);
    if (!record || !isEntryId(record.id)) {
      throw new DocumentError(
        `The entry has a wrong or missing value, so ${this.shelf} doesn't keep it.`,
      );
    }
    this.#write(record);
    this.#changed();
    return record;
  }

  /** Takes a record out, for good; whether there was one. */
  remove(id: string): boolean {
    if (!this.#all().has(id)) {
      return false;
    }
    this.#delete(id);
    this.#changed();
    return true;
  }

  /** Hears of each change, also one of another computer, with the records after it. */
  onChange(listener: (records: readonly T[]) => void): void {
    this.#listeners.add(listener);
  }

  marks(): ReadonlyMap<string, string> {
    return new Map(
      this.list().map((record) => [record.id, markOf(record)] as const),
    );
  }

  value(id: string): unknown {
    return this.find(id);
  }

  take(changes: ReadonlyMap<string, unknown>): void {
    for (const [id, value] of changes) {
      const record = value === undefined ? null : this.#settled(value);
      if (value === undefined) {
        this.#delete(id);
      } else if (record?.id === id) {
        this.#write(record);
      }
    }
    this.#changed();
  }
}

/**
 * The shelves of records of the app, one for each name: whoever asks for one first
 * says how its records are checked, and everyone gets the same.
 */
export class Shelves {
  readonly #folder: string | null;
  // biome-ignore lint/suspicious/noExplicitAny: each shelf has records of its own kind, which `open` gives back as it was asked.
  readonly #open = new Map<ShelfName, RecordStore<any>>();
  readonly #listeners = new Set<() => void>();

  constructor(folder: string | null) {
    this.#folder = folder;
  }

  open<T extends { readonly id: string }>(
    shelf: ShelfName,
    from: (raw: unknown) => T | null,
  ): RecordStore<T> {
    const there = this.#open.get(shelf);
    if (there) {
      return there;
    }
    const made = new RecordStore<T>(
      shelf,
      this.#folder && path.join(this.#folder, shelf),
      from,
    );
    made.onChange(() => {
      for (const listener of this.#listeners) {
        listener();
      }
    });
    this.#open.set(shelf, made);
    return made;
  }

  /** Hears of each change of any shelf, also of one opened later. */
  onChange(listener: () => void): void {
    this.#listeners.add(listener);
  }

  /** The shelves that were opened, for the sharing. */
  sources(): readonly ShelfSource[] {
    return [...this.#open.values()];
  }
}
