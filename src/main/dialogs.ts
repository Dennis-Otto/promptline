/**
 * The dialogs of the project with Electron: where to save, what to open, what to do
 * with unsaved changes, and why a file failed, each attached to the window when
 * there is one, as a sheet on macOS.
 */
import type * as Electron from "electron";
import { EXTENSION } from "../shared/document/file.ts";
import type { Dialogs, Unsaved } from "./project.ts";

const FILTERS = [{ name: "Promptline project", extensions: [EXTENSION] }];
const ANSWERS: readonly Unsaved[] = ["save", "discard", "cancel"];

/** A dialog of Electron, which takes the window first where there is one. */
type Show<R> = (...args: unknown[]) => Promise<R>;

export function electronDialogs(
  dialog: Pick<
    typeof Electron.dialog,
    "showSaveDialog" | "showOpenDialog" | "showMessageBox"
  >,
  owner: () => Electron.BrowserWindow | null,
): Dialogs {
  const show = <R>(call: Show<R>, options: object): Promise<R> => {
    const window = owner();
    return window ? call(window, options) : call(options);
  };
  const message = dialog.showMessageBox as Show<Electron.MessageBoxReturnValue>;
  return {
    save: async (suggested) => {
      const result = await show(
        dialog.showSaveDialog as Show<Electron.SaveDialogReturnValue>,
        { defaultPath: suggested, filters: FILTERS },
      );
      return result.canceled || !result.filePath ? null : result.filePath;
    },
    open: async () => {
      const result = await show(
        dialog.showOpenDialog as Show<Electron.OpenDialogReturnValue>,
        { filters: FILTERS, properties: ["openFile"] },
      );
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
    unsaved: async (name) => {
      const { response } = await show(message, {
        type: "warning",
        message: `Do you want to save the changes to ${name}?`,
        detail: "Your changes are lost if you don't save them.",
        buttons: ["Save", "Don't Save", "Cancel"],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      });
      return ANSWERS[response] ?? "cancel";
    },
    failed: async (title, detail) => {
      await show(message, { type: "error", message: title, detail });
    },
  };
}
