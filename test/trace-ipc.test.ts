/**
 * The window's side of the exact outlines of blanks: Trace blank's click on the scan,
 * and the series showing the blanks of the newest scan as they are found.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { printerHandlers } from "../src/main/o1/ipc.ts";
import { seriesHandlers } from "../src/main/o1/series-ipc.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import type { BlanksFound } from "../src/shared/camera/blank.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { Point } from "../src/shared/document/bed.ts";
import { scanUnderBoardPlate } from "../src/shared/document/board-plate.ts";
import { History } from "../src/shared/document/history.ts";
import { textOf } from "../src/shared/i18n.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import { drawing, rectangle, scanOf } from "./o1-series-fixtures.ts";

/** The handlers of ipcMain, each called by its channel. */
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
  const invoke = (channel: string, ...args: unknown[]) =>
    Promise.resolve(handlers.get(channel)?.({}, ...args)) as Promise<{
      ok: boolean;
      value?: { blanks: { id: string; lines: number }[] };
      message?: string;
    }>;
  return { ipc, invoke };
}

const grey = (width: number, height: number): Rgba => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4).fill(84),
});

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

/** The printer's handlers on a drawing with a scan under it, with or without a search of its own. */
function window(blanks?: () => Promise<BlanksFound>) {
  const { ipc, invoke } = fakeIpc();
  const history = new History(
    scanUnderBoardPlate(drawing(), scanOf([]), 0).document,
  );
  const looks: (NestLook | null)[] = [];
  const printer = {
    status: () => ({
      paired: false,
      ip: null,
      name: null,
      serial: null,
      busy: false,
    }),
    discover: async () => [],
    pair: async () => {
      throw new Error("unused");
    },
    forget: () => undefined,
    board: async () => null,
    lastScan: async () => {
      throw new Error("unused");
    },
    scanBoard: async () => null,
    picture: () => grey(33, 42),
    ...(blanks
      ? {
          blanks: async (
            _search: unknown,
            progress?: (stage: never) => void,
          ) => {
            progress?.({ stage: "rough", loops: [], done: 0, of: 1 } as never);
            return blanks();
          },
        }
      : {}),
  };
  printerHandlers(
    ipc,
    printer as never,
    history,
    () => {},
    () => 0,
    textOf("de"),
    async () => false,
    (look) => looks.push(look),
  );
  return { invoke, history, looks };
}

describe("Trace blank in the window", () => {
  it("traces the blank clicked on as one step, named in the window's language", async () => {
    const { invoke, history, looks } = window(async () => FOUND);
    const [x0, y0] = [675, 0];
    const answer = await invoke("printer-trace", [x0 + 25, y0 + 40]);
    assert.equal(answer.ok, true);
    const id = answer.value?.blanks[0]?.id as string;
    assert.equal(history.document.objects[id]?.name, "Rohling 1");
    assert.equal(history.document.objects[id]?.traced, true);
    assert.equal(history.steps.at(-1)?.author?.kind, "user");
    assert.ok(looks[0]?.kind === "trace" && looks[0].window === true);
    assert.equal(looks.at(-1), null);
  });

  it("refuses a point that is no two numbers, and says where it found nothing", async () => {
    const { invoke } = window();
    for (const point of ["25,40", [25], [25, Number.NaN], [25, "40"]]) {
      const answer = await invoke("printer-trace", point);
      assert.equal(answer.ok, false);
      assert.match(answer.message ?? "", /two numbers/);
    }
    const none = await invoke("printer-trace", [700, 40]);
    assert.equal(none.ok, false);
    assert.match(none.message ?? "", /No blank's rim closes round 700, 40/);
  });
});

describe("the series in the window", () => {
  it("show the blanks of the newest scan as they are found", async () => {
    const { ipc, invoke } = fakeIpc();
    const looks: (NestLook | null)[] = [];
    const scan = scanOf([[rectangle(10, 10, 30, 30)]]);
    seriesHandlers(
      ipc,
      {
        lastScan: async (look) => {
          look?.(scan.photo, { stage: "fitted", loops: [], done: 1, of: 1 });
          return { ...scan, zone: [], pieces: [] };
        },
      },
      new History(drawing()),
      () => {},
      () => 0,
      textOf("en"),
      (look) => looks.push(look),
      () => {},
    );
    await invoke("printer-blanks", []);
    assert.ok(looks[0]?.kind === "trace" && looks[0].window === true);
  });
});
