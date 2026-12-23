/**
 * What a screen reader says of the chat: each message once it is whole, the pictures and
 * files that came, what failed, what waits for the user, and that the agent is done. The list of the chat itself says nothing by itself, as its
 * words change with each frame while they stream, the time of a job each second, and
 * older messages come in as the user scrolls up. A plain function, for the tests.
 */
import type { ChatEntry } from "../shared/chat-log.ts";
import type { Text } from "../shared/i18n.ts";
import { type ChatEvent, statusText } from "./page.ts";

/** The words of the agent on one line, without the marks of its Markdown and the addresses of its links. */
function spoken(words: string): string {
  return words
    .replace(/\[([^[\]]+)\]\([^()\s]+\)/g, "$1")
    .replace(/[*`#|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** What a screen reader says of an entry that comes into the chat; null for one that it leaves be. */
export function chatSaid(
  entry: ChatEntry | ChatEvent,
  text: Text,
): string | null {
  switch (entry.type) {
    case "text":
    case "note":
      return spoken(entry.text) || null;
    case "error":
      return entry.message;
    case "done":
      return entry.ok
        ? text("chat.saidDone")
        : entry.text || text("chat.stopped");
    case "picture":
      return text("chat.saidPictures", { count: 1 });
    case "pictures":
      return text("chat.saidPictures", { count: entry.pictures.length });
    case "views":
      return entry.title || null;
    case "download":
      return text("chat.saidFile", { name: entry.name });
    case "stalled":
      return text("chat.stalled", { seconds: entry.seconds });
    // The first try again is news; those after it only count on.
    case "status":
      return (entry.attempt ?? 1) > 1 ? null : statusText(entry, text);
    case "limit":
      return text("limit.stopped", {
        agent: entry.agent === "codex" ? "Codex" : "Claude Code",
      });
    default:
      return null;
  }
}
