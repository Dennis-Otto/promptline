/**
 * The sheet of the user's blanks: the list, a click on which takes one, and the form of
 * one; and the blanks that the start page shows.
 */

import {
  type BlankRecord,
  MAX_BLANK_PHOTO,
} from "../../../shared/blanks/blank-record.ts";
import {
  blankOfDocument,
  shapeOfObjects,
} from "../../../shared/blanks/use-blank.ts";
import {
  CRYSTAL_BLOCKS,
  CRYSTAL_DEFAULTS,
  type CrystalBlock,
} from "../../../shared/document/crystal.ts";
import { blankOn } from "../../../shared/document/document-blank.ts";
import { webLink } from "../../../shared/web-address.ts";
import { askPage } from "../../alerts/index.ts";
import { blankPicture } from "../../blank-picture.ts";
import {
  type BlankDraft,
  blankDraftOf,
  blankFields,
  blankFormHtml,
  blankKindHtml,
  blankListHtml,
  blankPreview,
  blankTilesHtml,
  readBlankForm,
} from "../../blank-sheet.ts";
import { locale, text } from "../../language.ts";
import { oneAtATime } from "../../one-at-a-time.ts";
import { stillThere } from "../../tools/select.ts";
import {
  blanks,
  current,
  library,
  selection,
  setBlanks,
  setStartShown,
  settings,
} from "../state/index.ts";
import { repaint } from "../view/index.ts";

const blankSheet = document.querySelector("#blank-sheet") as HTMLDialogElement;

const blankTitle = blankSheet.querySelector("h2") as HTMLElement;

const blankForm = document.querySelector("#blank-form") as HTMLFormElement;

const blankPhoto = document.querySelector("#blank-photo") as HTMLInputElement;

// The blank of the form as it was last drawn, with what no field of it shows, such as its
// photo and its outline; null while the list shows.
let draft: BlankDraft | null = null;

/** The longest side of the photo of a blank in pixels. */
const PHOTO_PIXELS = 240;

/** What the fields that go by the kind of a blank take from the page. */
const offer = () => ({
  library: library.materials,
  machines: settings.machines,
  currency: settings.currency,
  selected: current ? stillThere(current, selection).length > 0 : false,
});

/** Opens the sheet with the blanks, or with the form of one made of what the drawing is set to. */
export async function openBlankSheet(first: "list" | "current" = "list") {
  setBlanks(await window.app.blanks());
  if (first === "current") {
    openDraft(ofDrawing());
  } else {
    showList();
  }
  if (!blankSheet.open) {
    blankSheet.showModal();
  }
  focusFirst();
}

function focusFirst() {
  blankForm
    .querySelector<HTMLElement>(
      draft
        ? 'input[name="name"]'
        : '.blank-take, input[name="blank-find"]:not([hidden]), [data-blank-act="new"]',
    )
    ?.focus();
}

/** Says why not below the blanks or the fields; nothing clears it. */
function refuse(why: string) {
  const refusal = blankForm.querySelector(".refusal") as HTMLElement;
  refusal.textContent = why;
  refusal.hidden = why === "";
  if (why) {
    refusal.scrollIntoView({ block: "nearest" });
  }
}

/** Shows the list, a search kept as it was typed. */
function showList() {
  draft = null;
  blankTitle.textContent = text("blanks.title");
  blankForm.innerHTML = blankListHtml(blanks.length, locale);
  showTiles();
}

function showTiles() {
  const typed =
    blankForm.querySelector<HTMLInputElement>('input[name="blank-find"]')
      ?.value ?? "";
  (blankForm.querySelector(".blank-grid") as HTMLElement).innerHTML =
    blankTilesHtml(
      blanks,
      typed,
      locale,
      (current && blankOn(current)?.id) ?? null,
    );
}

/** What the drawing is set to, as a blank to keep; a flat piece without a drawing. */
function ofDrawing(): BlankDraft {
  return current
    ? (blankOfDocument(current, library.materials) as BlankDraft)
    : { kind: "flat" };
}

