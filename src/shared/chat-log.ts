/**
 * The chat of a project, which its file keeps beside the document, as the concept
 * decides: the messages of the user with the files and the objects that went with
 * them, what the agent wrote, the tools it called and how they ended, and the sessions
 * of Claude Code and of Codex to go on with. What a file says is taken leniently: an entry that is
 * no entry goes, and the oldest go past the most that a chat keeps.
 */
import { type TaskCost, taskCostFrom } from "./agent-usage.ts";
import { REFERENCE_KINDS, type ReferenceKind } from "./attachments.ts";
import { type LetteringDraft, letteringDraftOf } from "./document/lettering.ts";
import { isVouched } from "./document/vouched.ts";
import {
  type LimitStop,
  limitStopFrom,
  type Progress,
  progressFrom,
} from "./limit-stop.ts";
import { repliesFrom } from "./replies.ts";

/** A file or an object of the document that went with a message, as its chip shows it. */
export interface LoggedChip {
  readonly name: string;
  readonly kind?: ReferenceKind;
  /** The preview of a picture, a small PNG in a data URL. */
  readonly thumb?: string;
  /** The key of a picture sent, by which a phone loads it whole while the app has its file. */
  readonly key?: string;
}

/** The most characters of the preview of a picture. */
export const MAX_THUMB = 30_000;

/** A preview of a picture as the chat keeps it: a PNG in a data URL of base64, small; null for anything else. */
export function thumbOf(value: unknown): string | null {
  return typeof value === "string" &&
    value.length <= MAX_THUMB &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)
    ? value
    : null;
}

/** The key of a picture of the chat: letters, digits, dashes and underscores; null for anything else. */
export function pictureKeyOf(value: unknown): string | null {
  return typeof value === "string" && /^[\w-]{1,100}$/.test(value)
    ? value
    : null;
}

/** The most characters of the preview of a picture of a slideshow, a JPEG or a PNG. */
export const MAX_SLIDE_THUMB = 120_000;

/** A picture of a slideshow as the chat keeps it: its file, its key, and a small preview where the app made one. */
export interface SlidePicture {
  readonly path: string;
  readonly key: string;
  /** A JPEG or a PNG in a data URL, a few hundred pixels on its longer side. */
  readonly thumb?: string;
  /** The object that the picture draws with another name, which it takes the place in once chosen. */
  readonly lettering?: LetteringDraft;
}

function slidePictureFrom(raw: unknown): SlidePicture[] {
  const picture = (raw ?? {}) as Record<string, unknown>;
  const key = pictureKeyOf(picture.key);
  if (typeof picture.path !== "string" || key === null) {
    return [];
  }
  const thumb =
    typeof picture.thumb === "string" &&
    picture.thumb.length <= MAX_SLIDE_THUMB &&
    (isVouched(picture.thumb) ||
      /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(picture.thumb))
      ? picture.thumb
      : null;
  const lettering = letteringDraftOf(picture.lettering);
  return [
    {
      path: picture.path,
      key,
      ...(thumb ? { thumb } : {}),
      ...(lettering ? { lettering } : {}),
    },
  ];
}

/** The agents of the chat: Claude Code, or Codex with the user's ChatGPT. */
export const CHAT_AGENTS = ["claude", "codex"] as const;
export type ChatAgent = (typeof CHAT_AGENTS)[number];

