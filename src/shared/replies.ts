/**
 * The answers that the agent offers at the end of its message, which the chat shows as
 * buttons over its field, a click each: built on what the agent just wrote, such as the
 * choices of a question that it asks, so that they fit the chat. Each message tells the
 * agent to write them between <replies> and </replies>, one a line; the chat shows the
 * message without them, and keeps them beside it.
 */
import type { ChatEntry } from "./chat-log.ts";
import type { PhoneEntry } from "./phone.ts";

/** The most answers that the chat shows. */
export const MAX_REPLIES = 4;
/** The most characters of an answer; a longer one is no answer to click. */
export const MAX_REPLY = 80;

/** The line that each message to the agent ends with, after the one of its language. */
export const REPLIES_NOTE =
  "\n\n(End the last message of this turn with two to four answers that the user may send next, each on a line of its own between <replies> and </replies>, such as:\n<replies>\nYes, nest them\nNo, keep them apart\n</replies>\nWrite them as the user would write them, in the user's language, at most 40 characters each, and build them on what you just wrote: where you ask the user something, the likely answers to that question; else the likeliest next steps. The chat shows them as buttons and hides the tags.)";

const BLOCK = /<replies>([\s\S]*?)(?:<\/replies>|$)/gi;
const OPENING = "<replies>";

/** An answer in quotation marks of its own, none within them, as in „Oak“ or „Birch“. */
const QUOTED = /^["'„“‚‘»«]([^"„“”»«]*)["'“”‘’«»]$/;

/** Answers as a message or a file gives them, cleaned: no marks of a list or quotes, none empty, too long or twice. */
export function repliesFrom(raw: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const replies: string[] = [];
  for (const each of raw) {
    if (typeof each !== "string") {
      continue;
    }
    const reply = each
      .trim()
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(QUOTED, "$1")
      .trim();
    const key = reply.toLowerCase();
    if (reply && reply.length <= MAX_REPLY && !seen.has(key)) {
      seen.add(key);
      replies.push(reply);
    }
  }
  return replies.slice(0, MAX_REPLIES);
}

/** A message of the agent without its answers, and the answers of its last block of them; none for a message without. */
export function splitReplies(text: string): {
  readonly text: string;
  readonly replies: string[];
} {
  const blocks: string[] = [];
  const rest = text.replace(BLOCK, (_block, inner: string) => {
    blocks.push(inner);
    return "";
  });
  const last = blocks.at(-1);
  return last === undefined
    ? { text, replies: [] }
    : { text: rest.trimEnd(), replies: repliesFrom(last.split(/\r?\n|\|/)) };
}

/** The words of the agent as they come, as the chat shows them: without the answers, nor a tag that begins at their end. */
export function shownWords(text: string): string {
  const shown = splitReplies(text).text;
  const open = shown.lastIndexOf("<");
  return open >= 0 && OPENING.startsWith(shown.slice(open).toLowerCase())
    ? shown.slice(0, open).trimEnd()
    : shown;
}

/**
 * An event of the agent as the chat keeps and shows it: a whole message without its
 * answers, which go beside it, and the end of a turn without them; others as they are.
 */
export function withReplies<T>(event: T): T {
  const each = event as { readonly type?: unknown; readonly text?: unknown };
  if (
    (each.type !== "text" && each.type !== "done") ||
    typeof each.text !== "string"
  ) {
    return event;
  }
  const { text, replies } = splitReplies(each.text);
  return {
    ...event,
    text,
    ...(each.type === "text" && replies.length > 0 ? { replies } : {}),
  };
}

/** The answers of the last message of the agent, until the user writes again or the turn fails; none else. */
export function lastReplies(
  entries: readonly (ChatEntry | PhoneEntry)[],
): readonly string[] {
  for (const entry of [...entries].reverse()) {
    switch (entry.type) {
      case "text":
        return entry.replies ?? [];
      case "user":
      case "error":
        return [];
      case "done":
        if (!entry.ok) {
          return [];
        }
        break;
      default:
        break;
    }
  }
  return [];
}
