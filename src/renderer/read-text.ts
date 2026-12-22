/**
 * The text of a picture read here on the computer: the page gets the language data of
 * Tesseract from the main process, which downloads them once, Tesseract.js reads the
 * picture in a worker of its own, and the bar above the canvas shows it at work and how
 * it ended.
 */
import type { DepthLook } from "../shared/depth-look.ts";
import {
  linesOfBlocks,
  type ReadText,
  TEXT_LANGUAGES,
} from "../shared/document/text-read.ts";

/** What precedes why Tesseract didn't come. */
export const NO_READER =
  "Tesseract, which reads the text of a picture here on the computer, didn't come";

/**
 * The folder of the language data, as the main process sent their files, or why they
 * didn't come: Tesseract.js takes the folder and finds each language's file in it.
 */
export function languagesOf(
  sent: unknown,
): { readonly folder: string } | { readonly why: string } {
  const files = (sent ?? {}) as Record<string, unknown>;
  const addresses = TEXT_LANGUAGES.map((language) => files[language]);
  if (addresses.every((address) => typeof address === "string")) {
    const first = addresses[0] as string;
    return { folder: first.slice(0, first.lastIndexOf("/")) };
  }
  return {
    why:
      typeof files.why === "string"
        ? files.why
        : "the main process gave no language data of Tesseract",
  };
}

/** What Tesseract.js read of a picture: its blocks, as its JSON gives them, and the size it read it at. */
export interface Recognized {
  readonly blocks: unknown;
  readonly width: number;
  readonly height: number;
}

/** What the page needs to read a text: the language data, Tesseract, and the bar. */
export interface TextPage {
  /** The folder of the language data, downloaded once by the main process; why not where they don't come. */
  readonly languages: () => Promise<
    { readonly folder: string } | { readonly why: string }
  >;
  /** Tesseract.js reads the picture with the language data of the folder. */
  readonly recognize: (src: string, folder: string) => Promise<Recognized>;
  readonly shown: (look: DepthLook) => void;
}

/**
 * The text of a picture, line by line, as Tesseract read it, with the bar's look of
 * how it ended; why not, as words for the agent, where it couldn't read.
 */
export async function readTextIn(
  src: string,
  page: TextPage,
): Promise<ReadText | string> {
  const languages = await page.languages();
  if ("why" in languages) {
    const why = `${NO_READER}: ${languages.why}`;
    page.shown({ kind: "text-failed", why });
    return why;
  }
  page.shown({ kind: "text" });
  try {
    const read = await page.recognize(src, languages.folder);
    const lines = linesOfBlocks(read.blocks, read.width, read.height);
    page.shown({ kind: "text-done", lines: lines.length });
    return { lines };
  } catch (error) {
    const why = `Tesseract couldn't read the picture: ${(error as Error).message || "it said not why"}`;
    page.shown({ kind: "text-failed", why });
    return why;
  }
}

/** What starts workers, such as the window. */
export interface WorkerScope<Started> {
  Worker: new (...given: never[]) => Started;
}

/**
 * What `start` gives, and the worker that it starts before it returns: Tesseract.js
 * hands out its worker only once it is ready, and one that never gets there, as without
 * its language data, would stay with its WebAssembly for as long as the window.
 */
export function withItsWorker<Made, Started>(
  scope: WorkerScope<Started>,
  start: () => Made,
): { readonly made: Made; readonly worker: Started | null } {
  const Own = scope.Worker as unknown as new (...given: unknown[]) => object;
  let worker: Started | null = null;
  scope.Worker = class extends Own {
    constructor(...given: unknown[]) {
      super(...given);
      worker = this as unknown as Started;
    }
  } as unknown as WorkerScope<Started>["Worker"];
  try {
    return { made: start(), worker };
  } finally {
    scope.Worker = Own as unknown as WorkerScope<Started>["Worker"];
  }
}
