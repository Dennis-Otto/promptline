/**
 * The sheet of the user's stock: the list, the form of a record, the search for an offcut
 * that takes the drawing, and what booking a job out changes, which the user looks at and
 * agrees to first.
 */

import { shapeOfObjects } from "../../../shared/blanks/use-blank.ts";
import { stockOn } from "../../../shared/document/document-stock.ts";
import { type BookPlan, bookOut } from "../../../shared/stock/book-out.ts";
import {
  foundPieces,
  restsOf,
  type Shaped,
} from "../../../shared/stock/rest.ts";
import {
  buyingList,
  cornered,
  type StockKind,
  type StockRecord,
  type StockWords,
  stockFrom,
  stockName,
} from "../../../shared/stock/stock-record.ts";
import {
  allParts,
  asItLies,
  sheetsFor,
} from "../../../shared/stock/take-stock.ts";
import { askPage } from "../../alerts/index.ts";
import { locale, text } from "../../language.ts";
import { inTurn, oneAtATime } from "../../one-at-a-time.ts";
import { stockPicture } from "../../stock-picture.ts";
import {
  afterText,
  bookAfter,
  bookChoiceOf,
  type FitLook,
  type OfferedShape,
  offeredShapes,
  readStockForm,
  type StockDraft,
  stockBookHtml,
  stockDraftOf,
  stockFields,
  stockFitHtml,
  stockFormHtml,
  stockListHtml,
  stockRowsHtml,
} from "../../stock-sheet.ts";
import { stillThere } from "../../tools/select.ts";
import { openBlankSheet } from "../blanks/index.ts";
import { note } from "../elements/index.ts";
import {
  blanks,
  current,
  library,
  selection,
  setBlanks,
  setStock,
  settings,
  stock,
} from "../state/index.ts";
import { tabList } from "../tabs/index.ts";

const stockSheet = document.querySelector("#stock-sheet") as HTMLDialogElement;

const stockTitle = stockSheet.querySelector("h2") as HTMLElement;

const stockForm = document.querySelector("#stock-form") as HTMLFormElement;

/** What the sheet shows: the list, the form of a record, the search for an offcut, or a plan to book. */
type Showing =
  | { readonly kind: "list" }
  | {
      readonly kind: "form";
      draft: StockDraft;
      readonly shapes: readonly OfferedShape[];
      /** How many there were as the form opened, which its number changes from. */
      readonly from?: number | undefined;
    }
  | { readonly kind: "fit"; look: FitLook }
  | {
      readonly kind: "book";
      readonly plan: BookPlan;
      readonly order?: string | undefined;
    };

let showing: Showing = { kind: "list" };

const words = (): StockWords => ({
  blanks,
  library: library.materials,
  locale,
});

const fields = () =>
  stockFields(
    new FormData(stockForm) as Iterable<[string, FormDataEntryValue]>,
  );

/** Whether something is drawn that can lie on a sheet. */
const isDrawn = () => (current ? allParts(current).length > 0 : false);

/** What a job is booked out for, such as an order that is done: its name, how many times the drawing was made, and its id. */
export interface BookedJob {
  readonly why?: string;
  readonly times?: number;
  readonly order?: string;
}

/** Opens the sheet with the stock, with the search for an offcut, or with what the drawing takes from it for a job. */
export async function openStockSheet(
  first: "list" | "fit" | "book" = "list",
  job: BookedJob = {},
) {
  const [listed, shelf] = await Promise.all([
    window.app.stock(),
    window.app.blanks(),
  ]);
  setStock(listed);
  setBlanks(shelf);
  if (!stockSheet.open) {
    showList();
    stockSheet.showModal();
  }
  if (first === "fit" && isDrawn()) {
    void searchOffcut();
  } else if (first === "book" && isDrawn()) {
    showBook(job);
  } else {
    showList();
    if (first !== "list") {
      refuse(text("stock.nothingDrawn"));
    }
  }
  focusFirst();
}

function focusFirst() {
  stockForm
    .querySelector<HTMLElement>(
      showing.kind === "form"
        ? ".blank-heading select, .blank-heading input"
        : 'input[name="stock-find"]:not([hidden]), .stock-few, [data-stock-act]:not([data-stock-act="back"]), [data-stock-act]',
    )
    ?.focus();
}

