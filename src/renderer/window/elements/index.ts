/**
 * The elements of the page that several parts of the window read, and the notes that it
 * says beside the canvas.
 */

import { Announcer } from "../../announcer.ts";
import { type NoteAction, showNote } from "../../canvas-note/index.ts";
import { watchRefusals } from "../../field-note/index.ts";
import { PanelPress } from "../../panel-redraw.ts";

export const canvas = document.querySelector("#canvas") as HTMLCanvasElement;

/** What a screen reader says of the chat and of the bars over the canvas, line by line. */
export const announcer = new Announcer<HTMLElement>(
  document.querySelector("#chat-status") as HTMLElement,
  () => document.createElement("div"),
);

/** A press on the inspector or the layers, whose redraws wait for its click. */
export const panelPress = new PanelPress();

/**
 * Shows the values of the selection in the inspector. A control with the focus keeps it,
 * and a field that the user is typing in keeps what they typed (panel-redraw.ts).
 */
export const inspector = document.querySelector(
  "#panel-inspector",
) as HTMLElement;

/** The tools that put something new onto a layer. */
export const DRAWS: ReadonlySet<string> = new Set([
  "pen",
  "rectangle",
  "ellipse",
  "text",
]);

/**
 * Says at the lower edge of the canvas why something didn't happen, to a screen reader too;
 * what it returns takes the note away, once what it says isn't so any more.
 */
export function note(words: string, action?: NoteAction): () => void {
  const away = showNote(words, action);
  announcer.say(words);
  return away;
}

/** Plays an animation of the CSS once, by its class, again where it played before. */
export function animate(element: Element, name: string) {
  // Without motion no animation comes, nor its end, which would take the listener off.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  element.classList.remove(name);
  // Read the layout, so that the class takes again.
  void (element as HTMLElement).offsetWidth;
  element.classList.add(name);
  // Its own animation ends it, not one of what lies within, whose end bubbles up.
  const ended = (event: Event) => {
    if (event.target === element) {
      element.classList.remove(name);
      element.removeEventListener("animationend", ended);
    }
  };
  element.addEventListener("animationend", ended);
}

// The chat: a message goes to the agent, and each of its events shows as it comes.
export const messages = document.querySelector("#messages") as HTMLOListElement;

export const composer = document.querySelector(".composer") as HTMLFormElement;

export const input = composer.querySelector(
  'textarea[name="prompt"]',
) as HTMLTextAreaElement;

// The pictures and PDFs that the chat made, in a sheet of their own, the newest first:
// a picture large on a click, with the others beside it, to download or to show in
// the chat; a PDF opens in the program of the system; each downloads from its tile.
export const mediaSheet = document.querySelector(
  "#media-sheet",
) as HTMLDialogElement;

export const mediaBody = mediaSheet.querySelector(".media-body") as HTMLElement;

// The settings: the grid of the status bar starts as they say, and the sheet changes
// them; each change goes to the main process, which checks and keeps it, and the
// canvas takes it up at once.
export const settingsSheet = document.querySelector(
  "#settings",
) as HTMLDialogElement;

// The sheet of the user's xTool devices: the list of the X1 and the C1, each chosen to
// set the drawing up for it, paired by its button or removed. Below it, what the device
// chosen does. The X1: its photo of the bed under the drawing as one step, and the test
// cross that aligns its camera. The C1: its last scan of the mat.
export const laserSheet = document.querySelector(
  "#laser-sheet",
) as HTMLDialogElement;

export const laserForm = document.querySelector(
  "#laser-form",
) as HTMLFormElement;

export function wireElements(): void {
  watchRefusals();
}
