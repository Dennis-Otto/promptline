/**
 * The start page of a new, empty tab: first the question of the chat, "What do you
 * want to make?", as Promptline is made around it, then ideas that start a chat, the
 * recipes of the user, the projects opened last, and the sample. A plain function, so
 * that the tests run it without a page.
 */

import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import type { Recipe } from "../shared/recipes.ts";
import { escapeHtml } from "./html.ts";

/** The ideas of the start page, each a message to the chat; the sticker asks for a photo first. */
export const START_IDEAS = [
  "plate",
  "coaster",
  "box",
  "sticker",
  "series",
  "ornament",
] as const;
export type StartIdea = (typeof START_IDEAS)[number];

/** The start page as HTML: the question, the ideas, the recipes, the projects opened last. */
export function startPageHtml(
  recent: readonly { readonly file: string; readonly name: string }[],
  recipes: readonly Recipe[],
  locale: Locale = "en",
): string {
  const text = textOf(locale);
  const ideas = START_IDEAS.map(
    (idea) =>
      `<button type="button" class="idea" data-idea="${idea}" title="${escapeHtml(text(`start.idea.${idea}.prompt` as MessageKey))}"><strong>${escapeHtml(text(`start.idea.${idea}` as MessageKey))}</strong><span>${escapeHtml(text(`start.idea.${idea}.hint` as MessageKey))}</span></button>`,
  ).join("");
  const list = (
    title: MessageKey,
    items: readonly {
      attribute: string;
      value: string;
      label: string;
      title: string;
      /** The name of the button that deletes it, for a recipe. */
      remove?: string;
    }[],
  ) =>
    items.length === 0
      ? ""
      : `<section class="start-list"><h3>${escapeHtml(text(title))}</h3><ul>${items
          .map(
            (item) =>
              `<li><button type="button" class="start-item" ${item.attribute}="${escapeHtml(item.value)}" title="${escapeHtml(item.title)}">${escapeHtml(item.label)}</button>` +
              (item.remove
                ? `<button type="button" class="start-remove" data-delete-recipe="${escapeHtml(item.value)}" title="${escapeHtml(item.remove)}" aria-label="${escapeHtml(item.remove)}">×</button>`
                : "") +
              "</li>",
          )
          .join("")}</ul></section>`;
  return (
    `<h2>${escapeHtml(text("start.title"))}</h2>` +
    `<form class="start-ask"><textarea name="start-prompt" rows="2" placeholder="${escapeHtml(text("start.placeholder"))}" aria-label="${escapeHtml(text("start.title"))}"></textarea>` +
    `<button type="submit" class="start-send" aria-label="${escapeHtml(text("chat.send"))}">${escapeHtml(text("start.ask"))}</button></form>` +
    `<div class="ideas">${ideas}</div>` +
    `<div class="start-lists">` +
    list(
      "start.recipes",
      recipes.slice(0, 6).map((recipe) => ({
        attribute: "data-recipe",
        value: recipe.id,
        label: recipe.name,
        title: recipe.prompts.join("\n\n"),
        remove: text("recipe.delete", { name: recipe.name }),
      })),
    ) +
    list(
      "start.recent",
      recent.slice(0, 6).map((each) => ({
        attribute: "data-recent",
        value: each.file,
        label: each.name,
        title: each.file,
      })),
    ) +
    `</div>` +
    `<div class="start-actions"><button type="button" class="start-action" data-start="sample" title="${escapeHtml(text("start.sampleHint"))}">${escapeHtml(text("start.sample"))}</button>` +
    `<button type="button" class="start-action" data-start="blank" title="${escapeHtml(text("start.blankHint"))}">${escapeHtml(text("start.blank"))}</button></div>`
  );
}
