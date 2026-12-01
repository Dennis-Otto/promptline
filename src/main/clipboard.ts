/**
 * The clipboard of the system, which other programs share: what Promptline copies goes
 * there as SVG too, so that Inkscape or Illustrator paste it, and what they copied
 * comes from there, as the SVG of shapes or as a picture. The main process reads it,
 * as the page of the window reaches nothing of the system.
 */
import { pictureMm, pictureSize } from "../shared/document/image.ts";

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
}

/** The most that the clipboard gives or takes, as an import takes. */
export const MAX_CLIPBOARD = 20 * 1024 * 1024;

const isSvg = (text: string) =>
  text.length <= MAX_CLIPBOARD && /<svg[\s>]/i.test(text);

/** The payload of an entry of a type as text or as bytes; null without one. */
async function payload(
  entries: readonly ClipboardEntry[],
  type: string,
): Promise<Blob | null> {
  const entry = entries.find((each) => each.types.includes(type));
  const data = entry ? await entry.getType(type) : null;
  return data instanceof Blob && data.size <= MAX_CLIPBOARD ? data : null;
}

/** What the clipboard holds: SVG where it has one, a picture where it has one. */
export async function readClipboard(clipboard: ClipboardLike): Promise<Pasted> {
  const entries = await clipboard.read().catch(() => []);
  const svgBlob = await payload(entries, "image/svg+xml");
  const text = svgBlob
    ? await svgBlob.text()
    : await clipboard.readText().catch(() => "");
  const pngBlob = await payload(entries, "image/png");
  const png = pngBlob ? new Uint8Array(await pngBlob.arrayBuffer()) : null;
  const size = png ? pictureSize(png) : null;
  return {
    svg: isSvg(text) ? text : null,
    picture:
      png && size
        ? {
            src: `data:image/png;base64,${Buffer.from(png).toString("base64")}`,
            ...pictureMm(size),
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
