/**
 * The quick actions over the field of the chat: a few messages that fit what is
 * selected, such as "Remove the background" for a picture, one click each. They go to
 * the chat like a message typed, with the selection, as Promptline is made around the
 * chat. After an answer of the agent, the answers that it offered take their place
 * (src/shared/replies.ts). Plain functions, so that the tests run them without a page.
 */
import { mayNeedMirror } from "../shared/document/from-behind.ts";
import type { Machine } from "../shared/document/machines.ts";
import type { Document, Id } from "../shared/document/model.ts";
import { largeParts } from "../shared/document/split-ask.ts";
import { type Locale, type MessageKey, textOf } from "../shared/i18n.ts";
import { escapeHtml } from "./html.ts";

/** A quick action: its name, the message it sends, and whether the selection goes with it. */
export interface QuickAction {
  readonly id: string;
  readonly label: string;
  readonly prompt: string;
  readonly withSelection: boolean;
}

/** The quick actions of each kind of selection, by their names in the dictionary. */
const ACTIONS = {
  picture: ["vector", "background", "engrave", "cartoon", "sticker"],
  text: ["arc", "series", "font"],
  shapes: ["round", "contour", "dimensions"],
  several: ["distribute", "union", "nest"],
  drawing: ["check", "nestAll", "price"],
} as const;

/** The quick actions of one picture that waits to go with the next message. */
const SENT = ["vector", "vectorCut", "background"] as const;

/** A quick action by its name in the dictionary. */
function actionOf(
  id: string,
  withSelection: boolean,
  locale: Locale,
): QuickAction {
  const text = textOf(locale);
  return {
    id,
    label: text(`quick.${id}` as MessageKey),
    prompt: text(`quick.${id}.prompt` as MessageKey),
    withSelection,
  };
}

/**
 * The quick actions of what waits to go with the next message, where it is one picture
 * alone: what Promptline does with it here on the computer, a click each; else none.
 */
export function sentActions(
  files: readonly { readonly type: string }[],
  locale: Locale = "en",
): QuickAction[] {
  const [file, ...more] = files;
  return file && more.length === 0 && /^image\/(png|jpeg|webp)$/.test(file.type)
    ? SENT.map((id) => actionOf(id, false, locale))
    : [];
}

/** The quick actions that fit the selection; those of the whole drawing without one, none on an empty artboard. */
export function quickActions(
  document: Document,
  selection: readonly Id[],
  locale: Locale = "en",
  own: readonly Machine[] = [],
): QuickAction[] {
  const objects = selection.flatMap((id) => {
    const object = document.objects[id];
    return object ? [object] : [];
  });
  const kind =
    objects.length === 0
      ? Object.keys(document.objects).length > 0
        ? "drawing"
        : null
      : objects.every((object) => object.kind === "image")
        ? "picture"
        : objects.every((object) => object.kind === "text")
          ? "text"
          : objects.length > 1
            ? "several"
            : "shapes";
  if (kind === null) {
    return [];
  }
  // A part larger than the machine takes comes first: nothing of it can be made as it is.
  const large = largeParts(
    document,
    kind === "drawing" ? Object.keys(document.objects) : selection,
    own,
  );
  return [
    ...(large.length > 0 ? ["split"] : []),
    // Letters on a sheet that may be clear, which are read through it where they are
    // engraved from behind.
    ...(mayNeedMirror(document, selection) ? ["mirror"] : []),
    ...ACTIONS[kind],
  ].map((id) => actionOf(id, kind !== "drawing", locale));
}

/** The answers that the agent offered to its last message, as chips like those of the quick actions. */
export function repliesHtml(replies: readonly string[]): string {
  return replies
    .map(
      (reply, at) =>
        `<button type="button" class="quick reply" data-reply="${at}" title="${escapeHtml(reply)}">${escapeHtml(reply)}</button>`,
    )
    .join("");
}

/** The quick actions as chips. */
export function quickActionsHtml(actions: readonly QuickAction[]): string {
  return actions
    .map(
      (action) =>
        `<button type="button" class="quick" data-quick="${escapeHtml(action.id)}" title="${escapeHtml(action.prompt)}">${escapeHtml(action.label)}</button>`,
    )
    .join("");
}
