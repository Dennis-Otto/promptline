/**
 * PDFs read with pdf.js, of Mozilla under the Apache License 2.0, into the drawing of
 * each page: the list of its operators, with the outlines of the glyphs of each font
 * that the PDF holds, its pictures as pixels, and its optional content, such as the
 * layers of Illustrator, as the PDF shows it. Illustrator's .ai is mostly a PDF inside,
 * which reads the same. pdf.js loads the first time a PDF comes, so that the app starts
 * without it; it reads in this process, without a worker of its own, and runs no code
 * of the file. The fonts that the PDF names but doesn't hold stay without outlines, as
 * Promptline gives no font of its own in their place.
 */
import { createRequire } from "node:module";
import path from "node:path";
import type { Matrix } from "../shared/document/model.ts";
import {
  drawPage,
  PDF_OPS,
  type PdfFont,
  type PdfImage,
  type PdfOperators,
  type PdfSource,
} from "../shared/document/pdf-draw.ts";
import type { PdfPage, PdfRead } from "../shared/document/pdf-import.ts";
import type { Work } from "./work/jobs.ts";
import { SIDE_THREADS } from "./work/thread.ts";

/** The endings of the files that the import reads as PDF: PDF, and .ai of Illustrator with its PDF inside. */
export const PDF_FILE = /\.(pdf|ai)$/i;

/** The most pages that one import reads, as many as the plates of a drawing. */
export const MAX_PDF_PAGES = 50;

/**
 * How many pages of a PDF have their pictures made PNGs at once: one for each thread
 * side by side, so that a scan of many pages keeps the pixels of a few only.
 */
export const PAGES_AT_ONCE = SIDE_THREADS;

/** How long the reading waits for a font or a picture that pdf.js still decodes, in ms. */
export const OBJECT_WAIT = 20_000;

const MM_PER_PT = 25.4 / 72;

/** Whether bytes are a PDF: its header within the first KB, where readers look for it. */
export function isPdf(bytes: Uint8Array): boolean {
  return new TextDecoder("latin1")
    .decode(bytes.subarray(0, 1024))
    .includes("%PDF-");
}

/** Why a PDF locked by a password can't be read. */
export const PDF_LOCKED =
  "The PDF is locked by a password: open it in a PDF viewer and save it without one.";

/** Why a file whose name says PDF or .ai can't be read: an .ai without PDF inside says how to save one. */
export function noPdf(name: string): string {
  return /\.ai$/i.test(name)
    ? `${name} holds no PDF: save it in Illustrator with "Create PDF Compatible File", or as a PDF.`
    : `${name} is no PDF.`;
}

/** The objects that pdf.js keeps, as far as the reading waits for them. */
export interface PdfObjects {
  get(id: string, callback: (value: unknown) => void): unknown;
}

/** The two stores of the objects of a page: those of the page, and those that the pages share, whose ids start with g_. */
export interface PdfStores {
  readonly objs: PdfObjects;
  readonly commonObjs: PdfObjects & {
    has(id: string): boolean;
    get(id: string): unknown;
  };
}

