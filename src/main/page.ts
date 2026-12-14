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

/** Why the page couldn't answer when it was still at work after the longest time it has. */
export const TOO_LONG = "the window was still at work when its time ran out";

/**
 * Asks the page of the window on a channel; the answer is read by `read`, which turns
 * whatever the page sent into what the asker takes. The time that the page has may
 * depend on the request. With a longest time, a page that says on the channel of
 * progress that it is still at work, as it does while workers combine many shapes,
 * gets the time anew each time it says so, up to the longest, or the time that it has
 * at first where that is longer.
 */
export function askPage<Request extends object, Answer>(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
  window: () => Electron.BrowserWindow | null,
  channel: string,
  read: (answer: unknown) => Answer | Unavailable,
  timeout: number | ((request: Request) => number) = PAGE_TIMEOUT,
  longest?: number,
): (request: Request) => Promise<Answer | Unavailable> {
  let asked = 0;
  const answers = `${channel}-answer`;
  const progress = `${channel}-progress`;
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
        clearTimeout(end);
        ipc.removeListener(answers, listener);
        ipc.removeListener(progress, going);
        resolve(answer);
      };
      const ours = (event: Electron.IpcMainEvent, answered: unknown) =>
        event.sender === page.webContents && answered === id;
      const listener = (
        event: Electron.IpcMainEvent,
        answered: unknown,
        answer: unknown,
      ) => {
        if (ours(event, answered)) {
          finish(read(answer));
        }
      };
      const late = () => finish({ unavailable: LATE });
      const time = typeof timeout === "number" ? timeout : timeout(request);
      let timer = setTimeout(late, time);
      const going = (event: Electron.IpcMainEvent, answered: unknown) => {
        if (ours(event, answered)) {
          clearTimeout(timer);
          timer = setTimeout(late, time);
        }
      };
      const end =
        longest === undefined
          ? undefined
          : setTimeout(
              () => finish({ unavailable: TOO_LONG }),
              Math.max(longest, time),
            );
      ipc.on(answers, listener);
      if (longest !== undefined) {
        ipc.on(progress, going);
      }
      page.webContents.send(channel, { id, ...request });
    });
}
