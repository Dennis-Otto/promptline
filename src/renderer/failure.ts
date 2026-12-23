/**
 * A failure of the page as it starts, such as a system whose WebGL CanvasKit can't
 * use: the window says what went wrong instead of staying empty, and the page is
 * marked with the reason, which the end-to-end test reports. A failure later on, such
 * as a file that the main process couldn't read, takes nothing from the canvas: a note
 * says it, which goes again.
 */

import { type Locale, textOf } from "../shared/i18n.ts";

/** The reason of a failure as text, whatever was thrown. */
export function failureMessage(reason: unknown): string {
  if (reason instanceof Error) {
    return reason.message;
  }
  return typeof reason === "string" && reason ? reason : String(reason);
}

/** How long the note of a failure stays, in ms. */
export const LATER_SHOWN = 15_000;

/** The reason without the words of Electron around one of the main process. */
export function plainReason(reason: unknown): string {
  return failureMessage(reason).replace(
    /^Error invoking remote method '[^']*': (?:\w*Error: )?/,
    "",
  );
}

/**
 * Shows a failure of the window that drew already in a note, in place of the note
 * before, until a click on its button or a while later; the canvas stays to be used.
 */
export function showLaterFailure(
  root: Pick<globalThis.Document, "body" | "createElement" | "querySelector">,
  reason: unknown,
  locale: Locale = "en",
  later: (go: () => void, ms: number) => unknown = setTimeout,
): void {
  const text = textOf(locale);
  root.querySelector(".later-failure")?.remove();
  const note = root.createElement("p");
  note.className = "later-failure";
  note.setAttribute("role", "alert");
  note.textContent = text("failure.later", { reason: plainReason(reason) });
  const close = root.createElement("button");
  close.type = "button";
  close.className = "later-failure-close";
  close.textContent = text("failure.close");
  close.addEventListener("click", () => note.remove());
  note.append(close);
  root.body.append(note);
  later(() => note.remove(), LATER_SHOWN);
}

/** Shows the failure in the window, once, and marks the body with its reason. */
export function showFailure(
  root: Pick<globalThis.Document, "body" | "createElement">,
  reason: unknown,
  locale: Locale = "en",
): void {
  const message = failureMessage(reason);
  if (root.body.dataset.failure !== undefined) {
    return;
  }
  root.body.dataset.failure = message;
  const notice = root.createElement("p");
  notice.className = "start-failure";
  notice.setAttribute("role", "alert");
  notice.textContent = textOf(locale)("failure.canvas", { reason: message });
  root.body.append(notice);
}
