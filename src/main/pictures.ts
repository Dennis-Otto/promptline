/**
 * The pictures of the chat that Codex makes: the request goes to Codex with the
 * pictures it starts from as files, the new ones become files of the chat, which the
 * tools may place, and the chat shows them as a slideshow to choose from.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pictureMm, pictureSize } from "../shared/document/image.ts";
import type { AgentProcess } from "./agents/claude.ts";
import { generatePictures } from "./agents/codex.ts";

/** A picture as the chat shows it: its file, and its data as a data URL. */
export interface ShownPicture {
  readonly path: string;
  readonly url: string;
}

/** What a request for pictures needs of the app. */
export interface PictureHost {
  /** The program of Codex; null where it isn't installed. */
  program(): string | null;
  /** Starts a program with the arguments; undefined where the app starts none. */
  readonly spawn?:
    | ((args: readonly string[], program: string) => AgentProcess)
    | undefined;
  /** Where Codex keeps its data. */
  readonly home: string;
  /** The files of the chat, which the tools may read. */
  readonly attached: {
    add(file: string): void;
    read(file: string): Uint8Array;
  };
  /** Shows the new pictures in the chat. */
  show(pictures: readonly ShownPicture[]): void;
  /** A new folder for the pictures that the request starts from. */
  folder?(): string;
}

/** A picture as a data URL, of its own kind. */
export function pictureUrl(bytes: Uint8Array): string {
  const type = pictureSize(bytes)?.type ?? "png";
  return `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Asks Codex for pictures for the chat; their files, or why there are none. */
export async function chatPictures(
  host: PictureHost,
  prompt: string,
  count: number,
  from: readonly string[],
): Promise<{ files: string[] } | { why: string }> {
  const program = host.program();
  if (!program || !host.spawn) {
    return {
      why: "Codex isn't installed here: the app of Codex from OpenAI, signed in with ChatGPT, makes the pictures.",
    };
  }
  const spawn = host.spawn;
  const folder =
    host.folder?.() ?? mkdtempSync(path.join(tmpdir(), "promptline-pictures-"));
  // The pictures that the new ones start from, as files that Codex is given.
  const references = from.map((url, at) => {
    const jpeg = url.startsWith("data:image/jpeg");
    const file = path.join(folder, `from-${at + 1}.${jpeg ? "jpg" : "png"}`);
    writeFileSync(
      file,
      Buffer.from(url.slice(url.indexOf(",") + 1), "base64"),
      {
        mode: 0o600,
      },
    );
    return file;
  });
  const made = await generatePictures(
    (args) => spawn(args, program),
    { prompt, count, references },
    folder,
    host.home,
  );
  if ("files" in made) {
    for (const file of made.files) {
      host.attached.add(file);
    }
    host.show(
      made.files.map((file) => ({
        path: file,
        url: pictureUrl(host.attached.read(file)),
      })),
    );
  }
  return made;
}

/**
 * Where a picture chosen in the chat goes on the artboard: in its middle, as large as
 * its density makes it but no more than six tenths of the artboard either way.
 */
export function pickedPlace(
  bytes: Uint8Array,
  artboard: { readonly width: number; readonly height: number },
): { x: number; y: number; width: number; height: number } | null {
  const size = pictureSize(bytes);
  if (!size) {
    return null;
  }
  const natural = pictureMm(size);
  const scale = Math.min(
    1,
    (artboard.width * 0.6) / natural.width,
    (artboard.height * 0.6) / natural.height,
  );
  const [width, height] = [natural.width * scale, natural.height * scale];
  return {
    x: (artboard.width - width) / 2,
    y: (artboard.height - height) / 2,
    width,
    height,
  };
}
