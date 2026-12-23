/**
 * The files that the chat makes for itself, kept in the app's data rather than in a
 * temporary folder, which the system empties: the assembly guides, each in a folder
 * with its PDF, what it is made of and its pictures; the pictures that the tools show
 * the agent, such as those of render_preview, which the agent gives on by their paths;
 * the files that the agent exports for the user to download or open, such as an SVG or
 * a PNG; the views of the 3D model of show_3d, whose stills go into
 * guides; the new pictures of the picture model, with the pictures that they start
 * from, which the user chooses of and places later; and the files that the user sent
 * with the messages, which the agent names by their paths in the sessions that go on
 * after a start of the app. Those of an older Promptline lay in
 * temporary folders: each such folder is copied over the first time that the chat names
 * a file of it, and its old path then reads the copy, as the agent and the chat of a
 * project still name them so.
 *
 * What stays in a temporary folder is what nothing reads once it is used: the page of a
 * guide that is printed to its PDF, and the outlines and pictures that SolidCraft takes
 * into its design, which keeps its own copy of each.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Attachment, safeName } from "../shared/attachments.ts";
import type { ChatLog } from "../shared/chat-log.ts";

/** How the folder of an assembly guide begins, in the app's data as in a temporary folder of before. */
export const GUIDE_FOLDER = "promptline-guide-";

/** How a folder of the pictures of the tools begins. */
export const TOOL_FOLDER = "promptline-tool-pictures-";

/** How the folder of a file that the agent exported for the user begins. */
export const EXPORT_FOLDER = "promptline-export-";

/** How the folder of a view of the 3D model begins. */
export const VIEW_FOLDER = "promptline-view-";

/** How the folder of a request of new pictures begins. */
export const PICTURES_FOLDER = "promptline-pictures-";

/** How the folder of the files of a message begins. */
export const SENT_FOLDER = "promptline-sent-";

/** The folders under the chat's own, by how the folder of each file of them begins. */
const KINDS = {
  [GUIDE_FOLDER]: "guides",
  [TOOL_FOLDER]: "tool-pictures",
  [EXPORT_FOLDER]: "exports",
  [VIEW_FOLDER]: "views",
  [PICTURES_FOLDER]: "pictures",
  [SENT_FOLDER]: "sent",
};

type Kind = keyof typeof KINDS;

/** The file system that the folders take: Node's, or a fake of a test. */
export interface ChatFilesSystem {
  readonly exists: (file: string) => boolean;
  readonly copy: (from: string, to: string) => void;
}

const NODE: ChatFilesSystem = {
  exists: existsSync,
  // Beside its place first, so that a copy cut off, as by a full disk, never counts as one.
  copy: (from, to) => {
    const part = `${to}.part`;
    try {
      rmSync(part, { recursive: true, force: true });
      cpSync(from, part, { recursive: true, preserveTimestamps: true });
      renameSync(part, to);
    } finally {
      rmSync(part, { recursive: true, force: true });
    }
  },
};

export interface ChatFolders {
  /** The folder that new guides go into, each into a folder of its own. */
  readonly guides: string;
  /** A new folder for the pictures of the tools. */
  toolPictures(): string;
  /** The folder, made where it isn't, that the exported files go into, each into a folder of its own. */
  exports(): string;
  /** The folder, made where it isn't, that the views of the 3D model go into, each into a folder of its own. */
  views(): string;
  /** A new folder for a request of new pictures. */
  pictures(): string;
  /**
   * The files that go with a message, saved in a folder of its own that no other message
   * ever has: the agent goes on with its session after a start of the app, and a path
   * that another picture had by then gave it the wrong one.
   */
  sent(files: readonly Attachment[]): string[];
  /**
   * Where a file of the chat lies now: a file of a temporary folder of before in its
   * copy, which is made the first time; any other file where it is, and one whose folder
   * can't be copied now, such as onto a full disk, until it can.
   */
  relocated(file: string): string;
  /**
   * Whether a file is one that the app made and kept for the chat in a folder of its
   * own, such as a picture of the tools or a view, which the chat reads after a start
   * too, as the chat names some of them nowhere else.
   */
  isKept(file: string): boolean;
}

/** The parts of a path within a folder, or null for a path outside it. */
export function within(folder: string, file: string): string[] | null {
  const relative = path.relative(folder, path.resolve(file));
  return relative.startsWith("..") || path.isAbsolute(relative)
    ? null
    : relative.split(path.sep);
}

/** The chat's own folders under a folder of the app's data. */
export function chatFolders(
  root: string,
  temp: string = tmpdir(),
  system: ChatFilesSystem = NODE,
): ChatFolders {
  const guides = path.join(root, KINDS[GUIDE_FOLDER]);
  /** The folder of a kind, made where it isn't. */
  const made = (kind: Kind): string => {
    const folder = path.join(root, KINDS[kind]);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    return folder;
  };
  /** The kind of a folder of files by how its name begins, of a file within it. */
  const kindOf = (parts: string[] | null): Kind | undefined =>
    parts && parts.length > 1
      ? (Object.keys(KINDS) as Kind[]).find((each) =>
          (parts[0] as string).startsWith(each),
        )
      : undefined;
  return {
    guides,
    toolPictures: () => mkdtempSync(path.join(made(TOOL_FOLDER), TOOL_FOLDER)),
    exports: () => made(EXPORT_FOLDER),
    views: () => made(VIEW_FOLDER),
    pictures: () =>
      mkdtempSync(path.join(made(PICTURES_FOLDER), PICTURES_FOLDER)),
    sent: (files) => {
      const folder = mkdtempSync(path.join(made(SENT_FOLDER), SENT_FOLDER));
      const taken = new Set<string>();
      return files.map((file) => {
        const saved = path.join(folder, safeName(file.name, taken));
        writeFileSync(saved, file.data, { mode: 0o600 });
        return saved;
      });
    },
    relocated: (file) => {
      const parts = within(temp, file);
      const folder = parts?.[0] ?? "";
      const prefix = kindOf(parts);
      if (!prefix) {
        return file;
      }
      const moved = path.join(root, KINDS[prefix], ...(parts as string[]));
      const copy = path.join(root, KINDS[prefix], folder);
      if (!system.exists(copy) && system.exists(path.join(temp, folder))) {
        try {
          system.copy(path.join(temp, folder), copy);
        } catch {
          // A project opens all the same; its chat reads the file where it still lies.
        }
      }
      return system.exists(moved) ? moved : file;
    },
    isKept: (file) => {
      const parts = within(root, file);
      const kind = kindOf(parts?.slice(1) ?? null);
      return (
        parts?.length === 3 && kind !== undefined && parts[0] === KINDS[kind]
      );
    },
  };
}

/**
 * The chat with each file that it offers to download where it lies now, such as a
 * guide of a temporary folder of before in the app's data.
 */
export function relocatedChat(
  log: ChatLog,
  relocated: (file: string) => string,
): ChatLog {
  return {
    ...log,
    entries: log.entries.map((entry) => {
      if (entry.type !== "download") {
        return entry;
      }
      const file = relocated(entry.file);
      return file === entry.file ? entry : { ...entry, file };
    }),
  };
}
