import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { BoardScan } from "../src/main/o1/printer.ts";
import {
  chosenDesign,
  fillJig,
  GLIDE_PAUSE,
  gliding,
  makeJig,
  placeOnBlanks,
  printOntoCutParts,
  type SeriesDeps,
} from "../src/main/o1/series.ts";
import { seriesHandlers, windowProblem } from "../src/main/o1/series-ipc.ts";
import { InputError, type LaserIpc } from "../src/main/x1/ipc.ts";
import { LaserError } from "../src/main/x1/link.ts";
import { commandOfAct } from "../src/renderer/commands.ts";
import { inspect, inspectorHtml } from "../src/renderer/inspector.ts";
import {
  blanksText,
  jigFillText,
  jigText,
  partsText,
} from "../src/renderer/laser-sheet.ts";
import { nestLookText } from "../src/renderer/page.ts";
import type { BedShape } from "../src/shared/document/bed.ts";
import {
  boardScanned,
  scanUnderBoardPlate,
} from "../src/shared/document/board-plate.ts";
import { History } from "../src/shared/document/history.ts";
import { makeJigEdit } from "../src/shared/document/jig.ts";
import {
  type Document,
  DocumentError,
  plateArtboard,
  plateLeft,
  platesOf,
} from "../src/shared/document/model.ts";
import { onSheet } from "../src/shared/document/nest-job.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plate-objects.ts";
import type { Point } from "../src/shared/document/region.ts";
import {
  sharedSheet,
  sheetMarksAfter,
} from "../src/shared/document/shared-sheet.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import {
  circle,
  drawing,
  laid,
  pathOf,
  rectangle,
  rectOf,
  scanOf,
} from "./o1-series-fixtures.ts";

/** A keychain blank: a tag of 30 × 50 mm with a hole at its top. */
function keychain(x: number, y: number): Point[][] {
  return [rectangle(x, y, 30, 50), circle(x + 15, y + 8, 3).reverse()];
}

/** The newest scan of the board, as the O1 of the window gives it. */
function lastScan(
  shapes: readonly BedShape[],
  board: "o1" | "o1-small" = "o1",
): BoardScan {
  const scan = scanOf(shapes, board);
  return { ...scan, zone: scan.zone as Point[][], pieces: [] };
}

/** What the steps of a series did to the window: its looks, the plates shown. */
function watched(
  document: Document,
  more: Partial<SeriesDeps> = {},
): {
  readonly deps: SeriesDeps;
  readonly history: History;
  readonly looks: (NestLook | null)[];
  readonly plates: number[];
} {
  const history = new History(document);
  const looks: (NestLook | null)[] = [];
  const plates: number[] = [];
  return {
    history,
    looks,
    plates,
    deps: {
      document: () => history.document,
      shown: () => 0,
      commit: (label, operations) => {
        history.commit({ label, author: { kind: "user" }, operations });
      },
      show: (look) => looks.push(look),
      showPlate: (at) => plates.push(at),
      wait: async () => {},
      ...more,
    },
  };
}

// Parts of a design that the X1 cuts on its plate, each with a print on it.
const ELL: Point[] = [
  [0, 0],
  [40, 0],
  [40, 12],
  [14, 12],
  [14, 34],
  [0, 34],
];
const FLAG: Point[] = [
  [0, 0],
  [36, 6],
  [30, 22],
  [8, 30],
];

/** The design: an ell and a flag side by side on the X1's plate, a print on each. */
function design(): Document {
  return drawing([
    pathOf("ell", laid([ELL], 0, false, 20, 20), "cut"),
    pathOf("flag", laid([FLAG], 0, false, 100, 20), "cut"),
    rectOf("ell print", 22, 22, 8, 8),
    rectOf("flag print", 110, 30, 6, 6),
  ]);
}

