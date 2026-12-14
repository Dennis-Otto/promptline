/**
 * The files sent with the messages of the chat, which the tools of files, such as add_picture,
 * import_svg and read_svg, alone may read: no client of the MCP server reads any other file of
 * this computer through it. The pictures that the tools show the agent, such as those of
 * render_preview, become files of the chat too, so that the agent can give them on, such as
 * to generate_pictures as the picture that new ones start from. Kept in the app's data, they
 * stay files of the chat after a start of the app, and a file of a temporary folder of before
 * reads from where it lies now.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DocumentError, type Generated } from "../shared/document/model.ts";

/** The ending of a file of a picture of a type. */
function endingOf(type: string): string {
  return type === "image/jpeg" ? "jpg" : type === "image/gif" ? "gif" : "png";
}

/** Where the files of the chat lie now, and which the app kept for the chat itself. */
export interface ChatPlaces {
  relocated(file: string): string;
  isKept(file: string): boolean;
}

/** Files where they are, and none kept by the app but those of this run. */
const IN_PLACE: ChatPlaces = {
  relocated: (file) => file,
  isKept: () => false,
};

export function attachedFiles(
  read: (file: string) => Uint8Array = (file) =>
    new Uint8Array(readFileSync(file)),
  folder: () => string = () =>
    mkdtempSync(path.join(tmpdir(), "promptline-tool-pictures-")),
  places: ChatPlaces = IN_PLACE,
) {
  const allowed = new Set<string>();
  const origins = new Map<string, Generated>();
  let keptIn: string | null = null;
  let kept = 0;
  return {
    /** A file saved for a message of the chat, with the request that made it, if one did. */
    add(file: string, origin?: Generated): void {
      allowed.add(path.resolve(file));
      if (origin) {
        origins.set(path.resolve(file), origin);
      }
    },
    /**
     * A picture that a tool showed the agent, kept as a file of the chat in a folder of
     * the app's own: its path.
     */
    keep(bytes: Uint8Array, type: string): string {
      keptIn ??= folder();
      kept += 1;
      const file = path.join(keptIn, `picture-${kept}.${endingOf(type)}`);
      writeFileSync(file, bytes, { mode: 0o600 });
      allowed.add(path.resolve(file));
      return file;
    },
    /** The request that made a picture of the chat; undefined for one that the user sent. */
    origin(file: string): Generated | undefined {
      return origins.get(path.resolve(file));
    },
    /**
     * The bytes of a file of the chat, from where it lies now, and of a file that the
     * app kept for the chat, such as a picture of the tools or a view of the 3D model,
     * after a start of the app too; a DocumentError for any other.
     */
    read(file: string): Uint8Array {
      const resolved = path.resolve(file);
      const now = path.resolve(places.relocated(resolved));
      if (!allowed.has(resolved) && !allowed.has(now) && !places.isKept(now)) {
        throw new DocumentError(
          "Only a file sent with a message of the chat can be placed.",
        );
      }
      return read(now);
    },
  };
}
