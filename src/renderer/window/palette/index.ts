/**
 * The command palette.
 */

import {
  type CommandId,
  type FileCommand,
  type Offered,
  recentOf,
  usedNow,
} from "../../commands.ts";
import { KeptLast } from "../../kept-last.ts";
import { locale } from "../../language.ts";
import {
  addMenu,
  contextMenu,
  layerMenu,
  type MenuCommand,
} from "../../menu.ts";
import type { Panel, Tool } from "../../page.ts";
import {
  type PaletteEntry,
  paletteEntries,
  paletteHtml,
  searchPalette,
} from "../../palette.ts";
import { selectionItems } from "../attachments/index.ts";
import { canvasMenuState } from "../canvas-menu/index.ts";
import { send } from "../chat/index.ts";
import { run } from "../commands/index.ts";
import { inspector, panelPress } from "../elements/index.ts";
import { appearance } from "../kit/index.ts";
import { selectedLayer } from "../layers/index.ts";
import { chooseTool, showPanel } from "../panels/index.ts";
import { runRecipe } from "../recipes/index.ts";
import { bracketKeys, openSettings } from "../settings/index.ts";
import {
  current,
  recipes,
  selection,
  setMenuLayer,
  setMenuTab,
} from "../state/index.ts";

// The search of commands, which Ctrl+K or ⌘K or the button of the title bar opens
// anywhere: it finds every command that runs on the selection now, from the menus, the
// "+", the inspector and the context menu, those used last first, and Enter runs it;
// what names no command goes to the chat.
const palette = document.querySelector("#palette") as HTMLDialogElement;

const paletteInput = document.querySelector(
  "#palette-input",
) as HTMLInputElement;

const paletteList = document.querySelector("#palette-list") as HTMLElement;

let paletteShown: PaletteEntry[] = [];

let paletteActive = 0;

// The commands used last, also after a restart: a convenience of this computer.
const RECENT_KEY = "promptline.commands.recent";

function recentCommands(): string[] {
  try {
    return recentOf(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

// What runs now: the menus as they are for the selection, and the buttons of the
// inspector for it, which shows its selection whichever panel is in front.
function offeredNow(): Offered {
  if (!current) {
    return { menus: [addMenu(locale)], acts: [] };
  }
  const layer = selectedLayer(current);
  const index = current.layers.findIndex((each) => each.id === layer);
  return {
    menus: [
      addMenu(locale),
      contextMenu(canvasMenuState(current), locale),
      ...(layer
        ? [layerMenu(index > 0, locale, index < current.layers.length - 1)]
        : []),
    ],
    acts: [
      ...inspector.querySelectorAll<HTMLElement>(
        "[data-act]:not([disabled]):not(.action-check input)",
      ),
    ].map((each) => each.dataset.act as string),
  };
}

// The commands offered while the search is open, worked out once for the drawing and
// its selection, which each key of the search asks for: a traced picture took it a while.
const offeredKept = new KeptLast<PaletteEntry[]>();

function paletteEntriesNow(): PaletteEntry[] {
  return offeredKept.of([current, selection, recipes, locale], () =>
    paletteEntries(offeredNow(), recipes, recentCommands(), locale),
  );
}

// A command of the search runs as its menu entry, its button or its key would.
export function runCommand(id: CommandId) {
  try {
    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(usedNow(recentCommands(), id)),
    );
  } catch {
    // Without the storage, the search finds the commands in their order.
  }
  // A command of the search means the tab that shows, not the one whose menu was open.
  setMenuTab(null);
  if (id === "settings") {
    openSettings();
  } else if (id.startsWith("panel:")) {
    showPanel(id.slice("panel:".length) as Panel);
  } else if (id.startsWith("tool:")) {
    chooseTool(id.slice("tool:".length) as Tool);
  } else if (id.startsWith("file:")) {
    void window.app.project(id.slice("file:".length) as FileCommand);
  } else if (id.startsWith("act:")) {
    // A button of the inspector, also one in "More …": clicked as the user would; a
    // way of engraving chosen in its pop-up button.
    const name = id.slice("act:".length);
    const control = [
      ...inspector.querySelectorAll<HTMLElement>("[data-act]"),
    ].find((each) => each.dataset.act === name);
    if (control instanceof HTMLOptionElement) {
      const choice = control.parentElement as HTMLSelectElement;
      choice.value = control.value;
      choice.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      control?.click();
    }
  } else {
    if (id.startsWith("layer-") && current) {
      setMenuLayer(selectedLayer(current));
    }
    void run(id as MenuCommand);
  }
}

function showPalette() {
  paletteShown = searchPalette(paletteEntriesNow(), paletteInput.value, locale);
  paletteActive = Math.min(paletteActive, Math.max(0, paletteShown.length - 1));
  paletteList.innerHTML = paletteHtml(
    paletteShown,
    paletteActive,
    locale,
    appearance.platform === "darwin",
    bracketKeys(),
  );
  paletteInput.setAttribute(
    "aria-activedescendant",
    paletteShown.length > 0 ? `palette-${paletteActive}` : "",
  );
  paletteList
    .querySelector('[aria-selected="true"]')
    ?.scrollIntoView({ block: "nearest" });
}

export function openPalette() {
  // The inspector as it is now, whose buttons the search offers, and not as it waits for
  // the end of a press just before.
  panelPress.end();
  paletteInput.value = "";
  paletteActive = 0;
  showPalette();
  palette.showModal();
  paletteInput.focus();
}

function choosePalette(entry: PaletteEntry | undefined) {
  if (!entry) {
    return;
  }
  palette.close();
  switch (entry.kind) {
    case "ask":
      showPanel("chat");
      void send(entry.prompt, selectionItems());
      return;
    case "command":
      runCommand(entry.id);
      return;
    case "recipe":
      runRecipe(entry.id);
      return;
  }
}

paletteInput.addEventListener("input", () => {
  paletteActive = 0;
  showPalette();
});

paletteInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    paletteActive =
      (paletteActive + step + paletteShown.length) %
      Math.max(1, paletteShown.length);
    showPalette();
  } else if (event.key === "Enter") {
    event.preventDefault();
    choosePalette(paletteShown[paletteActive]);
  }
});

paletteList.addEventListener("click", (event) => {
  const at = (event.target as Element).closest<HTMLElement>("[data-at]")
    ?.dataset.at;
  if (at !== undefined) {
    choosePalette(paletteShown[Number(at)]);
  }
});

// The next search offers what runs then.
palette.addEventListener("close", () => offeredKept.forget());

// A click beside the palette closes it.
palette.addEventListener("click", (event) => {
  if (event.target === palette) {
    palette.close();
  }
});

export function wirePalette(): void {
  addEventListener(
    "keydown",
    (event) => {
      if (
        event.key.toLowerCase() === "k" &&
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey
      ) {
        event.preventDefault();
        event.stopPropagation();
        if (palette.open) {
          palette.close();
        } else {
          openPalette();
        }
      }
    },
    true,
  );
}
