/**
 * The files of the user: opened, saved and exported by a command, dropped on the window, or
 * opened again from the list of the recent ones.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { marksNoteText } from "../align-to-marks.ts";
import { nextOfPlate, openStep } from "../device-steps.ts";
import { TAB_COMMANDS, type TabCommand } from "../document-tabs.ts";
import { IMPORTED_FILE, OPENED_FILE } from "../dropped.ts";
import { alignedToScan, stepOfPrint } from "../print-passes.ts";
import type { ProjectCommand } from "../project.ts";
import { placeIsThere, withoutRecent, writeRecent } from "../recent.ts";
import type { DrawingPart } from "./drawing.ts";
import type { EditsPart } from "./edits.ts";
import type { AppHost } from "./host.ts";
import type { AppCommand, RecentMenu } from "./menu-items.ts";
import type { PicturesPart } from "./pictures.ts";
import type { ProjectPart } from "./project.ts";
import type { SettingsPart } from "./settings.ts";
import type { StepsPart } from "./steps.ts";

export function startFiles(
  { electron, paths, platform, history, work, appWindow, current }: AppHost,
  { kept }: SettingsPart,
  { changed }: DrawingPart,
  { ownDrawing, noteInChat }: PicturesPart,
  { opensNow, stepHost }: StepsPart,
  { droppedModel }: EditsPart,
  { opened, sayOpened, tabbed, dialogs }: ProjectPart,
) {
  const { ipcMain } = electron;
  // The prints of a picture on the O1 from the stack of the window: one print or all
  // opened in xTool Studio, or the picture laid onto its print on the scan, as a step.
  ipcMain.handle("print-pass", async (_event, ask: unknown) => {
    const request = (ask ?? {}) as Record<string, unknown>;
    if (request.do === "open") {
      const pass =
        typeof request.pass === "number" &&
        Number.isInteger(request.pass) &&
        request.pass >= 0
          ? request.pass
          : undefined;
      // On a plate that several devices make, each print is a step of its own, which
      // opens as the bar of the steps opens it; all of them, the plate's next step.
      const document = history.document;
      const next = nextOfPlate(document, opened.plate);
      const step =
        next && pass !== undefined
          ? stepOfPrint(document, opened.plate, pass)
          : next;
      if ((next && !step) || (step && !(await opensNow(step.key)))) {
        return false;
      }
      const went = step
        ? await openStep(stepHost(), step.key)
        : await opened.openInXtool(undefined, undefined, pass);
      sayOpened(went);
      return went !== null;
    }
    const picture =
      typeof request.id === "string"
        ? history.document.objects[request.id]
        : undefined;
    if (request.do !== "align" || picture?.kind !== "image") {
      return null;
    }
    const found = await ownDrawing.own(alignedToScan)(
      history.document,
      picture,
      opened.decodePicture,
      work,
    );
    if ("problem" in found) {
      return found;
    }
    changed(
      history.commit({
        label: "Align to the print",
        author: { kind: "user" },
        operations: [
          {
            type: "update-object",
            id: picture.id,
            patch: { transform: found.transform },
          },
        ],
      }),
    );
    return {
      dx: found.dx,
      dy: found.dy,
      turn: found.turn,
      residual: found.residual,
    };
  });
  /** Opens the project of a file: in a tab, and in the one that has it already where one does. */
  const openFile = (file: string): Promise<boolean> =>
    tabbed.open((place) => opened.open(file, place), file);
  const runCommand = async (command: AppCommand): Promise<boolean> => {
    if (TAB_COMMANDS.includes(command as TabCommand)) {
      return tabbed.run(command as TabCommand);
    }
    if (command === "new") {
      return tabbed.run("new-tab");
    }
    if (command === "open") {
      const file = await dialogs.open();
      return file ? openFile(file) : false;
    }
    if (command === "sample") {
      return tabbed.open((place) => opened.openSample(place));
    }
    if (command === "open-in-xtool") {
      // A plate that several devices make opens its next step, alone on its device.
      const next = nextOfPlate(history.document, opened.plate);
      // A new state in a new tab of xTool Studio beside the tab of the state before,
      // which the chat of the window says, as the agent's answer says it for the agent.
      const went = next
        ? await openStep(stepHost(), next.key)
        : await opened.openInXtool();
      sayOpened(went);
      return went !== null;
    }
    if (command === "save-xtool") {
      // The folder of the files, shown where they went, as an order's.
      const files = await opened.saveXtool();
      for (const marks of opened.savedMarks) {
        noteInChat(marksNoteText(marks, current.locale));
      }
      if (files) {
        electron.shell.showItemInFolder(files[0] as string);
      }
      return files !== null;
    }
    return opened.run(command as ProjectCommand);
  };
  const run = (command: AppCommand) => {
    // The page asks for an import itself, so that it selects what came in.
    const window = command === "import" ? appWindow() : null;
    if (window) {
      window.webContents.send("menu-command", "import");
      return;
    }
    void runCommand(command);
  };
  // The projects opened or saved last, for the menu Open Recent; one that is gone
  // leaves it when it can't be opened.
  const remember = (files: string[]) => {
    current.recent = files;
    const file = paths.recent;
    if (file) {
      kept(() => writeRecent(file, files));
    }
    current.setMenuBar();
  };
  current.remember = remember;
  const recentMenu: RecentMenu = {
    get files() {
      return current.recent;
    },
    open: (file) =>
      void openFile(file).then((done) => {
        if (
          !done &&
          !existsSync(file) &&
          placeIsThere(file, platform, existsSync)
        ) {
          remember(withoutRecent(current.recent, file));
        }
      }),
    clear: () => remember([]),
    get versions() {
      const { file } = opened;
      return paths.versions
        ? (file ? opened.versions.of(file) : []).map((version) => ({
            label: opened.when(version.saved),
            open: () =>
              void tabbed.open((place) =>
                opened.openVersion(file as string, version, place),
              ),
          }))
        : undefined;
    },
  };
  // The projects opened last, which the start page offers; only one of them opens.
  ipcMain.handle("recent-files", () =>
    current.recent.map((file) => ({
      file,
      name: path.basename(file).replace(/\.promptline$/i, ""),
    })),
  );
  ipcMain.handle("open-recent", (_event, file: unknown) => {
    if (typeof file === "string" && current.recent.includes(file)) {
      recentMenu.open(file);
    }
  });
  // A file dropped onto the window: a project opens in a tab, as Open does, a drawing or
  // a picture comes into the document, as Import does, and a model of 3D waits in the
  // sheet that takes it apart.
  const takeDropped = (file: string) => {
    if (OPENED_FILE.test(file)) {
      return openFile(file);
    }
    return (
      droppedModel(file) ?? (IMPORTED_FILE.test(file) && opened.import(file))
    );
  };
  ipcMain.handle("drop-file", (_event, file: unknown) =>
    typeof file === "string" && path.isAbsolute(file)
      ? takeDropped(file)
      : false,
  );
  return { openFile, runCommand, run, recentMenu, takeDropped };
}

/** What the other parts of the app take from this one. */
export type FilesPart = ReturnType<typeof startFiles>;
