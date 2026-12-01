/**
 * The chat of a project, which its file keeps beside the document, as the concept
 * decides: the messages of the user with the files and the objects that went with
 * them, what the agent wrote, the tools it called and how they ended, and the session
 * of Claude Code to go on with. What a file says is taken leniently: an entry that is
 * no entry goes, and the oldest go past the most that a chat keeps.
 */
import { REFERENCE_KINDS, type ReferenceKind } from "./attachments.ts";

/** A file or an object of the document that went with a message, as its chip shows it. */
export interface LoggedChip {
  readonly name: string;
  readonly kind?: ReferenceKind;
}

/** An entry of the chat: a message of the user, or an event of the agent. */
export type ChatEntry =
  | {
      readonly type: "user";
      readonly prompt: string;
      readonly chips: readonly LoggedChip[];
    }
  | { readonly type: "text"; readonly text: string }
  | {
      readonly type: "tool";
      readonly id: string;
      readonly name: string;
      readonly input: unknown;
    }
  | { readonly type: "tool-result"; readonly id: string; readonly ok: boolean }
  | { readonly type: "done"; readonly ok: boolean; readonly text: string }
  | { readonly type: "error"; readonly message: string };

/** The chat of a project: its entries, the oldest first, and the session of the agent. */
export interface ChatLog {
  readonly session: string | null;
  readonly entries: readonly ChatEntry[];
}

/** The chat of a new project. */
export const EMPTY_CHAT: ChatLog = { session: null, entries: [] };

/** The most entries a chat keeps; the oldest go first. */
export const MAX_CHAT_ENTRIES = 2000;

/** The most characters of a text of an entry. */
const MAX_TEXT = 100_000;

const text = (value: unknown): string | null =>
  typeof value === "string" ? value.slice(0, MAX_TEXT) : null;

function chipFrom(raw: unknown): LoggedChip[] {
  const chip = (raw ?? {}) as Record<string, unknown>;
  const name = text(chip.name);
  if (name === null) {
    return [];
  }
  return REFERENCE_KINDS.includes(chip.kind as ReferenceKind)
    ? [{ name, kind: chip.kind as ReferenceKind }]
    : [{ name }];
}

/** An entry as a file or the agent gives it, with what it shows only; null for no entry. */
export function entryFrom(raw: unknown): ChatEntry | null {
  const entry = (raw ?? {}) as Record<string, unknown>;
  const ok = typeof entry.ok === "boolean" ? entry.ok : null;
  switch (entry.type) {
    case "user": {
      const prompt = text(entry.prompt);
      return prompt === null
        ? null
        : {
            type: "user",
            prompt,
            chips: Array.isArray(entry.chips)
              ? entry.chips.flatMap(chipFrom)
              : [],
          };
    }
    case "text": {
      const said = text(entry.text);
      return said === null ? null : { type: "text", text: said };
    }
    case "tool": {
      const [id, name] = [text(entry.id), text(entry.name)];
      return id === null || name === null
        ? null
        : { type: "tool", id, name, input: entry.input ?? null };
    }
    case "tool-result": {
      const id = text(entry.id);
      return id === null || ok === null
        ? null
        : { type: "tool-result", id, ok };
    }
    case "done": {
      const said = text(entry.text);
      return said === null || ok === null
        ? null
        : { type: "done", ok, text: said };
    }
    case "error": {
      const message = text(entry.message);
      return message === null ? null : { type: "error", message };
    }
    default:
      return null;
  }
}

/** The chat that a file holds, its wrong entries left out; an empty chat for none. */
export function chatLogFrom(raw: unknown): ChatLog {
  const log = (raw ?? {}) as Record<string, unknown>;
  const entries = Array.isArray(log.entries)
    ? log.entries.flatMap((each) => {
        const entry = entryFrom(each);
        return entry ? [entry] : [];
      })
    : [];
  return {
    session: text(log.session),
    entries: entries.slice(-MAX_CHAT_ENTRIES),
  };
}

/** The chat with an entry more at its end, the oldest gone past the most it keeps. */
export function logged(log: ChatLog, raw: unknown): ChatLog {
  const entry = entryFrom(raw);
  return entry
    ? {
        session: log.session,
        entries: [...log.entries, entry].slice(-MAX_CHAT_ENTRIES),
      }
    : log;
}
