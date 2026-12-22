import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { printerHandlers } from "../src/main/o1/ipc.ts";
import {
  type BoardScan,
  PERIPHERALS,
  Printer,
  type PrinterDeps,
  type PrinterLink,
  type StudioScan,
  stitchHere,
} from "../src/main/o1/printer.ts";
import {
  boardPlan,
  CALIBRATION_FILE,
  freeForScan,
  measureHeight,
  SCAN_PATHS,
  type ScanLink,
  STATE_TIME,
  STRIP_FILE,
  scanConfig,
  scanStrips,
} from "../src/main/o1/scan.ts";
import {
  STAND_IN_CARD,
  STAND_IN_RECORD,
  StandInO1,
  type StandInOptions,
  standInCalibration,
  standInOptions,
  standInStrip,
} from "../src/main/o1/stand-in.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import type { Codec } from "../src/main/x1/laser.ts";
import { LaserError } from "../src/main/x1/link.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { stitchBoard } from "../src/shared/camera/stitch.ts";
import type { ScanProgress } from "../src/shared/device-scan.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { FakeClock, type Json, settle } from "./x1-fakes.ts";

/** The stand-in's strips at a tenth of the O1's, so that the tests stitch them fast. */
const RESOLUTION = 0.1;

/** A codec that keeps each picture and gives it back by the number in its bytes. */
function memoryCodec(): Pick<Codec, "decode" | "jpeg"> & {
  readonly kept: Rgba[];
} {
  const kept: Rgba[] = [];
  return {
    kept,
    jpeg: (image) => {
      kept.push(image);
      return new Uint8Array([kept.length - 1]);
    },
    decode: (bytes) => kept[bytes[0] as number] ?? null,
  };
}

/** A stand-in O1 on a fake clock, its strips small. */
function standIn(options: Partial<StandInOptions> = {}) {
  const clock = new FakeClock();
  const codec = memoryCodec();
  const o1 = new StandInO1(clock, codec, {
    resolution: RESOLUTION,
    ...options,
  });
  return { clock, codec, o1 };
}

/** The stand-in's link, the events of which a test changes as an O1 might send them. */
function rewritten(
  o1: StandInO1,
  rewrite: (path: string, data: Json) => Json,
): ScanLink {
  return {
    request: (method, url, options) => o1.request(method, url, options),
    download: (type, name) => o1.download(type, name),
    nextEvent: (path, timeout, matches) =>
      o1.nextEvent(path, timeout, matches).then((data) => rewrite(path, data)),
  };
}

/** The URLs that the stand-in was asked, in order. */
const urls = (o1: StandInO1) => o1.requests.map((each) => each.url);

/** The moves that the stand-in made, as the axis and where to. */
const moves = (o1: StandInO1) =>
  o1.requests
    .filter((each) => each.url === SCAN_PATHS.move)
    .map((each) => {
      const { waitTime: _wait, ...coor } = each.data.coor as Json;
      return [...(Object.entries(coor)[0] ?? []), each.data.speed];
    });

const CONFIG = { measureX: 4.2, offset: 12 };

