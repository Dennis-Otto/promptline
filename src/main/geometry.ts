/**
 * The geometry of the window for the chat: the main process asks the page of the
 * window, which has CanvasKit, to combine shapes or to draw contours, and takes the
 * step that it answers. Without a window, or when the page doesn't answer in time,
 * it says so, so that the agent learns why.
 */
import type * as Electron from "electron";
import type { Document } from "../shared/document/model.ts";
import { applyAll } from "../shared/document/operations.ts";
import type {
  GeometryAnswer,
  GeometryRequest,
  PictureView,
} from "../shared/geometry-request.ts";
import { askPage, PAGE_TIMEOUT, type Unavailable } from "./page.ts";
import type { MakeUpForKerf } from "./project.ts";

/** Asks the window; the step, null where nothing changes, or why the window can't. */
export type AskGeometry = (
  request: GeometryRequest,
  document: Document,
) => Promise<GeometryAnswer | Unavailable>;

export function pageGeometry(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = PAGE_TIMEOUT,
): AskGeometry {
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
    timeout,
  );
  return (request, document) => ask({ request, document });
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

export function pagePicture(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = PAGE_TIMEOUT,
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
