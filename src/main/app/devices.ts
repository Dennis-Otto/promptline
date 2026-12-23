/**
 * The X1, the C1, the O1 and SolidCraft for the window, one work at a time.
 */

import { alignMarksHandlers } from "../align-to-marks.ts";
import { cutterHandlers } from "../c1/ipc.ts";
import { DeviceWork } from "../device-work.ts";
import { printerHandlers } from "../o1/ipc.ts";
import { seriesHandlers } from "../o1/series-ipc.ts";
import { photoCutHandlers } from "../photo-cut.ts";
import { designFile } from "../solidcraft/build.ts";
import { solidcraftHandlers } from "../solidcraft/ipc.ts";
import { laserHandlers } from "../x1/ipc.ts";
import type { DepthPart } from "./depth.ts";
import type { DrawingPart } from "./drawing.ts";
import type { AppHost } from "./host.ts";
import type { SettingsPart } from "./settings.ts";
import type { TurnPart } from "./turn.ts";

export function startDevices(
  {
    electron,
    history,
    laser,
    cutter,
    printer,
    work,
    materials,
    solid,
    appWindows,
    current,
  }: AppHost,
  { text }: SettingsPart,
  { changed, showLook }: DrawingPart,
  { showDepth }: DepthPart,
  { mayMove }: TurnPart,
) {
  const { ipcMain } = electron;
  // The calls of the window to the devices that put a photo or a scan into the drawing,
  // which keep its tab meanwhile.
  const deviceWork = new DeviceWork(() => showDepth({ kind: "tab-kept" }));
  const deviceIpc = deviceWork.over(ipcMain);
  // The user's X1: found, paired by its button, and its photos of the bed, which a
  // phone asks for too.
  const phoneLaser = laser
    ? laserHandlers(
        deviceIpc,
        laser,
        history,
        changed,
        mayMove,
        materials.list.bind(materials),
        () => current.opened.plate,
        showLook,
      )
    : null;
  // SolidCraft, which builds the design of the tab that shows in 3D.
  if (solid) {
    solidcraftHandlers(
      ipcMain,
      solid,
      async () => {
        const file = await current.opened.saveFirst(
          text("solidcraft.saveFirst"),
        );
        return file
          ? {
              document: history.document,
              name: current.opened.name,
              file: designFile(file),
            }
          : null;
      },
      () => materials.list(),
      () => text,
    );
  }
  // The user's C1: found, paired by its button, and its last scan of the mat.
  if (cutter) {
    cutterHandlers(
      deviceIpc,
      cutter,
      history,
      changed,
      text,
      () => current.opened.plate,
      mayMove,
      work,
    );
    // The cut around the print on the X1's photo under the drawing: the codec of the
    // C1's link reads the photo, as for the chat.
    photoCutHandlers(
      deviceIpc,
      cutter.picture.bind(cutter),
      history,
      changed,
      text,
      work,
    );
  }
  // The cut lines onto a print of the O1 by its marks, on the X1's photo or the C1's
  // scan, as align_to_marks does for the chat.
  if (laser || cutter) {
    alignMarksHandlers(
      deviceIpc,
      {
        history,
        commit: (label, operations) => {
          const document = history.commit({
            label,
            author: { kind: "user" },
            operations,
          });
          changed(document);
          return document;
        },
        picture: (src) => cutter?.picture(src) ?? null,
        laser,
        cutter,
        confirm: mayMove,
        look: showLook,
        offsets: () => current.settings.deviceOffsets,
      },
      () => current.opened.plate,
      () => current.locale,
    );
  }
  // The user's O1: found, paired by its button, the board in it, and the last scan
  // of its board that xTool Studio keeps.
  if (printer) {
    printerHandlers(
      deviceIpc,
      printer,
      history,
      changed,
      () => current.opened.plate,
      text,
      mayMove,
      showLook,
      work,
    );
    // The series on its board: blanks, parts that the X1 cut, and jigs, each shown
    // gliding into place on the plate that it then shows.
    seriesHandlers(
      deviceIpc,
      printer,
      history,
      changed,
      () => current.opened.plate,
      text,
      showLook,
      (at) => {
        current.opened.plate = at;
        for (const window of appWindows()) {
          window.webContents.send("plate-shown", at);
        }
      },
    );
  }
  return { deviceWork, phoneLaser };
}

/** What the other parts of the app take from this one. */
export type DevicesPart = ReturnType<typeof startDevices>;
