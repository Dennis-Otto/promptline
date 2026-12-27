/**
 * The choice of a picture of a slideshow of the chat, as docs/mcp.md describes it: the
 * user takes one with "Use This One", in the window or on the phone, and the chat goes
 * on at once with a message to the agent that names the picture, its number and its
 * file, so that the agent carries on with it rather than asks which one.
 */
import type { ChatLog } from "./chat-log.ts";
import type { LetteringDraft } from "./document/lettering.ts";

/** A picture of a slideshow of the chat: its file and key, its number from 1, and how many the slideshow has. */
export interface SlideChoice {
  readonly path: string;
  readonly key: string;
  readonly number: number;
  readonly count: number;
  /** Its preview, a JPEG or a PNG in a data URL, where the chat keeps one. */
  readonly thumb?: string;
  /** The object that it draws with another name, where it was made for one. */
  readonly lettering?: LetteringDraft;
}

/**
 * The picture of the newest slideshow of the chat with this file or this key; null
 * where the chat shows no such picture, so that no other file goes to the agent.
 */
export function slideOf(
  log: ChatLog,
  wanted: { readonly path?: string; readonly key?: string },
): SlideChoice | null {
  for (let at = log.entries.length - 1; at >= 0; at -= 1) {
    const entry = log.entries[at];
    if (entry?.type !== "pictures") {
      continue;
    }
    const index = entry.pictures.findIndex(
      (picture) => picture.path === wanted.path || picture.key === wanted.key,
    );
    const picture = entry.pictures[index];
    if (picture) {
      return {
        path: picture.path,
        key: picture.key,
        number: index + 1,
        count: entry.pictures.length,
        ...(picture.thumb ? { thumb: picture.thumb } : {}),
        ...(picture.lettering ? { lettering: picture.lettering } : {}),
      };
    }
  }
  return null;
}

/** The chat with the newest slideshow of the picture marked chosen, which the window and the phone show folded. */
export function withChosen(log: ChatLog, choice: SlideChoice): ChatLog {
  const at = log.entries.findLastIndex(
    (entry) =>
      entry.type === "pictures" &&
      entry.pictures.some((picture) => picture.key === choice.key),
  );
  return at < 0
    ? log
    : {
        ...log,
        entries: log.entries.map((entry, each) =>
          each === at && entry.type === "pictures"
            ? { ...entry, chosen: choice.number - 1 }
            : entry,
        ),
      };
}

/**
 * What the agent reads with the message of a choice: which picture the user took, and
 * that it goes on with it at once, as it was asked for these pictures, without asking
 * again.
 */
export function withChoice(
  prompt: string,
  choice: SlideChoice,
  file: string = choice.path,
): string {
  const which =
    choice.count > 1
      ? `picture ${choice.number} of the ${choice.count} of the slideshow`
      : "the new picture of the slideshow";
  if (choice.lettering) {
    const { id, text } = choice.lettering;
    return `${prompt}\n\nThe user chose ${which} in the chat: ${file}\nIt draws the name ${text} in the design ${id}: change_name with this file as picture puts it into the design in the place of the one that is there. Place it nowhere else, and make no new pictures unless the user asks.`;
  }
  return `${prompt}\n\nThe user chose ${which} in the chat: ${file}\nGo on with it at once, with what the user asked these pictures for: as a rule, place it with add_picture, or, where a picture of this job already took the place of a placeholder or of a picture of the drawing, put this one there with replace_picture; then go on as planned, such as vectorizing or engraving it. show_pictures shows it to you. Don't ask which picture again, and make no new pictures unless the user asks.`;
}

/**
 * Whether the user chose a picture of the chat with "Use This One": true where a
 * slideshow shows it chosen, false where slideshows show it but the user chose another
 * or none yet, null where no slideshow shows it, such as a picture that the user sent.
 */
export function chosenInChat(
  log: ChatLog,
  isFile: (path: string) => boolean,
): boolean | null {
  let shown = false;
  for (const entry of log.entries) {
    if (entry.type !== "pictures") {
      continue;
    }
    const at = entry.pictures.findIndex((picture) => isFile(picture.path));
    if (at >= 0 && entry.chosen === at) {
      return true;
    }
    shown ||= at >= 0;
  }
  return shown ? false : null;
}
