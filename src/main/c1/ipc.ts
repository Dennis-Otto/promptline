/**
 * The calls of the window to the user's C1: its status, the C1s in the network, the
 * pairing by its button, a new scan of its mat, which the user agrees to first and
 * whose steps the window hears, and its last scan. A scan becomes the photo of the bed
 * under the drawing as one step of the history, with the zone of the material found
 * on it, or with cut lines around what is printed on it. Each call that can fail
 * answers why, as the calls of the X1 do.
 */
import { MATERIAL_MARGIN } from "../../shared/camera/material.ts";
import { CUT_MARGIN, scanCutEdit } from "../../shared/camera/scan-cut.ts";
import type { ScanProgress } from "../../shared/device-scan.ts";
import {
  movedLoops,
  photographedBed,
  zoneArea,
} from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
import { plateLeft, plateTop } from "../../shared/document/model.ts";
import { turning } from "../../shared/document/trace.ts";
import { type Text, textOf } from "../../shared/i18n.ts";
import { freeZoneOf, loopsOf } from "../scan-work.ts";
import { inlineWork, type Work } from "../work/jobs.ts";
import type { FoundLaser } from "../x1/discovery.ts";
import {
  addressesOf,
  answered,
  chosenOf,
  type LaserAnswer,
  type LaserIpc,
  type Shot,
} from "../x1/ipc.ts";
import type { HeadMove, LaserStatus } from "../x1/laser.ts";
import { LaserError } from "../x1/link.ts";
import type { Cutter, MatScan } from "./cutter.ts";

/** What the last scan put under the drawing and the material found on it, as the window says it. */
export interface Scanned extends Shot {
  readonly width: number;
  readonly height: number;
  readonly taken: string;
}

/** The free sheet that the scan under the drawing shows, as the window says it. */
export interface Freed {
  /** The pieces of the zone, its holes not counted. */
  readonly areas: number;
  /** Its area in mm². */
  readonly area: number;
}

/** What cutting around the print of the last scan drew, as the window says it. */
export interface ScanCut {
  readonly width: number;
  readonly height: number;
  readonly taken: string;
  /** The cut lines drawn, one around each printed shape. */
  readonly shapes: number;
}

/** The window's calls of the C1, as the preload gives them the page. */
export interface CutterCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(c1: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  /** A new scan of the mat, or null where the user didn't agree; its steps come by onScanProgress. */
  startScan(): Promise<LaserAnswer<Scanned | null>>;
  scan(): Promise<LaserAnswer<Scanned>>;
  free(): Promise<LaserAnswer<Freed>>;
  cut(): Promise<LaserAnswer<ScanCut>>;
}

/** The calls of the window to the C1, each on its channel of ipcMain. */
export function cutterHandlers(
  ipcMain: LaserIpc,
  cutter: Pick<
    Cutter,
    "status" | "discover" | "pair" | "forget" | "lastScan" | "picture" | "scan"
  >,
  history: History,
  changed: (document: Document) => void,
  text: Text = textOf("en"),
  // The plate that the window shows, which a new scan lies under.
  shown: () => number = () => 0,
  // Asks the user whether the C1 may scan, in a window of the app's own (0231).
  confirm: (move: HeadMove) => Promise<boolean> = async () => false,
  // The thread of the work, which finds the print and the free sheet on a scan.
  work: Work = inlineWork,
): void {
  const pixels = (src: string) => cutter.picture(src);
  // The scan under the plate that showed as the call began, as one step, and what the
  // window says of it.
  const put = (scan: MatScan, label: string, plate: number): Scanned => {
    const { photo, zone, pieces, outlines } = scan;
    changed(
      history.commit({
        label,
        author: { kind: "user" },
        operations: [
          {
            type: "set-bed",
            bed: photographedBed(
              history.document.bed,
              photo,
              zone,
              undefined,
              outlines,
              plate,
            ),
          },
        ],
      }),
    );
    return {
      width: photo.width,
      height: photo.height,
      taken: photo.taken,
      pieces,
      loops: zone.length,
      area: Math.round(zoneArea(zone)),
    };
  };
  ipcMain.handle("cutter-status", () => cutter.status());
  ipcMain.handle("cutter-discover", (_event, addresses) =>
    answered(() => cutter.discover(addressesOf(addresses))),
  );
  // The C1 waits for its button; the window says so while it does.
  ipcMain.handle("cutter-pair", (event, chosen) =>
    answered(() =>
      cutter.pair(chosenOf(chosen, "xTool C1"), () =>
        event.sender.send("cutter-button"),
      ),
    ),
  );
  ipcMain.handle("cutter-forget", () => {
    cutter.forget();
    return cutter.status();
  });
  ipcMain.handle("cutter-scan", () =>
    answered(async () => {
      const plate = shown();
      return put(await cutter.lastScan(), "Fetch the scan of the C1", plate);
    }),
  );
  // The C1 scans its mat once the user agreed; the window hears each step.
  ipcMain.handle("cutter-start-scan", (event) =>
    answered(async (): Promise<Scanned | null> => {
      const plate = shown();
      const say = (progress: ScanProgress | null) =>
        event.sender.send("scan-progress", "c1", progress);
      const scan = await cutter
        .scan(() => confirm({ kind: "c1-scan" }), say)
        .finally(() => say(null));
      return scan ? put(scan, "Scan the mat of the C1", plate) : null;
    }),
  );
  // Print on paper, scan it at the C1, and one step puts the last scan under the
  // drawing with a cut line around each printed shape, where it lies on the mat.
  ipcMain.handle("cutter-cut", () =>
    answered(async (): Promise<ScanCut> => {
      // The lines lie on the print where the scan lies, under the plate shown.
      const plate = shown();
      const { photo, zone, outlines } = await cutter.lastScan();
      const loops = await loopsOf(work, photo, pixels, CUT_MARGIN);
      const edit = scanCutEdit(
        history.document,
        movedLoops(
          loops,
          plateLeft(history.document, plate),
          plateTop(history.document, plate),
        ),
        {
          title: text("scanCut.title"),
          line: text("scanCut.line"),
          cutLayer: text("sticker.layer"),
        },
        [
          {
            type: "set-bed",
            bed: photographedBed(
              history.document.bed,
              photo,
              zone,
              undefined,
              outlines,
              plate,
            ),
          },
        ],
      );
      changed(
        history.commit({
          label: edit.label,
          author: { kind: "user" },
          operations: edit.operations,
        }),
      );
      return {
        width: photo.width,
        height: photo.height,
        taken: photo.taken,
        shapes: edit.ids.length,
      };
    }),
  );
  // What of a sheet used before is still free, on the scan under the drawing: the
  // zone where nesting places parts, as one step. The C1 has no part in it.
  ipcMain.handle("cutter-free", () =>
    answered(async (): Promise<Freed> => {
      const { bed: before } = history.document;
      const zone = await freeZoneOf(work, before, pixels, MATERIAL_MARGIN);
      // The bed as it is by now, while the scan looked at still lies there.
      const { bed } = history.document;
      if (!(zone && bed && bed.photo === before?.photo)) {
        throw new LaserError(
          "no-scan",
          "The drawing has no scan of the C1 under it.",
        );
      }
      // Nothing free leaves the zone as it was, rather than none, where all is free.
      if (zone.length > 0) {
        changed(
          history.commit({
            label: "Find the free material",
            author: { kind: "user" },
            operations: [{ type: "set-bed", bed: { ...bed, zone } }],
          }),
        );
      }
      return {
        areas: zone.filter((loop) => turning(loop) > 0).length,
        area: Math.round(zoneArea(zone)),
      };
    }),
  );
}