describe("the stand-in O1", () => {
  it("takes the words that the end-to-end test names", () => {
    assert.deepEqual(standInOptions(""), {
      pallet: 2,
      lid: false,
      mode: "Idle",
      detect: 0,
      resolution: 1,
      delay: 0,
    });
    assert.deepEqual(standInOptions("large, lid-open,busy,dirty,slow"), {
      pallet: 1,
      lid: true,
      mode: "WorkPlay",
      detect: 2,
      resolution: 1,
      delay: 150,
    });
    assert.equal(standInOptions("textile").pallet, 3);
    assert.equal(STAND_IN_RECORD.serial, "STAND-IN-O1");
  });

  it("answers what it knows as the O1 does, refuses the rest, and keeps no files but its own", async () => {
    const { o1, clock } = standIn({ pallet: 1, lid: true });
    assert.equal(await o1.connect(""), "stand-in");
    assert.equal(await o1.connect("token-9"), "token-9");
    assert.deepEqual(await o1.request("GET", PERIPHERALS), {
      doors: [
        { status: true, type: 1 },
        { status: true, type: 2 },
      ],
      filter: { status: true },
      lid: true,
      pallet: 1,
    });
    await assert.rejects(
      o1.request("GET", "/v1/elsewhere"),
      (error: LaserError) => error.code === 404,
    );
    // No strip before the scanner ran.
    await assert.rejects(o1.download(3, STRIP_FILE), /has no file/);
    await assert.rejects(o1.download(3, "other.json"), /has no file/);
    const calibration = JSON.parse(
      new TextDecoder().decode(await o1.download(3, CALIBRATION_FILE)),
    );
    assert.deepEqual(
      calibration,
      JSON.parse(JSON.stringify(standInCalibration(RESOLUTION))),
    );
    // An event that doesn't come in its time fails the wait; one that doesn't match waits on.
    const late = o1.nextEvent(SCAN_PATHS.moved, 60_000);
    const other = o1.nextEvent(SCAN_PATHS.moved, 50_000, () => false);
    await o1.request("POST", SCAN_PATHS.move, {
      data: { coor: { x: 3 } },
    });
    assert.deepEqual(await late, { code: 0 });
    clock.fire(50_000);
    await assert.rejects(other, /no result in time/);
    // A wait that its event answered fails no more; closing ends the rest quietly.
    clock.fire(60_000);
    const closed = o1.nextEvent(SCAN_PATHS.moved, 40_000);
    o1.close();
    clock.fire(40_000);
    let settled = false;
    void closed.finally(() => {
      settled = true;
    });
    await Promise.resolve();
    assert.equal(settled, false);
    assert.equal(o1.head.x, 3);
    // A move without a place leaves the head where it is.
    await o1.request("POST", SCAN_PATHS.move);
    assert.equal(o1.head.x, 3);
  });

  it("sees the board, the card on it and what lies beyond it, where the calibration puts them", () => {
    const small = standInStrip("o1-small", 0, RESOLUTION);
    assert.equal(small.width, 259);
    assert.equal(small.height, 500);
    const greys = new Set<number>();
    for (let at = 0; at < small.data.length; at += 4) {
      greys.add(small.data[at] as number);
    }
    assert.deepEqual(
      [...greys].sort((a, b) => a - b),
      [8, 30, 200],
    );
    const full = standInStrip("o1", 1);
    assert.equal(full.width, 2592);
    assert.equal(full.height, 5000);
  });
});

describe("the plan of a scan of the O1's board", () => {
  it("reads the places, the length, the speed, the dpi and the geometry of each board", () => {
    const calibration = standInCalibration();
    const small = boardPlan(calibration, "o1-small");
    assert.deepEqual(small.positions, [-100]);
    assert.equal(small.length, 400);
    assert.equal(small.speed, 3600);
    assert.equal(small.dpi, 300);
    assert.equal(small.geometry.stretch, 317.5 / 300);
    assert.equal(small.geometry.step, 0);
    assert.equal(small.geometry.perspective.length, 9);
    const large = boardPlan(calibration, "o1");
    assert.deepEqual(large.positions, [10, -200]);
    assert.equal(large.geometry.step, 210);
  });

  it("takes the O1's correction of the step, and its defaults where it says no dpi or speed", () => {
    const calibration = standInCalibration() as {
      cisDpi?: number;
      getImgList: { scanPara: Json }[];
      roi: Json[];
    };
    delete calibration.cisDpi;
    delete calibration.getImgList[0]?.scanPara.speed;
    (calibration.roi[0] as Json).stitchOffsetCompMm = 0.046;
    const large = boardPlan(calibration, "o1");
    assert.equal(large.dpi, 300);
    assert.equal(large.speed, 3600);
    assert.equal(large.geometry.step, 210.046);
  });

  it("refuses a board that the calibration plans no scan of", () => {
    const refused = (calibration: unknown) =>
      assert.throws(
        () => boardPlan(calibration, "o1"),
        (error: LaserError) =>
          error.problem === "transfer" &&
          /calibrate it in xTool Studio/.test(error.message),
      );
    refused(null);
    refused({ getImgList: "no", roi: "no" });
    refused({ getImgList: [null, { scanPara: "no" }], roi: [null] });
    const calibration = standInCalibration() as {
      getImgList: Json[];
      roi: Json[];
    };
    const without = (change: (copy: typeof calibration) => void) => {
      const copy = JSON.parse(JSON.stringify(calibration));
      change(copy);
      return copy;
    };
    refused(
      without(
        (copy) => (copy.getImgList[0] = { scanPara: { mode: "largeBoard" } }),
      ),
    );
    refused(
      without((copy) => {
        (copy.getImgList[0] as Json).movePos = "no";
      }),
    );
    refused(
      without((copy) => {
        (copy.getImgList[0] as Json).movePos = {
          firstScanPosition: { x: 0 },
          secondScanPosition: 3,
        };
      }),
    );
    refused(
      without((copy) => ((copy.roi[0] as Json).perspectiveMatrix = [1, 2])),
    );
    refused(
      without((copy) => ((copy.roi[0] as Json).perspectiveMatrix = "no")),
    );
    refused(
      without((copy) => {
        (copy.roi[0] as Json).perspectiveMatrix = [1, 0, 0, 0, 1, 0, 0, 0, "x"];
      }),
    );
    refused(without((copy) => (copy.roi = [])));
  });

  it("reads the O1's configuration of a scan, with xTool Studio's defaults", async () => {
    const { o1 } = standIn();
    assert.deepEqual(await scanConfig(o1), { measureX: 4.2, offset: 12 });
    assert.deepEqual(o1.requests.at(-1), {
      method: "GET",
      url: SCAN_PATHS.config,
      data: { kv: "measureXPos.scanHeightOffset.zValueOffset" },
      params: {},
    });
    const answering = (answer: () => Promise<Json>): ScanLink => ({
      request: answer,
      download: async () => new Uint8Array(),
      nextEvent: async () => ({}),
    });
    assert.deepEqual(
      await scanConfig(answering(async () => ({ zValueOffset: 9 }))),
      { measureX: 0, offset: 9 },
    );
    assert.deepEqual(
      await scanConfig(
        answering(async () => {
          throw new LaserError("refused", "no");
        }),
      ),
      { measureX: 0, offset: 6 },
    );
  });
});

