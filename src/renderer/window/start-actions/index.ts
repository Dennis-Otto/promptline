/**
 * What a click on the start page does.
 */

import type { MessageKey } from "../../../shared/i18n.ts";
import { askPage } from "../../alerts/index.ts";
import { text } from "../../language.ts";
import type { MenuCommand } from "../../menu.ts";
import { wordsToReplace } from "../../start-page.ts";
import { openBlankSheet, takeBlank } from "../blanks/index.ts";
import { send } from "../chat/index.ts";
import { run } from "../commands/index.ts";
import { fileInput } from "../composer/index.ts";
import { input } from "../elements/index.ts";
import { chooseStartMaterial } from "../material-choice/index.ts";
import { showPanel } from "../panels/index.ts";
import { runRecipe } from "../recipes/index.ts";
import { leaveStart } from "../start-page/index.ts";
import {
  recipes,
  setRecipes,
  setStartShown,
  startPage,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

/** Deletes a recipe once the user agrees, as nothing brings it back. */
async function removeRecipe(id: string) {
  const recipe = recipes.find((each) => each.id === id);
  if (
    recipe &&
    (await askPage(
      text("materials.deleteAsk", { name: recipe.name }),
      text("recipe.deleteDetail"),
      text("materials.delete"),
    ))
  ) {
    setRecipes(await window.app.deleteRecipe(id));
    setStartShown(false);
    repaint();
  }
}

export function wireStartActions(): void {
  startPage.addEventListener("change", (event) => {
    const list = event.target as HTMLSelectElement;
    if (list.name === "start-material") {
      void chooseStartMaterial(list.value);
    }
  });
  startPage.addEventListener("click", (event) => {
    const target = event.target as Element;
    const idea = target.closest<HTMLElement>("[data-idea]")?.dataset.idea;
    const part = target.closest<HTMLElement>("[data-add]")?.dataset.add;
    const recipe = target.closest<HTMLElement>("[data-recipe]")?.dataset.recipe;
    const recent = target.closest<HTMLElement>("[data-recent]")?.dataset.recent;
    const blank =
      target.closest<HTMLElement>("[data-start-blank]")?.dataset.startBlank;
    const start = target.closest<HTMLElement>("[data-start]")?.dataset.start;
    const gone = target.closest<HTMLElement>("[data-delete-recipe]")?.dataset
      .deleteRecipe;
    if (gone) {
      void removeRecipe(gone);
      return;
    }
    if (idea) {
      leaveStart();
      showPanel("chat");
      const prompt = text(`start.idea.${idea}.prompt` as MessageKey);
      // A sticker needs its photo first: the message waits in the field for it.
      if (idea === "sticker") {
        input.value = prompt;
        fileInput.click();
        return;
      }
      // The words of an example are the user's to write: they are chosen in the field, so
      // that no paid answer draws a name that nobody has.
      const words = wordsToReplace(prompt);
      if (words) {
        input.value = prompt;
        input.dispatchEvent(new Event("input"));
        input.focus();
        input.setSelectionRange(words.from, words.to);
        return;
      }
      void send(prompt, []);
    } else if (part) {
      // A part that comes at once, as from the + menu.
      leaveStart();
      void run(part as MenuCommand);
    } else if (recipe) {
      leaveStart();
      runRecipe(recipe);
    } else if (blank) {
      // It goes with the step, and comes back with its undo.
      void takeBlank(blank, false);
    } else if (start === "blanks") {
      void openBlankSheet();
    } else if (start === "chat") {
      // The one field to type into: the chat's.
      showPanel("chat");
      input.focus();
    } else if (recent) {
      void window.app.openRecent(recent);
    } else if (start === "sample") {
      void window.app.project("sample");
    } else if (start === "blank") {
      leaveStart();
    }
  });
}
