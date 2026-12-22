import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Cutter, SCAN_LIMIT, SCAN_POLL } from "../src/main/c1/cutter.ts";
import { cutterHandlers } from "../src/main/c1/ipc.ts";
import {
  type C1StandInOptions,
  c1StandInOptions,
  STAND_IN_C1,
  STAND_IN_CALIBRATION,
  STAND_IN_MAT_CARD,
  StandInC1,
  standInMat,
} from "../src/main/c1/stand-in.ts";
import {
  CALIBRATION,
  DEVICE_STATUS,
  LAST_SCAN,
  START_SCAN,
  UCP_PATHS,
  type UcpAnswer,
  UcpClient,
  type UcpSession,
} from "../src/main/c1/ucp.ts";
import { inlineWork, type Work } from "../src/main/work/jobs.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { LaserError } from "../src/main/x1/link.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import type { ScanProgress } from "../src/shared/device-scan.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

/** A codec that keeps each picture and gives it back by the number in its bytes. */
function memoryCodec() {
  const kept: Rgba[] = [];
  return {
    jpeg: (image: Rgba) => {
      kept.push(image);
      return new Uint8Array([kept.length - 1]);
    },
    decode: (bytes: Uint8Array) => kept[bytes[0] as number] ?? null,
    kept,
  };
}

/** The raw scan of the stand-in, drawn once, as each of its scans gives it. */
const MAT = standInMat();

/** A cutter paired with the stand-in, which counts the waits between its questions. */
function cutterOn(
  options: Partial<C1StandInOptions> = {},
  paired = true,
  work?: Work,
) {
  const codec = memoryCodec();
  const c1 = new StandInC1(() => codec.jpeg(MAT), options);
  const waits: number[] = [];
  const cutter = new Cutter({
    link: () => c1.link(),
    udp: () => ({ send: () => {}, listen: () => {}, close: () => {} }),
    clock: {
      wait: async (ms) => {
        waits.push(ms);
      },
    },
    store: { read: () => (paired ? STAND_IN_C1 : null), write: () => {} },
    codec,
    now: () => new Date("2026-12-14T09:00:00Z"),
    ...(work ? { work } : {}),
  });
  return { c1, cutter, waits, codec };
}

/** The operations that the stand-in was asked, without the services of the pairing. */
const operations = (c1: StandInC1) =>
  c1.calls.filter((call) => call.startsWith("/") && call.includes(" "));

describe("the stand-in C1", () => {
  it("takes the words that the end-to-end test names", () => {
    assert.deepEqual(c1StandInOptions(""), {
      loaded: true,
      mode: "idle",
      polls: 2,
      fails: false,
    });
    assert.deepEqual(c1StandInOptions("unloaded, busy,failing"), {
      loaded: false,
      mode: "running",
      polls: 2,
      fails: true,
    });
  });

  it("answers as a C1 does, and refuses the operations that it doesn't know", async () => {
    const c1 = new StandInC1(() => new Uint8Array([7]));
    const link = c1.link();
    assert.equal(link.host(), STAND_IN_C1.host);
    link.close();
    // It sends nothing of itself.
    const streamed: Uint8Array[] = [];
    for await (const chunk of link.transport.stream(
      "/",
      new Uint8Array(),
      {},
    )) {
      streamed.push(chunk);
    }
    assert.deepEqual(streamed, []);
    const post = (path: string, body: Record<string, unknown> = {}) =>
      link.transport.post(path, body, {}) as Promise<UcpAnswer>;
    assert.equal(
      ((await post(UCP_PATHS.pair)).body as { token: string }).token,
      "stand-in",
    );
    const invoke = (capabilityId: string, operation: string) =>
      post(UCP_PATHS.invoke, { capabilityId, operation });
    assert.deepEqual(await invoke(CALIBRATION.capability, "Get"), {
      status: 200,
      body: { result: { value: STAND_IN_CALIBRATION } },
    });
    assert.deepEqual(await invoke(CALIBRATION.fallback, "Get"), {
      status: 400,
      body: { message: "no plan registered" },
    });
    assert.deepEqual(await link.transport.get("/orch/v1/artifacts/x", {}), {
      status: 200,
      bytes: new Uint8Array([7]),
    });
    assert.deepEqual(c1.calls, [
      UCP_PATHS.pair,
      `${CALIBRATION.capability} Get`,
      `${CALIBRATION.fallback} Get`,
      "/orch/v1/artifacts/x",
    ]);
  });

  it("draws its mat with the grid and the card where its calibration puts them", () => {
    assert.equal(MAT.width, 3888);
    assert.equal(MAT.height, 4002);
    const colours = new Set<string>();
    for (let at = 0; at < MAT.data.length; at += 4 * 97) {
      colours.add(String([...MAT.data.subarray(at, at + 3)]));
    }
    assert.deepEqual([...colours].sort(), [
      "140,140,170",
      "200,200,215",
      "220,215,195",
    ]);
  });
});