describe("a series on the O1's board as the window and the chat run it", () => {
  it("fetches the newest scan, shows each print gliding onto its blank, and commits one step", async () => {
    const scan = lastScan([keychain(20, 20), keychain(100, 20)]);
    const { deps, history, looks, plates } = watched(
      drawing([rectOf("logo", 20, 20, 10, 10)]),
      { lastScan: async () => scan, window: true },
    );
    const placed = await placeOnBlanks(deps, { fetch: true });
    assert.equal(placed.blanks, 2);
    assert.equal(placed.plate, 1);
    assert.equal(placed.from, null);
    assert.equal(placed.smaller, 0);
    assert.equal(placed.copies.length, 2);
    // One step: the scan under its plate and the copies.
    assert.equal(history.steps.length, 1);
    assert.equal(history.steps[0]?.label, "Place on 2 blanks");
    assert.equal(history.document.bed?.photo?.camera, "board");
    assert.equal(plateArtboard(history.document, 1).machine, "o1");
    // Each frame of the glide, then nothing more, and the plate of the scan shown.
    assert.equal(looks.at(-1), null);
    const frames = looks.slice(0, -1) as Extract<NestLook, { kind: "glide" }>[];
    assert.equal(frames.length, 11);
    assert.ok(
      frames.every(
        (look, at) =>
          look.kind === "glide" &&
          look.what === "blanks" &&
          look.count === 2 &&
          look.done === at &&
          look.of === 10 &&
          look.window === true,
      ),
    );
    assert.deepEqual(plates, [1]);
    // Again with the scan under the drawing already: no fetch, nor any look to show.
    const quiet = watched(history.document, {
      show: undefined,
      showPlate: undefined,
    });
    const again = await placeOnBlanks(quiet.deps, { ids: ["logo"] });
    assert.equal(again.blanks, 2);
    assert.equal(quiet.looks.length, 0);
    assert.equal(quiet.history.steps.length, 1);
  });

  it("waits a frame of the glide between the frames, unless told otherwise", async () => {
    const start = Date.now();
    await gliding();
    assert.ok(Date.now() - start >= GLIDE_PAUSE - 5);
    const scan = lastScan([keychain(20, 20)]);
    const { deps, looks } = watched(drawing([rectOf("logo", 20, 20, 10, 10)]), {
      lastScan: async () => scan,
      wait: undefined,
    });
    await placeOnBlanks(deps, { fetch: true });
    assert.equal(looks.length, 12);
    assert.ok(looks.slice(0, -1).every((look) => look && !("window" in look)));
  });

  it("shows nothing more where the step fails, and needs the window to fetch a scan", async () => {
    const scan = lastScan([keychain(20, 20)]);
    const { deps, looks, plates } = watched(
      drawing([rectOf("logo", 20, 20, 10, 10)]),
      {
        lastScan: async () => scan,
        commit: () => {
          throw new DocumentError("No step.");
        },
      },
    );
    await assert.rejects(placeOnBlanks(deps, { fetch: true }), /No step/);
    assert.equal(looks.at(-1), null);
    assert.deepEqual(plates, []);
    const chat = watched(drawing([rectOf("logo", 20, 20, 10, 10)]));
    await assert.rejects(
      placeOnBlanks(chat.deps, { fetch: true }),
      /takes the window of Promptline/,
    );
  });

  it("takes the design chosen, else that of the plate shown, else of the first plate drawn on", () => {
    const two = applyAll(drawing([rectOf("logo", 20, 20, 10, 10)]), [
      { type: "set-plates", plates: 2, machines: ["", "o1"] },
    ]).document;
    assert.deepEqual(chosenDesign(two, ["x"], 1), ["x"]);
    assert.deepEqual(chosenDesign(two, [], 0), ["logo"]);
    // The second plate draws nothing: the first gives it.
    assert.deepEqual(chosenDesign(two, undefined, 1), ["logo"]);
    assert.deepEqual(chosenDesign(drawing(), undefined, 0), []);
    // Of several plates drawn on, the first.
    const three = applyAll(two, [
      { type: "set-plates", plates: 3, machines: ["", "o1", "x1"] },
      {
        type: "add-object",
        layer: "engrave",
        index: 0,
        object: rectOf("late", 20 + 2 * plateLeft(two, 1), 20, 10, 10),
      },
    ]).document;
    assert.deepEqual(chosenDesign(three, undefined, 1), ["logo"]);
    // A jig is never the design.
    const jig = makeJigEdit(drawing(), rectangle(0, 0, 30, 50), 0, {
      count: 1,
    });
    const withJig = applyAll(drawing(), jig.operations).document;
    assert.deepEqual(chosenDesign(withJig, undefined, 0), []);
  });

  it("prints onto the parts that the X1 cut, by the scan under the drawing", async () => {
    const board = scanUnderBoardPlate(
      design(),
      scanOf([
        laid([ELL], 33, false, 60, 60, [20, 17]),
        laid([FLAG], -70, true, 60, 200, [18, 15]),
      ]),
      0,
    ).document;
    const { deps, history, looks, plates } = watched(board);
    const printed = await printOntoCutParts(deps, {});
    assert.equal(printed.plate, 1);
    assert.equal(printed.parts, 2);
    assert.equal(printed.printed, 1);
    assert.deepEqual(printed.turned, [2]);
    assert.deepEqual(printed.missing, []);
    assert.deepEqual(printed.touching, []);
    assert.equal(printed.strangers, 0);
    assert.equal(printed.copies[1]?.length, 1);
    assert.equal(history.steps[0]?.label, "Print onto 1 cut part");
    assert.equal(
      (looks[0] as Extract<NestLook, { kind: "glide" }>).what,
      "parts",
    );
    assert.deepEqual(plates, [1]);
    // Without a scan it refuses and says how to get one.
    await assert.rejects(
      printOntoCutParts(watched(design()).deps, {}),
      /fetch_o1_scan puts the newest under it/,
    );
  });

  it("makes a jig from the outline chosen, or from a blank of the scan", async () => {
    // Of the outlines given, the largest is the blank's.
    const chosen = watched(
      drawing([
        rectOf("tag", 400, 100, 30, 50, "cut"),
        rectOf("hole", 410, 105, 4, 4, "cut"),
        rectOf("dot", 410, 140, 2, 2, "cut"),
      ]),
    );
    const made = await makeJig(chosen.deps, {
      ids: ["hole", "tag", "dot"],
      count: 3,
      clearance: 0.5,
    });
    assert.equal(made.pockets, 3);
    assert.equal(made.board, "o1");
    assert.equal(made.clearance, 0.5);
    assert.deepEqual(made.corner, [10, 10]);
    assert.ok(made.width > 90 && made.height > 50);
    assert.equal(chosen.history.steps[0]?.label, "Make a jig for 3 blanks");
    assert.deepEqual(chosen.plates, [made.plate]);
    // With a scan of the small board under the drawing, the jig is for that board.
    const small = watched(
      scanUnderBoardPlate(
        drawing([rectOf("tag", 400, 100, 30, 50, "cut")]),
        lastScan([keychain(20, 20)], "o1-small"),
        0,
      ).document,
    );
    assert.equal(
      (await makeJig(small.deps, { ids: ["tag"] })).board,
      "o1-small",
    );
    // An open line, or nothing at all, is no outline of a blank.
    const line = drawing([
      {
        ...rectOf("line", 0, 0, 1, 1),
        kind: "path",
        d: "M0 0 L10 10",
      } as never,
    ]);
    await assert.rejects(
      makeJig(watched(line).deps, { ids: ["line"] }),
      /no closed outline/,
    );
    await assert.rejects(
      makeJig(watched(line).deps, { ids: ["gone"] }),
      /no closed outline/,
    );
    // The blank of the scan of the small board, which the jig then lies on.
    const scan = lastScan([keychain(20, 20), keychain(100, 20)], "o1-small");
    const scanned = watched(drawing(), { lastScan: async () => scan });
    const fromScan = await makeJig(scanned.deps, { fetch: true, piece: 2 });
    assert.equal(fromScan.board, "o1-small");
    assert.ok(fromScan.pockets > 1);
    // On the large board it lies on the large one, as asked otherwise.
    const large = watched(drawing(), {
      lastScan: async () => lastScan([keychain(20, 20)]),
    });
    assert.equal((await makeJig(large.deps, { fetch: true })).board, "o1");
    const asked = watched(drawing(), {
      lastScan: async () => lastScan([keychain(20, 20)]),
    });
    assert.equal(
      (await makeJig(asked.deps, { fetch: true, board: "o1-small" })).board,
      "o1-small",
    );
    await assert.rejects(
      makeJig(watched(drawing(), { lastScan: async () => scan }).deps, {
        fetch: true,
        piece: 3,
      }),
      /found 2 blank\(s\), not number 3/,
    );
    await assert.rejects(
      makeJig(watched(drawing()).deps, {}),
      /Choose the outline of a blank/,
    );
  });

  it("fills a jig with the design, gliding into each pocket", async () => {
    const base = drawing([rectOf("logo", 400, 100, 10, 10)]);
    const jig = makeJigEdit(base, rectangle(0, 0, 30, 50), 0, { count: 2 });
    const withJig = applyAll(base, jig.operations).document;
    const { deps, history, looks, plates } = watched(withJig);
    const filled = await fillJig(deps, { ids: ["logo"], by: "stop" });
    assert.equal(filled.by, "stop");
    assert.equal(filled.pockets, 2);
    assert.equal(filled.smaller, 0);
    assert.equal(filled.copies.length, 2);
    assert.equal(history.steps[0]?.label, "Print into 2 pockets of the jig");
    assert.equal(
      (looks[0] as Extract<NestLook, { kind: "glide" }>).what,
      "jig",
    );
    assert.deepEqual(plates, [filled.plate]);
    assert.equal(plateArtboard(history.document, filled.plate).machine, "o1");
    // A scan of the other board can't show the jig: it stays out of the step.
    const other = watched(withJig, {
      lastScan: async () => lastScan([keychain(20, 20)], "o1-small"),
    });
    const byStop = await fillJig(other.deps, { ids: ["logo"], fetch: true });
    assert.equal(byStop.by, "stop");
    assert.equal(other.history.document.bed, undefined);
    // One of its own board goes under the plate of the jig.
    const same = watched(withJig, {
      lastScan: async () => lastScan([keychain(20, 20)]),
    });
    await fillJig(same.deps, {
      ids: ["logo"],
      fetch: true,
      group: jig.group,
    });
    assert.equal(same.history.document.bed?.photo?.camera, "board");
  });
});

