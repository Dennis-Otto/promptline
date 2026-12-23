// The sheet that edits an assembly guide, wired to the page; guide-editor.ts is what it
// works out. The browser alone runs it, so the end-to-end test covers it.
import type {
  GuidePictureChoice,
  GuidePictureRef,
} from "../../main/guide-edit.ts";
import { askPage } from "../alerts/index.ts";
import {
  changedGuide,
  coverHtml,
  draftOf,
  type EditorGuide,
  editorOf,
  editorRefusals,
  editRefusalText,
  movedStep,
  ordered,
  outdatedText,
  type Picking,
  picked,
  pickerHtml,
  pictureUrlOf,
  stepDropPlace,
  stepsHtml,
  typed,
  unpictured,
  updatedText,
  withNewStep,
  withoutStep,
} from "../guide-editor.ts";
import { text } from "../language.ts";

// An assembly guide edited by hand, from Edit on its card: the title, the cover, and
// each step's words, notes and pictures, which come from the pictures of the chat;
// the steps dragged by their handles, or moved by the arrow keys on them, added and
// deleted. Save makes a new version of the PDF by the rules of make_assembly_guide:
// the sheet says why it can't, as the main process does. docs/mcp.md
const guideEditor = document.querySelector(
  "#guide-editor",
) as HTMLDialogElement;
const guideForm = guideEditor.querySelector(
  ".guide-edit-form",
) as HTMLFormElement;
const guideTitle = guideForm.querySelector(
  'input[name="title"]',
) as HTMLInputElement;
const guideList = guideEditor.querySelector(".guide-edit-list") as HTMLElement;
const guideCover = guideEditor.querySelector(
  ".guide-edit-cover-slot",
) as HTMLElement;
const guidePicker = guideEditor.querySelector(".guide-picker") as HTMLElement;
const guideRefused = guideEditor.querySelector(
  ".guide-edit-refused",
) as HTMLElement;
const guideOutdated = guideEditor.querySelector(
  ".guide-edit-outdated",
) as HTMLElement;
const guideUpdated = guideEditor.querySelector(
  ".guide-edit-updated",
) as HTMLElement;
const guideUpdate = guideEditor.querySelector(
  ".guide-edit-update",
) as HTMLButtonElement;
const guideSave = guideEditor.querySelector(
  ".guide-edit-save",
) as HTMLButtonElement;
let guideEdited: EditorGuide | null = null;
/** The guide as the editor opened with it. */
let guideOpened: EditorGuide | null = null;
/** The pictures of the guide edited by their names, and those of the chat to choose from. */
let guideUrls: Readonly<Record<string, string>> = {};
let guideChoices: readonly GuidePictureChoice[] = [];
let guidePicking: Picking | null = null;
const guideUrl = (picture: GuidePictureRef) =>
  pictureUrlOf(picture, guideUrls, guideChoices);
