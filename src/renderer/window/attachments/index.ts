/**
 * What goes with the next message of the chat, and what the window offers to say.
 */

import type { ObjectReference } from "../../../shared/attachments.ts";
import type { ChatEntry } from "../../../shared/chat-log.ts";
import type { Document } from "../../../shared/document/model.ts";
import type { SketchNote } from "../../../shared/sketch.ts";
import { locale, text } from "../../language.ts";
import {
  type ChatChip,
  type ChatEvent,
  offeredReplies,
  pendingFilesHtml,
} from "../../page.ts";
import {
  type QuickAction,
  quickActions,
  quickActionsHtml,
  repliesHtml,
  sentActions,
} from "../../quick-actions.ts";
import { namedUnits } from "../../tools/groups.ts";
import { stillThere } from "../../tools/select.ts";
import { composer } from "../elements/index.ts";
import { current, quickBox, selection, settings } from "../state/index.ts";

let quickShown = "";

/** The answers that the agent offered to its last message, which the quick actions show in place of those of the selection. */
export let chatReplies: readonly string[] = [];

export const pendingList = composer.querySelector(
  ".pending-files",
) as HTMLElement;

// What the user writes while the agent works, which waits over the field until the
// agent reads it at its next step.
export const steerList = document.querySelector(".steers") as HTMLUListElement;

/** The files and the objects of the document that wait to go with the next message. */
export type Pending =
  | { readonly file: File; thumb?: string; readonly sketch?: SketchNote }
  | { readonly object: ObjectReference };

export let pending: Pending[] = [];
export function setPending(value: Pending[]): void {
  pending = value;
}

export const filesOf = (items: readonly Pending[]) =>
  items.flatMap((item) => ("file" in item ? [item.file] : []));

/** The chip of a waiting item: an object by its name now, as it may have been renamed. */
export function chipOf(item: Pending): ChatChip {
  if ("file" in item) {
    return { name: item.file.name, thumb: item.thumb };
  }
  return {
    name: referenceOf(item.object.id)?.name ?? item.object.name,
    kind: item.object.kind,
  };
}

export function showPending() {
  pendingList.innerHTML = pendingFilesHtml(pending.map(chipOf), text);
  if (current) {
    showQuickActions(current, stillThere(current, selection));
  }
}

/** The quick actions of the one picture that waits to go with the next message, if any. */
const ofPending = () =>
  pending.every((item) => "file" in item && !item.sketch)
    ? sentActions(filesOf(pending), locale)
    : [];

/** The quick action of a chip, by its name, and what goes with it: the picture that waits, else the selection. */
export function quickAction(
  id: string | undefined,
): { action: QuickAction; items: Pending[] } | null {
  const sent = ofPending();
  const actions =
    sent.length > 0 || !current
      ? sent
      : quickActions(
          current,
          stillThere(current, selection),
          locale,
          settings.machines,
        );
  const action = actions.find((each) => each.id === id);
  return action
    ? {
        action,
        items:
          sent.length > 0
            ? pending
            : action.withSelection
              ? selectionItems()
              : [],
      }
    : null;
}

/** What a reference names now: an object or a group of the document by its id, or nothing where it is gone. */
export function referenceOf(id: string): ObjectReference | null {
  const object = current?.objects[id];
  if (object) {
    return { id, name: object.name, kind: object.kind };
  }
  const group = current?.groups?.[id];
  return group ? { id, name: group.name, kind: "group" } : null;
}

/** A small preview of a picture, as a PNG in a data URL, 40 pixels at most; none for another file. */
export async function thumbnailOf(file: File): Promise<string | undefined> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
    return undefined;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = 40 / Math.max(bitmap.width, bitmap.height, 1);
    const shown = document.createElement("canvas");
    shown.width = Math.max(1, Math.round(bitmap.width * scale));
    shown.height = Math.max(1, Math.round(bitmap.height * scale));
    shown.getContext("2d")?.drawImage(bitmap, 0, 0, shown.width, shown.height);
    bitmap.close();
    return shown.toDataURL("image/png");
  } catch {
    // A picture that the page can't read goes with its paperclip.
    return undefined;
  }
}

// The quick actions over the field of the chat: messages that fit the selection, sent
// with it on a click, which the chat answers as if they were typed. A whole group goes
// as the group: the agent takes the first hundred names alone.
export function selectionItems(): Pending[] {
  return current
    ? namedUnits(current, stillThere(current, selection)).flatMap((id) => {
        const reference = referenceOf(id);
        return reference ? [{ object: reference }] : [];
      })
    : [];
}

export function showQuickActions(shown: Document, selected: readonly string[]) {
  // What a picture that waits becomes with a click comes first; after an answer of the
  // agent, the answers that it offered: they fit the chat.
  const sent = ofPending();
  const html =
    sent.length > 0
      ? quickActionsHtml(sent)
      : chatReplies.length > 0
        ? repliesHtml(chatReplies)
        : quickActionsHtml(
            quickActions(shown, selected, locale, settings.machines),
          );
  if (html !== quickShown) {
    quickShown = html;
    quickBox.innerHTML = html;
  }
}

/** The answers of a message of the agent, gone once the user writes or the turn fails. */
export function offerReplies(entry: ChatEntry | ChatEvent) {
  showReplies(offeredReplies(entry, chatReplies));
}

/** Shows the answers offered to send next, where they changed. */
export function showReplies(offered: readonly string[]) {
  if (offered !== chatReplies) {
    chatReplies = offered;
    if (current) {
      showQuickActions(current, stillThere(current, selection));
    }
  }
}