/** An entry of the chat: a message of the user, or an event of the agent. */
export type ChatEntry =
  | {
      readonly type: "user";
      readonly prompt: string;
      readonly chips: readonly LoggedChip[];
      /** The agent that the message went to; Claude Code in a chat of before. */
      readonly agent?: ChatAgent;
      /** Written while the agent worked, which read it at its next step. */
      readonly steered?: true;
      /** Answered here on the computer, without an agent, which reads of it later. */
      readonly local?: true;
    }
  | {
      readonly type: "text";
      readonly text: string;
      /**
       * What the project's file, the agents and a phone's notification get in its place,
       * where it names what is none of theirs, such as the customers of the user's orders.
       */
      readonly kept?: string;
      /** The answers that the agent offers the user to send next, as buttons. */
      readonly replies?: readonly string[];
    }
  | {
      readonly type: "tool";
      readonly id: string;
      readonly name: string;
      readonly input: unknown;
    }
  | { readonly type: "tool-result"; readonly id: string; readonly ok: boolean }
  | { readonly type: "done"; readonly ok: boolean; readonly text: string }
  | {
      readonly type: "error";
      readonly message: string;
      /** Whether the setup of the agents helps, which its row then opens. */
      readonly setup?: true;
    }
  /** A word of the app between the messages, such as that a job of pictures was cancelled. */
  | { readonly type: "note"; readonly text: string }
  /** A picture chosen in the chat, as a data URL of a PNG or a JPEG. */
  | { readonly type: "picture"; readonly src: string }
  /**
   * The steps that an answer of the agent made in the drawing, by the id of the answer,
   * which the history marks them with, so that the chat takes them back as one.
   */
  | { readonly type: "changes"; readonly turn: string; readonly count: number }
  /** A file that the chat offered to download, such as an assembly guide as a PDF. */
  | {
      readonly type: "download";
      readonly file: string;
      readonly name: string;
      readonly size: number;
      /**
       * When it was made, in milliseconds since 1970; unknown for a file of a chat of
       * before, whose own time stands in while the file is there.
       */
      readonly made?: number;
      /**
       * An assembly guide that keeps what it is made of beside its PDF, which the
       * phone shows step by step and the window edits.
       */
      readonly guide?: true;
    }
  /** New pictures to choose from, as the slideshow of the chat shows them, and the one chosen. */
  | {
      readonly type: "pictures";
      readonly pictures: readonly SlidePicture[];
      /** The place of the picture that the user chose, from 0, once chosen. */
      readonly chosen?: number;
      /** The job of pictures that made them, whose slideshow grows as each comes. */
      readonly job?: string;
    }
  /**
   * Views of the 3D model to look at, not to choose, as SolidCraft drew them: pictures
   * and animations, each by its file, its key and a small preview, with what they show.
   */
  | {
      readonly type: "views";
      readonly title: string;
      readonly pictures: readonly SlidePicture[];
    }
  /**
   * The 3D model offered to turn in Promptline's own 3D view, with what it shows: it
   * opens the model as the design is then, live.
   */
  | { readonly type: "model"; readonly title: string }
  /**
   * What a task of the agent cost, under its last answer: how long it took, its tokens
   * and what it used of the limits of the user's plan.
   */
  | ({ readonly type: "cost" } & TaskCost)
  /**
   * The agent stopped at a limit of the user's plan, under its task: when the task goes
   * on, whether by itself, the steps it made and the other agent that may take over.
   */
  | ({ readonly type: "limit" } & LimitStop)
  /** Where the user's task stands, as the agent noted it: what is done and what is left. */
  | ({ readonly type: "progress" } & Progress);

/** The longest title of views of the 3D model. */
export const MAX_VIEW_TITLE = 200;

/** The longest data URL of a picture that the chat keeps, as the import takes pictures. */
export const MAX_PICTURE_URL = 28 * 1024 * 1024;

/** The most pictures of one slideshow. */
export const MAX_SLIDES = 8;

/** The chat of a project: its entries, the oldest first, and the session of the agent. */
export interface ChatLog {
  /** The session of Claude Code, and that of Codex, to go on with. */
  readonly session: string | null;
  readonly codexSession?: string | null;
  readonly entries: readonly ChatEntry[];
  /**
   * How many entries went off its start since it was read, past the most that it
   * keeps, so that the place of an entry counted from there stays the same while the
   * chat goes on: a phone loads the older entries by it. Not kept in the file.
   */
  readonly dropped?: number;
}

