/**
 * The sheet of the product picture, on what the design is made into, and that of the page
 * that a customer approves, which shows the product as the first one does.
 */

import { APPROVAL_STYLE, approvalBody } from "../../../shared/approval-page.ts";
import type { Locale } from "../../../shared/i18n.ts";
import { MAX_PRICE } from "../../../shared/orders/book.ts";
import type { ApprovalStart } from "../../../shared/orders/for-job.ts";
import { goodsName } from "../../../shared/product/approval.ts";
import { quotedText } from "../../../shared/product/pieces.ts";
import { locale, text } from "../../language.ts";
import { currencySign } from "../../price-view.ts";
import {
  type ApprovalFields,
  approvalAsked,
  ChosenDrawing,
  fieldsFor,
  goodsAsked,
  isPriceWrong,
  type ProductFields,
  previewAsked,
  productAsked,
  productOptions,
  type Shown,
  SOME_FIELDS,
  type SomeField,
} from "../../product-sheet.ts";
import { keepProblem } from "../kit/index.ts";
import { windowRecordsMp4 } from "../model-sheets/index.ts";
import { current, currentTab, settings } from "../state/index.ts";
import { activeTabName } from "../tabs/index.ts";

const find = <T extends HTMLElement>(within: ParentNode, what: string) =>
  within.querySelector(what) as T;

/** How long the fields rest before the preview is drawn again, in ms. */
const REST = 220;

/** The words of an error that no sheet expects. */
const wordsOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// The product picture: a small one follows the fields, and Make puts the large one, or
// the animation, onto a card of the chat.
const productSheet = find<HTMLDialogElement>(document, "#product-sheet");
const productForm = find<HTMLFormElement>(document, "#product-form");
const productImage = find<HTMLImageElement>(productForm, ".product-stage img");
const productWait = find<HTMLElement>(productForm, ".product-wait");
const productState = find<HTMLElement>(productForm, ".product-status");
const productMake = find<HTMLButtonElement>(productForm, '[type="submit"]');
const turnField = find<HTMLInputElement>(productForm, '[name="turn"]');
const bestSide = find<HTMLButtonElement>(
  productForm,
  '[data-product="best-side"]',
);

/** What the last preview said of the design; null before the first. */
let shown: Shown | null = null;

/** The drawing that the fields were chosen for, which another starts afresh. */
const drawings = new ChosenDrawing();
let chosenFor: number | null = null;

/** Whether the picture is seen from its best side, as the slider wasn't moved. */
let fromBest = true;

let previews = 0;
let previewTimer: ReturnType<typeof setTimeout> | undefined;

/** Whether the sheet waits for its file, which then says how far it is. */
let making = false;

/** The approval sheet comes back once the picture is as the user wants it. */
let forApproval = false;

/** The order that both sheets are for, which fills the page in; null for the drawing alone. */
let orderOf: ApprovalStart | null = null;

const fieldValue = (form: HTMLFormElement, name: string) =>
  (
    form.elements.namedItem(name) as
      | HTMLInputElement
      | HTMLSelectElement
      | HTMLTextAreaElement
  ).value;

function productFields(): ProductFields {
  const value = (name: string) => fieldValue(productForm, name);
  return {
    kind: value("kind"),
    piece: value("piece"),
    body: value("body"),
    colour: value("colour"),
    stand: value("stand"),
    light: value("light"),
    side: value("side"),
    background: value("background"),
    shape: value("shape"),
    motion: value("motion") || "still",
    turn: fromBest ? "" : value("turn"),
  };
}