/** A fake ipcMain, which runs a call of the window by its channel. */
function fakeIpc() {
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      handlers.set(channel, run as never);
    },
  };
  return {
    ipc,
    invoke: (channel: string, ...args: unknown[]) =>
      Promise.resolve(
        (
          handlers.get(channel) as (
            event: unknown,
            ...args: unknown[]
          ) => unknown
        )({}, ...args),
      ) as Promise<{
        ok: boolean;
        value?: Record<string, unknown>;
        problem?: string;
        message?: string;
      }>,
  };
}

/** The window's calls of the series, on a drawing, with the newest scan given. */
function window(document: Document, scan: () => BoardScan, locale = "en") {
  const { ipc, invoke } = fakeIpc();
  const history = new History(document);
  const looks: (NestLook | null)[] = [];
  const plates: number[] = [];
  let changed = 0;
  seriesHandlers(
    ipc,
    { lastScan: async () => scan() },
    history,
    () => {
      changed += 1;
    },
    () => 0,
    textOf(locale as "en"),
    (look) => looks.push(look),
    (at) => plates.push(at),
  );
  return { invoke, history, looks, plates, changed: () => changed };
}

describe("the window's calls of the series on the O1's board", () => {
  it("says a refusal of the drawing in the window's language, others as they are", () => {
    const text = textOf("de");
    const other = new Error("Broken.");
    assert.equal(windowProblem(other, text), other);
    const known = windowProblem(
      new DocumentError("The scan of the O1's board found no blanks on it."),
      text,
    );
    assert.ok(known instanceof InputError);
    assert.equal((known as Error).message, text("o1.problemNoBlanks"));
    const unknown = windowProblem(new DocumentError("Odd."), text) as Error;
    assert.ok(unknown instanceof InputError);
    assert.equal(unknown.message, "Odd.");
  });

  it("works on the drawing as it is once the blanks are found, and commits nothing where it changed during the glide", async () => {
    const scan = lastScan([keychain(20, 20), keychain(100, 20)]);
    const add = (history: History, id: string) => {
      history.commit({
        label: "Draw",
        author: { kind: "user" },
        operations: [
          {
            type: "add-object",
            object: rectOf(id, 60, 60, 5, 5),
            layer: "engrave",
            index: 0,
          },
        ],
      });
    };
    // A rectangle drawn while the blanks are searched takes the id that the first copy
    // would have had.
    const searching = watched(drawing([rectOf("logo", 20, 20, 10, 10)]), {
      lastScan: async () => {
        add(searching.history, "rect-1");
        return scan;
      },
    });
    const placed = await placeOnBlanks(searching.deps, {
      ids: ["logo"],
      fetch: true,
    });
    assert.equal(placed.blanks, 2);
    assert.equal(searching.history.steps.length, 2);
    // One drawn while the prints glide: the step was made without it.
    let frames = 0;
    const glide = watched(drawing([rectOf("logo", 20, 20, 10, 10)]), {
      lastScan: async () => scan,
      wait: async () => {
        frames += 1;
        if (frames === 1) {
          add(glide.history, "rect-1");
        }
      },
    });
    await assert.rejects(
      placeOnBlanks(glide.deps, { fetch: true }),
      /The drawing changed while the prints glided into place/,
    );
    assert.equal(glide.history.steps.length, 1);
    assert.equal(glide.looks.at(-1), null);
    assert.equal(
      (
        windowProblem(
          new DocumentError(
            "The drawing changed while the prints glided into place: run it once more.",
          ),
          textOf("de"),
        ) as Error
      ).message,
      textOf("de")("o1.problemChanged"),
    );
  });

  it("places the selection, or the drawing's design, onto the blanks of the newest scan", async () => {
    const scan = lastScan([keychain(20, 20), keychain(100, 20)]);
    const chosen = window(
      drawing([rectOf("logo", 20, 20, 10, 10)]),
      () => scan,
    );
    const placed = await chosen.invoke("printer-blanks", ["logo", 3]);
    assert.equal(placed.ok, true);
    assert.equal(placed.value?.blanks, 2);
    assert.equal(chosen.changed(), 1);
    assert.equal(chosen.history.steps[0]?.author.kind, "user");
    assert.ok(
      chosen.looks
        .slice(0, -1)
        .every((look) => (look as { window?: boolean }).window === true),
    );
    assert.deepEqual(chosen.plates, [1]);
    const drawn = window(drawing([rectOf("logo", 20, 20, 10, 10)]), () => scan);
    assert.equal((await drawn.invoke("printer-blanks", "all")).ok, true);
    // A scan without blanks says so in the window's words.
    const bare = window(
      drawing([rectOf("logo", 20, 20, 10, 10)]),
      () => lastScan([]),
      "de",
    );
    const none = await bare.invoke("printer-blanks", []);
    assert.deepEqual(none, {
      ok: false,
      problem: "input",
      message: textOf("de")("o1.problemNoBlanks"),
    });
  });

  it("prints onto the cut parts, and makes a jig from the selection or the scan", async () => {
    const parts = window(design(), () =>
      lastScan([laid([ELL], 33, false, 60, 60, [20, 17])]),
    );
    const printed = await parts.invoke("printer-parts");
    assert.equal(printed.ok, true);
    assert.equal(printed.value?.printed, 1);
    assert.deepEqual(printed.value?.missing, [2]);
    const tag = window(
      drawing([rectOf("tag", 400, 100, 30, 50, "cut")]),
      () => {
        throw new LaserError("no-scan", "No scan.");
      },
    );
    const made = await tag.invoke("printer-jig", ["tag"]);
    assert.equal(made.ok, true);
    assert.equal(made.value?.board, "o1");
    assert.equal(tag.history.document.bed, undefined);
    // The newest scan says which board lies in the O1, which the jig is then for.
    const small = window(
      drawing([rectOf("tag", 400, 100, 30, 50, "cut")]),
      () => lastScan([keychain(20, 20)], "o1-small"),
    );
    const onSmall = await small.invoke("printer-jig", ["tag"]);
    assert.equal(onSmall.value?.board, "o1-small");
    assert.equal(small.history.document.bed, undefined);
    const scanned = window(drawing(), () => lastScan([keychain(20, 20)]));
    const fromScan = await scanned.invoke("printer-jig", null);
    assert.equal(fromScan.ok, true);
    assert.equal(scanned.history.document.bed?.photo?.camera, "board");
  });

  it("fills the jig where the scan finds it, else against its stop", async () => {
    const base = drawing([rectOf("logo", 400, 100, 10, 10)]);
    const jig = makeJigEdit(base, rectangle(0, 0, 30, 50), 0, { count: 2 });
    const withJig = applyAll(base, jig.operations).document;
    const noScan = window(withJig, () => {
      throw new LaserError("no-scan", "No scan.");
    });
    const byStop = await noScan.invoke("printer-jig-fill", ["logo"]);
    assert.equal(byStop.ok, true);
    assert.equal(byStop.value?.by, "stop");
    const scanned = window(withJig, () => lastScan([keychain(20, 20)]));
    const filled = await scanned.invoke("printer-jig-fill", []);
    assert.equal(filled.ok, true);
    assert.equal(filled.value?.by, "stop");
    assert.equal(scanned.history.document.bed?.photo?.camera, "board");
    // A scan that can't be read is said, as the O1's own problem.
    const broken = window(withJig, () => {
      throw new LaserError("transfer", "No picture.");
    });
    const failed = await broken.invoke("printer-jig-fill", ["logo"]);
    assert.deepEqual(failed, {
      ok: false,
      problem: "transfer",
      message: "No picture.",
    });
  });
});