/** Words as the user writes them and as an agent gives them back: small, the spaces one. */
function plain(words: string): string {
  return words
    .normalize("NFC")
    .toLowerCase()
    .replace(/[„“”"«»‚‘’']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Whether the user wrote these words in a message of the chat, so that an agent that
 * gives them as the user's ask for something out of the ordinary, such as views of the
 * model without its engravings, gives words that the user wrote.
 */
export function saidInChat(log: ChatLog, words: string): boolean {
  const wanted = plain(words);
  return (
    wanted.length > 0 &&
    log.entries.some(
      (entry) => entry.type === "user" && plain(entry.prompt).includes(wanted),
    )
  );
}

/** What the user wrote in a chat, message by message. */
export function userMessages(log: ChatLog): string[] {
  return log.entries.flatMap((entry) =>
    entry.type === "user" ? [entry.prompt] : [],
  );
}

/** The chat of a new project. */
export const EMPTY_CHAT: ChatLog = { session: null, entries: [] };

/** What each chat holds more than the one kept, as it was found last. */
const compared = new WeakMap<ChatLog, { kept: ChatLog; more: boolean }>();

/**
 * Whether a chat holds a message of the user or pictures made for them that the chat
 * kept, such as that of the project's file, lacks: what the user would miss. Notes of
 * the app and the words of the agent alone are none, as each answer has its message.
 */
export function saidMore(chat: ChatLog, kept: ChatLog): boolean {
  const before = compared.get(chat);
  if (before?.kept === kept) {
    return before.more;
  }
  const had = new Set(kept.entries);
  const more = chat.entries.some(
    (entry) =>
      (entry.type === "user" || entry.type === "pictures") && !had.has(entry),
  );
  compared.set(chat, { kept, more });
  return more;
}

/** The session of an agent in a chat, or null for none yet. */
export function sessionOf(log: ChatLog, agent: ChatAgent): string | null {
  return agent === "claude" ? log.session : (log.codexSession ?? null);
}

/** What the id of a session looks like, as Claude Code and Codex give it. */
const SESSION = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

/** The session that a value names, or null for one that hasn't the form of an id. */
export function sessionId(value: unknown): string | null {
  return typeof value === "string" && SESSION.test(value) ? value : null;
}

/** The chat with the session of an agent set, or taken away with null. */
export function withSession(
  log: ChatLog,
  agent: ChatAgent,
  session: string | null,
): ChatLog {
  return agent === "claude"
    ? { ...log, session: sessionId(session) }
    : { ...log, codexSession: sessionId(session) };
}

/** The most characters of the chat that an agent is told of when it takes over. */
export const MAX_HANDOFF = 12_000;

/**
 * What an agent missed of the chat while another answered, for it to go on: the
 * messages of the user and the replies since its own last turn, or all of the chat
 * where it has no session yet, the newest kept where they are too long; empty where
 * it missed nothing.
 */
export function missedTurns(log: ChatLog, agent: ChatAgent): string {
  const users = log.entries.flatMap((entry, at) =>
    entry.type === "user"
      ? [{ at, agent: entry.local ? "local" : (entry.agent ?? "claude") }]
      : [],
  );
  // Where it has a session, from the first message after its own last one.
  const lastOwn = sessionOf(log, agent)
    ? (users.filter((user) => user.agent === agent).at(-1)?.at ?? -1)
    : -1;
  const start = users.find((user) => user.at > lastOwn)?.at;
  if (start === undefined) {
    return "";
  }
  // Each message of the user, and the last that the other assistant said to it.
  const lines: string[] = [];
  let reply: string | null = null;
  for (const entry of log.entries.slice(start)) {
    if (entry.type === "user") {
      if (reply !== null) {
        lines.push(`Assistant: ${reply}`);
      }
      reply = null;
      lines.push(`User: ${entry.prompt}`);
    } else if (entry.type === "text") {
      reply = entry.kept ?? entry.text;
    }
  }
  if (reply !== null) {
    lines.push(`Assistant: ${reply}`);
  }
  let said = lines.join("\n");
  if (said.length > MAX_HANDOFF) {
    said = `…${said.slice(-MAX_HANDOFF)}`;
  }
  return `The chat so far, with another assistant of Promptline, for you to go on:\n${said}\n\nThe message now:\n`;
}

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
  if (REFERENCE_KINDS.includes(chip.kind as ReferenceKind)) {
    return [{ name, kind: chip.kind as ReferenceKind }];
  }
  const thumb = thumbOf(chip.thumb);
  const key = pictureKeyOf(chip.key);
  return [{ name, ...(thumb ? { thumb } : {}), ...(key ? { key } : {}) }];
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
            ...(CHAT_AGENTS.includes(entry.agent as ChatAgent)
              ? { agent: entry.agent as ChatAgent }
              : {}),
            ...(entry.steered === true ? { steered: true as const } : {}),
            ...(entry.local === true ? { local: true as const } : {}),
          };
    }
    case "text": {
      const said = text(entry.text);
      const replies = Array.isArray(entry.replies)
        ? repliesFrom(entry.replies)
        : [];
      return said === null
        ? null
        : {
            type: "text",
            text: said,
            ...(typeof entry.kept === "string" ? { kept: entry.kept } : {}),
            ...(replies.length ? { replies } : {}),
          };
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
      return message === null
        ? null
        : {
            type: "error",
            message,
            ...(entry.setup === true ? { setup: true as const } : {}),
          };
    }
    case "note": {
      const said = text(entry.text);
      return said === null ? null : { type: "note", text: said };
    }
    case "changes":
      return typeof entry.turn === "string" &&
        /^[\w-]{1,100}$/.test(entry.turn) &&
        Number.isSafeInteger(entry.count) &&
        (entry.count as number) > 0
        ? { type: "changes", turn: entry.turn, count: entry.count as number }
        : null;
    case "picture":
      return typeof entry.src === "string" &&
        entry.src.length <= MAX_PICTURE_URL &&
        (isVouched(entry.src) ||
          /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(entry.src))
        ? { type: "picture", src: entry.src }
        : null;
    case "download":
      return typeof entry.file === "string" &&
        entry.file.length <= 4096 &&
        typeof entry.name === "string" &&
        entry.name.length <= 200 &&
        Number.isSafeInteger(entry.size) &&
        (entry.size as number) >= 0
        ? {
            type: "download",
            file: entry.file,
            name: entry.name,
            size: entry.size as number,
            ...(Number.isSafeInteger(entry.made) && (entry.made as number) >= 0
              ? { made: entry.made as number }
              : {}),
            ...(entry.guide === true ? { guide: true as const } : {}),
          }
        : null;
    case "pictures": {
      const pictures = Array.isArray(entry.pictures)
        ? entry.pictures.slice(0, MAX_SLIDES).flatMap(slidePictureFrom)
        : [];
      const chosen = entry.chosen;
      return pictures.length > 0
        ? {
            type: "pictures",
            pictures,
            ...(Number.isInteger(chosen) &&
            (chosen as number) >= 0 &&
            (chosen as number) < pictures.length
              ? { chosen: chosen as number }
              : {}),
            ...(typeof entry.job === "string" && JOB.test(entry.job)
              ? { job: entry.job }
              : {}),
          }
        : null;
    }
    case "views": {
      const pictures = Array.isArray(entry.pictures)
        ? entry.pictures.slice(0, MAX_SLIDES).flatMap(slidePictureFrom)
        : [];
      return pictures.length > 0 && typeof entry.title === "string"
        ? {
            type: "views",
            title: entry.title.slice(0, MAX_VIEW_TITLE),
            pictures,
          }
        : null;
    }
    case "model":
      return typeof entry.title === "string" && entry.title.trim() !== ""
        ? { type: "model", title: entry.title.slice(0, MAX_VIEW_TITLE) }
        : null;
    case "cost": {
      const cost = taskCostFrom(entry);
      return cost ? { type: "cost", ...cost } : null;
    }
    case "limit": {
      const stop = limitStopFrom(entry);
      return stop ? { type: "limit", ...stop } : null;
    }
    case "progress": {
      const progress = progressFrom(entry);
      return progress ? { type: "progress", ...progress } : null;
    }
    default:
      return null;
  }
}

