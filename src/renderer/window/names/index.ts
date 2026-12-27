/**
 * The sheet of a list of names: each drawn into the design by the picture model in the
 * background, looked at one by one, then laid onto the plates or taken to an order. The
 * main process keeps the list and the names (main/name-lists.ts); the sheet asks how
 * they stand as its fields change and as each name comes, so that it may be closed and
 * opened again meanwhile.
 */

import { namedDesign } from "../../../shared/document/drawn-series.ts";
import {
  LETTERING_FIELD,
  letterings,
} from "../../../shared/document/lettering-edit.ts";
import type { Id } from "../../../shared/document/model.ts";
import {
  nameList,
  orderText,
  withoutNames,
} from "../../../shared/document/name-list.ts";
import { wholeDesign } from "../../../shared/document/personalize.ts";
import type { NameTile } from "../../../shared/name-look.ts";
import {
  NAME_DRAFTS,
  type NameAct,
  type NameAsk,
  type NameLook,
  type NameSource,
} from "../../../shared/name-look.ts";
import { tell } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { MAX_ORDER_FILE, orderFileText } from "../../order-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { note } from "../elements/index.ts";
import {
  LIST_DELAY,
  namesButtonsHtml,
  namesPlanHtml,
  namesRunHtml,
  namesSheetHtml,
  nameTileHtml,
  sheetsLoaded,
} from "../later/index.ts";
import { openLetteringSheet } from "../lettering/index.ts";
import { openOrderSheet } from "../order/index.ts";
import { current, selection, settings } from "../state/index.ts";

const sheet = document.querySelector("#names-sheet") as HTMLDialogElement;

const form = document.querySelector("#names-form") as HTMLFormElement;

/** A template that a list is made for: its name, and how it comes into the drawing for an order. */
export interface NamesTemplate {
  readonly name: string;
  place(): Promise<readonly Id[] | null>;
}

/** The design that the sheet is open for, and how its list stood last. */
let source: NameSource = { ids: [] };

let template: NamesTemplate | null = null;

let look: NameLook | null = null;

/** How many drafts each name takes, which stays for the next list. */
let drafts = NAME_DRAFTS;

/** The names that the user looks at closely. */
let large = new Set<string>();

/** The how-manyth look the sheet asked for, so that an older answer is left be. */
let asked = 0;

let timer: ReturnType<typeof setTimeout> | undefined;

/** What each part of the sheet shows, so that only what changed is drawn anew. */
let shown = new WeakMap<Element, string>();

const part = <E extends HTMLElement = HTMLElement>(selector: string) =>
  form.querySelector(selector) as E;

/** What the fields of the sheet ask. */
function askNow(): NameAsk {
  const each = part<HTMLInputElement>('[name="names-each"]').valueAsNumber;
  return {
    source,
    rows: part<HTMLTextAreaElement>("textarea").value,
    each: Number.isFinite(each) ? each : 1,
    drafts,
  };
}

/** The button of an element that has the focus, by what it does, to give it back once it is drawn anew. */
function focusedIn(element: Element): string | null {
  const button = document.activeElement;
  if (!(button instanceof HTMLElement && element.contains(button))) {
    return null;
  }
  const { names, nameAct } = button.dataset;
  return names
    ? `[data-names="${names}"]`
    : nameAct
      ? `[data-name-act="${nameAct}"]`
      : null;
}

/** Draws a part of the sheet where it changed. */
function put(element: HTMLElement, html: string) {
  if (shown.get(element) === html) {
    return;
  }
  const focused = focusedIn(element);
  shown.set(element, html);
  element.innerHTML = html;
  element.hidden = html === "";
  if (focused) {
    element.querySelector<HTMLElement>(focused)?.focus();
  }
}

/** The tiles of the names, each drawn anew only where it changed: a design has a long outline. */
function showTiles(tiles: readonly NameTile[]) {
  const grid = part(".names-grid");
  grid.hidden = tiles.length === 0;
  for (const [at, tile] of tiles.entries()) {
    const html = nameTileHtml(tile, large.has(tile.text), locale);
    const before = grid.children[at];
    if (before && shown.get(before) === html) {
      continue;
    }
    const focused = before ? focusedIn(before) : null;
    const made = document.createElement("template");
    made.innerHTML = html;
    const next = made.content.firstElementChild as HTMLElement;
    shown.set(next, html);
    if (before) {
      before.replaceWith(next);
    } else {
      grid.append(next);
    }
    if (focused) {
      next.querySelector<HTMLElement>(focused)?.focus();
    }
  }
  while (grid.children.length > tiles.length) {
    grid.lastElementChild?.remove();
  }
}

function refuse(why: string) {
  const refusal = part(".refusal");
  refusal.textContent = why;
  refusal.hidden = why === "";
}

/** Shows how the list stands, or why it has no answer. */
function showLook(answer: NameLook | { refused: string }) {
  if ("refused" in answer) {
    refuse(answer.refused);
    return;
  }
  refuse("");
  look = answer;
  const model = settings.pictureModel;
  put(part(".names-plan"), namesPlanHtml(look, model, Date.now(), locale));
  put(part(".names-run"), namesRunHtml(look, locale));
  put(part(".sheet-buttons"), namesButtonsHtml(look, model, locale));
  part(".names-check").hidden = !look.tiles.some(
    (tile) => tile.d !== undefined && !tile.own,
  );
  showTiles(look.tiles);
}

