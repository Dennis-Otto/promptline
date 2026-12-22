/**
 * Whether a call of a tool is still asked for as it changes the drawing: a tool may wait
 * for minutes, such as for shapes that the window combines, and the user may press Stop
 * or go on with another drawing meanwhile. The history is one for all the tabs, so that
 * a late step went into the project of the other tab, whose objects have the same ids.
 */
import type { History } from "../../shared/document/history.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  type Picture,
} from "../../shared/document/model.ts";

/** What a call was asked with: who still waits for it, and the drawing that it is of. */
export interface Asked {
  readonly history: Pick<History, "drawing">;
  /** Aborted once whoever asked is gone, as after Stop; a call without one has nobody who goes. */
  readonly signal?: AbortSignal | undefined;
  /** The drawing that the history held as the call began, of History.drawing; any without it. */
  readonly drawing?: object | undefined;
}

/** A workspace as a call that begins now gets it, until the signal is aborted. */
export function askedNow<Space extends Asked>(
  workspace: Space,
  signal?: AbortSignal,
): Space {
  return { ...workspace, signal, drawing: workspace.history.drawing };
}

/** Why a call may change nothing any more; null while it may. */
export function whyEnded({ history, signal, drawing }: Asked): string | null {
  return signal?.aborted
    ? "The call was stopped before it was done, so nothing of it changed the drawing."
    : drawing !== undefined && drawing !== history.drawing
      ? "The user works on another drawing now, in another tab or a file just opened, so this call changed nothing. Read the drawing with get_document before you go on."
      : null;
}

/** Refuses a change of a call that nobody waits for any more, or of a drawing that isn't open now. */
export function stillAsked(asked: Asked): void {
  const why = whyEnded(asked);
  if (why) {
    throw new DocumentError(why);
  }
}

/**
 * Whether an object is as a call read it, but for the pixels that the keeper of 500
 * pixels per inch makes anew by itself of a picture that keeps them, from what it is
 * made from: a change of the user's changes that as well (keptPixels in ppi.ts).
 */
function sameAs(
  read: DrawObject | undefined,
  now: DrawObject | undefined,
): boolean {
  if (read === now) {
    return true;
  }
  if (
    read?.kind !== "image" ||
    now?.kind !== "image" ||
    read.unscaled === undefined
  ) {
    return false;
  }
  const others = (picture: Picture): Record<string, unknown> => {
    const { src: _src, original: _original, ...rest } = picture;
    return rest;
  };
  const [before, after] = [others(read), others(now)];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].every(
    (key) => before[key] === after[key],
  );
}

/**
 * Refuses what a call worked out from objects that changed while it waited, such as for
 * the window: a part that the user moved meanwhile got its contour where it had been,
 * and a picture that the user cropped its old pixels back. `ids` are the objects that
 * the call read of the document, and the ids that it means to give new ones.
 */
export function stillAsRead(
  workspace: { readonly history: Pick<History, "document"> },
  document: Document,
  ids: Iterable<string>,
): void {
  const now = workspace.history.document;
  if (now === document) {
    return;
  }
  const changed = [...new Set(ids)].filter(
    (id) => !sameAs(document.objects[id], now.objects[id]),
  );
  if (changed.length > 0) {
    const names = changed
      .slice(0, 5)
      .map((id) => (document.objects[id] ?? now.objects[id])?.name);
    throw new DocumentError(
      `${names.join(", ")}${changed.length > 5 ? ` and ${changed.length - 5} more` : ""} changed while this call was at work, as by the user in the window, so nothing of it changed the drawing. Call it again, which takes them as they are now.`,
    );
  }
}
