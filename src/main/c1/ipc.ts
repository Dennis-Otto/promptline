/**
 * The calls of the window to the user's C1: its status, the C1s in the network, the
 * pairing by its button, and its last scan, which becomes the photo of the bed under
 * the drawing as one step of the history, with the zone of the material found on it. Each call that can fail answers why, as the
 * calls of the X1 do.
 */
import { photographedBed, zoneArea } from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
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
import type { Cutter } from "./cutter.ts";

/** What the last scan put under the drawing and the material found on it, as the window says it. */
export interface Scanned extends Shot {
  readonly width: number;
  readonly height: number;
  readonly taken: string;
}

/** The window's calls of the C1, as the preload gives them the page. */
export interface CutterCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(c1: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  scan(): Promise<LaserAnswer<Scanned>>;
}

/** The calls of the window to the C1, each on its channel of ipcMain. */
export function cutterHandlers(
  ipcMain: LaserIpc,
  cutter: Pick<Cutter, "status" | "discover" | "pair" | "forget" | "lastScan">,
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
}
