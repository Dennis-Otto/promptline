/**
 * The calls of the window to the user's O1: its status, the O1s in the network, the
 * pairing by its button, the board that lies in it, a new scan of the board, which the
 * user agrees to first and whose steps the window hears, and the last scan of a board,
 * Promptline's own or the one that xTool Studio keeps. A scan becomes the photo of the
 * bed under the drawing as one step of the history, the artboard that board, with the
 * zone of the material found on it, or with cut lines around what is printed on it.
 * Each call that can fail answers why, as the calls of the X1 do.
 */
import { BOARD_HEIGHTS, BOARD_WIDTH } from "../../shared/camera/board.ts";
import {
  CUT_MARGIN,
  type ScanCutNames,
  scanCutEdit,
} from "../../shared/camera/scan-cut.ts";
import type { ScanProgress } from "../../shared/device-scan.ts";
import {
  movedLoops,
  type Point,
  photographedBed,
  zoneArea,
} from "../../shared/document/bed.ts";
import type { History } from "../../shared/document/history.ts";
import {
  type Document,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import { applyAll, type Operation } from "../../shared/document/operations.ts";
import { type Text, textOf } from "../../shared/i18n.ts";
import type { NestLook } from "../../shared/nest-look.ts";
import { traceLook } from "../../shared/trace-look.ts";
import { type Traced, traceBlanks } from "../blank-trace.ts";
import type { ScanCut } from "../c1/ipc.ts";
import { loopsOf } from "../scan-work.ts";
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
import {
  type BlankLook,
  type BoardScan,
  blanksHere,
  type Printer,
} from "./printer.ts";

/** What the last scan put under the drawing and the material found on it, as the window says it. */
export interface BoardScanned extends Shot {
  readonly width: number;
  readonly height: number;
  readonly taken: string;
  /** The board that it is of, which the artboard became. */
  readonly board: BoardScan["board"];
  /** How many of its blanks the search wasn't sure of, which a click traces better. */
  readonly unsure: number;
}

/** The window's calls of the O1, as the preload gives them the page. */
export interface PrinterCalls {
  status(): Promise<LaserStatus>;
  discover(addresses: readonly string[]): Promise<LaserAnswer<FoundLaser[]>>;
  pair(o1: FoundLaser): Promise<LaserAnswer<LaserStatus>>;
  forget(): Promise<LaserStatus>;
  board(): Promise<LaserAnswer<BoardScan["board"] | null>>;
  /** A new scan of the board, or null where the user didn't agree; its steps come by onScanProgress. */
  startScan(): Promise<LaserAnswer<BoardScanned | null>>;
  scan(): Promise<LaserAnswer<BoardScanned>>;
  cut(): Promise<LaserAnswer<ScanCut>>;
  /** The blank at a point of the canvas in mm on the scan under the drawing, traced exactly. */
  trace(point: readonly [number, number]): Promise<LaserAnswer<Traced>>;
}

/**
 * The step that fetches a scan of the O1's board and cuts around its print: the scan
 * under the drawing and the board its artboard, as boardScanOperations puts it, then a
 * cut line around each printed shape, the loops found on the scan in mm on the board, on
 * the first layer that cuts, as a group. The O1 cuts nothing itself: a laser or the C1
 * does, the material laid there as it lay on the board.
 */
export function boardCutEdit(
  document: Document,
  scan: BoardScan,
  plate: number,
  loops: readonly (readonly Point[])[],
  names: ScanCutNames,
): ReturnType<typeof scanCutEdit> {
  const before = boardScanOperations(document, scan, plate);
  // The artboard may become the board: the plate lies where it lies on that.
  const board = applyAll(document, before).document;
  return scanCutEdit(
    document,
    movedLoops(loops, plateLeft(board, plate), plateTop(board, plate)),
    names,
    before,
    "Fetch the scan of the O1's board",
  );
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
    | "status"
    | "discover"
    | "pair"
    | "forget"
    | "board"
    | "lastScan"
    | "picture"
    | "scanBoard"
  > &
    Partial<Pick<Printer, "blanks">>,
  history: History,
  changed: (document: Document) => void,
  // The plate that the window shows, which a new scan lies under.
  shown: () => number = () => 0,
  text: Text = textOf("en"),
  // Asks the user whether the O1 may scan, in a window of the app's own (0231).
  confirm: (move: HeadMove) => Promise<boolean> = async () => false,
  // Shows the blanks of a scan on the canvas as they are found.
  show: (look: NestLook | null) => void = () => {},
  // The thread of the work, which finds the print on a scan.
  work: Work = inlineWork,
): void {
  // The blanks of a new scan as they are found, over the drawing, the scan under it.
  const lookOn =
    (plate: number): BlankLook =>
    (photo, stage) =>
      show(traceLook(history.document, photo, stage, plate, true));
  // The scan under the plate that showed as the call began, as one step, and what the
  // window says of it.
  const put = (scan: BoardScan, label: string, plate: number): BoardScanned => {
    changed(
      history.commit({
        label,
        author: { kind: "user" },
        operations: boardScanOperations(history.document, scan, plate),
      }),
    );
    show(null);
    const { photo, zone, pieces, board } = scan;
    return {
      width: photo.width,
      height: photo.height,
      taken: photo.taken,
      pieces,
      loops: zone.length,
      area: Math.round(zoneArea(zone)),
      board,
      unsure: (scan.blanks ?? []).filter((blank) => !blank.sure).length,
    };
  };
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
    answered(async () => {
      const plate = shown();
      return put(
        await printer.lastScan(lookOn(plate)).finally(() => show(null)),
        "Fetch the scan of the O1's board",
        plate,
      );
    }),
  );
  // The O1 scans its board once the user agreed; the window hears each step.
  ipcMain.handle("printer-start-scan", (event) =>
    answered(async (): Promise<BoardScanned | null> => {
      const plate = shown();
      const say = (progress: ScanProgress | null) =>
        event.sender.send("scan-progress", "o1", progress);
      const scan = await printer
        .scanBoard(
          (board) => confirm({ kind: "o1-scan", board }),
          say,
          lookOn(plate),
        )
        .finally(() => {
          say(null);
          show(null);
        });
      return scan ? put(scan, "Scan the O1's board", plate) : null;
    }),
  );
  // Print on the O1, scan the board in xTool Studio, and one step puts the last scan
  // under the drawing with a cut line around each printed shape, where it lies.
  ipcMain.handle("printer-cut", () =>
    answered(async (): Promise<ScanCut> => {
      const plate = shown();
      const scan = await printer.lastScan();
      const loops = await loopsOf(
        work,
        scan.photo,
        (src) => printer.picture(src),
        CUT_MARGIN,
      );
      const edit = boardCutEdit(history.document, scan, plate, loops, {
        title: text("scanCut.title"),
        line: text("scanCut.line"),
        cutLayer: text("sticker.layer"),
      });
      changed(
        history.commit({
          label: edit.label,
          author: { kind: "user" },
          operations: edit.operations,
        }),
      );
      const { photo } = scan;
      return {
        width: photo.width,
        height: photo.height,
        taken: photo.taken,
        shapes: edit.ids.length,
      };
    }),
  );
  // A click on a blank on the scan under the drawing traces it exactly, as one step.
  ipcMain.handle("printer-trace", (_event, point) =>
    answered(() => {
      if (
        !(
          Array.isArray(point) &&
          point.length === 2 &&
          point.every(
            (value) => typeof value === "number" && Number.isFinite(value),
          )
        )
      ) {
        throw new Error("A point on the canvas in mm is two numbers.");
      }
      return traceBlanks(
        {
          document: () => history.document,
          pixels: (src) => printer.picture(src),
          search: (search, progress) =>
            printer.blanks
              ? printer.blanks(search, progress)
              : blanksHere(search, progress),
          commit: (label, operations) =>
            changed(
              history.commit({ label, author: { kind: "user" }, operations }),
            ),
          show,
          window: true,
          names: { blank: text("trace.blankName") },
        },
        [point[0], point[1]],
      );
    }),
  );
}
