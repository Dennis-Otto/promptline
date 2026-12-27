/**
 * The libraries of the user: recipes, materials and templates.
 */

import { randomUUID } from "node:crypto";
import { startOfMaterial } from "../../shared/document/material-library.ts";
import { canvasBed } from "../../shared/document/model.ts";
import { templateOf, templateView } from "../../shared/document/templates.ts";
import { type Recipe, recipeFrom, withRecipe } from "../../shared/recipes.ts";
import { markedBox } from "../material-store.ts";
import { readRecipes, writeRecipes } from "../recipe-file.ts";
import type { DrawingPart } from "./drawing.ts";
import type { HistoryPart } from "./history.ts";
import type { AppHost } from "./host.ts";
import type { PictureWorkPart } from "./picture-work.ts";
import type { ProjectPart } from "./project.ts";
import type { SettingsPart } from "./settings.ts";

export function startLibraries(
  { electron, paths, history, materials, appWindows, current }: AppHost,
  { withStartMaterial }: SettingsPart,
  { changed }: DrawingPart,
  { templates }: PictureWorkPart,
  { shortcuts }: HistoryPart,
  { opened }: ProjectPart,
) {
  const { ipcMain } = electron;
  current.recipes = paths.recipes ? readRecipes(paths.recipes) : [];
  const recipesHeard = new Set<() => void>();
  const keepRecipes = (next: Recipe[]) => {
    current.recipes = next;
    shortcuts.clear();
    if (paths.recipes) {
      writeRecipes(paths.recipes, current.recipes);
    }
    for (const window of appWindows()) {
      window.webContents.send("recipes-changed", next);
    }
    for (const heard of recipesHeard) {
      heard();
    }
    return current.recipes;
  };
  ipcMain.handle("recipes", () => current.recipes);
  ipcMain.handle("recipe-save", (_event, raw: unknown) => {
    const recipe = recipeFrom({
      ...((raw ?? {}) as object),
      id: randomUUID(),
    });
    return recipe
      ? keepRecipes(withRecipe(current.recipes, recipe))
      : current.recipes;
  });
  ipcMain.handle("recipe-delete", (_event, id: unknown) =>
    keepRecipes(current.recipes.filter((recipe) => recipe.id !== id)),
  );
  // The user's library of materials, which holds for every project: listed, a material
  // saved, deleted, Promptline's brought back, and an example photo kept from the
  // photo of the bed or from a picture file. A change answers with the library after
  // it, or why it didn't happen, and each window hears of it, an agent's too.
  materials.onChange((view) => {
    for (const window of appWindows()) {
      window.webContents.send("materials", view);
    }
  });
  const changingMaterials = (change: () => void) => {
    try {
      change();
      return materials.view();
    } catch (error) {
      return { refused: (error as Error).message };
    }
  };
  ipcMain.handle("materials", () => materials.view());
  // The material of a drawing that nobody changed yet: a part of the empty drawing, so
  // that it asks about no changes as it closes. False for any other drawing.
  ipcMain.handle("start-material", (_event, id: unknown) => {
    const { document } = history;
    const chosen = withStartMaterial(document, id as string);
    const taken = chosen !== document && opened.translate(document, chosen);
    if (taken) {
      changed(history.document);
    }
    return taken;
  });
  ipcMain.handle("material-save", (_event, raw: unknown) =>
    changingMaterials(() => materials.save(raw)),
  );
  // A new material starts from the values of the one shown, else from none, and
  // says its id, so that the sheet shows it.
  ipcMain.handle("material-add", (_event, name: unknown, from: unknown) => {
    let added = "";
    const view = changingMaterials(() => {
      const base = materials.list().find((each) => each.id === from) ?? {
        thickness: 3,
        laser: {},
      };
      added = materials.add(String(name), startOfMaterial(base)).id;
    });
    return "refused" in view ? view : { ...view, added };
  });
  ipcMain.handle("material-delete", (_event, id: unknown) =>
    changingMaterials(() => materials.remove(String(id))),
  );
  // All of them, or the one whose id is given.
  ipcMain.handle("materials-restore", (_event, id: unknown) =>
    changingMaterials(() =>
      materials.restore(id === undefined ? undefined : [String(id)]),
    ),
  );
  ipcMain.handle("material-sample", (_event, id: unknown, request: unknown) =>
    changingMaterials(() => {
      const asked = (request ?? {}) as Record<string, unknown>;
      if (asked.bytes instanceof Uint8Array) {
        materials.sampleFromFile(String(id), asked.bytes);
      } else {
        // The box marked on the canvas, where the photo lies under its plate.
        materials.sampleFromBed(
          String(id),
          canvasBed(history.document),
          markedBox(asked.box),
        );
      }
    }),
  );
  // The user's templates, which hold for every project: listed with their fields and
  // pictures, the selection or the drawing kept as one, renamed and deleted. A
  // change answers with the templates after it, or why it didn't happen.
  const listed = () => templates.list().map(templateView);
  templates.onChange(() => {
    shortcuts.clear();
    for (const window of appWindows()) {
      window.webContents.send("templates-changed");
    }
  });
  const changing = (change: () => void) => {
    try {
      change();
      shortcuts.clear();
      return listed();
    } catch (error) {
      return { refused: (error as Error).message };
    }
  };
  ipcMain.handle("templates", listed);
  ipcMain.handle("template-save", (_event, name: unknown, ids: unknown) =>
    changing(() => {
      templates.save(
        String(name),
        templateOf(history.document, Array.isArray(ids) ? ids.map(String) : []),
      );
    }),
  );
  ipcMain.handle("template-rename", (_event, id: unknown, name: unknown) =>
    changing(() => {
      templates.rename(String(id), String(name));
    }),
  );
  ipcMain.handle("template-delete", (_event, id: unknown) =>
    changing(() => {
      templates.remove(String(id));
    }),
  );
  return {
    /** The recipes of the chat, for the computers that share the library. */
    recipes: {
      list: (): readonly Recipe[] => current.recipes,
      keep: keepRecipes,
      onChange: (heard: () => void) => {
        recipesHeard.add(heard);
      },
    },
  };
}

/** What the other parts of the app take from this one. */
export type LibrariesPart = ReturnType<typeof startLibraries>;