/**
 * The chat with the stop at a limit that it ends with no longer going on by itself, as
 * the user cancelled it; as it is where it ends with none.
 */
export function withoutResume(log: ChatLog, at: number): ChatLog {
  const stop = log.entries[at];
  if (stop?.type !== "limit" || !stop.resume) {
    return log;
  }
  return {
    ...log,
    entries: log.entries.map((entry, each) =>
      each === at ? { ...stop, resume: false } : entry,
    ),
  };
}

/**
 * The chat that a file holds, its wrong entries left out; an empty chat for none. A
 * slideshow no longer names its job, which ended with that run of the app: the jobs count
 * from one again, and the first pictures of the next run joined the old slideshow.
 */
export function chatLogFrom(raw: unknown): ChatLog {
  const log = (raw ?? {}) as Record<string, unknown>;
  const entries = Array.isArray(log.entries)
    ? log.entries.flatMap((each): ChatEntry[] => {
        const entry = entryFrom(each);
        if (entry?.type === "pictures") {
          const { job: _job, ...slideshow } = entry;
          return [slideshow];
        }
        return entry ? [entry] : [];
      })
    : [];
  const codex = sessionId(log.codexSession);
  return {
    session: sessionId(log.session),
    ...(codex ? { codexSession: codex } : {}),
    entries: entries.slice(-MAX_CHAT_ENTRIES),
  };
}