/** Says why not below what shows; nothing clears it. */
function refuse(why: string) {
  const refusal = stockForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = why === "";
  if (why) {
    refusal.scrollIntoView({ block: "nearest" });
  }
}

function showList() {
  showing = { kind: "list" };
  stockTitle.textContent = text("stock.title");
  stockForm.innerHTML = stockListHtml(
    { count: stock.length, drawn: isDrawn() },
    words(),
  );
  showRows();
}

function showRows() {
  const list = stockForm.querySelector(".stock-list") as HTMLElement;
  const { scrollTop } = list;
  list.innerHTML = stockRowsHtml(
    stock,
    stockForm.querySelector<HTMLInputElement>('input[name="stock-find"]')
      ?.value ?? "",
    words(),
    (current && stockOn(current)?.id) ?? null,
  );
  list.scrollTop = scrollTop;
}

/** The outlines that an offcut can take from what lies on the canvas. */
function shapesHere(): OfferedShape[] {
  if (!current) {
    return [];
  }
  const ids = stillThere(current, selection);
  let selected: Shaped | null = null;
  try {
    selected =
      ids.length > 0
        ? cornered(shapeOfObjects(current, ids, "corner").shape)
        : null;
  } catch {
    // The selection closes nothing, so it is no outline.
  }
  return offeredShapes(foundPieces(current), restsOf(current), selected);
}

function openForm(draft: StockDraft) {
  const shapes = draft.kind === "offcut" ? shapesHere() : [];
  showing = { kind: "form", draft, shapes, from: draft.count };
  stockTitle.textContent = text(
    draft.id ? "stock.formEdit" : `stock.formNew.${draft.kind}`,
  );
  showForm();
  focusFirst();
}

/** Draws the form of the draft anew, as after another outline. */
function showForm() {
  if (showing.kind !== "form") {
    return;
  }
  const { draft, shapes } = showing;
  stockForm.innerHTML = stockFormHtml(draft, words(), {
    currency: settings.currency,
    shapes,
    counted: stock.flatMap(({ blank }) => (blank ? [blank.id] : [])),
  });
  showPicture();
}

/** The fields as they are now, taken into the draft. */
function readDraft() {
  if (showing.kind === "form") {
    showing.draft = stockDraftOf(fields(), showing.draft, words());
    showPicture();
  }
}

/** The small drawing of what the form is of, as far as it is known. */
function showPicture() {
  if (showing.kind !== "form") {
    return;
  }
  const { draft } = showing;
  const shown = stockFrom({
    ...draft,
    id: "shown",
    material: { id: "shown", name: "-" },
    // The first blank of the list is chosen before the user does anything.
    blank: { id: fields().blank, name: "-" },
  });
  (stockForm.querySelector(".blank-shown") as HTMLElement).innerHTML = shown
    ? stockPicture(shown, blanks)
    : "";
}

/** A new record of a kind, of the material of the drawing. */
function newDraft(kind: StockKind): StockDraft {
  const material = kind === "blank" ? undefined : current?.material;
  const known = library.materials.find((each) => each.id === material?.id);
  return {
    kind,
    ...(material ? { material } : {}),
    ...(known ? { thickness: known.thickness } : {}),
  };
}

const save = oneAtATime(async () => {
  if (showing.kind !== "form") {
    return;
  }
  const { draft, from } = showing;
  const kept = readStockForm(fields(), draft, words());
  if (typeof kept === "string") {
    refuse(kept);
    return;
  }
  const { id, ...rest } = kept;
  const saved = await window.app.saveStock(draft.id ? kept : rest, from);
  if ("refused" in saved) {
    refuse(saved.refused);
    return;
  }
  setStock(await window.app.stock());
  showList();
  stockForm
    .querySelector<HTMLElement>(`[data-stock-edit="${saved.id}"]`)
    ?.focus();
});

/** Deletes a record once the user agrees, as nothing brings it back. */
async function remove(record: StockRecord) {
  if (
    await askPage(
      text("materials.deleteAsk", { name: stockName(record, words()) }),
      text("stock.deleteDetail"),
      text("materials.delete"),
    )
  ) {
    await window.app.deleteStock(record.id);
    setStock(await window.app.stock());
    showList();
    focusFirst();
  }
}

