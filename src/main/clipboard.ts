/**
 * The clipboard of the system, which other programs share: what Promptline copies goes
 * there as SVG too, so that Inkscape or Illustrator paste it, and what they copied
 * comes from there, as the SVG of shapes, as a picture, as a PDF, or as files copied in
 * Explorer or the Finder, which a paste takes as a drop onto the window does. The main
 * process reads it, as the page of the window reaches nothing of the system: the page
 * hears the names of the files, never their paths.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pictureSize, startMm } from "../shared/document/image.ts";
import { isPdf } from "./pdf-read.ts";

/** An entry of the clipboard, as Electron reads it: its types and their payloads. */
export interface ClipboardEntry {
  readonly types: readonly string[];
  getType(type: string): Promise<unknown>;
}

/** The part of the clipboard of Electron that Promptline takes. */
export interface ClipboardLike {
  read(): Promise<readonly ClipboardEntry[]>;
  readText(): Promise<string>;
  write(entries: unknown[]): Promise<void>;
  writeText(text: string): Promise<void>;
}

/** Makes an entry of the clipboard of payloads by their types, as Electron's ClipboardItem. */
export type MakeEntry = (payloads: Record<string, string | Blob>) => unknown;

/** What the clipboard holds that Promptline can paste. */
export interface Pasted {
  /** The text of an SVG, as drawing programs copy shapes. */
  readonly svg: string | null;
  /** A picture as a data URL of PNG, in its size in mm. */
  readonly picture: {
    readonly src: string;
    readonly width: number;
    readonly height: number;
  } | null;
  /** Whether it holds the data of a PDF that a paste imports, where no SVG comes with it. */
  readonly pdf: boolean;
  /** The names of the files copied in a file manager that a paste takes, in their order. */
  readonly files: readonly string[];
}

/** The most that the clipboard gives or takes, as an import takes. */
export const MAX_CLIPBOARD = 20 * 1024 * 1024;

const isSvg = (text: string) =>
  text.length <= MAX_CLIPBOARD && /<svg[\s>]/i.test(text);

/** The payload of an entry of a type as text or as bytes; null without one, or where it went meanwhile. */
async function payload(
  entries: readonly ClipboardEntry[],
  type: string,
): Promise<Blob | null> {
  const entry = entries.find((each) => each.types.includes(type));
  const data = await entry?.getType(type).catch(() => null);
  return data instanceof Blob && data.size <= MAX_CLIPBOARD ? data : null;
}

/**
 * The types under which programs put a PDF onto the clipboard, as Electron names those
 * it doesn't know itself: Illustrator's on Windows and on macOS among them.
 */
const PDF_TYPE =
  /^application\/pdf$|format="?(application\/pdf|com\.adobe\.pdf|portable document format|pdf)"?$/i;

/** The path of a file by its address; null for an address of anything else, or of no path here. */
function pathOf(address: string): string | null {
  try {
    return fileURLToPath(address);
  } catch {
    return null;
  }
}

/**
 * The files that the clipboard holds as a file manager copied them, by their paths, of
 * those that `takes` says Promptline takes, each once.
 */
export async function clipboardFiles(
  entries: readonly ClipboardEntry[],
  takes: (file: string) => boolean,
): Promise<string[]> {
  const list = await payload(entries, "text/uri-list");
  const lines = list ? (await list.text()).split(/\r?\n/) : [];
  return [...new Set(lines.map((line) => pathOf(line.trim())))].filter(
    (file) => file !== null && takes(file),
  ) as string[];
}

/** The data of the PDF that the clipboard holds; null without one. */
export async function clipboardPdf(
  entries: readonly ClipboardEntry[],
): Promise<Uint8Array | null> {
  const type = entries
    .flatMap((entry) => entry.types)
    .find((each) => PDF_TYPE.test(each));
  const data = type ? await payload(entries, type) : null;
  const bytes = data ? new Uint8Array(await data.arrayBuffer()) : null;
  return bytes && isPdf(bytes) ? bytes : null;
}

/** What the clipboard holds: SVG and a picture where it has one, whether a PDF, and files that `takes` names. */
export async function readClipboard(
  clipboard: ClipboardLike,
  takes: (file: string) => boolean,
): Promise<Pasted> {
  const entries = await clipboard.read().catch(() => []);
  const svgBlob = await payload(entries, "image/svg+xml");
  const text = svgBlob
    ? await svgBlob.text()
    : await clipboard.readText().catch(() => "");
  const pngBlob = await payload(entries, "image/png");
  const png = pngBlob ? new Uint8Array(await pngBlob.arrayBuffer()) : null;
  const size = png ? pictureSize(png) : null;
  const files = await clipboardFiles(entries, takes);
  return {
    files: files.map((file) => path.basename(file)),
    pdf: !isSvg(text) && (await clipboardPdf(entries)) !== null,
    svg: isSvg(text) ? text : null,
    picture:
      png && size
        ? {
            src: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
            // As large as it engraves sharply: a screenshot knows no size of its own.
            ...startMm(size, { width: Infinity, height: Infinity }),
          }
        : null,
  };
}

/**
 * Puts the SVG of what Promptline copied onto the clipboard, as SVG and as text, or as
 * text alone where the system takes no SVG; false for anything that is no SVG.
 */
export async function writeClipboard(
  clipboard: ClipboardLike,
  makeEntry: MakeEntry,
  svg: unknown,
): Promise<boolean> {
  if (typeof svg !== "string" || !isSvg(svg)) {
    return false;
  }
  try {
    await clipboard.write([
      makeEntry({
        "text/plain": svg,
        "image/svg+xml": new Blob([svg], { type: "image/svg+xml" }),
      }),
    ]);
  } catch {
    await clipboard.writeText(svg);
  }
  return true;
}

/** The most characters of a text that the chat copies. */
export const MAX_COPIED_TEXT = 1_000_000;

/** Puts a text, such as a reply of the agent, onto the clipboard as plain text; false for anything else. */
export async function copyText(
  clipboard: ClipboardLike,
  text: unknown,
): Promise<boolean> {
  if (typeof text !== "string" || text.length > MAX_COPIED_TEXT) {
    return false;
  }
  await clipboard.writeText(text);
  return true;
}
