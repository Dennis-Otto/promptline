/**
 * The calls of the window to the user's O1: its status, the O1s in the network, the
 * pairing by its button, the board that lies in it, and the last scan of a board that
 * xTool Studio keeps, which becomes the photo of the bed under the drawing as one step
 * of the history, the artboard that board, with the zone of the material found on it.
 * Each call that can fail answers why, as the calls of the X1 do.
 */
import { BOARD_HEIGHTS, BOARD_WIDTH } from "../../shared/camera/board.ts";
import { photographedBed, zoneArea } from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import type { Document } from "../../shared/document/model.ts";
import type { Operation } from "../../shared/document/operations.ts";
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
import type { BoardScan, Printer } from "./printer.ts";

/** What the last scan put under the drawing and the material found on it, as the window says it. */
export interface BoardScanned extends Shot {
  readonly width: number;
  readonly height: number;
  readonly taken: string;
  /** The board that it is of, which the artboard became. */
  readonly board: BoardScan["board"];
}

/** The window's calls of the O1, as the preload gives them the page. */
export interface PrinterCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(o1: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  board(): Promise<LaserAnswer<BoardScan["board"] | null>>;
  scan(): Promise<LaserAnswer<BoardScanned>>;
}

/**
 * The operations that put a scan of a board under the drawing, under the plate shown:
 * the artboard that board where it is another, and the scan as the photo of the bed.
 */
export function boardScanOperations(
  document: Document,
  scan: BoardScan,
  plate: number,
): Operation[] {
  const { board, photo, zone, outlines } = scan;
  const { artboard } = document;
  return [
    ...(artboard.machine === board &&
    artboard.width === BOARD_WIDTH &&
    artboard.height === BOARD_HEIGHTS[board]
      ? []
      : [
          {
            type: "set-artboard" as const,
            artboard: {
              width: BOARD_WIDTH,
              height: BOARD_HEIGHTS[board],
              machine: board,
            },
          },
        ]),
    {
      type: "set-bed",
      bed: photographedBed(
        document.bed,
        photo,
        zone,
        undefined,
        outlines,
        plate,
      ),
    },
  ];
}

/** The calls of the window to the O1, each on its channel of ipcMain. */
export function printerHandlers(
  ipcMain: LaserIpc,
  printer: Pick<
    Printer,
    "status" | "discover" | "pair" | "forget" | "board" | "lastScan"
  >,
  history: History,
  changed: (document: Document) => void,
  // The plate that the window shows, which a new scan lies under.
  shown: () => number = () => 0,
): void {
  ipcMain.handle("printer-status", () => printer.status());
  ipcMain.handle("printer-discover", (_event, addresses) =>
    answered(() => printer.discover(addressesOf(addresses))),
  );
  // The O1 waits for its button; the window says so while it does.
  ipcMain.handle("printer-pair", (event, chosen) =>
    answered(() =>
      printer.pair(chosenOf(chosen, "xTool O1"), () =>
        event.sender.send("printer-button"),
      ),
    ),
  );
  ipcMain.handle("printer-forget", () => {
    printer.forget();
    return printer.status();
  });
  ipcMain.handle("printer-board", () => answered(() => printer.board()));
  ipcMain.handle("printer-scan", () =>
    answered((): BoardScanned => {
      const scan = printer.lastScan();
      changed(
        history.commit({
          label: "Fetch the scan of the O1's board",
          author: { kind: "user" },
          operations: boardScanOperations(history.document, scan, shown()),
        }),
      );
      const { photo, zone, pieces, board } = scan;
      return {
        width: photo.width,
        height: photo.height,
        taken: photo.taken,
        pieces,
        loops: zone.length,
        area: Math.round(zoneArea(zone)),
        board,
      };
    }),
  );
}
