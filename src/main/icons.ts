/**
 * The icons of the library for the chat, read from icons.json beside the page the
 * first time that an agent looks for one, and kept: the app starts without them.
 */
import { readFile } from "node:fs/promises";
import { type Icon, iconsFrom } from "../shared/document/icons.ts";

/** The icons of a file, read once; none where it can't be read, which the next call tries again. */
export function iconLibrary(
  file: string,
  read: (file: string) => Promise<string> = (each) => readFile(each, "utf8"),
): () => Promise<readonly Icon[]> {
  let icons: Promise<readonly Icon[]> | null = null;
  return () => {
    icons ??= read(file)
      .then((text) => iconsFrom(JSON.parse(text)))
      .catch(() => {
        icons = null;
        return [];
      });
    return icons;
  };
}
