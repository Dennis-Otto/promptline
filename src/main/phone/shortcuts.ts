/**
 * The shortcuts of the phone: the recipes of the chat and the user's templates, each
 * with the fields that it asks for, looked for anew at most every few seconds.
 */
import {
  type Template,
  templateFields,
} from "../../shared/document/templates.ts";
import type { PhoneShortcut } from "../../shared/phone.ts";
import { type Recipe, recipeFields } from "../../shared/recipes.ts";

/** The most templates that the phone lists, by their names. */
export const MAX_PHONE_TEMPLATES = 100;

/** How long the shortcuts hold before they are looked for anew, in ms. */
export const SHORTCUTS_FRESH = 3000;

/** A field without a value of its own. */
const blank = (name: string) => ({ name, value: "" });

/** The recipes and then the templates, as the phone lists them. */
export function phoneShortcuts(
  recipes: readonly Recipe[],
  templates: readonly Template[],
): PhoneShortcut[] {
  return [
    ...recipes.map((recipe) => ({
      kind: "recipe" as const,
      id: recipe.id,
      name: recipe.name,
      fields: recipeFields(recipe).map(blank),
    })),
    ...templates.slice(0, MAX_PHONE_TEMPLATES).map((template) => {
      const { texts, parameters, names } = templateFields(template.document);
      return {
        kind: "template" as const,
        id: template.id,
        name: template.name,
        fields: [
          ...texts.map(blank),
          ...names.map(({ name, value }) => ({ name, value })),
          ...parameters,
        ],
      };
    }),
  ];
}

/**
 * A value read anew at once after it is cleared, else only where what it is read from
 * changed: `state` says it by a word that is another then, asked at most every `ms`.
 */
export function cached<T>(
  read: () => T,
  ms: number,
  state: () => string,
  now: () => number = Date.now,
): { get(): T; clear(): void } {
  let kept: { value: T; state: string; at: number } | null = null;
  return {
    get: () => {
      const at = now();
      if (!kept || at - kept.at >= ms) {
        // Asked before it is read, so that a change meanwhile shows at the next look.
        const found = state();
        kept =
          kept?.state === found
            ? { ...kept, at }
            : { value: read(), state: found, at };
      }
      return kept.value;
    },
    clear: () => {
      kept = null;
    },
  };
}
