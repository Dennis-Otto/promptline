/**
 * A quiet note at the lower edge of the canvas that says why something didn't happen: the
 * drawing refused a step, what was clicked is locked, or there is no layer to draw on. It
 * goes by itself, takes no focus, and has one button at most, which does what helps. The
 * end-to-end test runs it.
 */
import { X } from "lucide";
import { text } from "../language.ts";
import { iconSvg } from "../layers.ts";

/** How long a note shows, in ms: long enough to read two lines, and to reach its button. */
const SHOWN = 9_000;

/** What the button of a note does. */
export interface NoteAction {
  readonly label: string;
  readonly run: () => void;
}

const note = document.createElement("div");
note.id = "canvas-note";
note.className = "glass";
note.hidden = true;
document.body.append(note);

let leaving: ReturnType<typeof setTimeout> | undefined;

/** Takes the note away. */
export function hideNote(): void {
  clearTimeout(leaving);
  note.hidden = true;
}

function leaveSoon() {
  clearTimeout(leaving);
  leaving = setTimeout(hideNote, SHOWN);
}

/** The words that the note shows now, by an object of their own, so that who said them can take them back. */
let shown: object = {};

/** Shows a note in place of the last one, for a while; what it returns takes this one away again, and no later one. */
export function showNote(words: string, action?: NoteAction): () => void {
  const said = document.createElement("span");
  said.textContent = words;
  shown = said;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "canvas-note-button canvas-note-close";
  close.setAttribute("aria-label", text("note.close"));
  close.title = text("note.close");
  close.innerHTML = iconSvg(X).replace(
    'width="24" height="24"',
    'width="14" height="14"',
  );
  close.addEventListener("click", hideNote);
  const helps = document.createElement("button");
  if (action) {
    helps.type = "button";
    helps.className = "canvas-note-button canvas-note-action";
    helps.textContent = action.label;
    helps.addEventListener("click", () => {
      hideNote();
      action.run();
    });
  }
  note.replaceChildren(said, ...(action ? [helps] : []), close);
  note.hidden = false;
  leaveSoon();
  return () => {
    if (shown === said) {
      hideNote();
    }
  };
}

// Whoever is on it reads or is about to press its button: it stays that long.
note.addEventListener("pointerenter", () => clearTimeout(leaving));
note.addEventListener("pointerleave", leaveSoon);
note.addEventListener("focusin", () => clearTimeout(leaving));
note.addEventListener("focusout", leaveSoon);