/** A client on the stand-in, and a session of it. */
function client(options: Partial<C1StandInOptions> = {}) {
  const c1 = new StandInC1(() => new Uint8Array([1]), options);
  const ucp = new UcpClient(c1.link().transport);
  const session: UcpSession = { token: "stand-in", sessionToken: "s" };
  return { c1, ucp, session };
}

describe("the services of a C1's scan", () => {
  it("say what the C1 does, whether a mat is loaded, and the last result of its scanner", async () => {
    const { ucp, session } = client();
    assert.deepEqual(await ucp.status(session, "stand-in-c1"), {
      mode: "idle",
      subMode: "loaded",
      loaded: true,
    });
    const before = await ucp.result(session, "stand-in-c1");
    assert.equal(before.ref, "artifact:stand-in-1");
    assert.equal(before.failed, false);
    await ucp.startScan(session, "stand-in-c1");
    // The new scan is there after the questions that the stand-in takes for it.
    assert.equal(
      (await ucp.result(session, "stand-in-c1")).ref,
      "artifact:stand-in-1",
    );
    await ucp.result(session, "stand-in-c1");
    assert.equal(
      (await ucp.result(session, "stand-in-c1")).ref,
      "artifact:stand-in-2",
    );
  });

  it("read a status and a result however the C1 nests them, and what they leave out", async () => {
    const answering = (body: unknown) =>
      new UcpClient({
        post: async () => ({ status: 200, body }),
        stream: async function* () {},
        get: async () => ({ status: 200, bytes: new Uint8Array() }),
      });
    const session: UcpSession = { token: "t", sessionToken: "s" };
    assert.deepEqual(
      await answering({
        result: {
          mode: "Running",
          sub_mode: 3,
          material_loaded: "yes",
        },
      }).status(session, "d"),
      { mode: "Running", subMode: "", loaded: null },
    );
    assert.deepEqual(await answering({ result: {} }).status(session, "d"), {
      mode: "",
      subMode: "",
      loaded: null,
    });
    const failed = await answering({
      result: { artifact_uri: "artifact:9", ok: false },
    }).result(session, "d");
    assert.equal(failed.ref, "artifact:9");
    assert.equal(failed.failed, true);
    assert.equal(
      (
        await answering({
          result: { artifact_uri: "artifact:9", ok: true, cancelled: true },
        }).result(session, "d")
      ).failed,
      true,
    );
    const none = await answering({ result: {} }).result(session, "d");
    assert.equal(none.ref, null);
    assert.equal(none.failed, false);
  });
});