/** The clicks on more and less, of which none is lost however quickly they come. */
const counting = inTurn();

/** One more or one less of a record by hand, with the focus on the button still. */
async function count({ id }: StockRecord, by: 1 | -1) {
  const record = stock.find((each) => each.id === id);
  if (!record) {
    return;
  }
  await window.app.countStock(record.id, record.count + by);
  setStock(await window.app.stock());
  showRows();
  const button = (act: string) =>
    stockForm.querySelector<HTMLButtonElement>(
      `[data-stock-${act}="${record.id}"]:not(:disabled)`,
    );
  (button(by < 0 ? "less" : "more") ?? button("more"))?.focus();
}

/** Looks for the offcuts that take all parts of the drawing, and shows each as it is found. */
async function searchOffcut() {
  if (!current) {
    return;
  }
  const sheets = sheetsFor(current, stock, library.materials);
  const look: FitLook = { at: 1, of: 0, running: true, fits: [], sheets };
  stockTitle.textContent = text("stock.fitTitle");
  const search: Showing = { kind: "fit", look };
  showing = search;
  showFit();
  const found = await window.app.fitStock();
  // The user went back, or closed the sheet, meanwhile.
  if (showing !== search) {
    return;
  }
  if (!found) {
    showList();
    return;
  }
  search.look = { ...look, ...found, running: false };
  showFit();
  focusFirst();
}

function showFit() {
  if (showing.kind === "fit") {
    stockForm.innerHTML = stockFitHtml(showing.look, stock, words(), asItLies);
  }
}

/** Lays the drawing onto a record: a blank as its shelf does, a sheet or an offcut with its parts nested, which the canvas shows. */
async function take(record: StockRecord) {
  stockSheet.close();
  if (record.blank) {
    if (!(await window.app.takeBlank(record.blank.id, false))) {
      void openBlankSheet();
    }
    return;
  }
  const made = await window.app.takeStock(record.id);
  if (made && made.left > 0) {
    note(
      text("stock.takeLeft", {
        count: made.left,
        name: stockName(record, words()),
      }),
    );
  }
}

/** Shows what the drawing takes from the stock and what it leaves, before anything changes. */
function showBook({ why, times, order }: BookedJob = {}) {
  if (!current) {
    return;
  }
  const plan = bookOut(current, stock, { library: library.materials, times });
  showing = { kind: "book", plan, order };
  stockTitle.textContent = text("stock.bookTitle");
  const { name = "" } =
    tabList?.tabs.find((each) => each.id === tabList?.active) ?? {};
  // A drawing without a name of its own says nothing about what it was for.
  stockForm.innerHTML = stockBookHtml(
    plan,
    words(),
    why ?? (name === text("window.untitled") ? "" : name),
  );
  showAfter();
}

/** The number of each record after the booking, as its fields say it now. */
function showAfter() {
  if (showing.kind !== "book") {
    return;
  }
  for (const [at, line] of bookAfter(showing.plan, fields()).entries()) {
    const output = stockForm.querySelector<HTMLElement>(
      `[data-stock-after="${at}"]`,
    );
    if (output) {
      output.textContent = afterText(line, { locale });
      output.classList.toggle("low", line.after < 0);
    }
  }
}

/** Books what the user looked at and chose. */
const bookNow = oneAtATime(async () => {
  if (showing.kind === "book") {
    await window.app.bookStock(
      bookChoiceOf(showing.plan, fields()),
      showing.order,
    );
    setStock(await window.app.stock());
    showList();
    focusFirst();
  }
});

/** Copies what is to be bought again, which the button says for a moment. */
async function copyBuying(button: HTMLElement) {
  if (await window.app.copyText(buyingList(stock, words()))) {
    button.textContent = text("stock.copied");
    setTimeout(() => {
      button.textContent = text("stock.copyBuy");
    }, 1600);
  }
}

/** Back to the list, which ends a search that runs. */
function back() {
  if (showing.kind === "fit" && showing.look.running) {
    void window.app.nestCancel();
  }
  showList();
  focusFirst();
}