/** A workspace of the chat on a drawing, its O1's newest scan given. */
function chat(
  document: Document,
  scan?: () => BoardScan,
): { readonly workspace: Workspace; readonly looks: (NestLook | null)[] } {
  const looks: (NestLook | null)[] = [];
  const status = {
    paired: false,
    ip: null,
    name: null,
    serial: null,
    busy: false,
  };
  return {
    looks,
    workspace: {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      progress: (look) => looks.push(look),
      ...(scan
        ? {
            printer: {
              status: () => status,
              lastScan: async () => scan(),
              scanBoard: async () => null,
            },
          }
        : {}),
    },
  };
}

/** Runs a tool of the chat by its name. */
async function call(
  workspace: Workspace,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const tool = TOOLS.find((candidate) => candidate.name === name);
  assert.ok(tool, name);
  return (await tool.run(workspace, args as never)) as Record<string, unknown>;
}

describe("the chat's tools of the series on the O1's board", () => {
  it("places a design onto the blanks, its plates counted from 1", async () => {
    const scan = lastScan([keychain(20, 20), keychain(100, 20)]);
    const { workspace, looks } = chat(
      drawing([rectOf("logo", 20, 20, 10, 10)]),
      () => scan,
    );
    const placed = await call(workspace, "place_on_blanks", {
      ids: ["logo"],
      margin: 1,
      fetch: true,
    });
    assert.equal(placed.plate, 2);
    assert.equal(placed.blanks, 2);
    assert.ok(looks.length > 2);
    assert.equal(workspace.history.steps.at(-1)?.author.kind, "agent");
    const drawn = chat(drawing([rectOf("logo", 20, 20, 10, 10)]), () => scan);
    assert.equal(
      (await call(drawn.workspace, "place_on_blanks", { fetch: true })).blanks,
      2,
    );
    // Without a scan under the drawing, nor the window's O1, it says how to get one.
    await assert.rejects(
      call(
        chat(drawing([rectOf("logo", 20, 20, 10, 10)])).workspace,
        "place_on_blanks",
      ),
      /fetch_o1_scan puts the newest under it/,
    );
    await assert.rejects(
      call(
        chat(drawing([rectOf("logo", 20, 20, 10, 10)])).workspace,
        "place_on_blanks",
        { fetch: true },
      ),
      /takes the window of Promptline/,
    );
  });

  it("prints onto the cut parts of a plate by its number or name, and refuses without a scan", async () => {
    const scan = () => lastScan([laid([ELL], 33, false, 60, 60, [20, 17])]);
    const { workspace } = chat(design(), scan);
    const printed = await call(workspace, "print_onto_cut_parts", {
      plate: 1,
      fetch: true,
      mirrored: false,
    });
    assert.equal(printed.plate, 2);
    assert.equal(printed.printed, 1);
    assert.deepEqual(printed.missing, [2]);
    const chosen = chat(design(), scan);
    const some = await call(chosen.workspace, "print_onto_cut_parts", {
      ids: ["ell", "ell print"],
      fetch: true,
    });
    assert.equal(some.parts, 1);
    await assert.rejects(
      call(chat(design(), scan).workspace, "print_onto_cut_parts"),
      /No scan of the O1's board lies under the drawing: fetch_o1_scan puts the newest under it \(start: true scans anew\), or pass fetch: true/,
    );
  });

  it("makes a jig and fills it, the jig by its name", async () => {
    const { workspace } = chat(
      drawing([
        rectOf("tag", 400, 100, 30, 50, "cut"),
        rectOf("logo", 200, 100, 10, 10),
      ]),
      () => lastScan([keychain(20, 20)]),
    );
    const made = await call(workspace, "make_jig", {
      ids: ["tag"],
      count: 2,
      stop: true,
    });
    // The plate shown draws the tag: the jig goes onto a new plate of the X1.
    assert.equal(made.plate, 2);
    assert.equal(made.pockets, 2);
    const filled = await call(workspace, "fill_jig", {
      ids: ["logo"],
      jig: "Jig for 2 blanks",
      by: "stop",
    });
    assert.equal(filled.by, "stop");
    assert.equal(filled.pockets, 2);
    assert.equal(
      plateArtboard(workspace.history.document, (filled.plate as number) - 1)
        .machine,
      "o1",
    );
    const again = await call(workspace, "fill_jig", {
      ids: ["logo"],
      fetch: true,
    });
    assert.equal(again.pockets, 2);
    // Without ids, the design of the plate shown.
    assert.equal((await call(workspace, "fill_jig")).pockets, 2);
    await assert.rejects(
      call(workspace, "fill_jig", { jig: "No such jig" }),
      /No group is named No such jig/,
    );
    // From the blank of the scan.
    const scanned = chat(drawing(), () => lastScan([keychain(20, 20)]));
    const fromScan = await call(scanned.workspace, "make_jig", {
      fetch: true,
      piece: 1,
      board: "o1",
      clearance: 0.4,
    });
    assert.equal(fromScan.clearance, 0.4);
  });

  it("nests within the sheet that the machines share, its corners marked", async () => {
    const parts = Array.from({ length: 10 }, (_, at) =>
      rectOf(`s${at}`, 400 + at * 20, 250, 100, 100, "cut"),
    );
    const { workspace } = chat(drawing(parts));
    const made = await call(workspace, "nest_objects", {
      ids: parts.map((part) => part.id),
      gap: 2,
      margin: 0,
      sheet: ["o1", "x1"],
    });
    assert.deepEqual(made.sheet, {
      width: 330,
      height: 320,
      machines: ["o1", "x1"],
    });
    const document = workspace.history.document;
    // Three of 100 mm side by side fit 330 mm, and three rows 320 mm: two plates.
    assert.equal(platesOf(document), 2);
    for (const part of parts) {
      const object = document.objects[part.id];
      assert.ok(object);
      const left = plateLeft(document, plateOf(document, part.id));
      assert.ok(object.transform[4] - left <= 330 - 100 + 0.5);
      assert.ok(object.transform[5] <= 320 - 100 + 0.5);
    }
    const marks = Object.values(document.groups ?? {}).filter((group) =>
      group.name.startsWith("Sheet 330 × 320"),
    );
    assert.equal(marks.length, 2);
    // Without a sheet, no marks, nor a sheet said.
    const plain = chat(drawing(parts));
    const bare = await call(plain.workspace, "nest_objects", {
      ids: parts.map((part) => part.id),
    });
    assert.equal(bare.sheet, undefined);
  });
});

