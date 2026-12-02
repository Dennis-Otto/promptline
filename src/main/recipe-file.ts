/**
 * The file of the recipes of the chat in the user's data, readable and writable by the
 * user alone; a file that is missing or broken holds none.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { type Recipe, recipesFrom } from "../shared/recipes.ts";

/** The recipes of a file, or none where it is missing or no list of recipes. */
export function readRecipes(file: string): Recipe[] {
  try {
    return recipesFrom(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return [];
  }
}

/** Writes the recipes, readable and writable by the user alone. */
export function writeRecipes(file: string, recipes: readonly Recipe[]): void {
  writeFileSync(file, `${JSON.stringify(recipes, null, 2)}\n`, { mode: 0o600 });
}