describe("whether the O1 is free to scan", () => {
  it("asks for its mode and refuses one that works", async () => {
    await freeForScan(standIn().o1);
    await freeForScan(standIn({ mode: "Sleep" }).o1);
    const { o1 } = standIn({ mode: "WorkPlay" });
    await assert.rejects(
      freeForScan(o1),
      (error: LaserError) =>
        error.problem === "busy" && /mode WorkPlay/.test(error.message),
    );
    assert.deepEqual(o1.requests.at(-1)?.data, {});
  });

  it("lets an O1 scan that says no mode within a moment", async () => {
    const { o1, clock } = standIn();
    clock.quick.add(STATE_TIME);
    const silent: ScanLink = {
      request: async () => {
        throw new LaserError("refused", "unknown");
      },
      download: (type, name) => o1.download(type, name),
      nextEvent: (path, timeout) => o1.nextEvent(path, timeout),
    };
    await freeForScan(silent);
    await freeForScan(rewritten(standIn().o1, () => ({ mode: 3 })));
  });
});

describe("a scan of the O1's board", () => {
  it("runs the small board as xTool Studio does: home, the height at its place, then the strip", async () => {
    const { o1 } = standIn();
    const said: ScanProgress[] = [];
    const strips = await scanStrips(
      o1,
      boardPlan(standInCalibration(RESOLUTION), "o1-small"),
      CONFIG,
      (progress) => said.push(progress),
    );
    assert.equal(strips.length, 1);
    assert.deepEqual(
      said.map((each) => [each.step, each.done, each.of]),
      [
        ["home", 0, 5],
        ["measure", 1, 5],
        ["scan", 2, 5],
        ["fetch", 3, 5],
        ["stitch", 4, 5],
      ],
    );
    assert.deepEqual(urls(o1).slice(0, 2), [
      SCAN_PATHS.measureStart,
      SCAN_PATHS.home,
    ]);
    assert.deepEqual(o1.requests[1]?.params, { axis: "ALL" });
    assert.equal(urls(o1).at(-1), SCAN_PATHS.measureFinish);
    assert.deepEqual(moves(o1), [
      ["x", 0, 6000],
      ["y", -100, 6000],
      ["x", 4.2, 2400],
      ["z", 0, 1200],
      // 200.6 mm measured, 12 above it.
      ["z", 212.6, 1200],
      ["x", 0, 2400],
    ]);
    const runs = o1.requests
      .filter((each) => each.url === SCAN_PATHS.start)
      .map((each) => each.data);
    assert.deepEqual(runs, [
      {
        dpi: 300,
        is_high_detect: true,
        mode: "z-measure",
        speed: 1200,
        z: 216,
      },
      { dpi: 300, mode: "x-imaging", speed: 3600, x: 400 },
    ]);
    // The O1's mode of measuring ended with the scan.
    await freeForScan(o1);
  });

  it("measures both places of the large board first, the lower counting, then scans each strip", async () => {
    const { o1 } = standIn({ pallet: 1 });
    const said: string[] = [];
    const strips = await scanStrips(
      o1,
      boardPlan(standInCalibration(RESOLUTION), "o1"),
      { measureX: 4.2, offset: 30 },
      (progress) => said.push(progress.step),
    );
    assert.equal(strips.length, 2);
    assert.deepEqual(said, [
      "home",
      "measure",
      "measure",
      "scan",
      "fetch",
      "scan",
      "fetch",
      "stitch",
    ]);
    assert.deepEqual(moves(o1), [
      ["x", 0, 6000],
      ["y", 10, 6000],
      ["x", 4.2, 2400],
      ["z", 0, 1200],
      ["z", 0, 1200],
      ["x", 0, 6000],
      ["y", -200, 6000],
      ["x", 4.2, 2400],
      ["z", 0, 1200],
      ["x", 0, 6000],
      ["y", 10, 6000],
      // The lower height, 200.6 mm, and the offset, as high as the scanner goes.
      ["z", 219.8, 1200],
      ["x", 0, 2400],
      ["x", 0, 6000],
      ["y", -200, 6000],
      ["z", 219.8, 1200],
      ["x", 0, 2400],
    ]);
    const measured = o1.requests
      .filter((each) => each.data.mode === "z-measure")
      .map((each) => each.data.z);
    assert.deepEqual(measured, [216, 205.6]);
    // Its strips lie on the board as the calibration says: the card where it lies.
    const codec = (o1 as unknown as { codec: Codec }).codec;
    const board = stitchBoard(
      strips.map((bytes) => codec.decode(bytes) as Rgba),
      boardPlan(standInCalibration(RESOLUTION), "o1").geometry,
      { width: 330, height: 420 },
      2,
    ) as Rgba;
    const grey = (x: number, y: number) =>
      board.data[(Math.round(y * 2) * board.width + Math.round(x * 2)) * 4];
    const card = STAND_IN_CARD;
    assert.equal(grey(card.x + 5, card.y + 5), 200);
    assert.equal(grey(card.x - 5, card.y + 5), 30);
    assert.equal(grey(100, 300), 30);
    assert.equal(grey(card.x + 5, card.y + card.height + 5), 30);
  });

  it("refuses a scan while the O1 works, and ends its mode of measuring however the scan ends", async () => {
    const busy = standIn({ mode: "WorkPlay" }).o1;
    const plan = boardPlan(standInCalibration(RESOLUTION), "o1-small");
    await assert.rejects(
      scanStrips(busy, plan, CONFIG, () => {}),
      (error: LaserError) =>
        error.problem === "busy" && /device busy/.test(error.message),
    );
    const { o1 } = standIn();
    await assert.rejects(
      scanStrips(
        rewritten(o1, (path, data) =>
          path === SCAN_PATHS.homed ? { code: 7, msg: "limit" } : data,
        ),
        plan,
        CONFIG,
        () => {},
      ),
      // Going home that fails says so in words, what to check and how to go on.
      (error: LaserError) =>
        error.problem === "home-failed" &&
        error.code === 7 &&
        /^The O1 couldn't go home, the first move of its scan: it answered 7 limit\. Nothing was scanned\./.test(
          error.message,
        ) &&
        /lid and doors are closed/.test(error.message) &&
        /start the scan once more/.test(error.message) &&
        /scans the board in xTool Studio, and fetch_o1_scan without start, or Fetch last scan in the window, takes that scan\.$/.test(
          error.message,
        ),
    );
    // As a real O1 answered twice, with a code alone.
    await assert.rejects(
      scanStrips(
        rewritten(standIn().o1, (path, data) =>
          path === SCAN_PATHS.homed ? { code: 1 } : data,
        ),
        plan,
        CONFIG,
        () => {},
      ),
      (error: LaserError) =>
        error.problem === "home-failed" &&
        /it answered 1\. Nothing was scanned\./.test(error.message),
    );
    assert.equal(urls(o1).at(-1), SCAN_PATHS.measureFinish);
    // A strip that the scanner didn't finish.
    const stopped = standIn().o1;
    await assert.rejects(
      scanStrips(
        rewritten(stopped, (path, data) =>
          path === SCAN_PATHS.result && data.mode === 2 ? { sta: 4 } : data,
        ),
        plan,
        CONFIG,
        () => {},
      ),
      /scanner stopped: 4/,
    );
    assert.equal(urls(stopped).at(-1), SCAN_PATHS.measureFinish);
    // A finish that fails changes nothing of the scan.
    const finishing = standIn().o1;
    const link: ScanLink = {
      ...rewritten(finishing, (_path, data) => data),
      request: (method, url, options) =>
        url === SCAN_PATHS.measureFinish
          ? Promise.reject(new LaserError("refused", "no"))
          : finishing.request(method, url, options),
    };
    assert.equal((await scanStrips(link, plan, CONFIG, () => {})).length, 1);
  });

  it("says what a move that fails said, as far as it says it", async () => {
    const plan = boardPlan(standInCalibration(RESOLUTION), "o1-small");
    for (const [said, why] of [
      [{ code: 9, message: "door" }, /: 9 door$/],
      [{ code: 9 }, /: 9$/],
    ] as const) {
      await assert.rejects(
        scanStrips(
          rewritten(standIn().o1, (path, data) =>
            path === SCAN_PATHS.moved ? said : data,
          ),
          plan,
          CONFIG,
          () => {},
        ),
        why,
      );
    }
    // An event without a code counts as done.
    const { o1 } = standIn();
    const strips = await scanStrips(
      rewritten(o1, (path, data) =>
        path === SCAN_PATHS.moved ||
        path === SCAN_PATHS.homed ||
        (path === SCAN_PATHS.result && data.mode === 2)
          ? {}
          : data,
      ),
      plan,
      CONFIG,
      () => {},
    );
    assert.equal(strips.length, 1);
  });
});