describe("the C1's own scan of its mat", () => {
  it("asks the C1, then the user, starts the scan, waits for it and lays it on the mat with the card found", async () => {
    const { c1, cutter, waits } = cutterOn();
    const said: ScanProgress[] = [];
    let askedAfter: string[] = [];
    const scan = await cutter.scan(
      async () => {
        askedAfter = operations(c1);
        return true;
      },
      (progress) => said.push(progress),
    );
    // Nothing moved before the user agreed.
    assert.deepEqual(askedAfter, [
      `${DEVICE_STATUS.capability} ${DEVICE_STATUS.operation}`,
      `${LAST_SCAN.capability} ${LAST_SCAN.operation}`,
    ]);
    // After the yes, which may take minutes, the C1 is asked the same once more.
    assert.deepEqual(operations(c1).slice(2, 6), [
      ...askedAfter,
      `${START_SCAN.capability} ${START_SCAN.operation}`,
      `${LAST_SCAN.capability} ${LAST_SCAN.operation}`,
    ]);
    assert.deepEqual(
      said.map((each) => [each.step, each.done, each.of]),
      [
        ["check", 0, 3],
        ["scan", 1, 3],
        ["fetch", 2, 3],
      ],
    );
    assert.deepEqual(waits, [SCAN_POLL, SCAN_POLL, SCAN_POLL]);
    assert.ok(scan);
    assert.equal(scan.photo.camera, "scan");
    assert.equal(scan.photo.width, 304.8);
    assert.equal(scan.photo.taken, "2026-12-14T09:00:00.000Z");
    assert.ok(c1.calls.includes("/orch/v1/artifacts/artifact%3Astand-in-2"));
    const card = STAND_IN_MAT_CARD;
    const found = scan.pieces.find(
      (piece) =>
        Math.abs(piece.box.x - card.x) < 3 &&
        Math.abs(piece.box.y - card.y) < 3,
    );
    assert.equal(scan.pieces.length, 1);
    assert.ok(found);
    assert.ok(Math.abs(found.box.width - card.width) < 4);
    assert.ok(Math.abs(found.box.height - card.height) < 4);
    // The last scan is the new one now.
    assert.equal(
      (await cutter.lastScan()).photo.taken,
      "2026-12-14T09:00:00.000Z",
    );
    assert.equal(cutter.status().busy, false);
  });

  it("makes the scan straight and finds the material on it in the thread of the work, the very same", async () => {
    const here = cutterOn();
    const scanned = await here.cutter.scan(async () => true);
    const asked: string[] = [];
    const work: Work = {
      run: async (job, input, progress) => {
        asked.push(job);
        return inlineWork.run(job, input, progress);
      },
    };
    const there = cutterOn({}, true, work);
    assert.deepEqual(await there.cutter.scan(async () => true), scanned);
    assert.deepEqual(asked, ["matScanned"]);
    // The photo of the scan, pixel for pixel.
    assert.deepEqual(there.codec.kept.at(-1), here.codec.kept.at(-1));
  });

  it("starts nothing where the user says no", async () => {
    const { c1, cutter } = cutterOn();
    assert.equal(await cutter.scan(async () => false), null);
    assert.equal(
      operations(c1).some((call) => call.startsWith(START_SCAN.capability)),
      false,
    );
  });

  it("starts nothing where the mat went or the C1 began to work while the question stood, and takes no scan made then for its own", async () => {
    /** The calls of a scan whose C1 answers otherwise once the user was asked. */
    const meanwhile = async (
      change: (call: string) => Record<string, unknown> | null,
    ) => {
      const c1 = new StandInC1(() => new Uint8Array([0]));
      const link = c1.link();
      const { post } = link.transport;
      let asked = false;
      link.transport.post = async (path, body, headers) => {
        const answer = await post(path, body, headers);
        const result = asked && change(String(body.capabilityId));
        return result ? { status: 200, body: { result } } : answer;
      };
      const cutter = new Cutter({
        link: () => link,
        udp: () => ({ send: () => {}, listen: () => {}, close: () => {} }),
        clock: { wait: async () => {} },
        store: { read: () => STAND_IN_C1, write: () => {} },
        codec: memoryCodec(),
        now: () => new Date(0),
      });
      const failed = await cutter
        .scan(async () => {
          asked = true;
          return true;
        })
        .then(
          () => null,
          (error: LaserError) => error.problem,
        );
      return {
        failed,
        started: operations(c1).some((call) =>
          call.startsWith(START_SCAN.capability),
        ),
      };
    };
    const statusSays = (result: Record<string, unknown>) => (call: string) =>
      call === DEVICE_STATUS.capability ? result : null;
    assert.deepEqual(
      await meanwhile(statusSays({ mode: "idle", material_loaded: false })),
      { failed: "no-material", started: false },
    );
    assert.deepEqual(
      await meanwhile(statusSays({ mode: "running", material_loaded: true })),
      { failed: "busy", started: false },
    );
    // A scan made at the C1 itself meanwhile isn't the new one, which never comes here.
    assert.deepEqual(
      await meanwhile((call) =>
        call === LAST_SCAN.capability ? { artifact_uri: "artifact:own" } : null,
      ),
      { failed: "timeout", started: true },
    );
  });

  it("refuses a C1 without a mat, one that works, one not paired, and a scan that failed", async () => {
    const refused = async (
      cutter: Cutter,
      problem: string,
      why: RegExp,
      asked = false,
    ) => {
      let confirmed = false;
      await assert.rejects(
        cutter.scan(async () => {
          confirmed = true;
          return true;
        }),
        (error: LaserError) =>
          error.problem === problem && why.test(error.message),
      );
      assert.equal(confirmed, asked);
    };
    await refused(
      cutterOn({ loaded: false }).cutter,
      "no-material",
      /No mat is loaded/,
    );
    await refused(
      cutterOn({ mode: "running" }).cutter,
      "busy",
      /busy: running, loaded/,
    );
    await refused(cutterOn({}, false).cutter, "pairing", /No C1 is paired/);
    await refused(
      cutterOn({ fails: true }).cutter,
      "scan-failed",
      /failed or was cancelled/,
      true,
    );
  });

  it("holds back for what the C1 does as xTool Studio does, and goes on where it only says it is done", async () => {
    const statusOf = (result: Record<string, unknown>) => {
      const c1 = new StandInC1(() => new Uint8Array([0]));
      const link = c1.link();
      const post = link.transport.post;
      link.transport.post = async (path, body, headers) =>
        body.capabilityId === DEVICE_STATUS.capability
          ? { status: 200, body: { result } }
          : post(path, body, headers);
      return new Cutter({
        link: () => link,
        udp: () => ({ send: () => {}, listen: () => {}, close: () => {} }),
        clock: { wait: async () => {} },
        store: { read: () => STAND_IN_C1, write: () => {} },
        codec: memoryCodec(),
        now: () => new Date(0),
      });
    };
    for (const [result, why] of [
      [{ mode: "idle", sub_mode: "Feeding" }, /busy: idle, Feeding/],
      [{ mode: "Busy" }, /busy: Busy\./],
      [{ mode: "idle", sub_mode: "unloaded" }, /No mat is loaded/],
    ] as const) {
      await assert.rejects(
        statusOf(result).scan(async () => true),
        why,
      );
    }
    // Done or waiting for a job, the C1 scans; the user declines here.
    for (const mode of ["completed", "job_ready", "sleep"]) {
      assert.equal(
        await statusOf({ mode, material_loaded: true }).scan(async () => false),
        null,
      );
    }
  });

  describe("while an answer goes missing", () => {
    /** A cutter whose C1 fails some of the questions about the running scan. */
    const failing = (
      fails: (question: number) => Error | null,
      now: () => Date = () => new Date(0),
    ) => {
      const c1 = new StandInC1(() => new Uint8Array([0]));
      const link = c1.link();
      const { post } = link.transport;
      let started = false;
      let questions = 0;
      link.transport.post = async (path, body, headers) => {
        started ||= body.capabilityId === START_SCAN.capability;
        if (started && body.capabilityId === LAST_SCAN.capability) {
          questions += 1;
          const error = fails(questions);
          if (error) {
            throw error;
          }
        }
        return post(path, body, headers);
      };
      const codec = memoryCodec();
      codec.jpeg(MAT);
      const cutter = new Cutter({
        link: () => link,
        udp: () => ({ send: () => {}, listen: () => {}, close: () => {} }),
        clock: { wait: async () => {} },
        store: { read: () => STAND_IN_C1, write: () => {} },
        codec,
        now,
      });
      return { cutter, questions: () => questions };
    };

    it("waits on for the scan, which the C1 runs by itself", async () => {
      const lost = ["unreachable", "timeout", "closed"] as const;
      const { cutter } = failing((question) => {
        const problem = lost[question - 1];
        return problem ? new LaserError(problem, "The WLAN is slow.") : null;
      });
      const scan = await cutter.scan(async () => true);
      assert.equal(scan?.photo.camera, "scan");
    });

    it("ends at once where the C1 says no, or Promptline fails itself", async () => {
      for (const error of [
        new LaserError("pairing", "The session of the C1 ended."),
        new Error("A mistake."),
      ]) {
        const { cutter, questions } = failing(() => error);
        await assert.rejects(
          cutter.scan(async () => true),
          error,
        );
        assert.equal(questions(), 1);
      }
    });

    it("says why the C1 didn't answer where it is gone, three minutes at most by the clock", async () => {
      let now = 0;
      const { cutter, questions } = failing(
        () => {
          // Each question waits for the time that a call may take.
          now += 15_000;
          return new LaserError("unreachable", "The C1 doesn't answer.");
        },
        () => new Date(now),
      );
      await assert.rejects(
        cutter.scan(async () => true),
        /The C1 doesn't answer/,
      );
      assert.equal(questions(), SCAN_LIMIT / 15_000);
    });
  });

  it("gives up after three minutes without a new scan", async () => {
    const { cutter, waits } = cutterOn({ polls: 10_000 });
    await assert.rejects(
      cutter.scan(async () => true),
      (error: LaserError) =>
        error.problem === "timeout" &&
        /within three minutes/.test(error.message),
    );
    assert.equal(waits.length, SCAN_LIMIT / SCAN_POLL);
  });
});

