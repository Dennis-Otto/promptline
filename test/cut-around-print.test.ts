import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { refusedWith } from "../src/main/mcp/run-tools.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { boardCutEdit, printerHandlers } from "../src/main/o1/ipc.ts";
import type { BoardScan } from "../src/main/o1/printer.ts";
import {
  isX1Photo,
  photoCutHandlers,
  printKindsOf,
} from "../src/main/photo-cut.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { LaserError } from "../src/main/x1/link.ts";
import {
  cutText,
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import { freeSheet } from "../src/shared/camera/free.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { MATERIAL_SCALE } from "../src/shared/camera/material.ts";
import {
  isBurn,
  PHOTO_CUT_NAMES,
  printLoops,
  SCAN_CUT_NAMES,
  scanLoops,
} from "../src/shared/camera/scan-cut.ts";
import type { BedPhoto, Point } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";
import {
  bedPhoto,
  CLAMP,
  disc,
  fallingOff,
  POPLAR,
  rectangle,
  SLATE,
} from "./bed-photos.ts";

/**
 * A board of poplar on the X1's bed, 300 × 220 mm of it photographed: a black square
 * and a red bar printed on it, a hole of an earlier cut that shows the honeycomb, and
 * a white magnet on it.
 */
function printedBoard(): Rgba {
  const board = rectangle(40, 30, 200, 150);
  const hole = disc(200, 140, 8);
  return bedPhoto(300, 220, [
    { shape: (x, y) => board(x, y) && !hole(x, y), colour: POPLAR },
    { shape: rectangle(70, 60, 20, 20), colour: [25, 22, 20] },
    { shape: rectangle(120, 60, 30, 10), colour: [200, 40, 40] },
    { shape: disc(120, 140, 9), colour: CLAMP },
  ]);
}

/** A detail photo of 120 × 100 mm: a piece of poplar with a black square printed on it. */
function printedDetail(): Rgba {
  return bedPhoto(120, 100, [
    { shape: rectangle(10, 10, 100, 80), colour: POPLAR },
    { shape: rectangle(40, 40, 15, 15), colour: [25, 22, 20] },
  ]);
}

/**
 * A scan of the O1's small board at 2 pixels per mm: its grey, a white sheet on it, and
 * a black square and a blue bar printed on the sheet.
 */
function printedO1Board(): Rgba {
  const [scale, width, height] = [2, 330, 122];
  const data = new Uint8ClampedArray(width * scale * height * scale * 4);
  for (let y = 0; y < height * scale; y += 1) {
    for (let x = 0; x < width * scale; x += 1) {
      const [u, v] = [(x + 0.5) / scale, (y + 0.5) / scale];
      let colour = [84, 84, 84];
      if (u >= 50 && u < 200 && v >= 20 && v < 100) {
        colour = [235, 235, 232];
      }
      if (u >= 70 && u < 90 && v >= 40 && v < 60) {
        colour = [20, 20, 20];
      }
      if (u >= 120 && u < 150 && v >= 40 && v < 55) {
        colour = [40, 60, 200];
      }
      data.set([...colour, 255], (y * width * scale + x) * 4);
    }
  }
  return { data, width: width * scale, height: height * scale };
}

const BOARD = printedBoard();
const DETAIL = printedDetail();
const O1_BOARD = printedO1Board();

const FAR: BedPhoto = {
  src: "data:image/jpeg;base64,FAR",
  x: 0,
  y: 0,
  width: 300,
  height: 220,
  taken: "2026-12-14T08:00:00.000Z",
  camera: "far",
  thickness: 3,
};

const NEAR: BedPhoto = {
  ...FAR,
  src: "data:image/jpeg;base64,NEAR",
  x: 200,
  y: 100,
  width: 120,
  height: 100,
  camera: "near",
};

const O1_SCAN: BoardScan = {
  photo: {
    ...FAR,
    src: "data:image/jpeg;base64,O1",
    width: 330,
    height: 122,
    camera: "board",
    thickness: 0,
  },
  zone: [],
  pieces: [],
  outlines: { pieces: [], holders: [] },
  board: "o1-small",
};

/** The pixels of each photo by its source, as the codec of the window reads them. */
function pixels(src: string): Rgba | null {
  return (
    { [FAR.src]: BOARD, [NEAR.src]: DETAIL, [O1_SCAN.photo.src]: O1_BOARD }[
      src
    ] ?? null
  );
}

/** The box of each loop, left, top, right and bottom, to a tenth, sorted by its left. */
function boxes(loops: readonly (readonly Point[])[]): number[][] {
  return loops
    .map((loop) =>
      [
        Math.min(...loop.map(([x]) => x)),
        Math.min(...loop.map(([, y]) => y)),
        Math.max(...loop.map(([x]) => x)),
        Math.max(...loop.map(([, y]) => y)),
      ].map((value) => Math.round(value * 10) / 10),
    )
    .sort((one, two) => (one[0] as number) - (two[0] as number));
}

/** Whether boxes match within a little more than a quarter mm. */
function near(actual: number[][], expected: number[][]): void {
  assert.equal(actual.length, expected.length, JSON.stringify(actual));
  actual.forEach((box, index) => {
    box.forEach((value, side) => {
      assert.ok(
        Math.abs(value - (expected[index]?.[side] as number)) <= 0.6,
        `${JSON.stringify(box)} isn't near ${JSON.stringify(expected[index])}`,
      );
    });
  });
}

/** A document with a photo under the drawing, on the plate given. */
function under(photo: BedPhoto, more: Document = createDocument()): Document {
  return applyAll(more, [
    { type: "set-bed", bed: { shown: true, kept: false, photo } },
  ]).document;
}

/** The names of the groups of a document, in order. */
const groupNames = (document: Document) =>
  Object.values(document.groups ?? {}).map((group) => group.name);

describe("the cut around the print on a photo of the X1", () => {
  it("cuts around the black and the red print, not around a hole or a holder", () => {
    const loops = printLoops(BOARD, 4, 1.5, {
      bed: { x: 0, y: 0, width: 300, height: 220 },
    });
    near(boxes(loops), [
      [68.5, 58.5, 91.5, 81.5],
      [118.5, 58.5, 151.5, 71.5],
    ]);
  });

  it("cuts around the print where the light falls off across the sheet, not around the shade", () => {
    // Half and a third of the light is left at the right end: the wood there lies farther
    // from that at the left than print does from its paper.
    const sheet = bedPhoto(320, 120, [
      { shape: rectangle(10, 10, 300, 100), colour: POPLAR },
      { shape: rectangle(40, 40, 20, 20), colour: [25, 22, 20] },
      { shape: rectangle(250, 40, 30, 20), colour: [200, 40, 40] },
    ]);
    const look = { bed: { x: 0, y: 0, width: 320, height: 120 } };
    for (const least of [1, 0.5, 0.35]) {
      const photo = fallingOff(sheet, least);
      near(boxes(printLoops(photo, 4, 1.5, look)), [
        [38.5, 38.5, 61.5, 61.5],
        [248.5, 38.5, 281.5, 61.5],
      ]);
      // All of the sheet but the print is free.
      const free = freeSheet(photo, 4, look).mask.cells;
      const area = free.reduce((sum, on) => sum + on, 0) / MATERIAL_SCALE ** 2;
      assert.ok(area > 28_000 && area < 29_000, `${least}: ${area}`);
    }
  });

  it("lies where the photo lies on the bed, by either camera", () => {
    near(boxes(scanLoops(FAR, pixels)), [
      [68.5, 58.5, 91.5, 81.5],
      [118.5, 58.5, 151.5, 71.5],
    ]);
    // The detail photo lies at 200, 100: within the laser's reach from there.
    near(boxes(scanLoops(NEAR, pixels, 1)), [[239, 139, 256, 156]]);
    assert.equal(isX1Photo("far"), true);
    assert.equal(isX1Photo("near"), true);
    assert.equal(isX1Photo("scan"), false);
    assert.equal(isX1Photo(undefined), false);
  });
});

/** The whole bed of a photo of 300 × 220 mm, as the X1's reach is. */
const WHOLE_BED = { bed: { x: 0, y: 0, width: 300, height: 220 } };

/** A board turned by an angle in degrees round its middle, as a shape. */
const turned =
  (cx: number, cy: number, width: number, height: number, degrees: number) =>
  (x: number, y: number) => {
    const turn = (degrees * Math.PI) / 180;
    const [dx, dy] = [x - cx, y - cy];
    return (
      Math.abs(dx * Math.cos(turn) + dy * Math.sin(turn)) < width / 2 &&
      Math.abs(-dx * Math.sin(turn) + dy * Math.cos(turn)) < height / 2
    );
  };

describe("what is print on a photo of the X1", () => {
  it("cuts around print at the edge of a board, not around a clamp over its edge", () => {
    const edges = bedPhoto(300, 220, [
      { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
      { shape: rectangle(40, 80, 15, 20), colour: [25, 22, 20] },
      { shape: rectangle(120, 30, 30, 10), colour: [200, 40, 40] },
      { shape: rectangle(225, 100, 25, 15), colour: CLAMP },
    ]);
    near(boxes(printLoops(edges, 4, 1.5, WHOLE_BED)), [
      [39.5, 78.5, 56.5, 101.5],
      [118.5, 29.5, 151.5, 41.5],
    ]);
    // A board turned by 20°, and a round coaster with a dark clamp over its top.
    const board = turned(150, 110, 160, 110, 20);
    const onTurned = bedPhoto(300, 220, [
      { shape: board, colour: POPLAR },
      {
        shape: (x, y) => board(x, y) && turned(80, 85, 30, 20, 20)(x, y),
        colour: [25, 22, 20],
      },
      { shape: turned(229, 139, 26, 14, 20), colour: CLAMP },
    ]);
    near(boxes(printLoops(onTurned, 4, 1.5, WHOLE_BED)), [
      [72.5, 73.8, 99, 101],
    ]);
    const coaster = disc(150, 110, 45);
    const onCoaster = bedPhoto(300, 220, [
      { shape: coaster, colour: POPLAR },
      {
        shape: (x, y) => coaster(x, y) && x > 185 && Math.abs(y - 110) < 8,
        colour: [200, 40, 40],
      },
      { shape: rectangle(140, 55, 20, 16), colour: [30, 30, 30] },
    ]);
    near(boxes(printLoops(onCoaster, 4, 1.5, WHOLE_BED)), [
      [183.5, 100.5, 195.5, 119.5],
    ]);
  });

  it("takes print lighter than the material for a holder, unless told that it is print", () => {
    // White print and a white magnet on poplar, yellow print on slate.
    const white = bedPhoto(300, 220, [
      { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
      { shape: rectangle(70, 60, 20, 20), colour: [246, 246, 243] },
      { shape: disc(120, 140, 9), colour: CLAMP },
    ]);
    assert.deepEqual(printLoops(white, 4, 1.5, WHOLE_BED), []);
    // Told, the magnet is cut around too: the photo doesn't tell it from print.
    near(boxes(printLoops(white, 4, 1.5, WHOLE_BED, { light: true })), [
      [68.5, 58.5, 91.5, 81.5],
      [109.5, 129.5, 130.5, 150.5],
    ]);
    const yellow = bedPhoto(300, 220, [
      { shape: rectangle(40, 30, 200, 150), colour: SLATE },
      { shape: rectangle(70, 60, 20, 20), colour: [250, 215, 40] },
    ]);
    assert.deepEqual(printLoops(yellow, 4, 1.5, WHOLE_BED), []);
    near(boxes(printLoops(yellow, 4, 1.5, WHOLE_BED, { light: true })), [
      [68.5, 58.5, 91.5, 81.5],
    ]);
  });

  it("leaves black and brown burns where told, and black print with them, not print of colour", () => {
    const used = bedPhoto(300, 220, [
      { shape: rectangle(40, 30, 200, 150), colour: POPLAR },
      { shape: rectangle(70, 60, 20, 20), colour: [25, 22, 20] },
      { shape: disc(150, 120, 10), colour: [62, 42, 28] },
      { shape: rectangle(180, 60, 20, 12), colour: [130, 92, 58] },
      { shape: rectangle(100, 140, 30, 10), colour: [200, 40, 40] },
      { shape: rectangle(140, 140, 30, 10), colour: [40, 60, 200] },
      { shape: rectangle(180, 140, 30, 10), colour: [40, 150, 60] },
    ]);
    assert.equal(printLoops(used, 4, 1.5, WHOLE_BED).length, 6);
    near(boxes(printLoops(used, 4, 1.5, WHOLE_BED, { burns: true })), [
      [98.5, 138.5, 131.5, 151.5],
      [138.5, 138.5, 171.5, 151.5],
      [178.5, 138.5, 211.5, 151.5],
    ]);
  });

  it("tells a burn by its colour: darker than a light material, black or brown", () => {
    const poplar = [200, 172, 128];
    assert.equal(isBurn([25, 22, 20], poplar), true);
    assert.equal(isBurn([30, 30, 30], poplar), true);
    assert.equal(isBurn([62, 42, 28], poplar), true);
    assert.equal(isBurn([200, 40, 40], poplar), false);
    assert.equal(isBurn([40, 60, 200], poplar), false);
    assert.equal(isBurn([40, 150, 60], poplar), false);
    assert.equal(isBurn([200, 40, 120], poplar), false);
    // Not lighter than its material, nor on a dark material, where a laser's mark is light.
    assert.equal(isBurn([240, 240, 240], poplar), false);
    assert.equal(isBurn([20, 20, 20], [72, 74, 78]), false);
  });
});

describe("the cut around the print on a scan of the O1", () => {
  it("clears the board's grey, as the mat of the C1 is cleared", () => {
    near(boxes(scanLoops(O1_SCAN.photo, pixels)), [
      [68.5, 38.5, 91.5, 61.5],
      [118.5, 38.5, 151.5, 56.5],
    ]);
    // Taken for a scan of the C1, the board would be its mat: the sheet is one shape.
    assert.equal(
      scanLoops({ ...O1_SCAN.photo, camera: "scan" }, pixels).length,
      1,
    );
  });

  it("fetches the scan, makes the artboard its board and cuts, as one step", () => {
    const two = applyAll(createDocument(), [
      { type: "set-plates", plates: 2 },
    ]).document;
    const edit = boardCutEdit(
      two,
      O1_SCAN,
      1,
      scanLoops(O1_SCAN.photo, pixels, 1.5),
      SCAN_CUT_NAMES,
    );
    assert.equal(edit.label, "Cut around the print");
    assert.deepEqual(
      edit.operations.slice(0, 2).map((each) => each.type),
      ["set-artboard", "set-bed"],
    );
    const after = applyAll(two, edit.operations).document;
    assert.equal(after.artboard.machine, "o1-small");
    assert.deepEqual(groupNames(after), ["Scan cut 1"]);
    assert.equal(edit.ids.length, 2);
    // Nothing printed: the scan alone, under its own label.
    const bare = boardCutEdit(two, O1_SCAN, 0, [], SCAN_CUT_NAMES);
    assert.equal(bare.label, "Fetch the scan of the O1's board");
    assert.equal(bare.group, null);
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
      ),
  };
}

describe("the calls of the window that cut around the print", () => {
  it("cut on the X1's photo under the drawing, or say that there is none", async () => {
    const { ipc, invoke } = fakeIpc();
    const history = new History(createDocument());
    const changes: Document[] = [];
    photoCutHandlers(
      ipc,
      pixels,
      history,
      (document) => changes.push(document),
      textOf("de"),
    );
    assert.deepEqual(await invoke("laser-cut-print"), {
      ok: false,
      problem: "input",
      message: textOf("de")("laser.problemNoPhoto"),
    });
    // A scan of the C1 is none of the X1's photos.
    history.commit({
      label: "Scan",
      author: { kind: "user" },
      operations: [
        {
          type: "set-bed",
          bed: {
            shown: true,
            kept: false,
            photo: { ...O1_SCAN.photo, camera: "scan" },
          },
        },
      ],
    });
    assert.equal(
      ((await invoke("laser-cut-print")) as { ok: boolean }).ok,
      false,
    );
    history.commit({
      label: "Photo",
      author: { kind: "user" },
      operations: [
        { type: "set-bed", bed: { shown: true, kept: false, photo: FAR } },
      ],
    });
    assert.deepEqual(await invoke("laser-cut-print"), {
      ok: true,
      value: { width: 300, height: 220, taken: FAR.taken, shapes: 2 },
    });
    assert.equal(changes.length, 1);
    assert.equal(history.steps.at(-1)?.label, "Cut around the print");
    assert.deepEqual(groupNames(history.document), ["Foto-Schnitt 1"]);
    assert.equal(history.document.layers.at(-1)?.name, "Schnitt");
    // With burns left, the black square is one: only the red bar is cut around.
    assert.deepEqual(await invoke("laser-cut-print", { burns: true }), {
      ok: true,
      value: { width: 300, height: 220, taken: FAR.taken, shapes: 1 },
    });
    // Only true counts of what the window sends.
    assert.deepEqual(printKindsOf(undefined), { light: false, burns: false });
    assert.deepEqual(printKindsOf("light"), { light: false, burns: false });
    assert.deepEqual(printKindsOf({ light: true, burns: "yes" }), {
      light: true,
      burns: false,
    });
    // A photo that Promptline can't read draws nothing and makes no step.
    const blind = fakeIpc();
    const steps = history.steps.length;
    photoCutHandlers(
      blind.ipc,
      () => null,
      history,
      () => undefined,
    );
    assert.deepEqual(await blind.invoke("laser-cut-print"), {
      ok: true,
      value: { width: 300, height: 220, taken: FAR.taken, shapes: 0 },
    });
    assert.equal(history.steps.length, steps);
  });

  it("fetch the O1's scan and cut around its print, or say why not", async () => {
    const { ipc, invoke } = fakeIpc();
    const history = new History(createDocument());
    const status = {
      paired: false,
      ip: null,
      name: null,
      serial: null,
      busy: false,
    };
    const printer = {
      status: () => status,
      discover: async () => [],
      pair: async () => status,
      forget: () => undefined,
      board: async () => null,
      lastScan: async () => O1_SCAN,
      picture: pixels,
      scanBoard: async () => null,
    };
    printerHandlers(
      ipc,
      printer,
      history,
      () => undefined,
      () => 0,
      textOf("de"),
    );
    assert.deepEqual(await invoke("printer-cut"), {
      ok: true,
      value: { width: 330, height: 122, taken: FAR.taken, shapes: 2 },
    });
    assert.deepEqual(groupNames(history.document), ["Scan-Schnitt 1"]);
    assert.equal(history.document.artboard.machine, "o1-small");
    // Undo takes the scan, the board and the lines back at once.
    history.undo();
    assert.equal(history.document.bed, undefined);
    const failing = fakeIpc();
    printerHandlers(
      failing.ipc,
      {
        ...printer,
        lastScan: async () => {
          throw new LaserError("no-scan", "xTool Studio keeps no scan.");
        },
      },
      history,
      () => undefined,
    );
    assert.deepEqual(await failing.invoke("printer-cut"), {
      ok: false,
      problem: "no-scan",
      message: "xTool Studio keeps no scan.",
    });
  });
});

describe("cut_scan on the X1's photo and the O1's scan", () => {
  const tool = TOOLS.find((each) => each.name === "cut_scan");
  assert.ok(tool);
  const status = (paired: boolean) => ({
    paired,
    ip: null,
    name: null,
    serial: null,
    busy: false,
  });
  const space = (
    document: Document,
    more: Partial<Workspace> = {},
  ): Workspace => ({
    history: new History(document),
    client: "Test agent",
    changed: () => {},
    cutter: {
      status: () => status(false),
      lastScan: async () => {
        throw new Error("no C1 here");
      },
      picture: pixels,
      scan: async () => null,
    },
    printer: {
      status: () => status(false),
      lastScan: async () => O1_SCAN,
      scanBoard: async () => null,
    },
    ...more,
  });
  const run = (workspace: Workspace, args: Record<string, unknown> = {}) =>
    Promise.resolve(tool.run(workspace, args as never)) as Promise<{
      group: string | null;
      lines: string[];
      note?: string;
    }>;

  it("cuts on the photo of the X1 under the drawing unless told otherwise", async () => {
    const photo = space(under(FAR));
    const made = await run(photo);
    assert.equal(made.lines.length, 2);
    assert.equal(made.note, undefined);
    assert.deepEqual(groupNames(photo.history.document), [
      `${PHOTO_CUT_NAMES.title} 1`,
    ]);
    // Again, by name, on the detail photo.
    const detail = space(under(NEAR));
    assert.equal((await run(detail, { from: "photo" })).lines.length, 1);
    // Burns left, the black square goes with them; told of white print, the white
    // magnet on the board is cut around too, as the photo doesn't tell them apart.
    const burnt = space(under(FAR));
    assert.equal((await run(burnt, { burns: true })).lines.length, 1);
    const light = space(under(FAR));
    assert.equal((await run(light, { light: true })).lines.length, 3);
    // A photo with nothing printed on it says so.
    const blank = space(under({ ...FAR, src: "data:image/jpeg;base64,NONE" }));
    const none = await run(blank, { fetch: false });
    assert.equal(none.group, null);
    assert.match(none.note ?? "", /Nothing on the photo is printed/);
    assert.equal(blank.history.steps.length, 0);
  });

  it("fetches the O1's scan where the drawing is its board, and says that the O1 cuts nothing", async () => {
    const board = applyAll(createDocument(), [
      {
        type: "set-artboard",
        artboard: { width: 330, height: 122, machine: "o1-small" },
      },
    ]).document;
    const o1 = space(board);
    const made = await run(o1);
    assert.equal(made.lines.length, 2);
    assert.match(made.note ?? "", /The O1 cuts nothing/);
    assert.equal(o1.history.steps.length, 1);
    assert.equal(o1.history.document.bed?.photo?.camera, "board");
    // A scan of the O1 under the drawing fetches the last one again.
    assert.equal((await run(space(under(O1_SCAN.photo)))).lines.length, 2);
    // Named, it does so on any drawing; without the window's O1, it can't.
    assert.equal(
      (await run(space(createDocument()), { from: "o1" })).lines.length,
      2,
    );
    await assert.rejects(
      run(space(createDocument(), { printer: undefined }), { from: "o1" }),
      /reads xTool Studio's scans of the O1/,
    );
  });

  it("says what to do where there is nothing to cut on", async () => {
    await assert.rejects(
      run(space(createDocument()), { from: "photo" }),
      /no photo or scan under it: capture_bed/,
    );
    await assert.rejects(
      run(space(createDocument())),
      /No C1 is paired yet[\s\S]*from photo/,
    );
    await assert.rejects(
      run(space(createDocument(), { cutter: undefined })),
      /reads the scans and photos/,
    );
  });

  it("runs inside run_tools only on what lies under the drawing", () => {
    assert.equal(refusedWith("cut_scan", { from: "photo" }), null);
    assert.equal(refusedWith("cut_scan", { fetch: false }), null);
    assert.match(
      refusedWith("cut_scan", {}) ?? "",
      /C1 or O1: call it on its own, or with from photo/,
    );
    assert.match(refusedWith("cut_scan", { from: "o1" }) ?? "", /O1/);
    // The O1's scan runs inside it, unless it scans anew.
    assert.equal(refusedWith("fetch_o1_scan", {}), null);
    assert.match(
      refusedWith("fetch_o1_scan", { start: true }) ?? "",
      /with start, it scans the board in the user's O1/,
    );
  });
});

describe("the buttons that cut around the print", () => {
  const paired = {
    paired: true,
    ip: "192.0.2.30",
    name: null,
    serial: null,
    busy: false,
  };
  const unpaired = { ...paired, paired: false, ip: null };

  it("show on the X1 only with its photo under the drawing", () => {
    const state = laserSheetState(
      { x1: paired, c1: unpaired, o1: unpaired },
      null,
      "x1",
    );
    const html = (photo?: BedPhoto) =>
      laserSheetHtml(
        state,
        photo ? { shown: true, kept: false, photo } : undefined,
        "de",
      );
    assert.doesNotMatch(html(), /data-laser="cut-print"/);
    assert.doesNotMatch(html(O1_SCAN.photo), /data-laser="cut-print"/);
    for (const photo of [FAR, NEAR]) {
      assert.match(
        html(photo),
        /data-laser="cut-print" class="laser-action-button" title="Um jede gedruckte Form auf dem Material im Foto eine Schnittlinie ziehen">[\s\S]*?Druck ausschneiden</,
      );
    }
    // Beside it, the boxes for what the photo can't tell apart, as the sheet keeps them.
    assert.doesNotMatch(html(), /name="printLight"/);
    assert.match(
      html(FAR),
      /<span>Auch weißen Druck<\/span><input type="checkbox" name="printLight"><\/label><label class="setting"><span>Brandspuren auslassen<\/span><input type="checkbox" name="printBurns"><\/label>/,
    );
    const ticked = laserSheetHtml(
      { ...state, printLight: true, printBurns: true },
      { shown: true, kept: false, photo: FAR },
    );
    assert.match(ticked, /name="printLight" checked/);
    assert.match(ticked, /name="printBurns" checked/);
  });

  it("show on the O1 without pairing, as its scan does", () => {
    const html = laserSheetHtml(
      // The X1 paired, so that the sheet shows the O1 rather than the pairing.
      laserSheetState({ x1: paired, c1: unpaired, o1: unpaired }, null, "o1"),
      undefined,
    );
    assert.match(
      html,
      /data-laser="board-cut" class="laser-action-button" title="Fetch the last scan of the board and draw a cut line around each printed shape">/,
    );
  });

  it("say what they drew, on the photo, the board or the mat", () => {
    assert.match(
      cutText({ shapes: 2 }, "en", "x1"),
      /Leave the material on the bed/,
    );
    assert.match(cutText({ shapes: 0 }, "de", "x1"), /Nichts auf dem Foto/);
    assert.match(cutText({ shapes: 2 }, "en", "o1"), /on the board/);
    assert.match(
      cutText({ shapes: 0 }, "en", "o1"),
      /nothing on it is printed/,
    );
    assert.match(cutText({ shapes: 2 }), /Leave the sheet on the mat/);
  });
});