function openDraft(from: BlankDraft) {
  draft = from;
  blankTitle.textContent = text(from.id ? "blanks.formEdit" : "blanks.formNew");
  blankForm.innerHTML = blankFormHtml(from, locale, offer());
  showPicture();
}

/** The fields as they are now, taken into the draft. */
function readDraft(): BlankDraft {
  draft = blankDraftOf(
    blankFields(
      new FormData(blankForm) as Iterable<[string, FormDataEntryValue]>,
    ),
    draft as BlankDraft,
  );
  return draft;
}

/** The small drawing of the blank of the form, as far as it is known. */
function showPicture() {
  const shown = blankPreview(draft as BlankDraft);
  (blankForm.querySelector(".blank-shown") as HTMLElement).innerHTML = shown
    ? blankPicture(shown)
    : "";
}

/** Draws the fields that go by the kind anew, as after another kind or another outline. */
function showKind() {
  (blankForm.querySelector(".blank-by-kind") as HTMLElement).innerHTML =
    blankKindHtml(draft as BlankDraft, locale, offer());
  showPicture();
}

/** Changes what no field of the form shows, and draws what shows it. */
function setDraft(patch: Partial<BlankDraft>) {
  draft = { ...readDraft(), ...patch };
  showKind();
}

/** Takes the outline of a blank, or of where it takes print, from what is selected. */
function takeShape(part: "outline" | "area") {
  const ids = current ? stillThere(current, selection) : [];
  if (!current || ids.length === 0) {
    return;
  }
  try {
    const { shape, width, height } = shapeOfObjects(
      current,
      ids,
      part === "outline" ? "corner" : "artboard",
    );
    setDraft(
      part === "outline" ? { outline: shape, width, height } : { area: shape },
    );
    refuse("");
  } catch {
    refuse(text("blanks.refused.shape"));
  }
}

/** A photo as the small JPEG that a blank keeps; null for a picture that the page can't read. */
async function smallPhoto(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      PHOTO_PIXELS / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const url = canvas.toDataURL("image/jpeg", 0.8);
    return url.length > MAX_BLANK_PHOTO ? null : url;
  } catch {
    return null;
  }
}

const save = oneAtATime(async () => {
  const kept = readBlankForm(
    blankFields(
      new FormData(blankForm) as Iterable<[string, FormDataEntryValue]>,
    ),
    draft as BlankDraft,
    blanks,
    library.materials,
    locale,
  );
  if (typeof kept === "string") {
    refuse(kept);
    return;
  }
  const { id, ...rest } = kept;
  const saved = await window.app.saveBlank(draft?.id ? kept : rest);
  if ("refused" in saved) {
    refuse(saved.refused);
    return;
  }
  setBlanks(await window.app.blanks());
  showList();
  blankForm.querySelector<HTMLElement>(`[data-blank="${saved.id}"]`)?.focus();
});

/** Deletes a blank once the user agrees, as nothing brings it back. */
async function remove(blank: BlankRecord) {
  if (
    await askPage(
      text("materials.deleteAsk", { name: blank.name }),
      text("blanks.deleteDetail"),
      text("materials.delete"),
    )
  ) {
    await window.app.deleteBlank(blank.id);
    setBlanks(await window.app.blanks());
    showList();
    focusFirst();
  }
}

/** Takes a blank for the drawing that shows, or for a new one. */
export async function takeBlank(id: string, fresh: boolean) {
  if (await window.app.takeBlank(id, fresh)) {
    blankSheet.close();
  }
}

