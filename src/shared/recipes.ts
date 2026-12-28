/**
 * The recipes of the chat: messages that once made something good, kept under a name
 * to send again with one click, such as "name plate of oak". A word in braces, such
 * as {Name}, is asked for each time. They hold for every project of the user, in a
 * file of their own in the user's data; what a file says is taken leniently.
 */

/** A recipe: its name, and the messages that it sends one after another. */
export interface Recipe {
  readonly id: string;
  readonly name: string;
  readonly prompts: readonly string[];
}

/** The most recipes that the user keeps, messages in a recipe, and characters of each. */
export const MAX_RECIPES = 100;
export const MAX_RECIPE_PROMPTS = 20;
export const MAX_RECIPE_PROMPT = 20_000;
export const MAX_RECIPE_NAME = 80;

const FIELD = /\{([^{}\n]{1,40})\}/g;

/** A recipe as a file or the page gives it, or null for none. */
export function recipeFrom(raw: unknown): Recipe | null {
  const recipe = (raw ?? {}) as Record<string, unknown>;
  const name = typeof recipe.name === "string" ? recipe.name.trim() : "";
  const prompts = Array.isArray(recipe.prompts)
    ? recipe.prompts
        .filter(
          (prompt): prompt is string =>
            typeof prompt === "string" && prompt.trim() !== "",
        )
        .map((prompt) => prompt.trim().slice(0, MAX_RECIPE_PROMPT))
        .slice(0, MAX_RECIPE_PROMPTS)
    : [];
  if (
    typeof recipe.id !== "string" ||
    !/^[\w-]{1,64}$/.test(recipe.id) ||
    !name ||
    prompts.length === 0
  ) {
    return null;
  }
  return { id: recipe.id, name: name.slice(0, MAX_RECIPE_NAME), prompts };
}

/**
 * The recipes of a file, its wrong ones left out, each id once; all of them, also where
 * two computers that share them have more than the most together.
 */
export function recipesFrom(raw: unknown): Recipe[] {
  const ids = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((each) => {
    const recipe = recipeFrom(each);
    if (!recipe || ids.has(recipe.id)) {
      return [];
    }
    ids.add(recipe.id);
    return [recipe];
  });
}

/** Whether one of the recipes has a name, however it is written. */
export function hasRecipe(recipes: readonly Recipe[], name: string): boolean {
  return recipes.some(
    (each) =>
      each.name.toLowerCase() === name.slice(0, MAX_RECIPE_NAME).toLowerCase(),
  );
}

/**
 * The recipes with one more, or one of the same name put in its place, the newest first;
 * as they are where there are MAX_RECIPES already, as none goes for another.
 */
export function withRecipe(
  recipes: readonly Recipe[],
  recipe: Recipe,
): Recipe[] {
  const others = recipes.filter(
    (each) =>
      each.id !== recipe.id &&
      each.name.toLowerCase() !== recipe.name.toLowerCase(),
  );
  return others.length === recipes.length && others.length >= MAX_RECIPES
    ? [...recipes]
    : [recipe, ...others];
}

/** The words in braces of a recipe, which are asked for as it runs, each once. */
export function recipeFields(recipe: Recipe): string[] {
  return [
    ...new Set(
      recipe.prompts.flatMap((prompt) =>
        [...prompt.matchAll(FIELD)].map((match) => (match[1] as string).trim()),
      ),
    ),
  ];
}

/** The messages of a recipe with the values given in place of its words in braces. */
export function recipePrompts(
  recipe: Recipe,
  values: Readonly<Record<string, string>> = {},
): string[] {
  return recipe.prompts.map((prompt) =>
    prompt.replace(
      FIELD,
      (whole, name: string) => values[name.trim()] ?? whole,
    ),
  );
}

/** A name for a new recipe from its first message: its first words. */
export function recipeName(prompt: string): string {
  const words = prompt.trim().split(/\s+/).slice(0, 6).join(" ");
  return words.length > 40 ? `${words.slice(0, 39)}…` : words;
}
