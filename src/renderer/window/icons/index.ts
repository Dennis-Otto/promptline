/**
 * The sheet of the icons.
 */

import {
  type Icon,
  iconEdit,
  iconsFrom,
  searchIcons,
} from "../../../shared/document/icons.ts";
import { topOpenLayer } from "../../../shared/document/model.ts";
import { escapeHtml } from "../../html.ts";
import { iconGridHtml, iconSheetHtml, readIconSize } from "../../icon-sheet.ts";
import { locale, text } from "../../language.ts";
import { iconGeometry } from "../paths/index.ts";
import { pointer } from "../rulers/index.ts";
import { current, setSelection } from "../state/index.ts";
import { commit } from "../view/index.ts";

// The sheet of the icons: a search of the icons of Lucide, which the page reads once
// it first opens, and a click that puts one into the drawing, centred where the
// pointer was or on the artboard, on the layer chosen, in one step.
const iconSheet = document.querySelector("#icon-sheet") as HTMLDialogElement;

const iconForm = document.querySelector("#icon-form") as HTMLFormElement;

let iconLibrary: Promise<Icon[]> | null = null;

/** The icons, read once from icons.json beside the page; none where they didn't load. */
function loadIcons(): Promise<Icon[]> {
  iconLibrary ??= fetch("icons.json")
    .then((response) => response.json())
    .then(iconsFrom)
    .catch((error: Error) => {
      console.warn("The icons didn't load:", error);
      iconLibrary = null;
      return [];
    });
  return iconLibrary;
}

/** The icons that the sheet shows now, the best first. */
let iconsShown: Icon[] = [];

let iconAt: [number, number] | null = null;

export async function openIconSheet() {
  if (!current) {
    return;
  }
  iconAt = pointer;
  const open = current.layers.filter((layer) => !layer.locked);
  iconForm.innerHTML = iconSheetHtml(locale, open, topOpenLayer(current)?.id);
  iconSheet.showModal();
  iconForm.querySelector<HTMLInputElement>('input[name="query"]')?.focus();
  await showIcons();
}

async function showIcons() {
  const icons = await loadIcons();
  const query =
    iconForm.querySelector<HTMLInputElement>('input[name="query"]')?.value ??
    "";
  const grid = iconForm.querySelector<HTMLElement>(".icon-grid");
  if (!grid) {
    return;
  }
  iconsShown = searchIcons(icons, query);
  grid.innerHTML =
    icons.length === 0
      ? `<p class="icon-note">${escapeHtml(text("icons.failed"))}</p>`
      : iconGridHtml(iconsShown, query, locale);
}

/** Puts the icon into the drawing at the size and on the layer of the sheet, and closes it. */
function insertIcon(name: string) {
  const icon = iconsShown.find((each) => each.name === name);
  const refusal = iconForm.querySelector<HTMLElement>(
    ".refusal",
  ) as HTMLElement;
  if (!(current && icon)) {
    return;
  }
  const values = new FormData(iconForm);
  const size = readIconSize(String(values.get("size") ?? ""), locale);
  const layer = String(values.get("layer") ?? "") || undefined;
  if (typeof size === "string" || !layer) {
    refusal.textContent =
      typeof size === "string" ? size : text("icons.locked");
    refusal.hidden = false;
    return;
  }
  const [x, y] = iconAt ?? [
    current.artboard.width / 2,
    current.artboard.height / 2,
  ];
  const edit = iconEdit(
    current,
    icon,
    { x: x - size / 2, y: y - size / 2, size, layer },
    iconGeometry,
  );
  iconSheet.close();
  if (edit) {
    setSelection([edit.id]);
    void commit(edit);
  }
}

iconForm.addEventListener("input", (event) => {
  if ((event.target as HTMLInputElement).name === "query") {
    void showIcons();
  }
});

iconForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-icon-sheet="cancel"]')) {
    iconSheet.close();
  }
  const chosen = target.closest<HTMLElement>("[data-icon]");
  if (chosen) {
    insertIcon(chosen.dataset.icon as string);
  }
});

// Enter in the search puts the best icon in; the form itself never submits.
iconForm.addEventListener("submit", (event) => event.preventDefault());

iconForm.addEventListener("keydown", (event) => {
  const best = iconsShown[0];
  if (
    event.key === "Enter" &&
    (event.target as HTMLInputElement).name === "query" &&
    best
  ) {
    event.preventDefault();
    insertIcon(best.name);
  }
});
