/**
 * The chat's side of the exact outlines of blanks: fetch_o1_scan telling how exactly
 * each blank was found, trace_blank, finding the material again on a scan of the board,
 * and the refusals of outlines drawn by hand on a scan.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import {
  type BedPrinter,
  isToolImage,
  type Workspace,
} from "../src/main/mcp/workspace.ts";
import type { BoardScan } from "../src/main/o1/printer.ts";
import type { BlanksFound } from "../src/shared/camera/blank.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Point } from "../src/shared/document/bed.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import { History } from "../src/shared/document/history.ts";
import type { Document } from "../src/shared/document/model.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import { drawing, pathOf, rectangle, scanOf } from "./o1-series-fixtures.ts";

/** A grey picture of a size in pixels, as the scan under the drawing reads. */
const grey = (width: number, height: number): Rgba => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4).fill(84),
});

/** What a search finds: one rectangle 30 × 40 mm at 10, 20 of the scan. */
const FOUND: BlanksFound = {
  blanks: [
    {
      loops: [rectangle(10, 20, 30, 40)],
      d: "M10 20 L40 20 L40 60 L10 60 Z",
      parts: [
        rectangle(10, 20, 30, 40).map((from, at, all) => ({
          kind: "line" as const,
          from,
          to: all[(at + 1) % all.length] as Point,
        })),
      ],
      rms: 0.03,
      max: 0.12,
      area: 1200,
      box: { x: 10, y: 20, width: 30, height: 40 },
      grey: 200,
      clear: false,
      sure: true,
    },
  ],
  times: { rough: 1, rim: 2, fit: 3, total: 6 },
};

/** A workspace on a drawing, the shown looks of the search kept. */
function workspace(
  document: Document,
  more: Partial<Workspace> = {},
): { space: Workspace; looks: (NestLook | null)[] } {
  const looks: (NestLook | null)[] = [];
  return {
    looks,
    space: {
      history: new History(document),
      client: "Test agent",
      changed: () => {},
      progress: (look) => looks.push(look),
      ...more,
    },
  };
}

/** Runs a tool of the chat by its name. */
async function run(
  space: Workspace,
  name: string,
  args: Record<string, unknown> = {},
): Promise<unknown> {
  const tool = TOOLS.find((each) => each.name === name);
  assert.ok(tool, name);
  return tool.run(space, args as never);
}

/** A drawing with a scan of the O1's board under it. */
const scanned = (document = drawing()) =>
  scanUnderBoardPlate(document, scanOf([]), 0).document;

describe("fetch_o1_scan", () => {
  it("tells how exactly each blank was found, and which weren't sure", async () => {
    const scan: BoardScan = {
      photo: scanOf([]).photo,
      zone: [rectangle(13, 23, 24, 34)],
      pieces: [
        {
          box: { x: 10, y: 20, width: 30, height: 40 },
          area: 1200,
          grey: 200,
          holes: 0,
        },
        {
          box: { x: 60, y: 20, width: 30, height: 40 },
          area: 1200,
          grey: 200,
          holes: 0,
        },
      ],
      board: "o1",
      blanks: [
        {
          rms: 0.03,
          max: 0.12,
          sure: true,
          clear: true,
          lines: 4,
          arcs: 2,
          curves: 0,
        },
        {
          rms: 0.4,
          max: 2,
          sure: false,
          clear: false,
          lines: 0,
          arcs: 0,
          curves: 1,
        },
      ],
      time: 1234,
    };
    const printer: BedPrinter = {
      status: () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      lastScan: async (look) => {
        look?.(scan.photo, { stage: "fitted", loops: [], done: 2, of: 2 });
        return scan;
      },
      scanBoard: async () => null,
    };
    const { space, looks } = workspace(drawing(), { printer });
    const image = await run(space, "fetch_o1_scan");
    assert.ok(isToolImage(image));
    assert.match(
      image.text,
      /"outline":\{"rms":0.03,"max":0.12,"sure":true,"clear":true,"lines":4,"arcs":2,"curves":0\}/,
    );
    assert.match(image.text, /1 piece\(s\) not sure: trace_blank/);
    assert.match(image.text, /The blanks took 1234 ms to find\.$/);
    assert.equal(looks[0]?.kind, "trace");
    assert.equal(looks.at(-1), null);
  });
});

