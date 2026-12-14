/**
 * The files that the chat makes for itself, kept in the app's data rather than in a
 * temporary folder, which the system empties: the assembly guides, each in a folder
 * with its PDF, what it is made of and its pictures, and the pictures that the tools
 * show the agent, such as those of render_preview and show_3d, which the agent gives on
 * by their paths. Those of an older Promptline lay in temporary folders: each such
 * folder is copied over the first time that the chat names a file of it, and its old
 * path then reads the copy, as the agent and the chat of a project still name them so.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ChatLog } from "../shared/chat-log.ts";

/** How the folder of an assembly guide begins, in the app's data as in a temporary folder of before. */
export const GUIDE_FOLDER = "promptline-guide-";

/** How a folder of the pictures of the tools begins. */
export const TOOL_FOLDER = "promptline-tool-pictures-";

/** The folders under the chat's own, for guides and for the pictures of the tools. */
const KINDS = { [GUIDE_FOLDER]: "guides", [TOOL_FOLDER]: "tool-pictures" };

/** The file system that the folders take: Node's, or a fake of a test. */
export interface ChatFilesSystem {
  readonly exists: (file: string) => boolean;
  readonly copy: (from: string, to: string) => void;
}

const NODE: ChatFilesSystem = {
  exists: existsSync,
  copy: (from, to) =>
    cpSync(from, to, { recursive: true, preserveTimestamps: true }),
};

export interface ChatFolders {
  /** The folder that new guides go into, each into a folder of its own. */
  readonly guides: string;
  /** A new folder for the pictures of the tools. */
  toolPictures(): string;
  /**
   * Where a file of the chat lies now: a file of a temporary folder of before in its
   * copy, which is made the first time; any other file where it is.
   */
  relocated(file: string): string;
  /** Whether a file is a picture of the tools that the app kept, which the chat reads after a start too. */
  isToolPicture(file: string): boolean;
}

/** The chat's own folders under a folder of the app's data. */
export function chatFolders(
  root: string,
  temp: string = tmpdir(),
  system: ChatFilesSystem = NODE,
): ChatFolders {
  const guides = path.join(root, KINDS[GUIDE_FOLDER]);
  const tools = path.join(root, KINDS[TOOL_FOLDER]);
  /** The first folder of a path within a folder, or null for a path outside it. */
  const within = (folder: string, file: string): string[] | null => {
    const relative = path.relative(folder, path.resolve(file));
    return relative.startsWith("..") || path.isAbsolute(relative)
      ? null
      : relative.split(path.sep);
  };
  return {
    guides,
    toolPictures: () => {
      mkdirSync(tools, { recursive: true, mode: 0o700 });
      return mkdtempSync(path.join(tools, TOOL_FOLDER));
    },
    relocated: (file) => {
      const parts = within(temp, file);
      const folder = parts?.[0] ?? "";
      const prefix = [GUIDE_FOLDER, TOOL_FOLDER].find(
        (each) => folder.startsWith(each) && parts && parts.length > 1,
      ) as keyof typeof KINDS | undefined;
      if (!prefix) {
        return file;
      }
      const moved = path.join(root, KINDS[prefix], ...(parts as string[]));
      const copy = path.join(root, KINDS[prefix], folder);
      if (!system.exists(copy) && system.exists(path.join(temp, folder))) {
        system.copy(path.join(temp, folder), copy);
      }
      return system.exists(moved) ? moved : file;
    },
    isToolPicture: (file) => {
      const parts = within(tools, file);
      return (
        parts !== null &&
        parts.length === 2 &&
        (parts[0] as string).startsWith(TOOL_FOLDER)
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
