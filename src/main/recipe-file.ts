/**
 * The file of the recipes of the chat in the user's data, readable and writable by the
 * user alone; a file that is missing holds none, and a broken one is put aside.
 */
import { type Recipe, recipesFrom } from "../shared/recipes.ts";
import { readKept, writeWholeSync } from "./write-whole.ts";

/** The recipes of a file, or none where it is missing or no list of recipes. */
export function readRecipes(file: string): Recipe[] {
  return readKept(file, (text) => recipesFrom(JSON.parse(text)), []);
}

/** Writes the recipes, readable and writable by the user alone. */
export function writeRecipes(file: string, recipes: readonly Recipe[]): void {
  writeWholeSync(file, `${JSON.stringify(recipes, null, 2)}\n`);
}