describe("measuring the height of the O1's board", () => {
  it("says the O1's refusal of a move or a run, and lets the wait for its event go quietly", async () => {
    const { o1, clock } = standIn();
    const refusing = (refused: string): ScanLink => ({
      request: (method, url, options) =>
        url === refused
          ? Promise.reject(new LaserError("refused", `no ${url}`))
          : o1.request(method, url, options),
      download: (type, name) => o1.download(type, name),
      nextEvent: (path, timeout, matches) =>
        o1.nextEvent(path, timeout, matches),
    });
    await assert.rejects(
      measureHeight(refusing(SCAN_PATHS.move), -100, CONFIG, 300),
      /no \/v1\/project\/control\/absolute-move/,
    );
    // The wait for the move's event ends later, and nothing hears of it.
    clock.fire(60_000);
    await settle();
    await assert.rejects(
      measureHeight(refusing(SCAN_PATHS.start), -100, CONFIG, 300),
      /no \/v1\/project\/device\/scan\/start/,
    );
    clock.fire(60_000);
    await settle();
  });

  /** The height that the stand-in measures where the scanner says the data. */
  const measured = (
    info: Json,
    from?: number,
    limit?: boolean,
    options: Partial<StandInOptions> = {},
  ) =>
    measureHeight(
      rewritten(standIn(options).o1, (path, data) =>
        path === SCAN_PATHS.result ? info : data,
      ),
      -100,
      CONFIG,
      300,
      from,
      limit,
    );

  it("gives the height where the scanner found the board", async () => {
    assert.equal(await measured({ z_coord: 150.5 }), 150.5);
    assert.equal(
      await measured({ sta: 0, is_detect: true, z_coord: 3, detect_code: 0 }),
      3,
    );
  });

  it("says why it measured nothing, as xTool Studio names it", async () => {
    await assert.rejects(
      measureHeight(standIn({ detect: 2 }).o1, -100, CONFIG, 300),
      (error: LaserError) =>
        error.problem === "scan-failed" &&
        /window is dirty \(2\)/.test(error.message),
    );
    await assert.rejects(
      measured({ detect_code: 10 }),
      /isn't connected \(10\)/,
    );
    await assert.rejects(
      measured({ sta: 3, z_coord: 120 }),
      /3 at 120\.00 mm\. Take away what stands out/,
    );
    await assert.rejects(
      measured({ sta: 0, is_detect: false, z_coord: 0 }),
      /found no board under its scanner/,
    );
    await assert.rejects(measured({ z_coord: 1.5 }), /found no board/);
    await assert.rejects(measured({}), /found no board/);
  });

  it("counts a measurement that reached the top of its way as the board's height there, at the second place", async () => {
    assert.equal(await measured({ sta: 2, z_coord: 204 }, 205.6, true), 204);
    assert.equal(
      await measured({ sta: 0, is_detect: false, z_coord: 0 }, 205.6, true),
      205.6,
    );
    await assert.rejects(
      measured({ sta: 2, z_coord: 150 }, 205.6, true),
      /2 at 150\.00 mm/,
    );
  });
});

