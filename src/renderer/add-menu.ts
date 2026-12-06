/**
 * The menu of the "+" of the tools, drawn by the page: what it adds, in groups, each
 * with a line that says what it is for, which a menu of the system can't show on
 * Windows. A plain function, so that the tests run it without a page.
 */
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";
import { addMenu, type MenuCommand } from "./menu.ts";

/** The groups of the menu, by the commands in each. */
export const ADD_GROUPS: readonly {
  readonly title: MessageKey;
  readonly commands: readonly MenuCommand[];
}[] = [
  { title: "add.shapes", commands: ["polygon", "star", "qr-code"] },
  {
    title: "add.parts",
    commands: [
      "finger-box",
      "hinge",
      "puzzle",
      "gear",
      "dovetail",
      "tslot",
      "tag",
      "coaster",
      "cake-topper",
      "slot",
    ],
  },
  { title: "add.paper", commands: ["folding-box", "card", "envelope"] },
  {
    title: "add.workshop",
    commands: ["test-grid", "comb", "registration"],
  },
  { title: "add.library", commands: ["icon", "template"] },
  { title: "add.pictures", commands: ["import"] },
];

/** The menu as HTML: each group under its title, each entry with its line. */
export function addMenuHtml(locale: Locale = "en"): string {
  const text = textOf(locale);
  const labels = new Map(
    addMenu(locale).flatMap((item) =>
      "id" in item ? [[item.id, item.label] as const] : [],
    ),
  );
  return ADD_GROUPS.map(
    (group) =>
      `<div class="add-group" role="group" aria-label="${escapeHtml(text(group.title))}"><h3>${escapeHtml(text(group.title))}</h3>` +
      group.commands
        .map(
          (command) =>
            `<button type="button" role="menuitem" data-add="${command}"><strong>${escapeHtml(labels.get(command) as string)}</strong><span>${escapeHtml(text(`add.hint.${command}` as MessageKey))}</span></button>`,
        )
        .join("") +
      "</div>",
  ).join("");
}
