/**
 * The dialogs of the project with Electron: where to save, what to open, what to do
 * with unsaved changes, and why a file failed, each attached to the window when
 * there is one. The two alerts are sheets of the page, in the look of the app; the
 * message box of the system stands in only where the page can't show them.
 */
import type * as Electron from "electron";
import type { AlertRequest, AskedAlert } from "../shared/alert.ts";
import { EXTENSION } from "../shared/document/file.ts";
import { type Text, textOf } from "../shared/i18n.ts";
import type { Dialogs, SaveOver, Unsaved } from "./project.ts";
import type { HeadMove } from "./x1/laser.ts";

const ANSWERS: readonly Unsaved[] = ["save", "discard", "cancel"];
const OVER_ANSWERS: readonly SaveOver[] = ["save-as", "over", "cancel"];

/** A dialog of Electron, which takes the window first where there is one. */
type Show<R> = (...args: unknown[]) => Promise<R>;

/**
 * Shows an alert in the page of a window: the number of the button that the user
 * pressed, or null where the page can't show it.
 */
export type Alert = (
  window: Electron.BrowserWindow,
  request: AlertRequest,
) => Promise<number | null>;

/**
 * The question before a device moves, in the language of the moment: the red dot's
 * measurement, a detail photo with its stops and minutes, or a scan of the O1's board
 * or of the C1's mat, with what it does and how long it takes.
 */
export function moveQuestion(
  move: HeadMove,
  text: Text,
): { message: string; detail: string; buttons: string[] } {
  const cancel = text("file.cancel");
  switch (move.kind) {
    case "measure":
      return {
        message: text("laser.measureAsk"),
        detail: text("laser.measureDetail"),
        buttons: [text("laser.measureGo"), cancel],
      };
    case "mosaic":
      return {
        message: text("laser.mosaicAsk"),
        detail: text("laser.mosaicDetail", {
          stops: move.stops,
          minutes: Math.max(1, Math.round(move.seconds / 60)),
        }),
        buttons: [text("laser.mosaicGo"), cancel],
      };
    case "marks":
      return {
        message: text("marks.ask"),
        detail: text("marks.askDetail", {
          stops: move.stops,
          seconds: Math.round(move.seconds),
        }),
        buttons: [text("marks.go"), cancel],
      };
    case "o1-scan":
      return {
        message: text("laser.o1StartAsk"),
        detail: text("laser.o1StartDetail", {
          board: text(
            move.board === "o1" ? "laser.boardLarge" : "laser.boardSmall",
          ),
          minutes: move.board === "o1" ? 2 : 1,
        }),
        buttons: [text("laser.startScanGo"), cancel],
      };
    default:
      return {
        message: text("laser.c1StartAsk"),
        detail: text("laser.c1StartDetail"),
        buttons: [text("laser.startScanGo"), cancel],
      };
  }
}

/**
 * Alerts as sheets of the page: the window gets the alert on the channel "alert",
 * and its page answers on "alert-answer" with the number of the alert and of its
 * button. A window that the user closes over it answers Cancel, as nobody is there to ask
 * any more; one whose page is gone, now or before, answers null, so that the message box of
 * the system asks instead. Nothing waits for ever: an alert that comes while the page has
 * loaded but doesn't listen yet, as that of a broken project that the app was started with,
 * goes to it again once it says "alert-listens", where it was lost before.
 */
export function pageAlerts(
  ipc: Pick<Electron.IpcMain, "on" | "removeListener">,
): Alert {
  let asked = 0;
  /** The alerts without an answer, and the page of each. */
  const open = new Map<number, { page: unknown; again: () => void }>();
  ipc.on("alert-listens", (event) => {
    for (const { page, again } of [...open.values()]) {
      if (page === event.sender) {
        again();
      }
    }
  });
  return (window, request) =>
    new Promise((resolve) => {
      if (
        window.isDestroyed() ||
        window.webContents.isLoading() ||
        window.webContents.isCrashed()
      ) {
        resolve(null);
        return;
      }
      asked += 1;
      const id = asked;
      const finish = (response: number | null) => {
        open.delete(id);
        ipc.removeListener("alert-answer", answer);
        window.removeListener("closed", closed);
        // A closed window has no page any more: to ask it for one is an error of the main
        // process, which kept the app running unseen behind a box that said so.
        if (!window.isDestroyed()) {
          window.webContents.removeListener("render-process-gone", gone);
        }
        resolve(response);
      };
      const answer = (
        event: Electron.IpcMainEvent,
        answered: unknown,
        response: unknown,
      ) => {
        if (event.sender !== window.webContents || answered !== id) {
          return;
        }
        const valid =
          Number.isInteger(response) &&
          (response as number) >= 0 &&
          (response as number) < request.buttons.length;
        finish(valid ? (response as number) : request.cancelId);
      };
      const gone = () => finish(null);
      const closed = () => finish(request.cancelId);
      ipc.on("alert-answer", answer);
      window.once("closed", closed);
      window.webContents.once("render-process-gone", gone);
      const alert: AskedAlert = { id, ...request };
      const { webContents } = window;
      const show = () => webContents.send("alert", alert);
      open.set(id, { page: webContents, again: show });
      show();
    });
}

