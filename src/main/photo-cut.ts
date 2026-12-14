/**
 * The call of the window that cuts around the print on the photo of the X1's bed under
 * the drawing, by its overview camera or a detail photo of its close one, as cut_scan
 * does for the chat: the photo lies in mm on the bed by the calibration of the camera,
 * so a cut line around each printed shape lies on the print, as one step of the
 * history, on the first layer that cuts, as a group.
 */
import type { Rgba } from "../shared/camera/lens.ts";
import { scanCutEdit, scanLoops } from "../shared/camera/scan-cut.ts";
import { movedLoops } from "../shared/document/bed.ts";
import type { History } from "../shared/document/history.ts";
import {
  bedPlate,
  type Document,
  plateLeft,
  plateTop,
} from "../shared/document/model.ts";
import { type Text, textOf } from "../shared/i18n.ts";
import type { ScanCut } from "./c1/ipc.ts";
import { answered, InputError, type LaserIpc } from "./x1/ipc.ts";

/** Whether a photo under the drawing is one of the X1's cameras, which the call cuts on. */
export function isX1Photo(camera: string | undefined): boolean {
  return camera === "far" || camera === "near";
}

/** The call of the window that cuts around the print on the X1's photo under the drawing. */
export function photoCutHandlers(
  ipcMain: LaserIpc,
  // The codec of the window, which reads the photo.
  picture: (src: string) => Rgba | null,
  history: History,
  changed: (document: Document) => void,
  text: Text = textOf("en"),
): void {
  ipcMain.handle("laser-cut-print", () =>
    answered((): ScanCut => {
      const document = history.document;
      const photo = document.bed?.photo;
      if (!(photo && isX1Photo(photo.camera))) {
        throw new InputError(text("laser.problemNoPhoto"));
      }
      // The lines lie on the print where the photo lies, under the plate of the photo.
      const plate = bedPlate(document);
      const edit = scanCutEdit(
        document,
        movedLoops(
          scanLoops(photo, picture),
          plateLeft(document, plate),
          plateTop(document, plate),
        ),
        {
          title: text("photoCut.title"),
          line: text("scanCut.line"),
          cutLayer: text("sticker.layer"),
        },
      );
      if (edit.operations.length > 0) {
        changed(
          history.commit({
            label: edit.label,
            author: { kind: "user" },
            operations: edit.operations,
          }),
        );
      }
      return {
        width: photo.width,
        height: photo.height,
        taken: photo.taken,
        shapes: edit.ids.length,
      };
    }),
  );
}