/** Shows the options that fit what the design is made into, and the fields that count for it. */
function showOptions() {
  const fields = productFields();
  const options = productOptions(fields, shown, text);
  for (const [name, html] of Object.entries(options)) {
    const select = productForm.elements.namedItem(name) as HTMLSelectElement;
    if (select.dataset.shown !== html) {
      select.innerHTML = html;
      select.dataset.shown = html;
    }
  }
  const counts = shown
    ? fieldsFor(shown.kind, shown.count, productFields(), shown.lying)
    : new Set<SomeField>();
  for (const row of productForm.querySelectorAll<HTMLElement>(
    ".product-field[data-field]",
  )) {
    const name = row.dataset.field as SomeField;
    if (SOME_FIELDS.includes(name)) {
      row.hidden = !counts.has(name);
    }
  }
  bestSide.disabled = fromBest;
  bestSide.textContent = fromBest
    ? text("product.turnAuto")
    : text("product.degrees", { degrees: turnField.value });
  bestSide.title = text("product.turnAuto");
}

async function showPreview() {
  previews += 1;
  const mine = previews;
  productWait.textContent = text("model3d.productMaking");
  productForm.dataset.waiting = "";
  try {
    const made = await window.app.productPreview(
      previewAsked(productFields(), shown),
    );
    if (mine !== previews) {
      return;
    }
    if ("error" in made) {
      productImage.hidden = true;
      productWait.textContent = made.error;
      productMake.disabled = true;
      return;
    }
    const before = shown;
    shown = made;
    productImage.src = made.picture;
    productImage.hidden = false;
    productWait.textContent = "";
    productMake.disabled = false;
    showOptions();
    // A background that doesn't fit goes back to the one that does by itself; what the
    // fields say of another kind than before counts from now on.
    if (before?.kind !== made.kind && before !== null) {
      queuePreview();
    }
  } catch (error) {
    keepProblem(error);
    if (mine === previews) {
      productImage.hidden = true;
      productWait.textContent = wordsOf(error);
    }
  } finally {
    if (mine === previews) {
      delete productForm.dataset.waiting;
    }
  }
}

function queuePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => void showPreview(), REST);
}

/** Another drawing starts with what it says itself. */
function startFields() {
  const drawing = drawings.of(currentTab, current);
  if (chosenFor !== drawing) {
    chosenFor = drawing;
    shown = null;
    fromBest = true;
    productForm.reset();
    for (const select of productForm.querySelectorAll("select")) {
      if (select.name !== "shape") {
        select.innerHTML = "";
        delete select.dataset.shown;
      }
    }
  }
  showOptions();
}

export function openProductSheet(order: ApprovalStart | null = null) {
  orderOf = order;
  startFields();
  productState.textContent = "";
  productImage.hidden = true;
  productSheet.showModal();
  void showPreview();
}

productForm.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement;
  if (field.name === "turn") {
    fromBest = false;
  }
  // The turn of one product says nothing of another.
  if (field.name === "kind") {
    fromBest = true;
    turnField.value = "0";
  }
  productState.textContent = "";
  showOptions();
  // The motion and the shape of a file change nothing that the small picture shows.
  if (field.name !== "motion") {
    queuePreview();
  }
});

bestSide.addEventListener("click", () => {
  fromBest = true;
  turnField.value = "0";
  showOptions();
  queuePreview();
});

/** Says in the sheet how far its animation is, while it waits for one. */
export function productProgress(line: string) {
  if (making) {
    productState.textContent = `${text("model3d.productMaking")} ${line}`;
  }
}

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (making) {
    return;
  }
  making = true;
  productMake.disabled = true;
  productState.textContent = text("model3d.productMaking");
  try {
    const made = await window.app.productPicture(
      productAsked(
        productFields(),
        shown,
        // The file of a drawing without a name takes that of what it shows.
        activeTabName.startsWith(text("window.untitled"))
          ? goodsName(shown?.kind ?? "piece", text, "product.title")
          : activeTabName.slice(0, 200),
        await windowRecordsMp4(),
      ),
    );
    productState.textContent =
      "error" in made
        ? made.error
        : text("model3d.productMade", { name: made.name });
  } catch (error) {
    keepProblem(error);
    productState.textContent = wordsOf(error);
  } finally {
    making = false;
    productMake.disabled = false;
  }
});

find(productForm, '[value="cancel"]').addEventListener("click", () =>
  productSheet.close(),
);