/** An object of pdf.js once it is there; undefined where it doesn't come within `wait` ms. */
export function settled(
  objects: PdfObjects,
  id: string,
  wait = OBJECT_WAIT,
): Promise<unknown> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), wait);
    objects.get(id, (value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

/**
 * The fonts and the pictures that a list of operators names, once pdf.js has them: it
 * lists each as a dependency before the operators that need it, those of the glyphs of
 * fonts of Type 3 too.
 */
export async function dependencies(
  { fnArray, argsArray }: PdfOperators,
  stores: PdfStores,
  wait = OBJECT_WAIT,
): Promise<Map<string, unknown>> {
  const ids = new Set<string>();
  fnArray.forEach((fn, at) => {
    if (fn === PDF_OPS.dependency) {
      for (const id of argsArray[at] as string[]) {
        ids.add(id);
      }
    }
  });
  return new Map(
    await Promise.all(
      [...ids].map(
        async (id) =>
          [
            id,
            await settled(
              id.startsWith("g_") ? stores.commonObjs : stores.objs,
              id,
              wait,
            ),
          ] as const,
      ),
    ),
  );
}

/**
 * Where the drawing of a page looks up what its operators name. A font that pdf.js
 * couldn't load counts as one that the PDF doesn't hold, so that its text is noted.
 */
export function sourceOf(
  objects: ReadonlyMap<string, unknown>,
  stores: PdfStores,
  visible: (properties: unknown) => boolean,
): PdfSource {
  const object = (id: string) => {
    const value = objects.get(id);
    return typeof value === "object" && value !== null ? value : undefined;
  };
  return {
    font: (id) => (object(id) as PdfFont | undefined) ?? { missingFile: true },
    glyph: (font, character) => {
      const id = `${font}_path_${character}`;
      return stores.commonObjs.has(id)
        ? (stores.commonObjs.get(id) as { path: ArrayLike<number> }).path
        : undefined;
    },
    image: (id) => object(id) as PdfImage | undefined,
    visible,
  };
}

/**
 * The one matrix of the DOM that pdf.js takes to read, not to draw: where a glyph of a
 * font of Type 3 is a bitmap, it makes an outline of it, through a matrix that it only
 * scales and moves. Node has no DOMMatrix, and the canvas from which pdf.js would take
 * one stays out of the installers, as Promptline draws nothing with it; so this one
 * stands in, in the tests as in the app.
 */
export class GlyphMatrix {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;

  /** The matrix scaled after it, as DOMMatrix.scaleSelf does. */
  scaleSelf(x: number, y = x): this {
    this.a *= x;
    this.b *= x;
    this.c *= y;
    this.d *= y;
    return this;
  }

  /** The matrix moved after it, as DOMMatrix.translateSelf does. */
  translateSelf(x: number, y = 0): this {
    this.e += this.a * x + this.c * y;
    this.f += this.b * x + this.d * y;
    return this;
  }
}

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let library: Promise<PdfJs> | null = null;

/** pdf.js, loaded the first time a PDF comes, with a matrix for its glyphs of bitmaps. */
function pdfjs(): Promise<PdfJs> {
  const global = globalThis as { DOMMatrix?: unknown };
  global.DOMMatrix ??= GlyphMatrix;
  library ??= import("pdfjs-dist/legacy/build/pdf.mjs");
  return library;
}

/** The folder of the data of pdf.js, such as its CMaps, as its options take it: with a slash at its end. */
function dataFolder(name: string): string {
  const root = path.dirname(
    createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
  );
  return `${path.join(root, name).replaceAll("\\", "/")}/`;
}

/**
 * A page with its pictures made PNGs by the thread of the work, as the document keeps
 * them, rather than by the main process as they come in: half a second for each page of
 * a scan at 300 dpi.
 */
async function withPngs(page: PdfPage, work: Work): Promise<PdfPage> {
  return {
    ...page,
    drawing: {
      ...page.drawing,
      drawn: await Promise.all(
        page.drawing.drawn.map(async (each) =>
          each.kind === "picture"
            ? {
                ...each,
                pixels: await work.run("png", {
                  width: each.columns,
                  height: each.rows,
                  rgba: each.pixels,
                }),
                png: true as const,
              }
            : each,
        ),
      ),
    },
  };
}

/**
 * The pages of a PDF, read into their drawings in mm: those that `wanted` names by
 * their numbers from 1, else all of them up to MAX_PDF_PAGES; their pictures as PNGs
 * where `work` is given, which makes them. Throws an Error that says why where the file
 * isn't a PDF, is locked by a password, or names a page it hasn't.
 */
export async function readPdf(
  bytes: Uint8Array,
  wanted?: readonly number[],
  work?: Work,
): Promise<PdfRead> {
  if (!isPdf(bytes)) {
    throw new Error("The file is no PDF.");
  }
  const lib = await pdfjs();
  const task = lib.getDocument({
    // pdf.js takes over the bytes that it is given.
    data: bytes.slice(),
    disableFontFace: true,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
    useSystemFonts: false,
    cMapUrl: dataFolder("cmaps"),
    cMapPacked: true,
    wasmUrl: dataFolder("wasm"),
    verbosity: lib.VerbosityLevel.ERRORS,
    enableXfa: false,
  });
  try {
    const pdf = await task.promise.catch((error: Error) => {
      throw new Error(
        error.name === "PasswordException"
          ? PDF_LOCKED
          : `The PDF can't be read: ${error.message}`,
      );
    });
    const count = pdf.numPages;
    const numbers =
      wanted ??
      Array.from({ length: Math.min(count, MAX_PDF_PAGES) }, (_, at) => at + 1);
    const missing = numbers.find(
      (number) => !Number.isInteger(number) || number < 1 || number > count,
    );
    if (missing !== undefined) {
      throw new Error(
        `The PDF has no page ${missing}: it has ${count === 1 ? "1 page" : `${count} pages`}.`,
      );
    }
    const shows = await pdf.getOptionalContentConfig();
    const visible = (properties: unknown) =>
      shows.isVisible(properties as Parameters<typeof shows.isVisible>[0]);
    const pages: (PdfPage | Promise<PdfPage>)[] = [];
    for (const number of numbers) {
      await pages[pages.length - PAGES_AT_ONCE];
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: MM_PER_PT });
      const operators = (await page.getOperatorList({
        annotationMode: lib.AnnotationMode.DISABLE,
      })) as unknown as PdfOperators;
      const stores = page as unknown as PdfStores;
      const drawing = drawPage(
        operators,
        viewport.transform as unknown as Matrix,
        sourceOf(await dependencies(operators, stores), stores, visible),
      );
      const read = {
        number,
        width: viewport.width,
        height: viewport.height,
        drawing,
      };
      pages.push(work ? withPngs(read, work) : read);
      page.cleanup();
    }
    return { count, pages: await Promise.all(pages) };
  } finally {
    await task.destroy();
  }
}
