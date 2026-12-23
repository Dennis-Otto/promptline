import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { LaserError } from "../src/main/x1/link.ts";
import {
  cutText,
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import {
  printLoops,
  SCAN_CUT_NAMES,
  scanCutEdit,
  scanLoops,
} from "../src/shared/camera/scan-cut.ts";
import type { BedPhoto, Point } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, applyAll } from "../src/shared/document/operations.ts";
import { plateOf } from "../src/shared/document/plates.ts";
import { turning } from "../src/shared/document/trace.ts";
import { textOf } from "../src/shared/i18n.ts";

type Colour = readonly [number, number, number];

/** The bare mat, the lines of its grid each inch, and white paper. */
const MAT: Colour = [140, 140, 170];
const GRID: Colour = [200, 200, 215];
const PAPER: Colour = [245, 245, 240];
const BLACK: Colour = [20, 20, 20];

/** A scan of a size in mm at 4 pixels per mm, each pixel as `paint` gives it at its middle in mm. */
function scan(
  width: number,
  height: number,
  paint: (x: number, y: number) => Colour,
): Rgba {
  const scale = 4;
  const [w, h] = [width * scale, height * scale];
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      data.set(
        [...paint((x + 0.5) / scale, (y + 0.5) / scale), 255],
        (y * w + x) * 4,
      );
    }
  }
  return { data, width: w, height: h };
}

const within = (
  x: number,
  y: number,
  [left, top, right, bottom]: readonly number[],
) =>
  x >= (left as number) &&
  x <= (right as number) &&
  y >= (top as number) &&
  y <= (bottom as number);

/** The bare mat with the lines of its grid, half a mm wide. */
function mat(x: number, y: number): Colour {
  const line = (t: number) =>
    t > 1 && Math.abs(t - Math.round(t / 25.4) * 25.4) < 0.25;
  return line(x) || line(y) ? GRID : MAT;
}

/**
 * A sheet of paper from 10 to 110 mm across and from 10 to 90 mm down, printed: a
 * black square, a red one, two blue ones 2 mm apart, a black ring, a black square 2 mm
 * from the edge of the paper, a speck of dust and a dot too small to cut; a hole of an
 * earlier cut, where the mat shows; and a stain on the mat beside the paper.
 */
function printedSheet(): Rgba {
  return scan(130, 100, (x, y) => {
    if (within(x, y, [114, 40, 124, 50])) {
      return [90, 80, 60];
    }
    if (!within(x, y, [10, 10, 110, 90]) || within(x, y, [80, 60, 95, 75])) {
      return mat(x, y);
    }
    if (
      within(x, y, [25, 25, 35, 35]) ||
      within(x, y, [12, 75, 20, 85]) ||
      within(x, y, [65, 70, 65.4, 70.4]) ||
      within(x, y, [55, 75, 56.5, 76.5]) ||
      (within(x, y, [70, 20, 90, 40]) && !within(x, y, [76, 26, 84, 34]))
    ) {
      return BLACK;
    }
    if (within(x, y, [50, 25, 60, 35])) {
      return [220, 40, 40];
    }
    if (within(x, y, [25, 55, 35, 65]) || within(x, y, [37, 55, 47, 65])) {
      return [40, 60, 200];
    }
    return PAPER;
  });
}

const SHEET = printedSheet();

/** The box of a loop, left, top, right and bottom, sorted by its top, then its left. */
function boxes(loops: readonly (readonly Point[])[]): number[][] {
  return loops
    .map((loop) => [
      Math.min(...loop.map(([x]) => x)),
      Math.min(...loop.map(([, y]) => y)),
      Math.max(...loop.map(([x]) => x)),
      Math.max(...loop.map(([, y]) => y)),
    ])
    .sort(
      (one, two) =>
        (one[1] as number) - (two[1] as number) ||
        (one[0] as number) - (two[0] as number),
    );
}

/** Whether boxes match within a quarter mm and a little more. */
function near(actual: number[][], expected: number[][]): void {
  assert.equal(actual.length, expected.length, JSON.stringify(actual));
  actual.forEach((box, index) => {
    box.forEach((value, side) => {
      assert.ok(
        Math.abs(value - (expected[index]?.[side] as number)) <= 0.35,
        `${JSON.stringify(box)} isn't near ${JSON.stringify(expected[index])}`,
      );
    });
  });
}

const PHOTO: BedPhoto = {
  src: "data:image/jpeg;base64,AAAA",
  x: 0,
  y: 0,
  width: 130,
  height: 100,
  taken: "2026-12-06T08:00:00.000Z",
  camera: "scan",
  thickness: 0,
};

