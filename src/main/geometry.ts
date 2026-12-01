/**
 * The geometry of the window for the chat: the main process asks the page of the
 * window, which has CanvasKit, to combine shapes or to draw contours, and takes the
 * step that it answers. Without a window, or when the page doesn't answer in time,
 * it says so, so that the agent learns why.
 */
import type * as Electron from "electron";
import type { Document } from "../shared/document/model.ts";
import type {
  AskedGeometry,
  GeometryAnswer,
  GeometryRequest,
} from "../shared/geometry-request.ts";

/** Asks the window; the step, null where nothing changes, or why the window can't. */
export type AskGeometry = (
  request: GeometryRequest,
  document: Document,
) => Promise<GeometryAnswer | { readonly unavailable: string }>;

/** How long the page has to answer, in milliseconds. */
export const GEOMETRY_TIMEOUT = 10_000;

export function pageGeometry(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = GEOMETRY_TIMEOUT,
): AskGeometry {
  let asked = 0;
  return (request, document) =>
    new Promise((resolve) => {
      const page = window();
      if (!page || page.isDestroyed() || page.webContents.isLoading()) {
        resolve({ unavailable: "the window of Promptline isn't open" });
        return;
      }
      asked += 1;
      const id = asked;
      const finish = (answer: GeometryAnswer | { unavailable: string }) => {
        clearTimeout(timer);
        ipc.removeListener("geometry-answer", listener);
        resolve(answer);
      };
      const listener = (
        event: Electron.IpcMainEvent,
        answered: unknown,
        answer: unknown,
      ) => {
        if (event.sender !== page.webContents || answered !== id) {
          return;
        }
        const raw = answer as { label?: unknown; operations?: unknown } | null;
        finish(
          raw && typeof raw.label === "string" && Array.isArray(raw.operations)
            ? { label: raw.label, operations: raw.operations }
            : null,
        );
      };
      const timer = setTimeout(
        () => finish({ unavailable: "the window didn't answer in time" }),
        timeout,
      );
      ipc.on("geometry-answer", listener);
      const asking: AskedGeometry = { id, request, document };
      page.webContents.send("geometry", asking);
    });
}