/** The calls of the window as the main process takes them, with what they send back. */
function fakeIpc() {
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const sent: unknown[][] = [];
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      handlers.set(channel, run as never);
    },
  };
  const invoke = (channel: string, ...args: unknown[]) =>
    Promise.resolve(
      handlers.get(channel)?.(
        { sender: { send: (...message: unknown[]) => sent.push(message) } },
        ...args,
      ),
    );
  return { ipc, invoke, sent };
}

describe("the window's scan of the C1's mat", () => {
  it("asks the user, says each step, and lays the scan under the drawing as one step", async () => {
    const { cutter } = cutterOn();
    const { ipc, invoke, sent } = fakeIpc();
    const history = new History(createDocument());
    const asked: unknown[] = [];
    cutterHandlers(
      ipc,
      cutter,
      history,
      () => {},
      undefined,
      undefined,
      async (move) => {
        asked.push(move);
        return true;
      },
    );
    const answer = (await invoke("cutter-start-scan")) as {
      ok: boolean;
      value: { width: number };
    };
    assert.equal(answer.ok, true);
    assert.equal(answer.value.width, 304.8);
    assert.deepEqual(asked, [{ kind: "c1-scan" }]);
    assert.deepEqual(sent[0], [
      "scan-progress",
      "c1",
      { step: "check", done: 0, of: 3 },
    ]);
    assert.deepEqual(sent.at(-1), ["scan-progress", "c1", null]);
    assert.equal(history.steps.at(-1)?.label, "Scan the mat of the C1");
    assert.equal(history.document.bed?.photo?.camera, "scan");
  });

  it("changes nothing where no one agreed, and says why a scan failed", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const history = new History(createDocument());
    cutterHandlers(ipc, cutterOn().cutter, history, () => {});
    assert.deepEqual(await invoke("cutter-start-scan"), {
      ok: true,
      value: null,
    });
    assert.equal(history.steps.length, 0);
    assert.deepEqual(sent.at(-1), ["scan-progress", "c1", null]);
    const busy = fakeIpc();
    cutterHandlers(
      busy.ipc,
      cutterOn({ mode: "running" }).cutter,
      history,
      () => {},
    );
    assert.deepEqual(await busy.invoke("cutter-start-scan"), {
      ok: false,
      problem: "busy",
      message: "The C1 is busy: running, loaded.",
    });
  });
});
