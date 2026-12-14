/**
 * The view of the window for the agent: the main process asks the page to do what the
 * agent asks of its view, as a click of the user would, such as to select objects, to
 * zoom or to show the grid, and takes how the view stands then. Without a window, or
 * when the page doesn't answer in time, it says so, so that the agent learns why.
 */
import type * as Electron from "electron";
import {
  type NoView,
  readView,
  type WindowAsk,
  type WindowView,
} from "../shared/window-view.ts";
import { askPage, PAGE_TIMEOUT } from "./page.ts";

/** Asks the window for its view, changed as asked; how it stands then, or why not. */
export type AskView = (ask: WindowAsk) => Promise<WindowView | NoView>;

export function pageView(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  timeout: number = PAGE_TIMEOUT,
): AskView {
  return askPage<WindowAsk, WindowView>(
    ipc,
    window,
    "agent-view",
    readView,
    timeout,
  );
}
