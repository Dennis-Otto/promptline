/**
 * The project and the tabs: where its changes are saved, and what is at stake as the window or
 * the app closes.
 */

import { existsSync } from "node:fs";
import { withMaterialValues } from "../../shared/document/material-library.ts";
import { DocumentError } from "../../shared/document/model.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import { timeText } from "../../shared/i18n.ts";
import { modulesOf } from "../../shared/settings.ts";
import { marksNoteText } from "../align-to-marks.ts";
import { confirmBounds, windowConfirms } from "../confirm.ts";
import { electronDialogs, pageAlerts } from "../dialogs.ts";
import { Tabs } from "../document-tabs.ts";
import { pageKerf } from "../geometry.ts";
import { PPI_EXPORT_WAIT } from "../picture-ppi.ts";
import { pictureDecoder } from "../print-passes.ts";
import { type ChatHolder, Project, type XtoolOpened } from "../project.ts";
import { versionsIn } from "../versions.ts";
import { writtenFiles } from "../written-files.ts";
import { launchDetached, openInXtool } from "../xtool.ts";
import type { AsksPart } from "./asks.ts";
import { accentColor } from "./chrome.ts";
import type { DepthPart } from "./depth.ts";
import type { DevicesPart } from "./devices.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";
import type { TurnPart } from "./turn.ts";

/** How long the window waits for the agent to end that it stopped as it closes, in ms. */
const STOP_WAIT = 5000;

