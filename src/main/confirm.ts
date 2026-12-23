/**
 * The question before the X1 moves its head, in a small window of the app's own: modal
 * over the main window, in the look of the app's alerts, light or dark as the app is,
 * in the accent of the system. Only that window answers. The main process takes an
 * answer from its page alone, which loads nothing but the app's own file, so that no
 * page that wants the head to move can answer for the user (decisions 0231 and 0306).
 * Closing it cancels; a window that can't open answers null, so that the message box
 * of the system asks instead. The agent asks while the user types to it, and the window
 * takes the keyboard as it comes, its default button first: a yes within the first
 * moment is a key meant for the chat, and counts as none.
 */
import type * as Electron from "electron";
import type { AlertRequest } from "../shared/alert.ts";
import type { Locale } from "../shared/i18n.ts";
import type { Alert } from "./dialogs.ts";
import { HOST, SCHEME } from "./protocol.ts";

/** What the page of the window asks for: the question, the accent of the system, and the language of its words. */
export interface ConfirmRequest extends AlertRequest {
  readonly accent: string | null;
  readonly locale: Locale;
}

/** The page of the question, beside the app's own. */
export const CONFIRM_URL = `${SCHEME}://${HOST}/confirm.html`;
/** How wide the window is, and the least and most it grows for its question, in px. */
export const CONFIRM_WIDTH = 440;
export const CONFIRM_MIN_HEIGHT = 120;
export const CONFIRM_MAX_HEIGHT = 560;
/** How long the window waits for its page to say its height before it shows anyway, in ms. */
export const SHOW_WAIT = 1500;

/**
 * How long after the window shows a button other than Cancel counts as none, in ms: as
 * long as a word that was begun in the chat goes on, and shorter than anyone reads the
 * question.
 */
export const YES_WAIT = 600;

/** Where the window of a question opens: across the middle of its owner, a third down. */
export function confirmBounds(
  owner: Electron.Rectangle,
  /** How large the words of the window are, 1 for their own size. */
  scale = 1,
): Electron.Rectangle {
  const height = Math.round(200 * scale);
  const width = Math.round(CONFIRM_WIDTH * scale);
  return {
    x: Math.round(owner.x + (owner.width - width) / 2),
    y: Math.round(owner.y + Math.max(0, owner.height / 3 - height / 2)),
    width,
    height,
  };
}

/** The part of a window that the question uses, which the tests give as a fake. */
export type ConfirmWindow = Pick<
  Electron.BrowserWindow,
  "once" | "loadURL" | "show" | "close" | "isDestroyed" | "setContentSize"
> & { readonly webContents: { readonly id: number } };

export interface ConfirmDeps {
  readonly ipc: Pick<Electron.IpcMain, "handle" | "on">;
  /** Opens the hidden window of a question over the window that owns it. */
  readonly open: (owner: Electron.BrowserWindow) => ConfirmWindow;
  /** The accent of the system as #rrggbb, or null for the app's own. */
  readonly accent: () => string | null;
  /** The language of the app, in which a screen reader reads the question. */
  readonly locale: () => Locale;
  /** How large the words of the window are, which its question takes over, 1 for their own size. */
  readonly scale?: () => number;
  readonly wait?: (run: () => void, ms: number) => void;
  /** The time in ms, which only runs forward. */
  readonly now?: () => number;
}

/** What the main process keeps of a question while its window is open. */
interface Asked {
  readonly request: ConfirmRequest;
  fit(height: unknown): void;
  answer(response: unknown): void;
}

/**
 * Questions in windows of their own: the window opens hidden over the main window,
 * its page asks for the question on "confirm-request", says how high it is on
 * "confirm-fit", whereupon it shows, and answers on "confirm-answer" with the number
 * of a button, which counts once the window has shown for YES_WAIT, Cancel at once.
 * Each channel hears only the page of a window that asks.
 */
export function windowConfirms(deps: ConfirmDeps): Alert {
  const asked = new Map<number, Asked>();
  const wait = deps.wait ?? ((run, ms) => setTimeout(run, ms));
  const now = deps.now ?? (() => performance.now());
  deps.ipc.handle(
    "confirm-request",
    (event) => asked.get(event.sender.id)?.request ?? null,
  );
  deps.ipc.on("confirm-fit", (event, height) =>
    asked.get(event.sender.id)?.fit(height),
  );
  deps.ipc.on("confirm-answer", (event, response) =>
    asked.get(event.sender.id)?.answer(response),
  );
  return (owner, request) =>
    new Promise((resolve) => {
      // A question of a question's window belongs to the main window under it.
      const main = owner.getParentWindow() ?? owner;
      let window: ConfirmWindow;
      try {
        window = deps.open(main);
      } catch {
        resolve(null);
        return;
      }
      const id = window.webContents.id;
      /** When the window showed; null while it is hidden. */
      let shown: number | null = null;
      let done = false;
      const end = (response: number | null) => {
        if (done) {
          return;
        }
        done = true;
        asked.delete(id);
        resolve(response);
        if (!window.isDestroyed()) {
          window.close();
        }
      };
      const show = () => {
        if (!(shown !== null || done || window.isDestroyed())) {
          shown = now();
          window.show();
        }
      };
      asked.set(id, {
        request: { ...request, accent: deps.accent(), locale: deps.locale() },
        fit: (height) => {
          if (typeof height === "number" && Number.isFinite(height)) {
            const scale = deps.scale?.() ?? 1;
            window.setContentSize(
              Math.round(CONFIRM_WIDTH * scale),
              Math.round(
                scale *
                  Math.min(
                    CONFIRM_MAX_HEIGHT,
                    Math.max(CONFIRM_MIN_HEIGHT, height),
                  ),
              ),
            );
          }
          show();
        },
        answer: (response) => {
          const button =
            Number.isInteger(response) &&
            (response as number) >= 0 &&
            (response as number) < request.buttons.length
              ? (response as number)
              : request.cancelId;
          // The question stays for an answer that was meant for it.
          if (
            button === request.cancelId ||
            (shown !== null && now() - shown >= YES_WAIT)
          ) {
            end(button);
          }
        },
      });
      // Closed by the system, or with its owner: Cancel.
      window.once("closed", () => end(request.cancelId));
      wait(show, SHOW_WAIT);
      // A page that can't load asks nothing: the message box of the system asks instead.
      window.loadURL(CONFIRM_URL).catch(() => end(null));
    });
}