describe("trace_blank", () => {
  it("traces the blank at a point with the printer's search, as one step", async () => {
    const searched: unknown[] = [];
    const printer: BedPrinter = {
      status: () => ({
        paired: false,
        ip: null,
        name: null,
        serial: null,
        busy: false,
      }),
      lastScan: async () => {
        throw new Error("unused");
      },
      scanBoard: async () => null,
      picture: () => grey(33, 42),
      blanks: async (search, progress) => {
        searched.push(search);
        progress?.({ stage: "rough", loops: [], done: 0, of: 1 });
        return FOUND;
      },
    };
    const { space, looks } = workspace(scanned(), { printer });
    const traced = (await run(space, "trace_blank", { x: 700, y: 40 })) as {
      blanks: { id: string; lines: number }[];
      time: number;
    };
    assert.equal(traced.blanks[0]?.lines, 4);
    assert.equal(traced.time, 6);
    assert.equal(space.history.steps.at(-1)?.label, "Trace a blank");
    assert.equal(
      space.history.document.objects[traced.blanks[0]?.id as string]?.traced,
      true,
    );
    assert.equal(searched.length, 1);
    assert.equal(looks[0]?.kind, "trace");
    assert.equal(looks.at(-1), null);
  });

  it("searches in the main process on the C1's link, and says what it found", async () => {
    const cutter = {
      status: () => ({ paired: false }),
      lastScan: async () => {
        throw new Error("unused");
      },
      picture: () => grey(66, 84),
    } as unknown as Workspace["cutter"];
    const { space } = workspace(scanned(), { cutter });
    await assert.rejects(
      run(space, "trace_blank"),
      /The scan shows no blank that the search finds/,
    );
  });

  it("wants both x and y, and the window", async () => {
    const { space } = workspace(scanned());
    await assert.rejects(
      run(space, "trace_blank", { x: 4 }),
      /A point on the blank takes both x and y/,
    );
    await assert.rejects(
      run(space, "trace_blank"),
      /This takes the window of Promptline/,
    );
  });
});

describe("outlines drawn by hand on a scan", () => {
  const hand = { ...pathOf("hand", [rectangle(10, 10, 40, 40)]), helper: true };

  it("aren't the part that a picture goes on", async () => {
    const { space } = workspace(scanned(drawing([hand])));
    await assert.rejects(
      run(space, "put_picture_on_part", { picture: "sky", part: "hand" }),
      /hand is an outline drawn by hand on the scan.*trace_blank/,
    );
  });

  it("aren't the blank of a jig, named by their id where they have no name", async () => {
    const { space } = workspace(scanned(drawing([hand])));
    await assert.rejects(
      run(space, "make_jig", { ids: ["hand"] }),
      /hand is an outline drawn by hand on the scan.*trace_blank/,
    );
    const unnamed = workspace(scanned(drawing([{ ...hand, name: "" }])));
    await assert.rejects(
      run(unnamed.space, "make_jig", { ids: ["hand"] }),
      /hand is an outline drawn by hand on the scan.*trace_blank/,
    );
  });
});

describe("set_material_zone with find on a scan of the board", () => {
  const cutter = (image: Rgba | null) =>
    ({
      status: () => ({ paired: false }),
      lastScan: async () => {
        throw new Error("unused");
      },
      picture: () => image,
    }) as unknown as Workspace["cutter"];

  it("finds the blanks exactly, with the printer's search", async () => {
    const printer = {
      status: () => ({ paired: false }),
      blanks: async () => FOUND,
    } as unknown as BedPrinter;
    const { space } = workspace(scanned(), {
      cutter: cutter(grey(33, 42)),
      printer,
    });
    await run(space, "set_material_zone", { find: true });
    const bed = space.history.document.bed;
    assert.equal(bed?.pieces?.length, 1);
    assert.ok((bed?.zone?.length ?? 0) > 0);
    assert.equal(
      space.history.steps.at(-1)?.label,
      "Find the material on the photo",
    );
  });

  it("searches in the main process without the printer, and says where it can't read the scan", async () => {
    // A light sheet of 60 × 80 mm at 100, 150 of the board, two pixels to a mm.
    const lit = grey(660, 840);
    for (let y = 300; y < 460; y += 1) {
      lit.data.fill(230, (y * 660 + 200) * 4, (y * 660 + 320) * 4);
    }
    const { space } = workspace(scanned(), { cutter: cutter(lit) });
    await run(space, "set_material_zone", { find: true });
    const [piece, ...more] = space.history.document.bed?.pieces ?? [];
    assert.deepEqual(more, []);
    const xs = piece?.[0]?.map(([x]) => x) ?? [];
    const ys = piece?.[0]?.map(([, y]) => y) ?? [];
    assert.deepEqual(
      [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(
        Math.round,
      ),
      [100, 160, 150, 230],
    );
    // An empty board has none.
    const empty = workspace(scanned(), { cutter: cutter(grey(66, 84)) });
    const found = await run(empty.space, "set_material_zone", { find: true });
    assert.deepEqual(
      [
        (found as { found: boolean }).found,
        (found as { pieces: unknown[] }).pieces,
      ],
      [false, []],
    );
    assert.equal(empty.space.history.steps.length, 1);
    const unread = workspace(scanned(), { cutter: cutter(null) });
    await assert.rejects(
      run(unread.space, "set_material_zone", { find: true }),
      /no photo of the bed under it that Promptline reads/,
    );
  });
});
