/**
 * The files sent with the messages of the chat, which the tools of files, such as add_picture,
 * import_svg and read_svg, alone may read: no client of the MCP server reads any other file of
 * this computer through it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { DocumentError, type Generated } from "../shared/document/model.ts";

export function attachedFiles(
  read: (file: string) => Uint8Array = (file) =>
    new Uint8Array(readFileSync(file)),
) {
  const allowed = new Set<string>();
  const origins = new Map<string, Generated>();
  return {
    /** A file saved for a message of the chat, with the request that made it, if one did. */
    add(file: string, origin?: Generated): void {
      allowed.add(path.resolve(file));
      if (origin) {
        origins.set(path.resolve(file), origin);
      }
    },
    /** The request that made a picture of the chat; undefined for one that the user sent. */
    origin(file: string): Generated | undefined {
      return origins.get(path.resolve(file));
    },
    /** The bytes of a file of the chat; a DocumentError for any other. */
    read(file: string): Uint8Array {
      const resolved = path.resolve(file);
      if (!allowed.has(resolved)) {
        throw new DocumentError(
          "Only a file sent with a message of the chat can be placed.",
        );
      }
      return read(resolved);
    },
  };
}
