/**
 * Says beside a field or a button why it refused, where no line of its own says so, as in
 * the layers and below the buttons of the inspector. Each marks itself with `aria-invalid`
 * and puts the reason into its tooltip, which nobody sees who doesn't rest the pointer on
 * it: this watches for the mark and shows the words, for a screen reader too, until the
 * field takes a value, is drawn anew or goes away. The end-to-end test runs it.
 */
import { notePlace } from "../field-note.ts";

const note = document.createElement("div");
note.id = "field-note";
note.className = "glass";
note.popover = "manual";
note.setAttribute("role", "alert");

/** The field that the note belongs to. */
let about: HTMLElement | null = null;

// A field that takes a value, that a redraw replaced or whose sheet closed needs the note no
// more; one drawn anew that is still refused marks itself again.
const watch = new MutationObserver(() => {
  if (!refused(about)) {
    hide();
  }
});

function hide() {
  watch.disconnect();
  about?.removeAttribute("aria-errormessage");
  about = null;
  note.remove();
}

function place(field: HTMLElement) {
  const panel =
    field.closest<HTMLElement>("dialog, #sidebar, #device-test") ?? field;
  const { left, top, side } = notePlace(
    field.getBoundingClientRect(),
    panel.getBoundingClientRect(),
    { width: note.offsetWidth, height: note.offsetHeight },
    { width: innerWidth, height: innerHeight },
  );
  note.style.left = `${left}px`;
  note.style.top = `${top}px`;
  note.dataset.side = side;
}

function show(field: HTMLElement) {
  hide();
  about = field;
  // Within an open sheet, beside which everything else is out of reach.
  (field.closest("dialog[open]") ?? document.body).append(note);
  note.textContent = field.title;
  field.setAttribute("aria-errormessage", note.id);
  note.showPopover();
  place(field);
  watch.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-invalid", "open", "hidden"],
  });
}

/** Whether a field stands there refused, with why. */
function refused(field: Element | null): field is HTMLElement {
  return (
    field instanceof HTMLElement &&
    field.isConnected &&
    field.getAttribute("aria-invalid") === "true" &&
    field.title !== "" &&
    field.checkVisibility() &&
    // The fields of the inspector have their line below them, a sheet one of its own.
    !field.matches("#panel-inspector .field input") &&
    !field.closest("form")?.querySelector(".refusal:not([hidden])")
  );
}

/** Watches the window for what refuses, from now on. */
export function watchRefusals(): void {
  new MutationObserver((changes) => {
    const field = changes
      .map((change) => change.target as Element)
      .find((each) => each !== about && refused(each));
    if (field) {
      show(field as HTMLElement);
    }
  }).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-invalid"],
  });

  addEventListener("resize", () => about && place(about));
  document.addEventListener("scroll", () => about && place(about), true);
  document.addEventListener("input", (event) => {
    // The next value is being typed.
    if (event.target === about) {
      hide();
    }
  });
}
