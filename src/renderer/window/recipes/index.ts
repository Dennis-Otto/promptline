/**
 * The recipes of the chat, with the values that one asks for.
 */

import {
  hasRecipe,
  MAX_RECIPES,
  type Recipe,
  recipeFields,
  recipeName,
  recipePrompts,
} from "../../../shared/recipes.ts";
import { escapeHtml } from "../../html.ts";
import { text } from "../../language.ts";
import { sendInTurn } from "../../message-run.ts";
import { send, show, turnFailed } from "../chat/index.ts";
import { messages } from "../elements/index.ts";
import { showPanel } from "../panels/index.ts";
import { recipes, setRecipes, setStartShown } from "../state/index.ts";
import { repaint } from "../view/index.ts";

// The recipes: messages that once made something good, sent again with one click, the
// words in braces asked for first.
const recipeSheet = document.querySelector(
  "#recipe-sheet",
) as HTMLDialogElement;

const recipeForm = document.querySelector("#recipe-form") as HTMLFormElement;

const valuesSheet = document.querySelector(
  "#recipe-values",
) as HTMLDialogElement;

const valuesForm = document.querySelector(
  "#recipe-values-form",
) as HTMLFormElement;

/** The messages that the sheet of a new recipe saves: the one chosen, and those after it. */
let recipeDraft: { first: string; following: string[] } | null = null;

recipeForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => recipeSheet.close());

recipeForm.addEventListener("submit", () => {
  const draft = recipeDraft;
  const name = (
    recipeForm.elements.namedItem("name") as HTMLInputElement
  ).value.trim();
  if (!(draft && name)) {
    return;
  }
  const more = (recipeForm.elements.namedItem("following") as HTMLInputElement)
    .checked;
  void window.app
    .saveRecipe({
      name,
      prompts: [draft.first, ...(more ? draft.following : [])],
    })
    .then((saved) => {
      setRecipes(saved);
      setStartShown(false);
      if (!hasRecipe(saved, name)) {
        show(
          `<li class="message note">${escapeHtml(text("recipe.full", { count: MAX_RECIPES }))}</li>`,
        );
        return;
      }
      show(
        `<li class="message note">${escapeHtml(text("recipe.saved", { name }))}</li>`,
      );
    });
});

/** The recipe whose words in braces the sheet asks for. */
let runningRecipe: Recipe | null = null;

/**
 * Once no turn runs any more, whether the last ended well; its last events may reach
 * the window only a moment after its end.
 */
async function endedWell(): Promise<boolean> {
  do {
    await new Promise((resolve) => setTimeout(resolve, 150));
  } while (document.body.classList.contains("thinking"));
  return !turnFailed;
}

/**
 * Sends the messages one after another, each after the turn of the one before; after
 * one that was stopped or failed no more, which the chat says.
 */
export async function sendAll(prompts: readonly string[]) {
  showPanel("chat");
  const count = await sendInTurn(
    prompts,
    (prompt) => send(prompt, []),
    endedWell,
  );
  if (count > 0) {
    show(
      `<li class="message note">${escapeHtml(text("recipe.stopped", { count }))}</li>`,
    );
  }
}

export function runRecipe(id: string) {
  const recipe = recipes.find((each) => each.id === id);
  if (!recipe) {
    return;
  }
  const fields = recipeFields(recipe);
  if (fields.length === 0) {
    void sendAll(recipePrompts(recipe));
    return;
  }
  runningRecipe = recipe;
  (valuesForm.querySelector(".fields") as HTMLElement).innerHTML = fields
    .map(
      (field) =>
        `<label class="field"><span class="label">${escapeHtml(field)}</span><input name="${escapeHtml(field)}" autocomplete="off"></label>`,
    )
    .join("");
  valuesSheet.showModal();
}

valuesForm
  .querySelector('[value="cancel"]')
  ?.addEventListener("click", () => valuesSheet.close());

valuesForm.addEventListener("submit", () => {
  const recipe = runningRecipe;
  if (!recipe) {
    return;
  }
  const values = Object.fromEntries(
    recipeFields(recipe).map((field) => [
      field,
      (valuesForm.elements.namedItem(field) as HTMLInputElement).value,
    ]),
  );
  void sendAll(recipePrompts(recipe, values));
});

export function wireRecipes(): void {
  // Another computer that shares the library changed them.
  window.app.onRecipes((listed) => {
    setRecipes(listed);
    setStartShown(false);
    repaint();
  });
  void window.app.recipes().then((listed) => {
    setRecipes(listed);
    setStartShown(false);
    repaint();
  });
  messages.addEventListener("click", (event) => {
    const keep = (event.target as Element).closest(".save-recipe");
    const message = keep?.closest<HTMLElement>(".message.user");
    if (!message) {
      return;
    }
    const users = [
      ...messages.querySelectorAll<HTMLElement>(".message.user[data-prompt]"),
    ];
    const following = users
      .slice(users.indexOf(message) + 1)
      .map((each) => each.dataset.prompt as string);
    recipeDraft = { first: message.dataset.prompt as string, following };
    (recipeForm.elements.namedItem("name") as HTMLInputElement).value =
      recipeName(recipeDraft.first);
    const more = recipeForm.elements.namedItem("following") as HTMLInputElement;
    more.checked = false;
    (more.closest("label") as HTMLElement).hidden = following.length === 0;
    recipeSheet.showModal();
  });
}