/** A printer on the stand-in, paired or not, with xTool Studio's last scan where given. */
function printerOn(
  options: Partial<StandInOptions> = {},
  more: {
    paired?: boolean;
    studio?: StudioScan | null;
    link?: (o1: StandInO1) => PrinterLink;
    decode?: Codec["decode"];
    stitch?: PrinterDeps["stitch"];
  } = {},
) {
  const { o1, clock, codec } = standIn(options);
  let studio = more.studio ?? null;
  const printer = new Printer({
    link: () => ({
      link: more.link ? more.link(o1) : o1,
      fingerprint: () => null,
    }),
    udp: () => ({ send: () => {}, listen: () => {}, close: () => {} }),
    clock,
    store: {
      read: () => (more.paired === false ? null : STAND_IN_RECORD),
      write: () => {},
    },
    codec: { ...codec, decode: more.decode ?? codec.decode },
    studioScan: () => studio,
    ...(more.stitch ? { stitch: more.stitch } : {}),
  });
  return {
    o1,
    clock,
    codec,
    printer,
    setStudio: (next: StudioScan | null) => {
      studio = next;
    },
  };
}

describe("the O1's own scan of its board", () => {
  it("asks the O1, then the user with the board, scans, and lays the scan on the board with the card found", async () => {
    const { o1, printer, clock } = printerOn();
    const asked: string[] = [];
    const said: string[] = [];
    const scan = (await printer.scanBoard(
      async (board) => {
        asked.push(board);
        // Nothing moved before the user agreed.
        assert.equal(
          o1.requests.some((each) => each.url === SCAN_PATHS.move),
          false,
        );
        return true;
      },
      (progress) => said.push(progress.step),
    )) as BoardScan;
    assert.deepEqual(asked, ["o1-small"]);
    assert.deepEqual(said, [
      "check",
      "home",
      "measure",
      "scan",
      "fetch",
      "stitch",
    ]);
    assert.equal(scan.board, "o1-small");
    assert.equal(scan.photo.width, 330);
    assert.equal(scan.photo.height, 122);
    assert.equal(scan.photo.camera, "board");
    assert.equal(scan.photo.taken, new Date(clock.now()).toISOString());
    assert.equal(scan.pieces.length, 1);
    const { box } = scan.pieces[0] as {
      box: { x: number; y: number; width: number; height: number };
    };
    const card = STAND_IN_CARD;
    assert.ok(Math.abs(box.x - card.x) <= 1.5, `x ${box.x}`);
    assert.ok(Math.abs(box.y - card.y) <= 1.5, `y ${box.y}`);
    assert.ok(Math.abs(box.width - card.width) <= 3, `width ${box.width}`);
    assert.ok(Math.abs(box.height - card.height) <= 3, `height ${box.height}`);
    // It is the last scan now, newer than any of xTool Studio's.
    assert.equal(await printer.lastScan(), scan);
    assert.equal(printer.status().busy, false);
  });

  it("stitches its strips where it is told, as here", async () => {
    const asked: number[] = [];
    const there = printerOn(
      {},
      {
        stitch: async (ask) => {
          asked.push(ask.strips.length);
          return stitchHere(ask);
        },
      },
    );
    const here = printerOn();
    // The same, but for how long finding its blanks took.
    const timeless = (scan: BoardScan | null) => ({ ...scan, time: 0 });
    assert.deepEqual(
      timeless(await there.printer.scanBoard(async () => true)),
      timeless(await here.printer.scanBoard(async () => true)),
    );
    assert.deepEqual(asked, [1]);
    // The very same picture, made brighter as xTool Studio's.
    assert.deepEqual(there.codec.kept.at(-1), here.codec.kept.at(-1));
  });

  it("moves nothing where the user says no", async () => {
    const { o1, printer } = printerOn();
    assert.equal(await printer.scanBoard(async () => false), null);
    assert.deepEqual(urls(o1), [
      PERIPHERALS,
      SCAN_PATHS.sync,
      SCAN_PATHS.config,
    ]);
  });

  it("looks at the lid and the board once more after the answer, and asks anew for another board", async () => {
    /** An O1 whose lid or board changes while the user is asked for the first time. */
    const changing = (change: Json) => {
      let answers = 0;
      return printerOn(
        { pallet: 1 },
        {
          link: (o1) => ({
            connect: (token) => o1.connect(token),
            close: () => o1.close(),
            request: async (method, url, options) => {
              const said = await o1.request(method, url, options);
              if (url !== PERIPHERALS) {
                return said;
              }
              answers += 1;
              return answers > 1 ? { ...said, ...change } : said;
            },
            nextEvent: (path, timeout, matches) =>
              o1.nextEvent(path, timeout, matches),
            download: (type, name) => o1.download(type, name),
          }),
        },
      );
    };
    const open = changing({ lid: true });
    await assert.rejects(
      open.printer.scanBoard(async () => true),
      (error: LaserError) => error.problem === "lid-open",
    );
    assert.equal(urls(open.o1).includes(SCAN_PATHS.measureStart), false);
    // The small board in place of the large one: the user is asked for it too, and
    // here says no.
    const other = changing({ pallet: 2 });
    const asked: string[] = [];
    const scan = await other.printer.scanBoard(async (board) => {
      asked.push(board);
      return asked.length === 1;
    });
    assert.equal(scan, null);
    assert.deepEqual(asked, ["o1", "o1-small"]);
    assert.equal(urls(other.o1).includes(SCAN_PATHS.measureStart), false);
  });

  it("refuses an open lid, a board that it doesn't scan, an O1 that works, and one not paired", async () => {
    const refused = async (
      setup: ReturnType<typeof printerOn>,
      problem: string,
      why: RegExp,
    ) => {
      let asked = false;
      await assert.rejects(
        setup.printer.scanBoard(async () => {
          asked = true;
          return true;
        }),
        (error: LaserError) =>
          error.problem === problem && why.test(error.message),
      );
      assert.equal(asked, false);
    };
    await refused(
      printerOn({ lid: true }),
      "lid-open",
      /lid of the O1 is open/,
    );
    await refused(
      printerOn({ pallet: 3 }),
      "wrong-board",
      /large or its small board/,
    );
    await refused(printerOn({ mode: "WorkPlay" }), "busy", /busy/);
    await refused(
      printerOn({}, { paired: false }),
      "pairing",
      /No O1 is paired/,
    );
  });

  it("refuses a calibration that isn't JSON, and strips that aren't pictures", async () => {
    const garbled = printerOn(
      {},
      {
        link: (o1) => ({
          connect: (token) => o1.connect(token),
          close: () => o1.close(),
          request: (method, url, options) => o1.request(method, url, options),
          nextEvent: (path, timeout, matches) =>
            o1.nextEvent(path, timeout, matches),
          download: async (type, name) =>
            name === CALIBRATION_FILE
              ? new Uint8Array([0x7b])
              : o1.download(type, name),
        }),
      },
    );
    await assert.rejects(
      garbled.printer.scanBoard(async () => true),
      (error: LaserError) =>
        error.problem === "transfer" && /calibrate it/.test(error.message),
    );
    const blurred = printerOn({}, { decode: () => null });
    await assert.rejects(
      blurred.printer.scanBoard(async () => true),
      (error: LaserError) =>
        error.problem === "transfer" &&
        /no pictures that Promptline stitches/.test(error.message),
    );
    // A geometry without an inverse stitches nothing either.
    const flat = printerOn(
      {},
      {
        link: (o1) => ({
          connect: (token) => o1.connect(token),
          close: () => o1.close(),
          request: (method, url, options) => o1.request(method, url, options),
          nextEvent: (path, timeout, matches) =>
            o1.nextEvent(path, timeout, matches),
          download: async (type, name) => {
            if (name !== CALIBRATION_FILE) {
              return o1.download(type, name);
            }
            const calibration = standInCalibration(RESOLUTION) as {
              roi: Json[];
            };
            (calibration.roi[1] as Json).perspectiveMatrix = [
              0, 0, 0, 0, 0, 0, 0, 0, 0,
            ];
            return new TextEncoder().encode(JSON.stringify(calibration));
          },
        }),
      },
    );
    await assert.rejects(
      flat.printer.scanBoard(async () => true),
      /no pictures that Promptline stitches/,
    );
  });

  it("takes xTool Studio's scan as the last only where it is newer than the O1's own", async () => {
    const { printer, setStudio, clock, codec } = printerOn();
    const own = (await printer.scanBoard(async () => true)) as BoardScan;
    // A scan of Studio of the large board, at 10 pixels per mm with its margin of 5 mm.
    const width = 340;
    const height = 430;
    const picture: Rgba = {
      data: new Uint8ClampedArray(width * height * 4).fill(90),
      width,
      height,
    };
    const bytes = codec.jpeg(picture);
    let reads = 0;
    const read = () => {
      reads += 1;
      return bytes;
    };
    setStudio({ read, taken: new Date(clock.now() - 60_000) });
    assert.equal(await printer.lastScan(), own);
    setStudio({ read, taken: new Date(clock.now()) });
    assert.equal(await printer.lastScan(), own);
    // Studio's older scans were looked at by their time alone.
    assert.equal(reads, 0);
    setStudio({ read, taken: new Date(clock.now() + 60_000) });
    const studio = await printer.lastScan();
    assert.notEqual(studio, own);
    assert.equal(
      studio.photo.taken,
      new Date(clock.now() + 60_000).toISOString(),
    );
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

describe("the window's scan of the O1's board", () => {
  it("asks the user with the board, says each step, and lays the scan under the drawing as one step", async () => {
    const { printer } = printerOn();
    const { ipc, invoke, sent } = fakeIpc();
    const history = new History(createDocument());
    const asked: unknown[] = [];
    printerHandlers(
      ipc,
      printer,
      history,
      () => {},
      () => 0,
      undefined,
      async (move) => {
        asked.push(move);
        return true;
      },
    );
    const answer = (await invoke("printer-start-scan")) as {
      ok: boolean;
      value: { board: string; pieces: unknown[] };
    };
    assert.equal(answer.ok, true);
    assert.equal(answer.value.board, "o1-small");
    assert.equal(answer.value.pieces.length, 1);
    assert.deepEqual(asked, [{ kind: "o1-scan", board: "o1-small" }]);
    assert.deepEqual(sent[0], [
      "scan-progress",
      "o1",
      { step: "check", done: 0, of: 1 },
    ]);
    assert.deepEqual(sent.at(-1), ["scan-progress", "o1", null]);
    assert.equal(history.steps.at(-1)?.label, "Scan the O1's board");
    assert.deepEqual(history.document.artboard, {
      width: 330,
      height: 122,
      machine: "o1-small",
    });
  });

  it("changes nothing where no one agreed, and says why a scan failed", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const history = new History(createDocument());
    printerHandlers(ipc, printerOn().printer, history, () => {});
    assert.deepEqual(await invoke("printer-start-scan"), {
      ok: true,
      value: null,
    });
    assert.equal(history.steps.length, 0);
    assert.deepEqual(sent.at(-1), ["scan-progress", "o1", null]);
    const lid = fakeIpc();
    printerHandlers(
      lid.ipc,
      printerOn({ lid: true }).printer,
      history,
      () => {},
    );
    assert.deepEqual(await lid.invoke("printer-start-scan"), {
      ok: false,
      problem: "lid-open",
      message: "The lid of the O1 is open: close it first.",
    });
    assert.deepEqual(lid.sent.at(-1), ["scan-progress", "o1", null]);
  });
});