function showGuideEditor() {
  if (!guideEdited) {
    return;
  }
  guideCover.innerHTML = coverHtml(guideEdited, guideUrl, text);
  guideList.innerHTML = stepsHtml(guideEdited, guideUrl, text);
  guideEditor.dataset.steps = String(guideEdited.steps.length);
}
function guideSaid(message: string | null) {
  guideRefused.hidden = message === null;
  guideRefused.textContent = message ?? "";
}
export async function editGuide(file: string, button: HTMLButtonElement) {
  button.disabled = true;
  try {
    if (await openGuide(file)) {
      guideUpdated.hidden = true;
      guideEditor.showModal();
      return;
    }
    button.title = text("guide.gone");
    button.dataset.done = "gone";
  } finally {
    button.disabled = false;
  }
}
/** Reads a guide into the editor; false where its files are gone. */
async function openGuide(file: string): Promise<boolean> {
  const [read, choices] = await Promise.all([
    window.app.guideRead(file),
    window.app.guidePictures(),
  ]);
  if (!read) {
    return false;
  }
  guideOpened = editorOf(file, read.source);
  guideEdited = guideOpened;
  guideUrls = read.pictures;
  guideChoices = choices;
  guidePicking = null;
  guideTitle.value = guideEdited.title;
  guidePicker.hidden = true;
  guideSaid(null);
  const outdated = outdatedText(read.changed, text);
  guideOutdated.hidden = outdated === null;
  guideOutdated.textContent = outdated;
  showGuideEditor();
  return true;
}
/** The place of the step of an element of the list, from 0; -1 for none. */
function guideStepOf(element: Element): number {
  const row = element.closest<HTMLElement>(".guide-edit-step");
  return row
    ? [...guideList.querySelectorAll(".guide-edit-step")].indexOf(row)
    : -1;
}
function openGuidePicker(picking: Picking) {
  if (!guideEdited) {
    return;
  }
  guidePicking = picking;
  guidePicker.innerHTML = pickerHtml(
    guideChoices,
    picking,
    guideEdited,
    guideUrl,
    text,
  );
  guidePicker.hidden = false;
  guidePicker.querySelector<HTMLButtonElement>(".guide-pick")?.focus();
}
guideTitle.addEventListener("input", () => {
  if (guideEdited) {
    guideEdited = { ...guideEdited, title: guideTitle.value };
  }
});
guideList.addEventListener("input", (event) => {
  const field = event.target as HTMLInputElement | HTMLTextAreaElement;
  const step = guideStepOf(field);
  if (
    guideEdited &&
    step >= 0 &&
    (field.name === "text" || field.name === "tip" || field.name === "warning")
  ) {
    guideEdited = typed(guideEdited, step, field.name, field.value);
  }
});
guideList.addEventListener("click", (event) => {
  const target = event.target as Element;
  const step = guideStepOf(target);
  if (!guideEdited) {
    return;
  }
  const swap = target.closest<HTMLElement>("[data-swap]");
  const remove = target.closest<HTMLElement>("[data-remove]");
  if (swap) {
    openGuidePicker({ kind: "swap", step, at: Number(swap.dataset.swap) });
  } else if (target.closest(".guide-edit-add-picture")) {
    openGuidePicker({ kind: "add", step });
  } else if (remove) {
    guideEdited = unpictured(guideEdited, step, Number(remove.dataset.remove));
    showGuideEditor();
  } else if (target.closest(".guide-edit-delete")) {
    guideEdited = withoutStep(guideEdited, step);
    showGuideEditor();
  } else if (target.closest(".guide-edit-add-step")) {
    guideEdited = withNewStep(guideEdited);
    showGuideEditor();
    guideList
      .querySelector<HTMLTextAreaElement>(
        ".guide-edit-step:last-child textarea",
      )
      ?.focus();
  }
});
guideCover.addEventListener("click", () => openGuidePicker({ kind: "cover" }));
guidePicker.addEventListener("click", (event) => {
  const pick = (event.target as Element).closest<HTMLElement>(".guide-pick");
  if (!(pick && guideEdited && guidePicking)) {
    return;
  }
  const choice = guideChoices[Number(pick.dataset.pick)];
  guideEdited = picked(
    guideEdited,
    guidePicking,
    pick.dataset.design ? null : choice ? { file: choice.file } : null,
  );
  guidePicking = null;
  guidePicker.hidden = true;
  showGuideEditor();
});
// A step goes up or down by the arrow keys on its handle, as a drag would move it.
guideList.addEventListener("keydown", (event) => {
  const handle = (event.target as Element).closest(".guide-edit-handle");
  const step = guideStepOf(event.target as Element);
  const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
  if (!(handle && guideEdited && by)) {
    return;
  }
  event.preventDefault();
  guideEdited = movedStep(guideEdited, step, step + by);
  showGuideEditor();
  guideList
    .querySelectorAll<HTMLButtonElement>(".guide-edit-handle")
    [Math.min(Math.max(step + by, 0), guideEdited.steps.length - 1)]?.focus();
});
// A step dragged by its handle: it moves in the list as the pointer passes the middle
// of another, and the order is taken when it lets go.
let guideDragged: HTMLElement | null = null;
guideList.addEventListener("pointerdown", (event) => {
  const handle = (event.target as Element).closest<HTMLElement>(
    ".guide-edit-handle",
  );
  const row = handle?.closest<HTMLElement>(".guide-edit-step");
  if (!(handle && row) || event.button !== 0) {
    return;
  }
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  guideDragged = row;
  row.classList.add("dragging");
});
guideList.addEventListener("pointermove", (event) => {
  const row = guideDragged;
  if (!row) {
    return;
  }
  const others = [
    ...guideList.querySelectorAll<HTMLElement>(".guide-edit-step"),
  ].filter((each) => each !== row);
  const place = stepDropPlace(
    others.map((each) => {
      const box = each.getBoundingClientRect();
      return box.top + box.height / 2;
    }),
    event.clientY,
  );
  const before = others[place] ?? null;
  if (row.nextElementSibling !== before) {
    row.parentElement?.insertBefore(row, before);
  }
});
function guideDropped() {
  const row = guideDragged;
  guideDragged = null;
  if (!(row && guideEdited)) {
    return;
  }
  row.classList.remove("dragging");
  guideEdited = ordered(
    guideEdited,
    [...guideList.querySelectorAll<HTMLElement>(".guide-edit-step")].map(
      (each) => Number(each.dataset.id),
    ),
  );
  showGuideEditor();
}
guideList.addEventListener("pointerup", guideDropped);
guideList.addEventListener("pointercancel", guideDropped);
/** Closes the editor, once the user agrees to lose what was changed in it. */
async function leaveGuide() {
  if (
    !(guideOpened && guideEdited && changedGuide(guideOpened, guideEdited)) ||
    (await askPage(
      text("guide.leave"),
      text("guide.leaveDetail"),
      text("guide.leaveAct"),
    ))
  ) {
    guideEditor.close();
  }
}
guideEditor
  .querySelector(".guide-edit-cancel")
  ?.addEventListener("click", () => void leaveGuide());