/** Shows what the main process answers, unless the sheet asked anew meanwhile. */
async function answered(answer: Promise<NameLook | { refused: string }>) {
  asked += 1;
  const mine = asked;
  const got = await answer;
  if (mine === asked && sheet.open) {
    showLook(got);
  }
}

/** Reads the list anew, a moment after the last key. */
function readList() {
  clearTimeout(timer);
  timer = setTimeout(
    () => void answered(window.app.namesLook(askNow())),
    LIST_DELAY,
  );
}

/**
 * Opens the sheet for the design selected, else the only one of the drawing with a
 * marked name, or for a template; a word where no name is marked yet, or several are.
 */
export async function openNamesSheet(
  from: {
    readonly template: NamesTemplate;
    readonly source: NameSource;
  } | null = null,
): Promise<void> {
  await sheetsLoaded();
  if (!from) {
    if (!current) {
      return;
    }
    const ids = stillThere(current, selection);
    const marked = letterings(
      current,
      ids.length > 0 ? wholeDesign(current, ids) : undefined,
    );
    if (marked.length !== 1) {
      note(
        text(marked.length === 0 ? "names.none" : "names.several"),
        ...(marked.length === 0 && ids.length === 1
          ? [
              {
                label: text("menu.nameInDesign"),
                run: () => openLetteringSheet(ids[0]),
              },
            ]
          : []),
      );
      return;
    }
    source = { ids: namedDesign(current, ids).design };
  } else {
    source = from.source;
  }
  template = from?.template ?? null;
  // The list that the design had, as it was left.
  const kept = await window.app.namesLook({ source, drafts });
  if ("refused" in kept) {
    note(kept.refused);
    return;
  }
  large = new Set();
  shown = new WeakMap();
  form.innerHTML = namesSheetHtml(kept, template?.name ?? null, drafts, locale);
  sheet.showModal();
  showLook(kept);
  part<HTMLTextAreaElement>("textarea").focus();
}

/** Lays the pieces onto the plates: the sheet closes, so that the canvas shows each as it comes. */
async function lay() {
  const ask = askNow();
  sheet.close();
  const laid = await window.app.namesLay(ask);
  if (!laid) {
    return;
  }
  note(
    "refused" in laid
      ? laid.refused
      : [
          text("names.laid", { count: laid.copies, plates: laid.plates }),
          ...(laid.left > 0 ? [text("names.left", { count: laid.left })] : []),
        ].join(" "),
  );
}

/** Takes the names that are ready to the order, with how many of each; a template comes into the drawing first. */
async function order() {
  if (!(look && current)) {
    return;
  }
  const list = nameList(
    look.rows,
    [LETTERING_FIELD, ...look.fields],
    look.each,
  );
  const { rows } = withoutNames(
    list,
    look.tiles
      .filter((tile) => tile.out || tile.d === undefined)
      .map((tile) => tile.text),
  );
  const design = template
    ? await template.place()
    : "ids" in source
      ? source.ids
      : null;
  sheet.close();
  if (design) {
    openOrderSheet(design, orderText(rows, text("names.quantity")));
  }
}

async function readFile(field: HTMLInputElement) {
  const file = field.files?.[0];
  field.value = "";
  if (!file) {
    return;
  }
  if (file.size > MAX_ORDER_FILE) {
    void tell(
      text("order.fileTooLarge", { file: file.name }),
      text("order.fileTooLargeDetail"),
    );
    return;
  }
  part<HTMLTextAreaElement>("textarea").value = orderFileText(
    await file.arrayBuffer(),
  );
  readList();
}

/** What a button of the sheet does. */
function act(what: string | undefined) {
  if (what === "close") {
    sheet.close();
  } else if (what === "load") {
    part<HTMLInputElement>('[name="names-file"]').click();
  } else if (what === "draw") {
    void answered(window.app.namesDraw(askNow()));
  } else if (what === "stop" && look?.run) {
    void window.app.cancelPictures(look.run.job);
  } else if (what === "lay") {
    void lay();
  } else if (what === "order") {
    void order();
  }
}

/** What a button of a name does. */
function actOnName(what: string, name: string) {
  if (what === "large") {
    if (!large.delete(name)) {
      large.add(name);
    }
    if (look) {
      showTiles(look.tiles);
    }
  } else if (what === "again") {
    void answered(window.app.namesDraw(askNow(), name));
  } else {
    void answered(window.app.namesChange(askNow(), name, what as NameAct));
  }
}

export function wireNames(): void {
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-names], [data-name-act]",
    );
    const { names, nameAct, name } = button?.dataset ?? {};
    if (nameAct) {
      actOnName(nameAct, name as string);
    } else {
      act(names);
    }
  });
  form.addEventListener("input", (event) => {
    const field = event.target as HTMLInputElement | HTMLSelectElement;
    if (field.name === "names-drafts") {
      drafts = Number(field.value);
    }
    if (field.name !== "names-file") {
      readList();
    }
  });
  form.addEventListener("change", (event) => {
    const field = event.target as HTMLInputElement;
    if (field.name === "names-file") {
      void readFile(field);
    }
  });
  sheet.addEventListener("close", () => {
    clearTimeout(timer);
    look = null;
  });
  // A name came, or the list ended: how it stands now.
  window.app.onNamesChanged(() => {
    if (sheet.open) {
      void answered(window.app.namesLook(askNow()));
    }
  });
}