/** What the id of a job of pictures looks like. */
const JOB = /^pictures-[0-9]{1,9}$/;

/**
 * The chat with new pictures of a job: added to the slideshow of the job, which grows
 * as each comes, up to MAX_SLIDES, or as a slideshow of their own at its end where
 * the job showed none yet.
 */
export function withJobPictures(
  log: ChatLog,
  job: string,
  pictures: readonly SlidePicture[],
): ChatLog {
  const at = log.entries.findLastIndex(
    (entry) => entry.type === "pictures" && entry.job === job,
  );
  if (at < 0) {
    return logged(log, { type: "pictures", pictures, job });
  }
  return {
    ...log,
    entries: log.entries.map((entry, each) =>
      each === at && entry.type === "pictures"
        ? {
            ...entry,
            pictures: [...entry.pictures, ...pictures].slice(0, MAX_SLIDES),
          }
        : entry,
    ),
  };
}

/** The chat as the project's file keeps it, which others may open: without what is only the user's. */
export function chatForFile({
  // How many entries went off its start belongs to the chat while it is open.
  dropped: _,
  ...log
}: ChatLog): ChatLog {
  return {
    ...log,
    entries: log.entries.map((entry) => {
      if (entry.type !== "text" || entry.kept === undefined) {
        return entry;
      }
      const { kept, ...rest } = entry;
      return { ...rest, text: kept };
    }),
  };
}

/** The chat with an entry more at its end, the oldest gone past the most it keeps. */
export function logged(log: ChatLog, raw: unknown): ChatLog {
  const entry = entryFrom(raw);
  if (!entry) {
    return log;
  }
  const entries = [...log.entries, entry];
  const over = Math.max(0, entries.length - MAX_CHAT_ENTRIES);
  return {
    ...log,
    entries: entries.slice(over),
    ...(over > 0 ? { dropped: (log.dropped ?? 0) + over } : {}),
  };
}

/**
 * The files of a chat that its tools and its cards take again once it comes back, as
 * after a start of the app: the pictures of its slideshows, sent or made, and the files
 * that it offered to download, such as a guide. The views of the 3D model stay out, as a
 * guide takes only views of a model checked since the app started.
 */
export function chatFiles(log: ChatLog): string[] {
  return log.entries.flatMap((entry) =>
    entry.type === "pictures"
      ? entry.pictures.map((picture) => picture.path)
      : entry.type === "download"
        ? [entry.file]
        : [],
  );
}

/**
 * The chat with the time when each of its files was made, where it lacks one and the
 * file is there: its own time, as `madeOf` reads it, else none. A chat of before kept no
 * time, and the sheet of its files then tells the newest of a name from the others.
 */
export function datedDownloads(
  log: ChatLog,
  madeOf: (file: string) => number | null,
): ChatLog {
  return {
    ...log,
    entries: log.entries.map((entry) => {
      if (entry.type !== "download" || entry.made !== undefined) {
        return entry;
      }
      const made = madeOf(entry.file);
      return made === null ? entry : { ...entry, made };
    }),
  };
}