export function electronDialogs(
  dialog: Pick<
    typeof Electron.dialog,
    "showSaveDialog" | "showOpenDialog" | "showMessageBox"
  >,
  owner: () => Electron.BrowserWindow | null,
  text: Text = textOf("en"),
  alert?: Alert,
  // The questions before the X1 moves its head, in a window of the app's own.
  confirm?: Alert,
): Dialogs & {
  /**
   * Asks whether the X1 may move its head: to measure with its red dot, or over the bed
   * for a detail photo, for how long.
   */
  measure(move?: HeadMove): Promise<boolean>;
  /**
   * Asks whether a step of a project on several devices opens before the step that its
   * material goes through first, which isn't done: the question says which.
   */
  stepFirst(question: string): Promise<boolean>;
  /**
   * Asks whether Whisper, which writes down what the user says to the chat, may download,
   * of so many MB.
   */
  speechModel(megabytes: number): Promise<boolean>;
  /**
   * Asks whether an agent may delete something that no undo brings back, such as an
   * order, by what it is called.
   */
  mayDelete(what: string): Promise<boolean>;
  /**
   * Asks whether the work that still runs may stop, as the window closes: that of the
   * agent, pictures being made, which may cost the user's money, or a device whose head
   * moves, which ends that and brings its head home first.
   */
  stopWork(running: {
    readonly agent: boolean;
    readonly pictures: boolean;
    readonly device?: boolean;
  }): Promise<boolean>;
} {
  // The kind of file in the language of the moment, as the settings may change it.
  const filters = () => [{ name: text("file.kind"), extensions: [EXTENSION] }];
  const show = <R>(call: Show<R>, options: object): Promise<R> => {
    const window = owner();
    return window ? call(window, options) : call(options);
  };
  const message = dialog.showMessageBox as Show<Electron.MessageBoxReturnValue>;
  // As a message box of the system, which the page can't answer.
  const system = async (request: AlertRequest): Promise<number> => {
    const { kind, ...rest } = request;
    const { response } = await show(message, {
      type: kind,
      ...rest,
      noLink: true,
    });
    return response;
  };
  // In the page where it can, else as a message box of the system.
  const ask = async (request: AlertRequest): Promise<number> => {
    const window = owner();
    const answered = window && alert ? await alert(window, request) : null;
    return answered ?? system(request);
  };
  // In a window of the app's own, which no page answers, else as a message box of the
  // system; never as a sheet of the page, since a page that wants to measure could answer.
  const outside = async (request: AlertRequest): Promise<number> => {
    const window = owner();
    const answered = window && confirm ? await confirm(window, request) : null;
    return answered ?? system(request);
  };
  return {
    stepFirst: async (question) =>
      (await ask({
        kind: "warning",
        message: question,
        detail: text("steps.waitDetail"),
        buttons: [text("steps.anyway"), text("steps.cancel")],
        defaultId: 1,
        cancelId: 1,
      })) === 0,
    speechModel: async (megabytes) =>
      (await ask({
        kind: "warning",
        message: text("speech.ask"),
        detail: text("speech.askDetail", { megabytes }),
        buttons: [text("speech.askLoad"), text("file.cancel")],
        defaultId: 0,
        cancelId: 1,
      })) === 0,
    // Outside of the page: no page that an agent reads or writes could answer it.
    mayDelete: async (what) =>
      (await outside({
        kind: "warning",
        message: text("agent.deleteAsk", { what }),
        detail: text("agent.deleteDetail"),
        buttons: [text("orders.deleteDo"), text("file.cancel")],
        defaultId: 1,
        cancelId: 1,
      })) === 0,
    stopWork: async ({ agent, pictures, device }) =>
      (await ask({
        kind: "warning",
        message: text("leave.work"),
        detail: [
          ...(agent ? [text("leave.agent")] : []),
          ...(pictures ? [text("leave.pictures")] : []),
          ...(device ? [text("leave.device")] : []),
        ].join(" "),
        buttons: [text("leave.stop"), text("file.cancel")],
        defaultId: 1,
        cancelId: 1,
      })) === 0,
    measure: async (move = { kind: "measure" }) =>
      (await outside({
        kind: "warning",
        ...moveQuestion(move, text),
        defaultId: 0,
        cancelId: 1,
      })) === 0,
    save: async (suggested, why) => {
      const result = await show(
        dialog.showSaveDialog as Show<Electron.SaveDialogReturnValue>,
        {
          defaultPath: suggested,
          filters: filters(),
          // Why it asks, where the user didn't choose to save: in the title, and on
          // macOS above the fields.
          ...(why ? { title: why, message: why } : {}),
        },
      );
      return result.canceled || !result.filePath ? null : result.filePath;
    },
    open: async () => {
      // A project of xTool Studio or of xTool Creative Space opens too, as a document
      // without a file.
      const result = await show(
        dialog.showOpenDialog as Show<Electron.OpenDialogReturnValue>,
        {
          filters: [
            {
              name: text("file.openKind"),
              extensions: [EXTENSION, "xs", "xcs"],
            },
          ],
          properties: ["openFile"],
        },
      );
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    unsaved: async (name) => {
      const response = await ask({
        kind: "warning",
        message: text("file.unsaved", { name }),
        detail: text("file.lost"),
        buttons: [
          text("file.saveButton"),
          text("file.dontSave"),
          text("file.cancel"),
        ],
        defaultId: 0,
        cancelId: 2,
      });
      return ANSWERS[response] ?? "cancel";
    },
    over: async (name) => {
      const response = await ask({
        kind: "warning",
        message: text("file.changedOutside", { name }),
        detail: text("file.changedOutsideDetail"),
        buttons: [
          text("file.saveAs"),
          text("file.saveOver"),
          text("file.cancel"),
        ],
        defaultId: 0,
        cancelId: 2,
      });
      return OVER_ANSWERS[response] ?? "cancel";
    },
    recover: async () =>
      (await ask({
        kind: "warning",
        message: text("file.recoverTitle"),
        detail: text("file.recoverDetail"),
        buttons: [text("file.restore"), text("file.dontRestore")],
        defaultId: 0,
        cancelId: 1,
      })) === 0,
    exportTo: async (suggested) => {
      const result = await show(
        dialog.showSaveDialog as Show<Electron.SaveDialogReturnValue>,
        {
          defaultPath: suggested,
          filters: [
            { name: text("file.svgKind"), extensions: ["svg"] },
            { name: text("file.dxfKind"), extensions: ["dxf"] },
            { name: text("file.pngKind"), extensions: ["png"] },
          ],
        },
      );
      return result.canceled || !result.filePath ? null : result.filePath;
    },
    folder: async () => {
      const result = await show(
        dialog.showOpenDialog as Show<Electron.OpenDialogReturnValue>,
        {
          title: text("order.folder"),
          properties: ["openDirectory", "createDirectory"],
        },
      );
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    importFrom: async () => {
      const result = await show(
        dialog.showOpenDialog as Show<Electron.OpenDialogReturnValue>,
        {
          filters: [
            {
              name: text("file.importKind"),
              extensions: [
                "svg",
                "dxf",
                "pdf",
                "ai",
                "png",
                "jpg",
                "jpeg",
                "webp",
                "xs",
                "xcs",
              ],
            },
          ],
          properties: ["openFile"],
        },
      );
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    warned: async (title, detail) => {
      await ask({
        kind: "warning",
        message: title,
        detail,
        buttons: [text("file.ok")],
        defaultId: 0,
        cancelId: 0,
      });
    },
    withoutValues: async (title, detail, saving) =>
      (await ask({
        kind: "warning",
        message: title,
        detail,
        buttons: [
          text("file.cancel"),
          text(saving ? "xtool.saveAnyway" : "xtool.openAnyway"),
        ],
        defaultId: 0,
        cancelId: 0,
      })) === 1,
    earlier: async (title, detail) =>
      (await ask({
        kind: "error",
        message: title,
        detail,
        buttons: [text("file.openEarlier"), text("file.cancel")],
        defaultId: 0,
        cancelId: 1,
      })) === 0,
    rest: async (title, detail, earlier) => {
      const buttons = [
        ...(earlier ? [text("file.openEarlier")] : []),
        text("file.openRest"),
        text("file.cancel"),
      ];
      const answer = await ask({
        kind: "error",
        message: title,
        detail,
        buttons,
        defaultId: 0,
        cancelId: buttons.length - 1,
      });
      return answer === buttons.length - 2
        ? true
        : earlier && answer === 0
          ? "earlier"
          : false;
    },
    failed: async (title, detail) => {
      await ask({
        kind: "error",
        message: title,
        detail,
        buttons: [text("file.ok")],
        defaultId: 0,
        cancelId: 0,
      });
    },
  };
}