find(productForm, '[data-product="approve"]').addEventListener("click", () => {
  forApproval = false;
  productSheet.close();
  openApprovalSheet(orderOf);
});

productSheet.addEventListener("close", () => {
  clearTimeout(previewTimer);
  previews += 1;
  if (forApproval) {
    forApproval = false;
    openApprovalSheet(orderOf);
  }
});

// The page to approve: shown as it will be printed, beside its fields.
const approvalSheet = find<HTMLDialogElement>(document, "#approval-sheet");
const approvalForm = find<HTMLFormElement>(document, "#approval-form");
const approvalStage = find<HTMLElement>(approvalForm, ".approval-page");
const approvalWait = find<HTMLElement>(approvalForm, ".product-wait");
const approvalState = find<HTMLElement>(approvalForm, ".product-status");
const approvalWarning = find<HTMLElement>(approvalForm, ".approval-warning");
const approvalButtons = [
  find<HTMLButtonElement>(approvalForm, '[type="submit"]'),
  find<HTMLButtonElement>(approvalForm, '[data-approval="save"]'),
];

// The page has a style of its own, which the style of the window doesn't reach, nor it
// that of the window; as a sheet of rules, which the policy of the window allows.
const paper = approvalStage.attachShadow({ mode: "open" });
const paperRules = new CSSStyleSheet();
paperRules.replaceSync(
  `${APPROVAL_STYLE}
.paper { user-select: text; }
.sheet { box-shadow: 0 1px 5px rgb(0 0 0 / 35%); }
.sheet + .sheet { margin-top: 8mm; }`,
);
paper.adoptedStyleSheets = [paperRules];

/** The width of A4 in the pixels of a page, 96 an inch. */
const A4_WIDTH = 793.7;

let approvals = 0;
let approvalTimer: ReturnType<typeof setTimeout> | undefined;

function approvalFields(): ApprovalFields {
  const value = (name: string) => fieldValue(approvalForm, name);
  return {
    title: value("title"),
    language: value("language"),
    customer: value("customer"),
    quantity: value("quantity"),
    texts: value("texts"),
    price: value("price"),
    own: value("own"),
    due: value("due"),
    note: value("note"),
  };
}

/** What the page asks for: its fields, and the product as the sheet of the picture shows it. */
const approvalAsk = () =>
  approvalAsked(approvalFields(), goodsAsked(productFields(), shown));

/** The page as wide as its place, whatever the size of the window. */
function fitPage() {
  const page = paper.querySelector<HTMLElement>(".paper");
  if (page && approvalStage.clientWidth > 0) {
    page.style.setProperty(
      "zoom",
      String(Math.min(1, (approvalStage.clientWidth - 8) / A4_WIDTH)),
    );
  }
}

new ResizeObserver(fitPage).observe(approvalStage);

const ownPrice = find<HTMLInputElement>(approvalForm, '[name="own"]');

/** Says at the field of the price that it can't be read, and whether it can't. */
function refusesPrice(): boolean {
  const wrong = isPriceWrong(approvalFields());
  ownPrice.title = wrong
    ? text("orders.wrongPrice", { most: MAX_PRICE / 100 })
    : "";
  if (wrong) {
    ownPrice.setAttribute("aria-invalid", "true");
  } else {
    ownPrice.removeAttribute("aria-invalid");
  }
  return wrong;
}