describe("the texts and looks of the series", () => {
  it("says what came of each series in a line", () => {
    assert.equal(
      blanksText({ plate: 1, blanks: 3, smaller: 0 }),
      "The design lies on 3 blanks, on plate 2.",
    );
    assert.match(
      blanksText({ plate: 1, blanks: 3, smaller: 2 }, "de"),
      /2 davon kleiner/,
    );
    assert.equal(
      partsText({
        plate: 1,
        parts: 3,
        printed: 3,
        missing: [],
        turned: [],
        strangers: 0,
      }),
      "Prints lie on 3 of 3 parts, on plate 2.",
    );
    const told = partsText({
      plate: 1,
      parts: 4,
      printed: 1,
      missing: [2, 3],
      turned: [4],
      strangers: 1,
    });
    assert.match(told, /Not on the board: part 2, 3\./);
    assert.match(told, /Turned over: part 4\./);
    assert.match(told, /1 outline on the board is no part\./);
    assert.equal(
      jigText({ plate: 0, pockets: 8, width: 120.5, height: 60 }, "de"),
      "Eine Schablone von 120,5 × 60 mm mit 8 Aussparungen, auf Platte 1: Schneide sie am X1.",
    );
    assert.match(
      jigFillText({ plate: 1, pockets: 8, by: "scan" }),
      /where the scan found the jig/,
    );
    assert.match(
      jigFillText({ plate: 1, pockets: 8, by: "stop" }),
      /against its corner stop/,
    );
  });

  it("names the glide on the canvas", () => {
    const look = {
      kind: "glide" as const,
      document: drawing(),
      what: "jig" as const,
      count: 4,
      done: 1,
      of: 10,
    };
    assert.deepEqual(nestLookText(look, "en"), {
      title: "Printing into the jig",
      detail: "4 pockets",
    });
    assert.equal(
      nestLookText({ ...look, what: "blanks" }, "de").title,
      "Setzt auf die Rohlinge",
    );
  });

  it("offers to nest on one sheet under More where the drawing has a plate on the O1's board", () => {
    const parts = drawing([
      rectOf("a", 20, 20, 30, 30, "cut"),
      rectOf("b", 60, 20, 30, 30, "cut"),
    ]);
    const acts = (document: Document) =>
      (inspect(document, ["a", "b"], () => null, "de").actions ?? []).map(
        (action) => action.act,
      );
    assert.ok(!acts(parts).includes("nest:sheet"));
    const both = applyAll(parts, [
      { type: "set-plates", plates: 2, machines: ["", "o1-small"] },
    ]).document;
    const inspection = inspect(both, ["a", "b"], () => null, "de");
    const sheet = inspection.actions?.find(
      (action) => action.act === "nest:sheet",
    );
    assert.equal(
      sheet?.label,
      "Auf einem Bogen verschachteln: O1 kleine Platte + X1 (330 × 122 mm)",
    );
    const html = inspectorHtml(inspection, "de");
    const more = html.slice(html.indexOf('id="more-actions"'));
    assert.ok(more.includes('data-act="nest:sheet"'));
    assert.equal(commandOfAct("nest:sheet")?.label, "command.nestSheet");
  });

  it("marks a shared sheet on each plate that a step lays parts on", () => {
    const sheet = sharedSheet(["o1", "x1"]);
    const two = applyAll(drawing(), [
      { type: "set-plates", plates: 2, machines: ["", ""] },
    ]).document;
    const marks = sheetMarksAfter(two, [], sheet, [1, 0, 1]);
    const after = applyAll(two, marks).document;
    const groups = Object.values(after.groups ?? {}).filter((group) =>
      group.name.startsWith("Sheet"),
    );
    assert.equal(groups.length, 2);
    // A nesting sees each plate no larger than the sheet.
    assert.deepEqual(
      [onSheet(two, sheet).artboard.width, onSheet(two, sheet).artboard.height],
      [330, 320],
    );
    assert.equal(onSheet(two, undefined), two);
    assert.ok(boardScanned(two) === null);
  });
});
