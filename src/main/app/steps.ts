/**
 * The tests of the devices and the steps of a project on several devices, and the papercraft.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import {
  OFFSET_PAIRS,
  type OffsetPair,
} from "../../shared/document/device-offset.ts";
import { modulesOf } from "../../shared/settings.ts";
import { marksNoteText } from "../align-to-marks.ts";
import { copyText } from "../clipboard.ts";
import {
  type OffsetPart,
  openOffsetTest,
  openStep,
  type StepHost,
  waitQuestion,
} from "../device-steps.ts";
import { DeviceTests, deviceTestHandlers, searched } from "../device-tests.ts";
import { paperParts } from "../papercraft-ipc.ts";
import { launchDetached, openInXtool } from "../xtool.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { PicturesPart } from "./pictures.ts";
import type { SettingsPart } from "./settings.ts";

export function startSteps(
  {
    electron,
    paths,
    platform,
    history,
    environment,
    laser,
    cutter,
    printer,
    materials,
    solid,
    appWindows,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { changed }: DrawingPart,
  { folders, noteInChat }: PicturesPart,
) {
  const { app, ipcMain, clipboard, dialog } = electron;
  // The guided test of the user's devices: its results beside the settings, its
  // drawings in tabs of their own, and where it stands, for the window, the phones
  // and the chat. The window runs each step by its own calls, with their questions.
  const deviceTests = new DeviceTests({
    folder: paths.deviceTests ?? null,
    app: app.getVersion(),
    locale: () => current.locale,
    devices: {
      ...(laser ? { x1: searched(laser) } : {}),
      ...(cutter ? { c1: searched(cutter) } : {}),
      ...(printer ? { o1: searched(printer) } : {}),
    },
    document: () => history.document,
    tabs: () => {
      const { active, tabs: open } = current.tabbed.list();
      return { active, ids: open.map(({ id }) => id) };
    },
    selectTab: (id) => current.tabbed.select(id),
    putAway: (id) => current.tabbed.putAway(id),
    openDrawing: (made, name) =>
      current.tabbed.open(() =>
        current.opened.openMade(
          made,
          name,
          // Their files for xTool Studio beside the results, not where the user is asked.
          paths.deviceTests && path.join(paths.deviceTests, "xtool"),
        ),
      ),
    // The tools that draw them load with the MCP server, not before the window opens.
    draw: async (design, language) =>
      (await import("../device-test-designs.ts")).testDesignDocument(
        design,
        language,
        current.opened.decodePicture,
      ),
    changed: (state) => {
      for (const window of appWindows()) {
        window.webContents.send("device-tests-changed", state);
      }
      current.phones?.update();
    },
  });
  deviceTestHandlers(
    ipcMain,
    deviceTests,
    (report) => void copyText(clipboard, report),
    dialog,
    () => current.locale,
  );
  // How the steps of a project made on several devices open in xTool Studio, each
  // alone and marked opened, and the parts of the test of the offset between the
  // devices, for the window and the chat alike; Promptline starts no job.
  // docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
  const stepHost = (): StepHost => ({
    history,
    openStep: (key, offsets, title, anyway) =>
      current.opened.openStepInXtool(key, offsets, title, anyway),
    offsets: () => current.settings.deviceOffsets,
    text,
    commit: (edit) =>
      changed(
        history.commit({
          label: edit.label,
          author: { kind: "user" },
          operations: edit.operations,
        }),
      ),
  });
  const offsetTest = (pair: OffsetPair, part: OffsetPart) =>
    openOffsetTest(
      folders.exports(),
      pair,
      part,
      current.settings.deviceOffsets,
      text,
      modulesOf(current.settings),
      (file) =>
        openInXtool(
          file,
          platform,
          environment,
          existsSync,
          launchDetached,
          text,
        ),
    );
  /**
   * Whether a step of the drawing opens now: where its material goes through a step
   * before it that isn't done, the user is asked first, as the X1 cuts out what the O1
   * printed only once it is printed. Never where another drawing shows by the answer,
   * whose steps have the same keys.
   */
  const opensNow = async (key: string): Promise<boolean> => {
    const { drawing } = history;
    const question = waitQuestion(history.document, key, text);
    return (
      (question === null || (await current.dialogs.stepFirst(question))) &&
      drawing === history.drawing
    );
  };
  ipcMain.handle("workflow", (_event, raw: unknown) => {
    const ask = (raw ?? {}) as Record<string, unknown>;
    const { key } = ask;
    if (ask.type === "open-step" && typeof key === "string") {
      return (async () => {
        if (!(await opensNow(key))) {
          return null;
        }
        const went = await openStep(stepHost(), key);
        // The alignment marks that the O1's step got, which the chat of the window says.
        if (went?.marks) {
          noteInChat(marksNoteText(went.marks, current.locale));
        }
        return went;
      })();
    }
    if (
      ask.type === "offset-test" &&
      (OFFSET_PAIRS as readonly unknown[]).includes(ask.pair) &&
      (ask.part === "print" || ask.part === "cut")
    ) {
      return offsetTest(ask.pair as OffsetPair, ask.part);
    }
    return null;
  });
  // What papercraft takes from the app: SolidCraft's bodies, the 3D view and the
  // pictures that only Electron reads, for the chat and the window alike.
  const papercraft = paperParts({
    solid,
    codec: electron.nativeImage,
    history,
    materials,
  });
  return { deviceTests, stepHost, offsetTest, opensNow, papercraft };
}

/** What the other parts of the app take from this one. */
export type StepsPart = ReturnType<typeof startSteps>;