export function startProject(
  {
    electron,
    paths,
    platform,
    history,
    environment,
    work,
    materials,
    appWindow,
    appWindows,
    scaleNow,
    current,
  }: AppHost,
  { text, startOf }: SettingsPart,
  { changed, feed }: DrawingPart,
  { askPicture, askGeometry, convertWebp }: AsksPart,
  { noteInChat, pictureJobs }: PicturesPart,
  { ppi, showDepth }: DepthPart,
  { moving, stopTurn, atRest, headHome }: TurnPart,
  { deviceWork }: DevicesPart,
) {
  const {
    dialog,
    ipcMain,
    systemPreferences,
    BrowserWindow,
    nativeTheme,
    app,
  } = electron;
  const dialogs = electronDialogs(
    dialog,
    appWindow,
    text,
    pageAlerts(ipcMain),
    paths.confirmPreload
      ? windowConfirms({
          ipc: ipcMain,
          accent: () => accentColor(systemPreferences),
          scale: scaleNow,
          locale: () => current.locale,
          open: (owner) =>
            new BrowserWindow({
              ...confirmBounds(owner.getBounds(), scaleNow()),
              parent: owner,
              modal: true,
              show: false,
              frame: false,
              resizable: false,
              minimizable: false,
              maximizable: false,
              fullscreenable: false,
              skipTaskbar: true,
              useContentSize: true,
              title: "Promptline",
              backgroundColor: nativeTheme.shouldUseDarkColors
                ? "#28282c"
                : "#f6f6f8",
              webPreferences: {
                preload: paths.confirmPreload as string,
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                webSecurity: true,
              },
            }),
        })
      : undefined,
  );
  current.dialogs = dialogs;
  current.project = new Project(
    history,
    dialogs,
    app.getVersion(),
    changed,
    text,
    askPicture,
    current.chatHolder,
    pageKerf(askGeometry),
    (file) =>
      openInXtool(
        file,
        platform,
        environment,
        existsSync,
        launchDetached,
        text,
      ),
    () => paths.sample?.[current.locale] ?? null,
    work,
  );
  current.project.modules = () => modulesOf(current.settings);
  current.project.library = () => materials.list();
  // A layer that a step adds for the laser takes the power of the drawing's material.
  history.completed = (document, operations) =>
    withMaterialValues(
      document,
      operations,
      modulesOn(document.artboard, modulesOf(current.settings)),
      materials.list(),
    );
  // A project just opened goes to the window as the thread read it, and what the
  // thread worked out ahead of it follows, which the window then needn't work out.
  current.project.opened = (document, json) => feed.opened(document, json);
  current.project.ahead = (worked) => {
    for (const window of appWindows()) {
      window.webContents.send("opened-ahead", worked);
    }
  };
  // What the machine does with a file that came in shows over the canvas.
  current.project.imported = (file) => {
    for (const window of appWindows()) {
      window.webContents.send("imported", file);
    }
  };
  // An export waits for the pictures that are being brought to 500 pixels per inch.
  current.project.settled = () => ppi.settled(PPI_EXPORT_WAIT);
  current.project.convertWebp = convertWebp;
  // A picture with print passes on the O1 read as a PNG, or a JPEG by Electron's codec.
  current.project.decodePicture = pictureDecoder(electron.nativeImage);
  if (paths.written) {
    current.project.written = writtenFiles(paths.written);
  }
  if (paths.versions) {
    const versions = versionsIn(paths.versions, platform);
    current.project.versions = {
      ...versions,
      saved: async (file, bytes) => {
        await versions.saved(file, bytes);
        current.barOf = undefined;
      },
    };
  }
  current.project.when = (time) => timeText(time, current.locale);
  const opened = current.project;
  current.opened = opened;
  // The file of the project, saved first where it has none, for a model of SolidCraft
  // that goes beside it; an error for the agent where the user cancels.
  const savedFirst = async (): Promise<string> => {
    const file = await opened.saveFirst(text("solidcraft.saveFirst"));
    if (!file) {
      throw new DocumentError(
        "The project has no file, and the user didn't save it: the 3D model goes beside the project, so ask the user to save it first.",
      );
    }
    return file;
  };
  current.savedFirst = savedFirst;
  // Each document in a tab: a new one, one opened and the sample come in a tab of
  // their own, unless the tab worked on is new as it began; an agent at work keeps
  // its tab, and so does a device that brings a photo or a scan for it.
  const tabbed = new Tabs(
    history,
    opened,
    current.chatHolder as ChatHolder,
    () => startOf(current.settings),
    () => changed(history.document),
    () => current.turn !== null || deviceWork.keepsTab(),
    // A project given while the agent works, as by a double click, opens after.
    () => noteInChat(text("tabs.opensLater")),
    platform,
  );
  current.tabbed = tabbed;
  current.tabs = tabbed;
  current.atStake = () =>
    tabbed.dirty ||
    current.turn !== null ||
    pictureJobs.running().length > 0 ||
    moving();
  // One question at a time, which a second click on the button of the window waits for.
  let asking: Promise<boolean> | null = null;
  const askToGo = async (): Promise<boolean> => {
    const running = {
      agent: current.turn !== null,
      pictures: pictureJobs.running().length > 0,
      device: moving(),
    };
    if (running.agent || running.pictures || running.device) {
      if (!(await dialogs.stopWork(running))) {
        return false;
      }
      // The agent ends before the tabs show one after the other, so that no late step
      // of it goes into the project of another.
      stopTurn();
      await atRest(STOP_WAIT);
      // A device brings its head home first, which the window says while it waits.
      if (moving()) {
        showDepth({ kind: "closing" });
        await headHome();
        showDepth(null);
      }
    }
    if (!(await tabbed.mayLeave())) {
      return false;
    }
    // A message of a phone may have set the agent to work while the window asked.
    if (current.turn !== null || moving()) {
      return askToGo();
    }
    for (const { id } of pictureJobs.running()) {
      pictureJobs.cancel(id);
    }
    return true;
  };
  current.mayGo = () => {
    asking ??= askToGo().finally(() => {
      asking = null;
    });
    return asking;
  };
  // The drawing that the app starts with, empty, in the tab that shows first.
  current.photoSeen.tab = tabbed.active;
  // What opening in xTool Studio came to, in the chat of the window, as the agent's
  // answer says it for the agent: the alignment marks that the O1's file got for the
  // X1 or the C1, and why, and a new state in a new tab beside the tab of the state
  // before.
  const sayOpened = (went: XtoolOpened | null) => {
    if (went?.marks) {
      noteInChat(marksNoteText(went.marks, current.locale));
    }
    if (went?.earlier) {
      noteInChat(
        text("xtool.newTab", {
          tab: went.tab,
          earlier: went.earlier,
        }),
      );
    }
  };
  return { dialogs, opened, tabbed, sayOpened };
}

/** What the other parts of the app take from this one. */
export type ProjectPart = ReturnType<typeof startProject>;
