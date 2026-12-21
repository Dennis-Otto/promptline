/**
 * Whether a call of a tool is still asked for as it changes the drawing: a tool may wait
 * for minutes, such as for shapes that the window combines, and the user may press Stop
 * or go on with another drawing meanwhile. The history is one for all the tabs, so that
 * a late step went into the project of the other tab, whose objects have the same ids.
 */
import type { History } from "../../shared/document/history.ts";
import { DocumentError } from "../../shared/document/model.ts";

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
