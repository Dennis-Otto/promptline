/**
 * The calls to the devices that commit what they brought: the tab stays while one runs,
 * and the photo or the scan lies under the plate that it was started for.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alignMarksHandlers } from "../src/main/align-to-marks.ts";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import { COMMITTING, DeviceWork } from "../src/main/device-work.ts";
import { Tabs } from "../src/main/document-tabs.ts";
import { printerHandlers } from "../src/main/o1/ipc.ts";
import { seriesHandlers } from "../src/main/o1/series-ipc.ts";
import { photoCutHandlers } from "../src/main/photo-cut.ts";
import { type ChatHolder, Project } from "../src/main/project.ts";
import { type LaserIpc, laserHandlers } from "../src/main/x1/ipc.ts";
import type { Capture } from "../src/main/x1/laser.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import type { BedCamera } from "../src/shared/document/bed.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { textOf } from "../src/shared/i18n.ts";

/** ipcMain as a map of its handlers. */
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
  const invoke = (channel: string, ...args: unknown[]) => {
    const run = handlers.get(channel);
    assert.ok(run, channel);
    return Promise.resolve(
      run({ sender: { send: () => undefined } }, ...args),
    ) as Promise<{ ok: boolean; message?: string }>;
  };
  return { ipc, invoke, handlers };
}

/** A device that answers only once the test lets it, after it was asked. */
function gated() {
  let open: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { gate, open: () => open() };
}

/** A photo or scan of a camera, with the material on it. */
const taken = (camera: BedCamera | "scan" | "board") =>
  ({
    photo: {
      src: "data:image/jpeg;base64,AAAA",
      x: 0,
      y: 0,
      width: camera === "board" ? 330 : 300,
      height: camera === "board" ? 122 : 200,
      taken: "2026-12-22T08:00:00.000Z",
      camera,
      thickness: 3,
    },
    zone: [
      [
        [10, 10],
        [60, 10],
        [60, 30],
        [10, 30],
      ],
    ],
    pieces: [],
    material: null,
  }) as unknown as Capture;

/** A drawing on three plates, the second of them shown until the test shows another. */
function plates() {
  const history = new History(
    applyAll(createDocument(), [{ type: "set-plates", plates: 3 }]).document,
  );
  let shown = 1;
  return {
    history,
    shown: () => shown,
    show: (at: number) => {
      shown = at;
    },
  };
}