async function showApproval() {
  approvals += 1;
  const mine = approvals;
  if (refusesPrice()) {
    // The page shows what it said before, and goes nowhere without its price.
    for (const button of approvalButtons) {
      button.disabled = true;
    }
    approvalWait.textContent = "";
    delete approvalForm.dataset.waiting;
    return;
  }
  approvalWait.textContent = text("approval.wait");
  approvalForm.dataset.waiting = "";
  const asked = approvalAsk();
  try {
    const made = await window.app.approval(asked);
    if (mine !== approvals) {
      return;
    }
    const failed = "error" in made;
    for (const button of approvalButtons) {
      button.disabled = failed;
    }
    if (failed) {
      paper.replaceChildren();
      approvalWait.textContent = made.error;
      approvalWarning.hidden = true;
      return;
    }
    approvalWait.textContent = "";
    const language = asked.language as Locale;
    paper.innerHTML = approvalBody(made.approval, language);
    (approvalForm.elements.namedItem("title") as HTMLInputElement).placeholder =
      made.approval.product;
    fitPage();
    const { open } = made.approval;
    const warnings = [
      ...(open.length > 0
        ? [
            text("approval.open", {
              names: open.map((name) => `{${name}}`).join(", "),
            }),
          ]
        : []),
      ...(made.needs.length > 0
        ? [text("approval.needs", { needs: made.needs.join("; ") })]
        : []),
      ...(made.quoted ? [quotedText(made.quoted, text)] : []),
    ];
    approvalWarning.textContent = warnings.join(" ");
    approvalWarning.hidden = warnings.length === 0;
  } catch (error) {
    keepProblem(error);
    if (mine === approvals) {
      paper.replaceChildren();
      approvalWait.textContent = text("approval.failed");
    }
  } finally {
    if (mine === approvals) {
      delete approvalForm.dataset.waiting;
    }
  }
}

/** Shows the price field where the user has a price of their own, and where the workshop is named. */
function showApprovalFields() {
  const { price } = approvalFields();
  find(approvalForm, '[data-field="own"]').hidden = price !== "own";
  find(approvalForm, ".unit").textContent = currencySign(settings.currency);
  find(approvalForm, ".approval-workshop").hidden =
    settings.workshopName !== "" || settings.workshopLogo !== "";
}

/** The drawing, and what its order said, that the fields of the page were typed for. */
let typedFor: string | null = null;

export function openApprovalSheet(order: ApprovalStart | null = null) {
  startFields();
  orderOf = order;
  const asked = JSON.stringify([chosenFor, order]);
  if (typedFor !== asked) {
    typedFor = asked;
    approvalForm.reset();
    const start: Partial<ApprovalFields> = {
      // A drawing without a name leaves the page to say what the product is.
      title: activeTabName.startsWith(text("window.untitled"))
        ? ""
        : activeTabName,
      language: locale,
      ...order,
    };
    for (const [name, value] of Object.entries(start)) {
      (approvalForm.elements.namedItem(name) as HTMLInputElement).value = value;
    }
  }
  approvalState.textContent = "";
  approvalWarning.hidden = true;
  showApprovalFields();
  approvalSheet.showModal();
  void showApproval();
}

approvalForm.addEventListener("input", () => {
  approvalState.textContent = "";
  showApprovalFields();
  clearTimeout(approvalTimer);
  approvalTimer = setTimeout(() => void showApproval(), REST);
});

find(approvalForm, '[value="cancel"]').addEventListener("click", () =>
  approvalSheet.close(),
);

find(approvalForm, '[data-approval="picture"]').addEventListener(
  "click",
  () => {
    approvalSheet.close();
    openProductSheet(orderOf);
    forApproval = true;
  },
);

approvalSheet.addEventListener("close", () => {
  clearTimeout(approvalTimer);
  approvals += 1;
});

async function saveApproval(format: "pdf" | "jpeg") {
  if (refusesPrice()) {
    return;
  }
  for (const button of approvalButtons) {
    button.disabled = true;
  }
  approvalState.textContent = "";
  try {
    const saved = await window.app.approvalSave(approvalAsk(), format);
    if (saved) {
      approvalState.textContent =
        "name" in saved
          ? text("quote.saved", { name: saved.name })
          : text("approval.notSaved", { why: saved.problem });
    }
  } catch (error) {
    keepProblem(error);
    approvalState.textContent = text("approval.failed");
  } finally {
    for (const button of approvalButtons) {
      button.disabled = false;
    }
  }
}

approvalForm.addEventListener("submit", (event) => {
  // The sheet stays open, and says where the file went.
  event.preventDefault();
  void saveApproval("pdf");
});

find(approvalForm, '[data-approval="save"]').addEventListener(
  "click",
  () => void saveApproval("jpeg"),
);
