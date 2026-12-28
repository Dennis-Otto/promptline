/**
 * The libraries that Promptline had before computers shared them, as sources of the
 * sharing (sync.ts): the materials, the templates, the recipes of the chat, and those
 * of the settings that say how the workshop works. What stays with each computer, such
 * as how the window looks, which program runs the agent, keys and paired devices, is no
 * part of it: what another computer writes never starts a program here.
 */
import { isDeepStrictEqual } from "node:util";
import { documentFrom } from "../../shared/document/file.ts";
import {
  builtIn,
  materialFrom,
  type StoredLibrary,
  withMaterial,
  withoutMaterial,
} from "../../shared/document/material-library.ts";
import {
  MAX_TEMPLATE_NAME,
  type Template,
  templateName,
} from "../../shared/document/templates.ts";
import { distinctNames } from "../../shared/library/entries.ts";
import {
  MAX_RECIPE_NAME,
  type Recipe,
  recipeFrom,
} from "../../shared/recipes.ts";
import {
  DEFAULT_SETTINGS,
  isSharedSetting,
  type Settings,
  SHARED_SETTINGS,
} from "../../shared/settings.ts";
import type { MaterialStore } from "../material-store.ts";
import type { TemplateLibrary } from "../templates.ts";
import { markOf, type ShelfSource } from "./record-store.ts";

/** The materials: the user's own and those of Promptline that the user edited or deleted. */
export function materialSource(
  store: Pick<MaterialStore, "stored" | "keep">,
): ShelfSource {
  const value = (id: string): unknown => {
    const { materials, hidden } = store.stored();
    return hidden.includes(id)
      ? { hidden: true }
      : materials.find((each) => each.id === id);
  };
  return {
    shelf: "materials",
    marks: () => {
      const { materials, hidden } = store.stored();
      return new Map(
        [...materials.map((each) => each.id), ...hidden].map(
          (id) => [id, markOf(value(id))] as const,
        ),
      );
    },
    value,
    take: (changes) => {
      let stored: StoredLibrary = store.stored();
      for (const [id, changed] of changes) {
        if (changed === undefined) {
          // Its own goes; one of Promptline's is again as Promptline brings it.
          stored = {
            materials: stored.materials.filter((each) => each.id !== id),
            hidden: stored.hidden.filter((each) => each !== id),
          };
        } else if ((changed as { hidden?: unknown }).hidden === true) {
          stored = builtIn(id) ? withoutMaterial(stored, id) : stored;
        } else {
          const material = materialFrom(changed);
          if (material?.id === id) {
            try {
              stored = withMaterial(stored, material);
            } catch {
              // More materials than one library keeps: it waits in the shared folder.
            }
          }
        }
      }
      store.keep(stored);
    },
  };
}

/** The templates, whose names tell them apart. */
export function templateSource(
  library: Pick<
    TemplateLibrary,
    "list" | "get" | "marks" | "put" | "remove" | "rename"
  >,
): ShelfSource {
  return {
    shelf: "templates",
    marks: () => library.marks(),
    value: (id) => {
      const template = library.get(id);
      return template && { name: template.name, document: template.document };
    },
    take: (changes) => {
      for (const [id, changed] of changes) {
        if (changed === undefined) {
          library.remove(id);
          continue;
        }
        const { name, document } = changed as Record<string, unknown>;
        try {
          library.put({
            id,
            name: templateName(String(name)),
            document: documentFrom(document),
          });
        } catch {
          // Of a newer Promptline, or broken: it waits in the shared folder.
        }
      }
      oneOfEachName(library);
    },
  };
}

/** Gives the templates that two computers gave one name names of their own; the same one twice stays once. */
function oneOfEachName(
  library: Pick<TemplateLibrary, "list" | "remove" | "rename">,
): void {
  // By their ids, so that every computer keeps the same one of two.
  const kept: Template[] = [];
  for (const mine of library
    .list()
    .sort((one, two) => (one.id < two.id ? -1 : 1))) {
    const same = kept.some(
      (each) =>
        each.name.toLowerCase() === mine.name.toLowerCase() &&
        isDeepStrictEqual(each.document, mine.document),
    );
    if (same) {
      library.remove(mine.id);
    } else {
      kept.push(mine);
    }
  }
  // The last first, so that no name is taken by one that gives it up later.
  for (const [id, name] of [
    ...distinctNames(kept, MAX_TEMPLATE_NAME),
  ].reverse()) {
    library.rename(id, name);
  }
}

/** The recipes of the chat, whose names tell them apart too. */
export function recipeSource(
  list: () => readonly Recipe[],
  keep: (recipes: Recipe[]) => void,
): ShelfSource {
  const value = (id: string) => list().find((each) => each.id === id);
  return {
    shelf: "recipes",
    marks: () => new Map(list().map((each) => [each.id, markOf(each)])),
    value,
    take: (changes) => {
      const recipes = new Map(list().map((each) => [each.id, each]));
      for (const [id, changed] of changes) {
        const recipe = changed === undefined ? null : recipeFrom(changed);
        if (changed === undefined) {
          recipes.delete(id);
        } else if (recipe?.id === id) {
          recipes.set(id, recipe);
        }
      }
      const names = distinctNames([...recipes.values()], MAX_RECIPE_NAME);
      keep(
        [...recipes.values()].map((each) => {
          const name = names.get(each.id);
          return name ? { ...each, name } : each;
        }),
      );
    },
  };
}

/** The settings that hold for the workshop, not for the computer: prices, machines and the laser. */
export function settingSource(
  settings: () => Settings,
  change: (changes: Partial<Settings>) => void,
): ShelfSource {
  const value = (id: string) =>
    isSharedSetting(id) ? { is: settings()[id] } : undefined;
  return {
    shelf: "settings",
    marks: () =>
      new Map(SHARED_SETTINGS.map((id) => [id, markOf(value(id))] as const)),
    value,
    take: (changes) => {
      const taken = [...changes].filter(
        ([id, changed]) => isSharedSetting(id) && changed !== undefined,
      );
      change(
        Object.fromEntries(
          taken.map(([id, changed]) => [id, (changed as { is?: unknown }).is]),
        ),
      );
    },
    untouched: (id) =>
      isSharedSetting(id) &&
      isDeepStrictEqual(settings()[id], DEFAULT_SETTINGS[id]),
  };
}
