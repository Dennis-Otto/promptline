/**
 * Pictures of WebP as Promptline keeps them: the document holds PNG and JPEG, and
 * Electron's nativeImage, which makes the small pictures of the chat for the agent,
 * the phone and the slideshows, reads no WebP. So a WebP that comes in, sent with a
 * message of the chat, loaded from a link, made by the picture model or imported, is
 * read by the page of the window, whose Chromium reads WebP, and written again: as a
 * JPEG where it was lossy and opaque already, else as a PNG. Where the window can't,
 * the WebP stays as it came, and the tools that place it say why. A JPEG that its Exif
 * says to turn, as an upright photo of a phone, comes the same way: written again as it
 * shows, so that its size, the canvas and every other reader agree.
 */
import type * as Electron from "electron";
import {
  needsWindow,
  pictureSize,
  turnedJpeg,
  type WebpHeader,
  webpHeader,
} from "../shared/document/image.ts";
import { MOST_PIXELS } from "../shared/png.ts";
import { askPage, type Unavailable } from "./page.ts";

/** A WebP as a PNG or a JPEG, with the ending of its file. */
export interface Readable {
  readonly bytes: Uint8Array;
  readonly ending: "png" | "jpg";
}

/** Makes a WebP a PNG or a JPEG, and a JPEG to be turned an upright one; why not where the window can't. */
export type ConvertWebp = (
  bytes: Uint8Array,
) => Promise<Readable | Unavailable>;

/** The size of a picture that the window writes again, and what it becomes; null for none that it does. */
function headerOf(bytes: Uint8Array): WebpHeader | null {
  const size = turnedJpeg(bytes) ? pictureSize(bytes) : null;
  return size ? { ...size, becomes: "jpeg" } : webpHeader(bytes);
}

/** How long the page has to read a WebP and write it again, in milliseconds. */
export const WEBP_TIMEOUT = 30_000;

/** Asks the page of the window to write a WebP again as the PNG or the JPEG that it becomes. */
export function pageWebp(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = WEBP_TIMEOUT,
): ConvertWebp {
  const ask = askPage<{ bytes: Uint8Array; type: string }, Uint8Array>(
    ipc,
    window,
    "webp",
    (answer) =>
      answer instanceof Uint8Array
        ? answer
        : {
            unavailable:
              typeof answer === "string"
                ? answer
                : "the window wrote no picture",
          },
    timeout,
  );
  return async (bytes) => {
    const header = headerOf(bytes);
    if (!header) {
      return { unavailable: "it is no WebP that Promptline reads" };
    }
    if (header.width * header.height > MOST_PIXELS) {
      return {
        unavailable: `it has more than ${MOST_PIXELS / 1_000_000} megapixels`,
      };
    }
    const answer = await ask({ bytes, type: `image/${header.becomes}` });
    if ("unavailable" in answer) {
      return answer;
    }
    return pictureSize(answer)?.type === header.becomes
      ? { bytes: answer, ending: header.becomes === "jpeg" ? "jpg" : "png" }
      : { unavailable: `the window wrote no ${header.becomes.toUpperCase()}` };
  };
}

/** A file of a message or a link, by its name and its bytes. */
interface NamedFile {
  readonly name: string;
  readonly data: Uint8Array;
}

/**
 * A file whose bytes are a WebP as the PNG or the JPEG that the window makes of it,
 * its name with the ending of its new type, and a JPEG to be turned as an upright one;
 * any other file, and one that the window can't read, as it is.
 */
export async function readableFile<File extends NamedFile>(
  file: File,
  convert: ConvertWebp,
): Promise<File> {
  if (!needsWindow(file.data)) {
    return file;
  }
  const made = await convert(file.data);
  return "unavailable" in made
    ? file
    : {
        ...file,
        name: `${file.name.replace(/\.(webp|png|jpe?g)$/i, "")}.${made.ending}`,
        data: made.bytes,
      };
}

/** The files of a message, each WebP and each JPEG to be turned as the window writes it again. */
export function readableFiles<File extends NamedFile>(
  files: readonly File[],
  convert: ConvertWebp,
): Promise<File[]> {
  return Promise.all(files.map((file) => readableFile(file, convert)));
}