// Escape closes the picker first, then the sheet. By its key, as the browser closes a
// sheet by a second Escape whatever the page says to its event cancel.
guideEditor.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }
  event.preventDefault();
  if (guidePicker.hidden) {
    void leaveGuide();
  } else {
    guidePicker.hidden = true;
    guidePicking = null;
  }
});
// Brings the guide, with what was changed in the editor, to the design of now: a new
// version of it, which the editor then shows with what is left to do.
guideUpdate.addEventListener("click", () => {
  if (!guideEdited) {
    return;
  }
  guideUpdate.disabled = true;
  guideSave.disabled = true;
  guideUpdate.textContent = text("guide.updating");
  void window.app
    .guideUpdate(draftOf(guideEdited))
    .then(
      async (made) => {
        if (!("file" in made)) {
          guideSaid(editRefusalText(made.refused, text));
        } else if (await openGuide(made.file)) {
          guideUpdated.textContent = updatedText(made, text);
          guideUpdated.hidden = false;
        }
      },
      () => guideSaid(text("guide.refusedFailed")),
    )
    .finally(() => {
      guideUpdate.disabled = false;
      guideSave.disabled = false;
      guideUpdate.textContent = text("guide.update");
    });
});
guideForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!guideEdited) {
    return;
  }
  const refused = editorRefusals(guideEdited);
  if (refused.length > 0) {
    guideSaid(editRefusalText(refused, text));
    return;
  }
  guideSave.disabled = true;
  guideSave.textContent = text("guide.saving");
  void window.app
    .guideSave(draftOf(guideEdited))
    .then(
      (saved) => {
        if ("file" in saved) {
          guideEditor.close();
        } else {
          guideSaid(editRefusalText(saved.refused, text));
        }
      },
      () => guideSaid(text("guide.refusedFailed")),
    )
    .finally(() => {
      guideSave.disabled = false;
      guideSave.textContent = text("guide.save");
    });
});
