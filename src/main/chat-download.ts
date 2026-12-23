/**
 * The files of the chat that the user downloads, such as an assembly guide as a PDF or
 * a picture: saved where the user chooses. A file comes by its path where the chat
 * holds it, and else a picture by its data URL, such as one chosen in a chat of
 * before. A PDF of the chat also opens in the program of the system. docs/mcp.md
 */
import { mkdtempSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ElectronApi } from "./app/host.ts";

/** The types that a data URL may hold, by the extension of their file. */
const TYPES: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
};

/** A name for a file that a file name can hold, with its extension. */
function fileName(name: string, extension: string): string {
  const plain = path
    .basename(name.replace(/\\/g, "/"))
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .trim()
    .slice(0, 120);
  const own = path.extname(plain).slice(1).toLowerCase();
  return own === extension || (own === "jpeg" && extension === "jpg")
    ? plain
    : `${plain || "download"}.${extension}`;
}

/**
 * The bytes and the name of a file of the chat to download: by its file where the
 * chat holds it, else by a data URL of a picture or a PDF; null where neither is.
 */
export function downloadOf(
  asked: unknown,
  read: (file: string) => Uint8Array,
): { readonly bytes: Uint8Array; readonly name: string } | null {
  const { file, url, name } = (asked ?? {}) as Record<string, unknown>;
  const named = typeof name === "string" ? name : "";
  if (typeof file === "string") {
    try {
      const bytes = read(file);
      const extension = path.extname(file).slice(1).toLowerCase() || "bin";
      return { bytes, name: fileName(named || path.basename(file), extension) };
    } catch {
      // Not a file of the chat, or one that is gone: by its data URL, where it has one.
    }
  }
  const data =
    typeof url === "string"
      ? /^data:(image\/png|image\/jpeg|application\/pdf);base64,([A-Za-z0-9+/]+=*)$/.exec(
          url,
        )
      : null;
  return data
    ? {
        bytes: new Uint8Array(Buffer.from(data[2] as string, "base64")),
        name: fileName(named, TYPES[data[1] as string] as string),
      }
    : null;
}

/**
 * Saves a file of the chat where the user chooses: saved, cancelled, or gone where
 * the chat holds it no more; failed where it can't be written, as over a PDF that
 * another program has open, once `failed` told the user its name and why.
 */
export async function downloadChatFile(
  electron: Pick<ElectronApi, "dialog">,
  asked: unknown,
  read: (file: string) => Uint8Array,
  failed: (file: string, why: string) => Promise<void>,
): Promise<"saved" | "cancelled" | "gone" | "failed"> {
  const found = downloadOf(asked, read);
  if (!found) {
    return "gone";
  }
  const extension = path.extname(found.name).slice(1);
  const chosen = await electron.dialog.showSaveDialog({
    defaultPath: found.name,
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
  });
  if (chosen.canceled || !chosen.filePath) {
    return "cancelled";
  }
  try {
    writeFileSync(chosen.filePath, found.bytes);
  } catch (error) {
    await failed(path.basename(chosen.filePath), (error as Error).message);
    return "failed";
  }
  return "saved";
}

/** Opens a PDF of the chat in the program of the system; whether it did. */
export async function openChatFile(
  electron: Pick<ElectronApi, "shell">,
  file: unknown,
  read: (file: string) => Uint8Array,
): Promise<boolean> {
  if (typeof file !== "string" || path.extname(file).toLowerCase() !== ".pdf") {
    return false;
  }
  try {
    read(file);
  } catch {
    return false;
  }
  return (await electron.shell.openPath(path.resolve(file))) === "";
}

/**
 * When a file of the chat was made, in milliseconds since 1970, as its own time says:
 * for a chat of before, which kept no time of its files; null where it is gone.
 */
export function fileMade(
  file: string,
  stat: (file: string) => { isFile(): boolean; mtimeMs: number } = statSync,
): number | null {
  try {
    const found = stat(file);
    return found.isFile() ? Math.round(found.mtimeMs) : null;
  } catch {
    return null;
  }
}

/**
 * A file that the agent made for the user to download from the chat, such as an export
 * as PNG, in a folder of its own that only the user may read: its file and its size.
 */
export function keptDownload(
  bytes: Uint8Array,
  name: string,
  folder = tmpdir(),
): { readonly file: string; readonly size: number } {
  const own = mkdtempSync(path.join(folder, "promptline-export-"));
  const file = path.join(own, path.basename(name));
  writeFileSync(file, bytes, { mode: 0o600 });
  return { file, size: bytes.length };
}