/** What the buttons of the list and of the form do. */
function act(what: string) {
  if (what === "close") {
    blankSheet.close();
  } else if (what === "new") {
    openDraft({ kind: "flat" });
    focusFirst();
  } else if (what === "save-current") {
    openDraft(ofDrawing());
    focusFirst();
  } else if (what === "back") {
    showList();
    focusFirst();
  } else if (what === "take-outline") {
    takeShape("outline");
  } else if (what === "take-area") {
    takeShape("area");
  } else if (what === "drop-outline") {
    setDraft({ outline: undefined });
  } else if (what === "drop-area") {
    setDraft({ area: undefined });
  } else if (what === "photo") {
    blankPhoto.click();
  } else if (what === "photo-away") {
    setPhoto(undefined);
  } else if (what === "open-link") {
    const link = webLink(readDraft().link);
    refuse(link ? "" : text("blanks.refused.link"));
    if (link) {
      void window.app.openLink(link.address);
    }
  }
}

function setPhoto(photo: string | undefined) {
  draft = { ...readDraft(), photo };
  (
    blankForm.querySelector('[data-blank-act="photo-away"]') as HTMLElement
  ).hidden = !photo;
  showPicture();
}

/** Fills in one of the usual blocks of crystal. */
function takeUsual(name: CrystalBlock) {
  const [width, height, depth, shape] = CRYSTAL_BLOCKS[name];
  setDraft({
    width,
    height,
    crystal: { ...CRYSTAL_DEFAULTS, ...draft?.crystal, depth, shape },
  });
}

blankForm.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const what =
    target.closest<HTMLElement>("[data-blank-act]")?.dataset.blankAct;
  const taken = target.closest<HTMLElement>("[data-blank]")?.dataset.blank;
  const usual =
    target.closest<HTMLElement>("[data-blank-usual]")?.dataset.blankUsual;
  const found = (id: string | undefined) =>
    blanks.find((each) => each.id === id);
  const edited = found(
    target.closest<HTMLElement>("[data-blank-edit]")?.dataset.blankEdit,
  );
  const copied = found(
    target.closest<HTMLElement>("[data-blank-copy]")?.dataset.blankCopy,
  );
  const deleted = found(
    target.closest<HTMLElement>("[data-blank-delete]")?.dataset.blankDelete,
  );
  if (what && what !== "save") {
    act(what);
  } else if (taken) {
    const into = new FormData(blankForm).get("blank-into");
    void takeBlank(taken, into === "new");
  } else if (usual) {
    takeUsual(usual as CrystalBlock);
  } else if (edited) {
    openDraft(edited);
    focusFirst();
  } else if (copied) {
    const { id: _, ...rest } = copied;
    openDraft({ ...rest, name: text("blanks.copyOf", { name: copied.name }) });
    focusFirst();
  } else if (deleted) {
    void remove(deleted);
  }
});

blankForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (draft) {
    void save();
  }
});

blankForm.addEventListener("input", (event) => {
  const { name } = event.target as HTMLInputElement;
  refuse("");
  if (name === "blank-find") {
    showTiles();
  } else if (draft && name !== "kind") {
    readDraft();
    showPicture();
  }
});

blankForm.addEventListener("change", (event) => {
  if ((event.target as HTMLSelectElement).name === "kind") {
    readDraft();
    showKind();
  }
});

// Escape in the form goes back to the list; there, it closes the sheet.
blankSheet.addEventListener("cancel", (event) => {
  if (draft && event.target === blankSheet) {
    event.preventDefault();
    showList();
    focusFirst();
  }
});

blankPhoto.addEventListener("change", async () => {
  const [file] = blankPhoto.files ?? [];
  blankPhoto.value = "";
  if (!(file && draft)) {
    return;
  }
  const photo = await smallPhoto(file);
  refuse(photo ? "" : text("blanks.refused.photo"));
  if (photo && draft) {
    setPhoto(photo);
  }
});

export function wireBlanks(): void {
  const take = (listed: BlankRecord[]) => {
    setBlanks(listed);
    setStartShown(false);
    repaint();
    // What is typed into the form of one stays.
    if (blankSheet.open && !draft) {
      showList();
    }
  };
  void window.app.blanks().then(take);
  // An agent, or another computer that shares the library, changed them.
  window.app.onBlanksChanged(take);
}