/** What the buttons of the sheet do. */
function act(what: string, button: HTMLElement) {
  const [, kind] = /^new-(sheet|blank|offcut)$/.exec(what) ?? [];
  if (kind === "blank" && blanks.length === 0) {
    // There is none to count yet: the user keeps one first.
    stockSheet.close();
    void openBlankSheet();
  } else if (kind) {
    openForm(newDraft(kind as StockKind));
  } else if (what === "close") {
    stockSheet.close();
  } else if (what === "back") {
    back();
  } else if (what === "fit") {
    void searchOffcut();
  } else if (what === "book") {
    showBook();
    focusFirst();
  } else if (what === "copy-buy") {
    void copyBuying(button);
  } else if (what === "drop-outline" && showing.kind === "form") {
    readDraft();
    const { outline: _, ...draft } = showing.draft;
    showing.draft = draft;
    showForm();
  }
}

stockForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const acting = target.closest<HTMLElement>("[data-stock-act]");
  const what = acting?.dataset.stockAct;
  const found = (id: string | undefined) =>
    stock.find((each) => each.id === id);
  const taken = found(
    target.closest<HTMLElement>("[data-stock]")?.dataset.stock,
  );
  const edited = found(
    target.closest<HTMLElement>("[data-stock-edit]")?.dataset.stockEdit,
  );
  const deleted = found(
    target.closest<HTMLElement>("[data-stock-delete]")?.dataset.stockDelete,
  );
  const less = found(
    target.closest<HTMLElement>("[data-stock-less]")?.dataset.stockLess,
  );
  const more = found(
    target.closest<HTMLElement>("[data-stock-more]")?.dataset.stockMore,
  );
  const shape =
    target.closest<HTMLElement>("[data-stock-shape]")?.dataset.stockShape;
  if (acting && what && what !== "save" && what !== "book-now") {
    act(what, acting);
  } else if (taken) {
    void take(taken);
  } else if (edited) {
    openForm(edited);
  } else if (deleted) {
    void remove(deleted);
  } else if (less) {
    void counting(() => count(less, -1));
  } else if (more) {
    void counting(() => count(more, 1));
  } else if (shape && showing.kind === "form") {
    const { from: _, ...outline } = showing.shapes[
      Number(shape)
    ] as OfferedShape;
    readDraft();
    showing.draft = { ...showing.draft, outline: undefined, ...outline };
    showForm();
  }
});

stockForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (showing.kind === "form") {
    void save();
  } else if (showing.kind === "book") {
    void bookNow();
  }
});

stockForm.addEventListener("input", (event) => {
  refuse("");
  if ((event.target as HTMLInputElement).name === "stock-find") {
    showRows();
  }
  readDraft();
  showAfter();
});

stockForm.addEventListener("change", (event) => {
  // A sheet is as thick as its material, unless the user says otherwise after it.
  const { name, value } = event.target as HTMLSelectElement;
  const known = library.materials.find((each) => each.id === value);
  const thickness = stockForm.querySelector<HTMLInputElement>(
    'input[name="thickness"]',
  );
  if (name === "material" && known && thickness) {
    readDraft();
    if (showing.kind === "form") {
      showing.draft = { ...showing.draft, thickness: known.thickness };
      showForm();
      stockForm.querySelector<HTMLElement>('[name="material"]')?.focus();
    }
  }
});

// Escape goes back to the list, and closes the sheet there.
stockSheet.addEventListener("cancel", (event) => {
  if (showing.kind !== "list" && event.target === stockSheet) {
    event.preventDefault();
    back();
  }
});

export function wireStock(): void {
  const take = (listed: StockRecord[]) => {
    setStock(listed);
    // What is typed into a form stays, and what is looked at to be booked.
    if (stockSheet.open && showing.kind === "list") {
      showRows();
    }
  };
  void window.app.stock().then(take);
  // An agent, or another computer that shares the library, changed it.
  window.app.onStockChanged(take);
  window.app.onStockFitting((told) => {
    if (showing.kind === "fit" && showing.look.running) {
      showing.look = { ...showing.look, ...told };
      showFit();
    }
  });
}
