/**
 * The geometry of the window for the chat: the main process asks the page of the
 * window, which has CanvasKit, to combine shapes or to draw contours, and takes the
 * step that it answers. Without a window, or when the page doesn't answer in time,
 * it says so, so that the agent learns why.
 */
import type * as Electron from "electron";
import {
  type CompareAnswer,
  type CompareRequest,
  compareAnswerProblem,
} from "../shared/document/compare.ts";
import type { Document } from "../shared/document/model.ts";
import { applyAll } from "../shared/document/operations.ts";
import type {
  GeometryAnswer,
  GeometryRequest,
  PictureView,
} from "../shared/geometry-request.ts";
import { askPage, LATE, TOO_LONG, type Unavailable } from "./page.ts";
import type { MakeUpForKerf } from "./project.ts";

/** Asks the window; the step, null where nothing changes, or why the window can't. */
export type AskGeometry = (
  request: GeometryRequest,
  document: Document,
) => Promise<GeometryAnswer | Unavailable>;

/**
 * How long the page has to compute geometry, in milliseconds: shapes united or traced
 * from a large picture take CanvasKit some seconds, and many detailed ones more than
 * the ten seconds that the page has for a picture.
 */
export const GEOMETRY_TIMEOUT = 60_000;

/**
 * How long the page has at most while it says that it is still at work, in
 * milliseconds: the workers that combine many detailed shapes, such as the outline of
 * a plane, take minutes, and the page says after each pair how far they have come.
 */
export const GEOMETRY_LONGEST = 600_000;

/**
 * How long the page has to make a picture larger and sharp, in milliseconds: the model
 * takes a large one tile by tile in its worker, which takes minutes, as the bar above
 * the canvas shows meanwhile.
 */
export const SHARPEN_TIMEOUT = 15 * 60_000;

export function pageGeometry(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = GEOMETRY_TIMEOUT,
  longest: number = GEOMETRY_LONGEST,
  sharpen: number = SHARPEN_TIMEOUT,
): AskGeometry {
  // A picture made larger and sharp takes the model minutes; everything else seconds.
  const long = (request: GeometryRequest) =>
    request.kind === "upscale" ||
    (request.kind === "ppi" && request.method === "model");
  const allowed = (request: GeometryRequest) =>
    long(request) ? sharpen : timeout;
  const ask = askPage<
    { request: GeometryRequest; document: Document },
    GeometryAnswer
  >(
    ipc,
    window,
    "geometry",
    (answer) => {
      // An answer of another shape counts as nothing to change.
      const raw = answer as { label?: unknown; operations?: unknown } | null;
      return raw &&
        typeof raw.label === "string" &&
        Array.isArray(raw.operations)
        ? { label: raw.label, operations: raw.operations }
        : null;
    },
    ({ request }) => allowed(request),
    longest,
  );
  return async (request, document) => {
    const answer = await ask({ request, document });
    // Too long, which says what to do about it.
    const why = answer && "unavailable" in answer ? answer.unavailable : null;
    return why === LATE
      ? {
          unavailable:
            request.kind === "upscale" || request.kind === "ppi"
              ? `the window didn't make the picture within ${long(request) ? `${sharpen / 60_000} minutes` : `${timeout / 1000} s`}`
              : `the window didn't answer within ${timeout / 1000} s, as the shapes are too detailed for one step: take fewer at once, or simpler ones`,
        }
      : why === TOO_LONG
        ? {
            unavailable: `the window was still at work after ${longest / 1000} s, as the shapes are too detailed for one step: take fewer at once, or simpler ones`,
          }
        : answer;
  };
}

/**
 * Asks the window for the artboard as PNG at a density, or as it looks made in its
 * material where `look` says so, or a part of it as the view says; the bytes, or why
 * not.
 */
export type AskPicture = (
  document: Document,
  dpi: number,
  look?: boolean,
  view?: PictureView,
) => Promise<Uint8Array | Unavailable>;

/**
 * How long the page has to draw a picture, in milliseconds: pictures asked at once wait
 * for each other, and a large one, such as one for the export, takes it seconds.
 */
export const PICTURE_TIMEOUT = 30_000;

export function pagePicture(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = PICTURE_TIMEOUT,
): AskPicture {
  const ask = askPage<
    { document: Document; dpi: number; look: boolean; view?: PictureView },
    Uint8Array
  >(
    ipc,
    window,
    "picture",
    (answer) =>
      answer instanceof Uint8Array
        ? answer
        : {
            unavailable:
              typeof answer === "string"
                ? answer
                : "the window drew no picture",
          },
    timeout,
  );
  return (document, dpi, look = false, view) =>
    ask({ document, dpi, look, ...(view ? { view } : {}) });
}

/**
 * The export's copy of a document with the cuts of its layers with a kerf made up for,
 * which the page computes; the document as it is where nothing changes, and why not
 * where the window can't.
 */
export function pageKerf(ask: AskGeometry): MakeUpForKerf {
  return async (document) => {
    const answer = await ask({ kind: "kerf", ids: [] }, document);
    if (answer && "unavailable" in answer) {
      return answer;
    }
    return answer ? applyAll(document, answer.operations).document : document;
  };
}

/**
 * Asks the window to engrave a picture in each raster method, as its sheet Compare
 * shows them while they come; the previews as PNG and how they were made, or why not.
 */
export type AskCompare = (
  request: CompareRequest,
  document: Document,
) => Promise<CompareAnswer | Unavailable>;

export function pageCompare(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = GEOMETRY_TIMEOUT,
): AskCompare {
  const ask = askPage<
    { request: CompareRequest; document: Document },
    CompareAnswer
  >(
    ipc,
    window,
    "compare",
    (answer) => {
      // The page says why where it compared nothing.
      if (typeof answer === "string") {
        return { unavailable: answer };
      }
      const problem = compareAnswerProblem(answer);
      return problem ? { unavailable: problem } : (answer as CompareAnswer);
    },
    timeout,
  );
  return (request, document) => ask({ request, document });
}
