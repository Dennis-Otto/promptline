/**
 * The start page of a new, empty tab: the question "What do you want to make?", as
 * Promptline is made around it, with a button into the chat, where it is answered,
 * so that there is one field to type into; then ideas that start a chat, the parts
 * that come at once without one, the recipes of the user, the projects opened last,
 * and the sample. A plain function, so that the tests run it without a page.
 */

import { ArrowUp, type IconNode } from "lucide";
import {
  type BlankRecord,
  blankSize,
  byName,
} from "../shared/blanks/blank-record.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import type { Recipe } from "../shared/recipes.ts";
import { ADD_ICONS } from "./add-menu.ts";
import { commandLabel, commandOf } from "./commands.ts";
import { escapeHtml } from "./html.ts";
import { iconSvg } from "./layers.ts";
import type { MenuCommand } from "./menu.ts";

/** The ideas of the start page, each a message to the chat; the sticker asks for a photo first. */
export const START_IDEAS = [
  "plate",
  "coaster",
  "sticker",
  "series",
  "ornament",
  "organizer",
] as const;
export type StartIdea = (typeof START_IDEAS)[number];

/** The parts of the start page that come at once, without the chat, as the + menu makes them. */
export const START_PARTS = [
  "finger-box",
  "cake-topper",
  "test-grid",
  "qr-code",
  "icon",
  "template",
] as const satisfies readonly MenuCommand[];

/**
 * Where the words in quotes of an idea stand, such as the name on a name plate: the user
 * writes his own over them before the message goes. Null for an idea without any.
 */
export function wordsToReplace(
  prompt: string,
): { readonly from: number; readonly to: number } | null {
  const quoted = /[“„]([^“”„]+)[“”]/.exec(prompt);
  return quoted
    ? {
        from: quoted.index + 1,
        to: quoted.index + 1 + (quoted[1] as string).length,
      }
    : null;
}

/** The start page as HTML: the question, the ideas, the parts, the recipes, the projects opened last. */
export function startPageHtml(
  recent: readonly { readonly file: string; readonly name: string }[],
  recipes: readonly Recipe[],
  locale: Locale = "en",
  /** The list of the materials, as materialPickerHtml draws it; empty where no laser works. */
  materials = "",
  /** The user's blanks, one of which begins the drawing. */
  blanks: readonly BlankRecord[] = [],
): string {
  const text = textOf(locale);
  const ideas = START_IDEAS.map(
    (idea) =>
      `<button type="button" class="idea" data-idea="${idea}" title="${escapeHtml(text(`start.idea.${idea}.prompt` as MessageKey))}"><strong>${escapeHtml(text(`start.idea.${idea}` as MessageKey))}</strong><span>${escapeHtml(text(`start.idea.${idea}.hint` as MessageKey))}</span></button>`,
  ).join("");
  // The name without the dots of the menu: the card itself says more follows.
  const label = (part: MenuCommand) =>
    commandLabel(commandOf(part), locale).replace(/\s*…$/, "");
  const parts = START_PARTS.map(
    (part) =>
      `<button type="button" class="idea part" data-add="${part}" title="${escapeHtml(text(`add.hint.${part}` as MessageKey))}">${iconSvg(ADD_ICONS[part] as IconNode).replace('class="lucide"', 'class="lucide start-icon"')}<strong>${escapeHtml(label(part))}</strong></button>`,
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
    more = "",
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
          .join("")}${more}</ul></section>`;
  return (
    `<h2>${escapeHtml(text("start.title"))}</h2>` +
    `<button type="button" class="start-chat" data-start="chat"><span>${escapeHtml(text("start.chat"))}</span><b class="start-go" aria-hidden="true">${iconSvg(ArrowUp).replace('class="lucide"', 'class="lucide start-go-icon"')}</b></button>` +
    `<label class="start-material"${materials ? "" : " hidden"}><span>${escapeHtml(text("start.material"))}</span>${materials}</label>` +
    `<h3 class="start-heading">${escapeHtml(text("start.withChat"))}</h3>` +
    `<div class="ideas">${ideas}</div>` +
    `<h3 class="start-heading">${escapeHtml(text("start.atOnce"))}</h3>` +
    `<div class="ideas parts">${parts}</div>` +
    `<div class="start-lists">` +
    list(
      "start.blanks",
      byName(blanks)
        .slice(0, 6)
        .map((blank) => ({
          attribute: "data-start-blank",
          value: blank.id,
          label: blank.name,
          title: text("blanks.take", {
            name: blank.name,
            size: blankSize(blank, locale),
          }),
        })),
      blanks.length > 6
        ? `<li><button type="button" class="start-item start-more" data-start="blanks">${escapeHtml(text("start.moreBlanks"))}</button></li>`
        : "",
    ) +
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
