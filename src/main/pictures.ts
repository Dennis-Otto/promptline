/**
 * The pictures of the chat that Codex makes: the request goes to Codex with the
 * pictures it starts from as files, the new ones become files of the chat, which the
 * tools may place, and the chat shows them as a slideshow to choose from.
 */
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Framed } from "../shared/document/clip.ts";
import { pictureMm, pictureSize } from "../shared/document/image.ts";
import type { Generated } from "../shared/document/model.ts";
import type { AgentProcess } from "./agents/claude.ts";
import { generatePictures } from "./agents/codex.ts";
import {
  type Fetcher,
  OPENAI_MODEL,
  openaiPictures,
} from "./openai-pictures.ts";

/** What a picture was asked for, with the frame over its part where it was drawn from one. */
function originOf(
  prompt: string,
  provider: string,
  framed: Framed | undefined,
  model?: string,
): Generated {
  return {
    prompt,
    provider,
    ...(model ? { model } : {}),
    ...(framed ? { frame: framed.frame } : {}),
  };
}

/** The pictures that new ones start from, as files in a folder, each of its own kind. */
function referenceFiles(folder: string, from: readonly string[]): string[] {
  return from.map((url, at) => {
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
}

/** A picture as the chat shows it: its file, and its data as a data URL. */
export interface ShownPicture {
  readonly path: string;
  readonly url: string;
}

/** What a request for pictures needs of the app. */
export interface PictureHost {
  /** The program of Codex; null where it isn't installed. */
  program(): Promise<string | null>;
  /** Starts a program with the arguments; undefined where the app starts none. */
  readonly spawn?:
    | ((args: readonly string[], program: string) => AgentProcess)
    | undefined;
  /** Where Codex keeps its data. */
  readonly home: string;
  /** The files of the chat, which the tools may read. */
  readonly attached: {
    add(file: string, origin?: Generated): void;
    read(file: string): Uint8Array;
  };
  /** Shows the new pictures in the chat. */
  show(pictures: readonly ShownPicture[]): void;
  /** A new folder for the pictures that the request starts from. */
  folder?(): string;
}

/** Whether a picture is a GIF, by its first bytes, such as an animation of the 3D model. */
function isGif(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 3)).toString("latin1") === "GIF";
}

/** A picture as a data URL, of its own kind. */
export function pictureUrl(bytes: Uint8Array): string {
  const type = isGif(bytes) ? "gif" : (pictureSize(bytes)?.type ?? "png");
  return `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Asks Codex for pictures for the chat; their files, or why there are none. */
export async function chatPictures(
  host: PictureHost,
  prompt: string,
  count: number,
  from: readonly string[],
  framed?: Framed,
): Promise<{ files: string[] } | { why: string }> {
  const program = await host.program();
  if (!program || !host.spawn) {
    return {
      why: "Codex isn't installed here: the app of Codex from OpenAI, signed in with ChatGPT, makes the pictures.",
    };
  }
  const spawn = host.spawn;
  const folder =
    host.folder?.() ?? mkdtempSync(path.join(tmpdir(), "promptline-pictures-"));
  // The pictures that the new ones start from, as files that Codex is given.
  const references = referenceFiles(folder, from);
  const made = await generatePictures(
    (args) => spawn(args, program),
    { prompt, count, references },
    folder,
    host.home,
  );
  if ("files" in made) {
    shown(host, made.files, originOf(prompt, "chatgpt", framed));
  }
  return made;
}

/**
 * Makes new pictures files of the chat, each with what it was asked for, which goes
 * with it onto the artboard, and shows them in the chat.
 */
function shown(
  host: PictureHost,
  files: readonly string[],
  origin: Generated,
): void {
  for (const file of files) {
    host.attached.add(file, origin);
  }
  host.show(
    files.map((file) => ({
      path: file,
      url: pictureUrl(host.attached.read(file)),
    })),
  );
}

/** Asks the API of OpenAI for pictures for the chat, with the user's key; their files, or why there are none. */
export async function keyPictures(
  host: PictureHost,
  key: string | null,
  fetcher: Fetcher,
  prompt: string,
  count: number,
  from: readonly string[],
  framed?: Framed,
): Promise<{ files: string[] } | { why: string }> {
  if (!key) {
    return {
      why: "No key of the OpenAI API is saved: the user adds one in the settings, under Pictures.",
    };
  }
  const folder =
    host.folder?.() ?? mkdtempSync(path.join(tmpdir(), "promptline-pictures-"));
  const made = await openaiPictures(
    fetcher,
    key,
    { prompt, count, from, ...(framed ? { shape: framed.shape } : {}) },
    folder,
  );
  if ("files" in made) {
    shown(host, made.files, originOf(prompt, "openai", framed, OPENAI_MODEL));
  }
  return made;
}

/**
 * A picture file that stands in for the picture model, as the end-to-end test names
 * one in PROMPTLINE_PICTURE_STAND_IN, so that no test asks a real one, whose pictures
 * cost the user: a copy of it as the one new picture, shown as the chat shows new ones.
 * The pictures that it was to start from lie beside it as the model would get them, so
 * that a test sees them.
 */
export async function standInPictures(
  host: PictureHost,
  file: string,
  prompt: string,
  from: readonly string[] = [],
  framed?: Framed,
): Promise<{ files: string[] } | { why: string }> {
  const folder =
    host.folder?.() ?? mkdtempSync(path.join(tmpdir(), "promptline-pictures-"));
  referenceFiles(folder, from);
  const copy = path.join(folder, path.basename(file));
  try {
    copyFileSync(file, copy);
  } catch {
    return {
      why: `The picture ${file} that stands in for the picture model isn't there.`,
    };
  }
  shown(host, [copy], originOf(prompt, "stand-in", framed));
  return { files: [copy] };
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
