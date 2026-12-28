/**
 * The library of the user's templates: a file of JSON for each in a folder of the
 * user's data, readable and writable by the user alone, which holds for every
 * project. A file that is broken holds none; without a folder, they stay in memory.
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
import { documentFrom } from "../shared/document/file.ts";
import { type Document, DocumentError } from "../shared/document/model.ts";
import { type Template, templateName } from "../shared/document/templates.ts";
import { writeWholeSync } from "./write-whole.ts";

/** What a file of a template holds. */
interface TemplateFile {
  readonly format: "promptline-template";
  readonly name: string;
  readonly document: Document;
}

export class TemplateLibrary {
  readonly #folder: string | null;
  readonly #id: () => string;
  /** The templates of a library in memory, by their ids, and how often they changed. */
  readonly #memory = new Map<string, Template>();
  readonly #listeners = new Set<() => void>();
  #changes = 0;

  constructor(folder: string | null, id: () => string = randomUUID) {
    this.#folder = folder;
    this.#id = id;
  }

  /** The templates, by their names. */
  list(): Template[] {
    const all = this.#folder
      ? this.#read(this.#folder)
      : [...this.#memory.values()];
    return all.sort((one, two) => one.name.localeCompare(two.name));
  }

  /**
   * A word for what the library holds, another after each change of it, also one from
   * outside: the names, the sizes and the times of its files, without reading any.
   */
  state(): string {
    const folder = this.#folder;
    if (!folder) {
      return String(this.#changes);
    }
    try {
      return readdirSync(folder)
        .map((name) => {
          const { size, mtimeMs } = statSync(path.join(folder, name));
          return `${name} ${size} ${mtimeMs}`;
        })
        .join("\n");
    } catch {
      // No folder yet, or a file that went meanwhile.
      return "";
    }
  }

  /** Hears of each change that the app makes, also one of another computer that shares the library. */
  onChange(listener: () => void): void {
    this.#listeners.add(listener);
  }

  #changed(): void {
    this.#changes += 1;
    for (const listener of this.#listeners) {
      listener();
    }
  }

  /** A word for each template by its id, another after each change of it, without reading any. */
  marks(): ReadonlyMap<string, string> {
    const folder = this.#folder;
    if (!folder) {
      return new Map(
        [...this.#memory.values()].map((each) => [
          each.id,
          JSON.stringify(each),
        ]),
      );
    }
    let names: string[];
    try {
      names = readdirSync(folder).filter((name) => name.endsWith(".json"));
    } catch {
      return new Map();
    }
    return new Map(
      names.flatMap((name) => {
        const found = statSync(path.join(folder, name), {
          throwIfNoEntry: false,
        });
        return found
          ? [
              [
                name.slice(0, -".json".length),
                `${found.size} ${found.mtimeMs}`,
              ] as const,
            ]
          : [];
      }),
    );
  }

  /** The templates of the folder; a file that is broken or of another kind, none. */
  #read(folder: string): Template[] {
    let names: string[];
    try {
      names = readdirSync(folder).filter((name) => name.endsWith(".json"));
    } catch {
      return [];
    }
    return names.flatMap((name) => {
      const template = this.#open(folder, name);
      return template ? [template] : [];
    });
  }

  /** The template of a file of the folder; null for one that is broken, gone or of another kind. */
  #open(folder: string, name: string): Template | null {
    try {
      const data = JSON.parse(
        readFileSync(path.join(folder, name), "utf8"),
      ) as TemplateFile;
      return data.format === "promptline-template"
        ? {
            id: name.slice(0, -".json".length),
            name: templateName(String(data.name)),
            document: documentFrom(data.document),
          }
        : null;
    } catch {
      return null;
    }
  }

  /** The template of an id, without reading the others; undefined for none. */
  get(id: string): Template | undefined {
    return this.#folder
      ? (this.#open(this.#folder, `${id}.json`) ?? undefined)
      : this.#memory.get(id);
  }

  /** The template of a name, in any case; undefined for none. */
  find(name: string): Template | undefined {
    const wanted = name.trim().toLowerCase();
    return this.list().find((each) => each.name.toLowerCase() === wanted);
  }

  #write(template: Template): void {
    if (!this.#folder) {
      this.#memory.set(template.id, template);
      this.#changed();
      return;
    }
    mkdirSync(this.#folder, { recursive: true });
    const data: TemplateFile = {
      format: "promptline-template",
      name: template.name,
      document: template.document,
    };
    // Whole or not at all: one of the same name may be there, which a full disk keeps.
    writeWholeSync(
      path.join(this.#folder, `${template.id}.json`),
      `${JSON.stringify(data)}\n`,
    );
    this.#changed();
  }

  /** Keeps a template under its own id, as another computer that shares the library has it. */
  put(template: Template): void {
    if (/^[\w-]+$/.test(template.id)) {
      this.#write(template);
    }
  }

  /** Keeps a document as a template of the name, in place of one of the same name. */
  save(name: string, document: Document): Template {
    const tidy = templateName(name);
    const template = {
      id: this.find(tidy)?.id ?? this.#id(),
      name: tidy,
      document,
    };
    this.#write(template);
    return template;
  }

  /** Gives a template another name, which no other has; a DocumentError where it can't. */
  rename(id: string, name: string): Template {
    const tidy = templateName(name);
    const template = this.list().find((each) => each.id === id);
    if (!template) {
      throw new DocumentError("The library has no such template.");
    }
    const other = this.find(tidy);
    if (other && other.id !== id) {
      throw new DocumentError(`The library has a template ${tidy} already.`);
    }
    const renamed = { ...template, name: tidy };
    this.#write(renamed);
    return renamed;
  }

  /** Takes a template out of the library, for good. */
  remove(id: string): void {
    if (!this.#folder) {
      this.#memory.delete(id);
    } else if (/^[\w-]+$/.test(id)) {
      // Only a file of the folder, by an id that names nothing else.
      rmSync(path.join(this.#folder, `${id}.json`), { force: true });
    }
    this.#changed();
  }
}
