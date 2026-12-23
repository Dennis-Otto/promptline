/**
 * The words of the page in the language of the user, and the first picture of the
 * drawing.
 */

import { formatNumber } from "../../../shared/i18n.ts";
import { locale, text } from "../../language.ts";
import { localize } from "../../localize.ts";
import { mount } from "../../page.ts";
import { keysOf } from "../../shortcuts.ts";
import { showDeviceButton } from "../device-bar/index.ts";
import { appearance } from "../kit/index.ts";
import { paint } from "../view/index.ts";

/** Puts the texts of the language into the page, and its name onto the page. */
// The buttons with a shortcut name its keys in their tooltips, as the system writes them.
for (const button of document.querySelectorAll<HTMLElement>(
  "[data-shortcut]",
)) {
  button.dataset.key = keysOf(
    button.dataset.shortcut as string,
    appearance.platform,
  );
}

export function localizePage() {
  document.documentElement.lang = locale;
  localize(document, text);
  for (const option of document.querySelectorAll<HTMLOptionElement>(
    "#grid-spacing option:not([data-i18n])",
  )) {
    option.textContent = `${formatNumber(locale, option.value)} mm`;
  }
  showDeviceButton();
  const mac = appearance.platform === "darwin";
  document
    .querySelector<HTMLElement>("[data-command=undo]")
    ?.setAttribute(
      "title",
      text("window.undoKeys", { keys: mac ? "⌘Z" : "Ctrl+Z" }),
    );
  document
    .querySelector<HTMLElement>("[data-command=redo]")
    ?.setAttribute(
      "title",
      text("window.redoKeys", { keys: mac ? "⇧⌘Z" : "Ctrl+Y" }),
    );
  document
    .querySelector<HTMLElement>("[data-command=search]")
    ?.setAttribute(
      "title",
      text("palette.search", { keys: mac ? "⌘K" : "Ctrl+K" }),
    );
}

// The title of the project: its name, and whether it changed since its last save.
function showTitle(title: string) {
  (document.querySelector("#title") as HTMLElement).textContent = title;
  document.title = title;
}

export async function wirePage(): Promise<void> {
  localizePage();
  await mount(document, window.app, paint, text);
  showTitle(await window.app.project());
  window.app.onProjectChanged(showTitle);
}