describe("the cut around the print on a scan", () => {
  it("cuts around each printed shape at the margin, its holes left in", () => {
    const loops = printLoops(SHEET, 4);
    assert.ok(loops.every((loop) => turning(loop) > 0));
    // The squares, the blue pair as one, the ring without its hole, and the square near
    // the edge; not the hole, the stain, the dust or the dot.
    near(boxes(loops), [
      [68.5, 18.5, 91.5, 41.5],
      [23.5, 23.5, 36.5, 36.5],
      [48.5, 23.5, 61.5, 36.5],
      [23.5, 53.5, 48.5, 66.5],
      [10.5, 73.5, 21.5, 86.5],
    ]);
  });

  it("follows the print itself without a margin, and keeps close shapes apart", () => {
    near(boxes(printLoops(SHEET, 4, 0)), [
      [70, 20, 90, 40],
      [25, 25, 35, 35],
      [50, 25, 60, 35],
      [25, 55, 35, 65],
      [37, 55, 47, 65],
      [12, 75, 20, 85],
    ]);
  });

  it("finds nothing on a bare mat, or on a sheet with nothing printed", () => {
    assert.deepEqual(printLoops(scan(60, 60, mat), 4), []);
    const blank = scan(60, 60, (x, y) =>
      within(x, y, [5, 5, 55, 55]) ? PAPER : mat(x, y),
    );
    assert.deepEqual(printLoops(blank, 4), []);
  });

  it("lies where the scan lies on the artboard, and needs its pixels", () => {
    const moved = scanLoops({ ...PHOTO, x: 5, y: 7 }, () => SHEET);
    near(boxes(moved).slice(0, 1), [[73.5, 25.5, 96.5, 48.5]]);
    assert.deepEqual(
      scanLoops(PHOTO, () => null),
      [],
    );
  });
});

describe("the step that cuts around the print", () => {
  const square: Point[] = [
    [10, 10],
    [20, 10],
    [20, 20],
    [10, 20],
  ];

  it("puts the lines on a new layer that cuts, as a group, after the scan", () => {
    const document = createDocument();
    const before = {
      type: "set-bed" as const,
      bed: { shown: true, kept: false, photo: PHOTO },
    };
    const edit = scanCutEdit(
      document,
      [square, square.map(([x, y]): Point => [x + 20, y])],
      SCAN_CUT_NAMES,
      [before],
    );
    assert.equal(edit.label, "Cut around the print");
    assert.equal(edit.operations[0], before);
    let after = document;
    for (const operation of edit.operations) {
      after = apply(after, operation).document;
    }
    const layer = after.layers.at(-1);
    assert.equal(layer?.name, "Cut");
    assert.equal(layer?.process, "cut");
    assert.deepEqual(layer?.objects, edit.ids);
    assert.equal(after.groups?.[edit.group as string]?.name, "Scan cut 1");
    const first = after.objects[edit.ids[0] as string] as DrawObject;
    assert.equal(first.name, "Scan cut 1 line 1");
    assert.equal(first.group, edit.group);
    assert.equal(first.style.stroke, "#e03131");
    assert.equal(
      first.kind === "path" && first.d,
      "M10 10 L20 10 L20 20 L10 20 Z",
    );
    // In mm of the artboard, where the scan lies.
    assert.deepEqual(first.transform, [1, 0, 0, 1, 0, 0]);
    assert.equal(after.bed?.photo, PHOTO);
    // Again: on the same layer, under the next name.
    const again = scanCutEdit(after, [square], {
      title: "Scan-Schnitt",
      line: "Linie",
      cutLayer: "Schnitt",
    });
    let twice = after;
    for (const operation of again.operations) {
      twice = apply(twice, operation).document;
    }
    assert.equal(twice.layers.length, after.layers.length);
    assert.equal(twice.groups?.[again.group as string]?.name, "Scan-Schnitt 1");
    const third = scanCutEdit(twice, [square]);
    assert.equal(
      apply(
        apply(twice, third.operations[0] as never).document,
        third.operations[1] as never,
      ).document.groups?.[third.group as string]?.name,
      "Scan cut 2",
    );
  });

  it("only fetches the scan where nothing is printed", () => {
    const before = {
      type: "set-bed" as const,
      bed: { shown: true, kept: false, photo: PHOTO },
    };
    assert.deepEqual(
      scanCutEdit(createDocument(), [], SCAN_CUT_NAMES, [before]),
      {
        label: "Fetch the scan of the C1",
        operations: [before],
        group: null,
        ids: [],
      },
    );
    assert.deepEqual(scanCutEdit(createDocument(), []).operations, []);
  });
});

