/**
 * The calls of the window for the series on the O1's board: a design onto the loose
 * blanks, the prints onto the parts that the X1 cut, a jig made and filled. Each takes
 * the newest scan of the board first, from xTool Studio or Promptline's own, as the
 * window's buttons do in one click, shows the outlines found and the prints gliding
 * onto them, and commits one step. What keeps it from working is said in the window's
 * language.
 */
import type { History } from "../../shared/document/history.ts";
import { type Document, DocumentError } from "../../shared/document/model.ts";
import type { MessageKey, Text } from "../../shared/i18n.ts";
import type { NestLook } from "../../shared/nest-look.ts";
import { traceLook } from "../../shared/trace-look.ts";
import {
  answered,
  InputError,
  type LaserAnswer,
  type LaserIpc,
} from "../x1/ipc.ts";
import { LaserError } from "../x1/link.ts";
import type { Printer } from "./printer.ts";
import {
  type BlanksPlaced,
  fillJig,
  type JigFilledAnswer,
  type JigMadeAnswer,
  makeJig,
  type PartsPrinted,
  placeOnBlanks,
  printOntoCutParts,
  type SeriesDeps,
} from "./series.ts";

/** The window's calls of the series on the O1's board, as the preload gives them the page. */
export interface SeriesCalls {
  blanks(ids: readonly string[]): Promise<LaserAnswer<BlanksPlaced>>;
  parts(): Promise<LaserAnswer<PartsPrinted>>;
  jig(ids: readonly string[]): Promise<LaserAnswer<JigMadeAnswer>>;
  jigFill(ids: readonly string[]): Promise<LaserAnswer<JigFilledAnswer>>;
}

/** What keeps a series from working, by what the drawing says of it, as the window says it. */
const PROBLEMS: readonly (readonly [RegExp, MessageKey])[] = [
  [/found no blanks|blank\(s\), not number/, "o1.problemNoBlanks"],
  [/draws nothing/, "o1.problemNoDesign"],
  [/no parts that the X1 cuts/, "o1.problemNoParts"],
  [/Nothing is printed/, "o1.problemNoPrints"],
  [/found no parts/, "o1.problemNoneFound"],
  [/has no jig|is no jig/, "o1.problemNoJig"],
  [/outline of a blank|no closed outline/, "o1.problemNoBlank"],
  [/too large for a jig/, "o1.problemTooLarge"],
  [/no plate more/, "o1.problemNoPlate"],
  [/drawing changed while/, "o1.problemChanged"],
];

/** An error of a series as the window says it: one of the drawing in its language, others as they are. */
export function windowProblem(error: unknown, text: Text): unknown {
  if (!(error instanceof DocumentError)) {
    return error;
  }
  const known = PROBLEMS.find(([pattern]) => pattern.test(error.message));
  return new InputError(known ? text(known[1]) : error.message);
}

/** The ids that the window sends, each a string. */
function idsOf(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : [];
}

/** The calls of the window for the series on the O1's board, each on its channel of ipcMain. */
export function seriesHandlers(
  ipcMain: LaserIpc,
  printer: Pick<Printer, "lastScan">,
  history: History,
  changed: (document: Document) => void,
  shown: () => number,
  text: Text,
  show: (look: NestLook | null) => void,
  showPlate: (at: number) => void,
): void {
  /** What a series takes, on the plate that shows as it begins. */
  const depsOn = (plate: number): SeriesDeps => ({
    document: () => history.document,
    shown: () => plate,
    // The blanks of the scan as they are found, then the prints gliding onto them.
    lastScan: () =>
      printer.lastScan((photo, stage) =>
        show(traceLook(history.document, photo, stage, plate, true)),
      ),
    commit: (label, operations) => {
      changed(history.commit({ label, author: { kind: "user" }, operations }));
    },
    show,
    showPlate,
    window: true,
  });
  // Each runs with the newest scan, and says what kept it from working in the window's words.
  const run = <T>(work: (deps: SeriesDeps) => Promise<T>) =>
    answered(async () => {
      try {
        return await work(depsOn(shown()));
      } catch (error) {
        throw windowProblem(error, text);
      }
    });
  ipcMain.handle("printer-blanks", (_event, ids) =>
    run((deps) =>
      placeOnBlanks(deps, {
        ids: idsOf(ids).length > 0 ? idsOf(ids) : undefined,
        fetch: true,
      }),
    ),
  );
  ipcMain.handle("printer-parts", () =>
    run((deps) => printOntoCutParts(deps, { fetch: true })),
  );
  // From the outline selected, for the board that the newest scan shows in the O1; else
  // from the first blank of that scan.
  ipcMain.handle("printer-jig", (_event, ids) =>
    run(async (deps) => {
      const chosen = idsOf(ids);
      if (chosen.length === 0) {
        return makeJig(deps, { fetch: true });
      }
      let board: "o1" | "o1-small" | undefined;
      try {
        board = (await printer.lastScan()).board;
      } catch {
        // No scan yet: the jig is for the large board.
      }
      return makeJig(deps, { ids: chosen, board });
    }),
  );
  // A jig against its corner stop needs no scan: without one, it is filled so.
  ipcMain.handle("printer-jig-fill", (_event, ids) =>
    run(async (deps) => {
      const chosen = idsOf(ids).length > 0 ? idsOf(ids) : undefined;
      try {
        return await fillJig(deps, { ids: chosen, fetch: true });
      } catch (error) {
        if (error instanceof LaserError && error.problem === "no-scan") {
          return fillJig(deps, { ids: chosen });
        }
        throw error;
      }
    }),
  );
}
