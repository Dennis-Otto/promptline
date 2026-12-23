/**
 * The menu of what can be added to a drawing.
 */

import { addMatches, addMenuHtml } from "../../add-menu.ts";
import { locale, text } from "../../language.ts";
import type { MenuCommand } from "../../menu.ts";
import { run } from "../commands/index.ts";
import { openLaserSheet } from "../devices/index.ts";
import { openPalette } from "../palette/index.ts";
import { openPhoneSheet } from "../phone-sheet/index.ts";
import { fitStatusBarSoon } from "../plates/index.ts";
import { openSettings } from "../settings/index.ts";
import { current, view } from "../state/index.ts";
import { fitArtboard, glide, zoomedView } from "../view/index.ts";

// The "+" of the tools: what it adds, in groups, each with a line of what it is for,
// beside the button; a click on an entry adds it, Escape or a click elsewhere closes.
const addPanel = document.querySelector("#add-menu") as HTMLElement;

function closeAddMenu() {
  addPanel.hidden = true;
  document
    .querySelector('[data-command="add"]')
    ?.setAttribute("aria-expanded", "false");
}

function openAddMenu(button: HTMLElement) {
  addPanel.innerHTML = addMenuHtml(locale);
  const box = button.getBoundingClientRect();
  addPanel.style.left = `${box.right + 10}px`;
  addPanel.style.width = "";
  addPanel.hidden = false;
  // As wide as all of it, also while the search leaves fewer tiles.
  addPanel.style.width = `${addPanel.offsetWidth}px`;
  // Beside the button, as high as it fits into the window above its bottom.
  addPanel.style.top = `${Math.max(8, Math.min(box.top - 8, innerHeight - addPanel.offsetHeight - 16))}px`;
  button.setAttribute("aria-expanded", "true");
  addPanel.querySelector<HTMLInputElement>('input[name="add-search"]')?.focus();
}

// What is typed into the field of the menu leaves the tiles that fit it, the groups
// without one hidden, and says so where none fits.
function filterAddMenu(query: string): MenuCommand[] {
  const fits = addMatches(query, locale);
  for (const tile of addPanel.querySelectorAll<HTMLElement>("[data-add]")) {
    tile.hidden = !fits.includes(tile.dataset.add as MenuCommand);
  }
  for (const group of addPanel.querySelectorAll<HTMLElement>(".add-group")) {
    group.hidden = !group.querySelector("[data-add]:not([hidden])");
  }
  const none = addPanel.querySelector<HTMLElement>(".add-none");
  if (none) {
    none.hidden = fits.length > 0;
    none.textContent =
      fits.length > 0 ? "" : text("add.none", { query: query.trim() });
  }
  return fits;
}

addPanel.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "add-search") {
    filterAddMenu(field.value);
  }
});

addPanel.addEventListener("click", (event) => {
  const chosen = (event.target as Element).closest<HTMLElement>("[data-add]");
  if (chosen) {
    closeAddMenu();
    void run(chosen.dataset.add as MenuCommand);
  }
});

// The line at the bottom of the menu says what the tile under the pointer or the
// focus is for.
for (const kind of ["pointerover", "focusin"] as const) {
  addPanel.addEventListener(kind, (event) => {
    const tile = (event.target as Element).closest<HTMLElement>("[data-add]");
    const line = addPanel.querySelector<HTMLElement>(".add-line");
    if (tile && line) {
      line.textContent = tile.querySelector("span")?.textContent ?? "";
    }
  });
}

addPanel.addEventListener("keydown", (event) => {
  const entries = [
    ...addPanel.querySelectorAll<HTMLElement>("[data-add]:not([hidden])"),
  ];
  const at = entries.indexOf(document.activeElement as HTMLElement);
  const field = event.target as HTMLInputElement;
  // Enter in the field adds what fits best.
  if (field.name === "add-search" && event.key === "Enter") {
    event.preventDefault();
    const best = filterAddMenu(field.value)[0];
    if (best) {
      closeAddMenu();
      void run(best);
    }
    return;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    // Up from the field goes to the last tile, as down from it goes to the first.
    const from = at < 0 && event.key === "ArrowUp" ? entries.length : at;
    const step = event.key === "ArrowDown" ? 1 : -1;
    entries[(from + step + entries.length) % entries.length]?.focus();
  } else if (event.key === "Escape") {
    event.stopPropagation();
    closeAddMenu();
    // The keyboard goes on from the button that opened it.
    document.querySelector<HTMLElement>('[data-command="add"]')?.focus();
  }
});

export function wireAddMenu(): void {
  document.querySelector("#tools")?.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      '[data-command="add"]',
    );
    if (button) {
      if (addPanel.hidden) {
        openAddMenu(button);
      } else {
        closeAddMenu();
      }
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (
      !addPanel.hidden &&
      !addPanel.contains(event.target as Node) &&
      !(event.target as Element).closest('[data-command="add"]')
    ) {
      closeAddMenu();
    }
  });
  document.querySelector("#titlebar")?.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-command]",
    );
    switch (button?.dataset.command) {
      case "settings":
        return openSettings();
      case "search":
        return openPalette();
      case "file": {
        const box = button.getBoundingClientRect();
        return void window.app.fileMenu(box.left, box.bottom + 4);
      }
      case "undo":
        return void window.app.undo();
      case "redo":
        return void window.app.redo();
      case "open-in-xtool":
        return void window.app.project("open-in-xtool");
      case "laser":
        return void openLaserSheet();
      case "phone":
        return void openPhoneSheet();
      case "zoom-in":
        return current && view && glide(zoomedView(current, view, "in"));
      case "zoom-out":
        return current && view && glide(zoomedView(current, view, "out"));
      case "zoom-fit":
        return fitArtboard();
      case "sidebar": {
        const hidden = document.body.classList.toggle("sidebar-hidden");
        button.setAttribute("aria-pressed", String(!hidden));
        fitStatusBarSoon();
        return;
      }
    }
  });
}
