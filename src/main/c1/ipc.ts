/**
 * The calls of the window to the user's C1: its status, the C1s in the network, the
 * pairing by its button, and its last scan, which becomes the photo of the bed under
 * the drawing as one step of the history, with the zone of the material found on it. Each call that can fail answers why, as the
 * calls of the X1 do.
 */
import { scanFreeZone } from "../../shared/camera/free.ts";
import { MATERIAL_MARGIN } from "../../shared/camera/material.ts";
import { photographedBed, zoneArea } from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
import { turning } from "../../shared/document/trace.ts";
import type { FoundLaser } from "../x1/discovery.ts";
import {
  addressesOf,
  answered,
  chosenOf,
  type LaserAnswer,
  type LaserIpc,
  type Shot,
} from "../x1/ipc.ts";
import type { LaserStatus } from "../x1/laser.ts";
import { LaserError } from "../x1/link.ts";
import type { Cutter } from "./cutter.ts";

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

/** The window's calls of the C1, as the preload gives them the page. */
export interface CutterCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(c1: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  scan(): Promise<LaserAnswer<Scanned>>;
  free(): Promise<LaserAnswer<Freed>>;
}

/** The calls of the window to the C1, each on its channel of ipcMain. */
export function cutterHandlers(
  ipcMain: LaserIpc,
  cutter: Pick<
    Cutter,
    "status" | "discover" | "pair" | "forget" | "lastScan" | "picture"
  >,
  history: History,
  changed: (document: Document) => void,
): void {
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
    answered(async (): Promise<Scanned> => {
      const { photo, zone, pieces } = await cutter.lastScan();
      changed(
        history.commit({
          label: "Fetch the scan of the C1",
          author: { kind: "user" },
          operations: [
            {
              type: "set-bed",
              bed: photographedBed(history.document.bed, photo, zone),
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
    }),
  );
  // What of a sheet used before is still free, on the scan under the drawing: the
  // zone where nesting places parts, as one step. The C1 has no part in it.
  ipcMain.handle("cutter-free", () =>
    answered((): Freed => {
      const before = history.document.bed;
      const zone = scanFreeZone(
        before,
        (src) => cutter.picture(src),
        MATERIAL_MARGIN,
      );
      if (!(before && zone)) {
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
            operations: [{ type: "set-bed", bed: { ...before, zone } }],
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
