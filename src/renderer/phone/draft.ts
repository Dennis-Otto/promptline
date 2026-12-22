/**
 * What waits for the next message of the phone: its words, its photos and sketches, and
 * the objects of the drawing that it points at. A message that didn't reach Promptline
 * comes back whole, before what was written meanwhile. index.ts wires it to the page.
 */
import type { MessageKey } from "../../shared/i18n.ts";
import type { SketchNote } from "../../shared/sketch.ts";
import { MAX_PICKS } from "./view.ts";

/** A photo or a sketch of a message: its name and its bytes as base64. */
export interface DraftFile {
  readonly name: string;
  readonly data: string;
  readonly sketch?: SketchNote;
}

/** A message as it goes to Promptline. */
export interface Draft {
  readonly prompt: string;
  readonly files: readonly DraftFile[];
  readonly objects: readonly string[];
}

/** Whether a message is empty, which goes nowhere. */
export function emptyDraft(draft: Draft): boolean {
  return draft.prompt.trim() === "" && draft.files.length === 0;
}

/** Whether two messages are the same, so that one sent again is told from a new one. */
export function sameDraft(one: Draft, other: Draft): boolean {
  return (
    one.prompt === other.prompt &&
    one.files.length === other.files.length &&
    one.files.every((file, at) => file.data === other.files[at]?.data) &&
    one.objects.join("\n") === other.objects.join("\n")
  );
}

/**
 * The message that waits once one came back unsent: its words before those written
 * meanwhile, on lines of their own, its files and its objects before the new ones.
 */
export function returnedDraft(unsent: Draft, now: Draft): Draft {
  return {
    prompt: [unsent.prompt, now.prompt]
      .filter((words) => words.trim())
      .join("\n"),
    files: [...unsent.files, ...now.files],
    objects: [...new Set([...unsent.objects, ...now.objects])].slice(
      0,
      MAX_PICKS,
    ),
  };
}

/** Why a message wasn't sent, by the status of the answer; null for no answer at all. */
export function unsentKey(status: number | null): MessageKey {
  if (status === null) {
    return "phone.notSentAway";
  }
  if (status === 503) {
    return "phone.notSentNoWindow";
  }
  return status === 413 ? "phone.notSentLarge" : "phone.notSentRefused";
}
