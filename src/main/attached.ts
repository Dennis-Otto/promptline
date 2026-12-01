/**
 * The files sent with the messages of the chat, which the tool add_picture alone may
 * read: no client of the MCP server reads any other file of this computer through it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { DocumentError } from "../shared/document/model.ts";

export function attachedFiles(
  read: (file: string) => Uint8Array = (file) =>
    new Uint8Array(readFileSync(file)),
) {
  const allowed = new Set<string>();
  return {
    /** A file saved for a message of the chat. */
    add(file: string): void {
      allowed.add(path.resolve(file));
    },
    /** The bytes of a file of the chat; a DocumentError for any other. */
    read(file: string): Uint8Array {
      const resolved = path.resolve(file);
      if (!allowed.has(resolved)) {
        throw new DocumentError(
          "Only a picture sent with a message of the chat can be placed.",
        );
      }
      return read(resolved);
    },
  };
}