describe("the calls to a device that commit what it brought", () => {
  it("keep the tab while they run, however they end, and say so only then", async () => {
    let said = 0;
    const work = new DeviceWork(() => {
      said += 1;
    });
    assert.equal(work.keepsTab(), false);
    const one = gated();
    const two = gated();
    const first = work.run(() => one.gate);
    const second = work.run(async () => {
      await two.gate;
      throw new Error("The lid is open.");
    });
    assert.equal(work.keepsTab(), true);
    one.open();
    await first;
    assert.equal(work.keepsTab(), true);
    two.open();
    await assert.rejects(second, /lid/);
    assert.equal(work.keepsTab(), false);
    assert.equal(said, 2);
    // Only the calls that commit count: a search or a look at the status doesn't.
    const { ipc, invoke } = fakeIpc();
    const status = gated();
    const over = work.over(ipc);
    over.handle("laser-discover", () => status.gate);
    over.handle("laser-capture", (_event, camera) => camera);
    const searching = invoke("laser-discover");
    assert.equal(work.keepsTab(), false);
    status.open();
    await searching;
    assert.equal(await invoke("laser-capture", "far"), "far");
  });

  it("are calls that the devices answer, each by its name", () => {
    const { ipc, handlers } = fakeIpc();
    const { history, shown } = plates();
    const changed = () => undefined;
    laserHandlers(ipc, {} as never, history, changed);
    cutterHandlers(ipc, {} as never, history, changed);
    printerHandlers(ipc, {} as never, history, changed);
    photoCutHandlers(ipc, () => null, history, changed);
    seriesHandlers(
      ipc,
      {} as never,
      history,
      changed,
      shown,
      textOf("en"),
      changed,
      changed,
    );
    alignMarksHandlers(ipc, { history } as never, shown, () => "en");
    assert.deepEqual(
      [...COMMITTING].filter((channel) => !handlers.has(channel)),
      [],
    );
    // The others only look, search, pair, align the camera or cancel.
    assert.deepEqual(
      [...handlers.keys()].filter((c) => !COMMITTING.has(c)),
      [
        "laser-status",
        "laser-discover",
        "laser-pair",
        "laser-forget",
        "laser-cancel-mosaic",
        "laser-align",
        "cutter-status",
        "cutter-discover",
        "cutter-pair",
        "cutter-forget",
        "printer-status",
        "printer-discover",
        "printer-pair",
        "printer-forget",
        "printer-board",
      ],
    );
  });

  it("put the photo into the project that it was taken for", async () => {
    const history = new History(createDocument());
    let log: ChatLog = EMPTY_CHAT;
    const chat: ChatHolder = {
      get: () => log,
      set: (next) => {
        log = next;
      },
    };
    const project = new Project(
      history,
      {} as never,
      "0.1.0",
      () => {},
      undefined,
      undefined,
      chat,
    );
    let said = 0;
    const work = new DeviceWork(() => {
      said += 1;
    });
    const tabs = new Tabs(
      history,
      project,
      chat,
      () => createDocument(),
      () => {},
      () => work.keepsTab(),
    );
    const second = tabs.add() as number;
    const { ipc, invoke } = fakeIpc();
    const { gate, open } = gated();
    laserHandlers(
      work.over(ipc),
      {
        capture: async (camera: BedCamera) => {
          await gate;
          return taken(camera);
        },
      } as never,
      history,
      () => {},
    );
    const taking = invoke("laser-capture", "far", 3);
    // Neither another tab nor a new one takes its place meanwhile.
    assert.equal(tabs.select(1), false);
    assert.equal(tabs.add(), null);
    assert.equal(said, 2);
    open();
    assert.equal((await taking).ok, true);
    assert.equal(tabs.active, second);
    assert.equal(history.document.bed?.photo?.camera, "far");
    assert.equal(tabs.select(1), true);
    assert.equal(history.document.bed, undefined);
  });

  it("lay it under the plate that showed as they began", async () => {
    /** The plate of the bed after a call, while which the user looks at another plate. */
    const plateOf = async (
      channel: string,
      args: unknown[],
      register: (
        ipc: LaserIpc,
        at: ReturnType<typeof plates>,
        gate: Promise<void>,
      ) => void,
    ) => {
      const at = plates();
      const { ipc, invoke } = fakeIpc();
      const { gate, open } = gated();
      register(ipc, at, gate);
      const calling = invoke(channel, ...args);
      at.show(2);
      open();
      const answer = await calling;
      assert.equal(answer.ok, true, `${channel}: ${answer.message}`);
      return at.history.document.bed?.plate;
    };
    const x1 = (
      ipc: LaserIpc,
      { history, shown }: ReturnType<typeof plates>,
      gate: Promise<void>,
    ) => {
      const capture = async (camera: BedCamera) => {
        await gate;
        return taken(camera);
      };
      laserHandlers(
        ipc,
        {
          capture,
          captureMeasured: async () => ({
            ...(await capture("far")),
            measured: { result: "no-piece" },
          }),
          captureMosaic: async () => ({
            result: "taken",
            stops: 2,
            capture: await capture("near"),
          }),
          measureHeights: async () => {
            await gate;
            return [59];
          },
        } as never,
        history,
        () => {},
        async () => true,
        () => MATERIALS,
        shown,
      );
    };
    assert.equal(await plateOf("laser-capture", ["far", 3], x1), 1);
    assert.equal(await plateOf("laser-capture-measured", [3], x1), 1);
    assert.equal(await plateOf("laser-capture-mosaic", [3, null], x1), 1);
    assert.equal(await plateOf("laser-measure", [[[50, 50]]], x1), 1);
    const c1 = (
      ipc: LaserIpc,
      { history, shown }: ReturnType<typeof plates>,
      gate: Promise<void>,
    ) => {
      const scan = async () => {
        await gate;
        return taken("scan");
      };
      cutterHandlers(
        ipc,
        { lastScan: scan, scan, picture: () => null } as never,
        history,
        () => {},
        undefined,
        shown,
      );
    };
    for (const channel of ["cutter-scan", "cutter-start-scan", "cutter-cut"]) {
      assert.equal(await plateOf(channel, [], c1), 1, channel);
    }
    const o1 = (
      ipc: LaserIpc,
      { history, shown }: ReturnType<typeof plates>,
      gate: Promise<void>,
    ) => {
      const scan = async () => {
        await gate;
        return { ...taken("board"), board: "o1-small" };
      };
      printerHandlers(
        ipc,
        { lastScan: scan, scanBoard: scan, picture: () => null } as never,
        history,
        () => {},
        shown,
      );
    };
    for (const channel of [
      "printer-scan",
      "printer-start-scan",
      "printer-cut",
    ]) {
      assert.equal(await plateOf(channel, [], o1), 1, channel);
    }
  });
});
