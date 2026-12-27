/**
 * The names that the picture model drew into designs, kept in a folder of the user's
 * data, a file of JSON for each design, readable and writable by the user alone: so a
 * name drawn once costs nothing the next time, and a list goes on where it stopped, also
 * after a start of the app. A design finds its file by its outline (inFamily), as the
 * drawing itself says nothing of it. The file of a design that no list used for longest
 * goes once there are too many. A file that is broken holds none; without a folder, they
 * stay in memory.
 */
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";
import {
  familyFrom,
  inFamily,
  type LetteredOutline,
  type NameDraft,
  type NameFamily,
  newFamily,
  outlineKey,
  withName,
} from "../shared/document/drawn-names.ts";
import { writeWholeSync } from "./write-whole.ts";

/** How many designs keep their names. */
export const MAX_FAMILIES = 60;

/** What the store knows of each design without reading its file again: how its outlines are built, and when it was used. */
interface Kept {
  readonly keys: ReadonlySet<string>;
  readonly used: number;
}

export class DrawnNameStore {
  readonly #folder: string | null;
  readonly #now: () => number;
  readonly #id: () => string;
  /** The families that were opened since the start; without a folder, all of them. */
  readonly #open = new Map<string, NameFamily>();
  /** The designs of the folder, read once they are first asked for. */
  #kept: Map<string, Kept> | null = null;
  /** The keys of the outlines of drafts, which reading a path takes a moment for. */
  readonly #keys = new WeakMap<NameDraft, string>();

  constructor(
    folder: string | null,
    now: () => number = Date.now,
    id: () => string = randomUUID,
  ) {
    this.#folder = folder;
    this.#now = now;
    this.#id = id;
  }

  /** How the outlines of a family are built: that of the design, and of each draft. */
  #keysOf({ base, names }: NameFamily): Set<string> {
    return new Set([
      outlineKey(base.d),
      ...names.flatMap((name) =>
        name.drafts.map((draft) => {
          const key = this.#keys.get(draft) ?? outlineKey(draft.d);
          this.#keys.set(draft, key);
          return key;
        }),
      ),
    ]);
  }

  /** The family of a file; null for one that is gone or broken. */
  #read(id: string): NameFamily | null {
    try {
      return familyFrom(
        id,
        JSON.parse(readFileSync(this.#file(id), "utf8")) as unknown,
      );
    } catch {
      return null;
    }
  }

  #file(id: string): string {
    return path.join(this.#folder as string, `${id}.json`);
  }

  /** The designs that have a file, each read once for how its outlines are built. */
  #index(): Map<string, Kept> {
    if (this.#kept) {
      return this.#kept;
    }
    const kept = new Map<string, Kept>();
    let names: string[] = [];
    try {
      names = this.#folder ? readdirSync(this.#folder) : [];
    } catch {
      // No folder yet: no name was drawn.
    }
    for (const name of names) {
      const id = /^([\w-]+)\.json$/.exec(name)?.[1];
      const family = id ? this.#read(id) : null;
      if (family) {
        kept.set(family.id, {
          keys: this.#keysOf(family),
          used: statSync(this.#file(family.id)).mtimeMs,
        });
      }
    }
    this.#kept = kept;
    return kept;
  }

  /** The names of a design, or of one of the pieces that were made of it; null for one without. */
  find(outline: LetteredOutline): NameFamily | null {
    const key = outlineKey(outline.d);
    const near = [...this.#index()]
      .filter(([, kept]) => kept.keys.has(key))
      .sort(([, one], [, other]) => other.used - one.used);
    for (const [id] of near) {
      const family = this.#open.get(id) ?? this.#read(id);
      if (family && inFamily(family, outline)) {
        this.#open.set(id, family);
        return family;
      }
    }
    return null;
  }

  /** The names of a design, empty for one that has none, which nothing keeps until one is put. */
  of(outline: LetteredOutline): NameFamily {
    return this.find(outline) ?? newFamily(this.#id(), outline);
  }

  /** Keeps a name that was drawn by itself into a design or a piece of it, so that a list has it already. */
  keep(outline: LetteredOutline, drawn: Parameters<typeof withName>[2]): void {
    this.put(withName(this.of(outline), outline, drawn));
  }

  /** The names of a design as they are now, by its id. */
  get(id: string): NameFamily | undefined {
    return this.#open.get(id);
  }

  /**
   * Keeps the names of a design, whole or not at all. On a full disk they stay for as
   * long as the app runs, as the pictures were paid for.
   */
  put(family: NameFamily): void {
    const kept = this.#index();
    this.#open.set(family.id, family);
    kept.set(family.id, { keys: this.#keysOf(family), used: this.#now() });
    if (this.#folder) {
      const { id: _id, ...data } = family;
      try {
        mkdirSync(this.#folder, { recursive: true });
        writeWholeSync(this.#file(family.id), `${JSON.stringify(data)}\n`);
      } catch {
        // Kept in memory, as said above.
      }
    }
    const oldest = [...kept]
      .sort(([, one], [, other]) => other.used - one.used)
      .slice(MAX_FAMILIES);
    for (const [id] of oldest) {
      kept.delete(id);
      this.#open.delete(id);
      if (this.#folder) {
        rmSync(this.#file(id), { force: true });
      }
    }
  }
}
