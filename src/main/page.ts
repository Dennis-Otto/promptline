/**
 * Requests that only the page of the window can answer, as CanvasKit runs in it: the
 * main process sends a request with a number on a channel, and the page answers with
 * that number on the channel of the answer. Without a window, or when the page doesn't
 * answer in time, it says so, so that the user or the agent learns why.
 */
import type * as Electron from "electron";

/** Why the page couldn't answer. */
export interface Unavailable {
  readonly unavailable: string;
}

/** How long the page has to answer, in milliseconds. */
export const PAGE_TIMEOUT = 10_000;

/** Why the page couldn't answer when it took too long. */
export const LATE = "the window didn't answer in time";

/**
 * Asks the page of the window on a channel; the answer is read by `read`, which turns
 * whatever the page sent into what the asker takes. The time that the page has may
 * depend on the request.
 */
export function askPage<Request extends object, Answer>(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  channel: string,
  read: (answer: unknown) => Answer | Unavailable,
  timeout: number | ((request: Request) => number) = PAGE_TIMEOUT,
): (request: Request) => Promise<Answer | Unavailable> {
  let asked = 0;
  const answers = `${channel}-answer`;
  return (request) =>
    new Promise((resolve) => {
      const page = window();
      if (!page || page.isDestroyed() || page.webContents.isLoading()) {
        resolve({ unavailable: "the window of Promptline isn't open" });
        return;
      }
      asked += 1;
      const id = asked;
      const finish = (answer: Answer | Unavailable) => {
        clearTimeout(timer);
        ipc.removeListener(answers, listener);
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
        finish(read(answer));
      };
      const timer = setTimeout(
        () => finish({ unavailable: LATE }),
        typeof timeout === "number" ? timeout : timeout(request),
      );
      ipc.on(answers, listener);
      page.webContents.send(channel, { id, ...request });
    });
}