describe("cutting around the print from the window and the chat", () => {
  /** The handlers of the C1 on a history, with a C1 whose last scan is the sheet. */
  function handlers(
    lastScan: () => Promise<unknown>,
    locale: "en" | "de",
    shown?: () => number,
  ) {
    const map = new Map<string, () => unknown>();
    const ipc: LaserIpc = {
      handle: (channel, run) => {
        map.set(channel, run as never);
      },
    };
    const history = new History(
      applyAll(createDocument(), [{ type: "set-plates", plates: 2 }]).document,
    );
    const changes: Document[] = [];
    cutterHandlers(
      ipc,
      { lastScan, picture: () => SHEET } as never,
      history,
      (document) => changes.push(document),
      textOf(locale),
      shown,
    );
    return {
      cut: () => Promise.resolve(map.get("cutter-cut")?.()),
      scan: () => Promise.resolve(map.get("cutter-scan")?.()),
      history,
      changes,
    };
  }

  it("lays the scan and the lines around its print under the plate shown", async () => {
    const scan = async () => ({ photo: PHOTO, zone: [], pieces: [] });
    const { cut, scan: fetch, history } = handlers(scan, "en", () => 1);
    await cut();
    assert.equal(history.document.bed?.plate, 1);
    const lines = Object.keys(history.document.objects);
    assert.ok(lines.length > 0);
    assert.ok(lines.every((id) => plateOf(history.document, id) === 1));
    history.undo();
    await fetch();
    assert.equal(history.document.bed?.plate, 1);
  });

  it("fetches the scan and cuts around its print as one step, or says why not", async () => {
    const { cut, history, changes } = handlers(
      async () => ({ photo: PHOTO, zone: [], pieces: [] }),
      "de",
    );
    assert.deepEqual(await cut(), {
      ok: true,
      value: {
        width: 130,
        height: 100,
        taken: PHOTO.taken,
        shapes: 5,
      },
    });
    assert.equal(changes.length, 1);
    assert.equal(history.steps.length, 1);
    assert.equal(history.steps[0]?.label, "Cut around the print");
    assert.equal(stepLabel("Cut around the print", "de"), "Druck ausschneiden");
    const document = history.document;
    assert.equal(document.bed?.photo, PHOTO);
    assert.equal(document.layers.at(-1)?.name, "Schnitt");
    assert.deepEqual(
      Object.values(document.groups ?? {}).map((group) => group.name),
      ["Scan-Schnitt 1"],
    );
    // Undo takes the scan and the lines back at once.
    history.undo();
    assert.equal(history.document.bed, undefined);
    assert.equal(Object.keys(history.document.objects).length, 0);
    const failing = handlers(async () => {
      throw new LaserError("no-scan", "The C1 keeps no scan yet.");
    }, "en");
    assert.deepEqual(await failing.cut(), {
      ok: false,
      problem: "no-scan",
      message: "The C1 keeps no scan yet.",
    });
    assert.equal(failing.changes.length, 0);
  });

  it("cuts from the chat, on the last scan or the one under the drawing", async () => {
    const tool = TOOLS.find((each) => each.name === "cut_scan");
    assert.ok(tool);
    const space = (
      cutter: Workspace["cutter"],
      document: Document = createDocument(),
    ): Workspace => ({
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      cutter,
    });
    const c1 = (paired: boolean, image: Rgba | null = SHEET) =>
      ({
        status: () => ({ paired }),
        lastScan: async () => ({ photo: PHOTO, zone: [], pieces: [] }),
        picture: () => image,
      }) as never;
    const run = (workspace: Workspace, args: Record<string, unknown>) =>
      Promise.resolve(tool.run(workspace, args as never)) as Promise<{
        group: string | null;
        lines: string[];
        note?: string;
      }>;
    const fetched = space(c1(true));
    const made = await run(fetched, { margin: 0 });
    assert.equal(made.lines.length, 6);
    assert.equal(fetched.history.steps.length, 1);
    assert.equal(fetched.history.document.bed?.photo, PHOTO);
    // The scan under the drawing, without fetching: no new scan, the lines only.
    const under = space(c1(false), fetched.history.document);
    const again = await run(under, { fetch: false });
    assert.equal(again.lines.length, 5);
    assert.equal(under.history.steps.length, 1);
    // Nothing printed: the scan alone, and a note.
    const blank = space(c1(true, null));
    const none = await run(blank, {});
    assert.equal(none.group, null);
    assert.match(none.note ?? "", /Nothing on the scan is printed/);
    assert.equal(blank.history.document.bed?.photo, PHOTO);
    const nothing = space(c1(false, null), fetched.history.document);
    await run(nothing, { fetch: false });
    assert.equal(nothing.history.steps.length, 0);
    await assert.rejects(run(space(undefined), {}), /window of Promptline/);
    await assert.rejects(run(space(c1(false)), {}), /No C1 is paired/);
    await assert.rejects(
      run(space(c1(true)), { fetch: false }),
      /no photo or scan under it/,
    );
  });

  it("has a button in the sheet of the C1, which says what it drew", () => {
    const c1 = {
      paired: true,
      ip: "192.0.2.30",
      name: "xTool C1",
      serial: null,
      busy: false,
    };
    const x1 = { ...c1, paired: false, ip: null, name: null };
    const html = laserSheetHtml(
      laserSheetState({ x1, c1, o1: x1 }, null, "c1"),
      undefined,
      "de",
    );
    assert.match(
      html,
      /data-laser="cut-scan" class="laser-action-button" title="Den Scan holen und um jede gedruckte Form eine Schnittlinie ziehen">[\s\S]*?<span class="laser-action-label">Druck ausschneiden</,
    );
    assert.equal(
      cutText({ shapes: 3 }, "de"),
      "3 Schnittlinien um den Druck, auf der Ebene, die schneidet. Lass den Bogen so auf der Matte, wie er gescannt wurde.",
    );
    assert.match(cutText({ shapes: 0 }), /nothing on it is printed/);
  });
});
