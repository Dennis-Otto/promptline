import assert from "node:assert/strict";
import { mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { boardScanOperations, printerHandlers } from "../src/main/o1/ipc.ts";
import {
  type BoardScan,
  O1_CODE,
  PERIPHERALS,
  Printer,
  type PrinterRecord,
  type StudioScan,
} from "../src/main/o1/printer.ts";
import { studioRoot, studioScan } from "../src/main/o1/studio.ts";
import type { Udp } from "../src/main/x1/discovery.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import { type LaserError, X1Link } from "../src/main/x1/link.ts";
import {
  BOARD_MARGIN,
  boardColour,
  boardCrop,
  boardOf,
  boardScale,
} from "../src/shared/camera/board.ts";
import { foundAgain, onBoard } from "../src/shared/camera/found.ts";
import type { Rgba } from "../src/shared/camera/lens.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";
import { tempFolder } from "./temp.ts";
import { FakeClock, FakeX1, settle } from "./x1-fakes.ts";

/**
 * A scan of a board as xTool Studio keeps it, at 2 pixels per mm: the board's grey, 5 mm
 * of dark beyond it, and a white sheet on it where one is given, in mm from its corner.
 */
function boardPicture(
  height: number,
  sheet?: { x: number; y: number; width: number; height: number },
): Rgba {
  const width = (330 + 2 * BOARD_MARGIN) * SCALE;
  const tall = (height + 2 * BOARD_MARGIN) * SCALE;
  const data = new Uint8ClampedArray(width * tall * 4);
  for (let y = 0; y < tall; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [u, v] = [x / SCALE - BOARD_MARGIN, y / SCALE - BOARD_MARGIN];
      const onBoard = u >= 0 && v >= 0 && u < 330 && v < height;
      const onSheet =
        sheet &&
        u >= sheet.x &&
        v >= sheet.y &&
        u < sheet.x + sheet.width &&
        v < sheet.y + sheet.height;
      const grey = onSheet ? 235 : onBoard ? 84 : 20;
      data.set([grey, grey, grey, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height: tall };
}

const SCALE = 2;

const UNPAIRED_STATUS = {
  paired: false,
  ip: null,
  name: null,
  serial: null,
  busy: false,
};

const PAIRED: PrinterRecord = {
  ip: "192.0.2.20",
  name: "xTool O1",
  serial: "O1-SERIAL",
  token: "token-1",
  fingerprint: "AA:BB",
};

/** A printer service on a fake O1, which speaks as the X1 does, its record in memory. */
function service(record: PrinterRecord | null = null) {
  const o1 = new FakeX1();
  const clock = new FakeClock();
  let kept = record;
  const links: [string, string | null][] = [];
  const pictures = new Map<number, Rgba>();
  const encoded: Rgba[] = [];
  let scan: StudioScan | null = null;
  const asked: (string | null)[] = [];
  let udp: Udp = {
    send: () => undefined,
    listen: () => undefined,
    close: () => undefined,
  };
  const printer = new Printer({
    link: (ip, pinned) => {
      links.push([ip, pinned]);
      return {
        link: new X1Link((channel) => o1.open(channel), clock, "UTC"),
        fingerprint: () => "AA:BB",
      };
    },
    udp: () => udp,
    clock,
    store: {
      read: () => kept,
      write: (next) => {
        kept = next;
      },
    },
    codec: {
      decode: (bytes) => pictures.get(bytes[0] as number) ?? null,
      jpeg: (image) => {
        encoded.push(image);
        return new Uint8Array([0xff, 0xd8, 0xff]);
      },
    },
    studioScan: (serial) => {
      asked.push(serial);
      return scan;
    },
  });
  return {
    o1,
    clock,
    printer,
    links,
    pictures,
    encoded,
    asked,
    kept: () => kept,
    setScan: (next: StudioScan | null) => {
      scan = next;
    },
    setUdp: (next: Udp) => {
      udp = next;
    },
  };
}

const problem = (kind: string) => (error: unknown) =>
  (error as LaserError).problem === kind;

describe("a scan of the O1's board", () => {
  it("is cut to the board, which its height tells, and finds the sheet on it without the board's grey", () => {
    const large = boardPicture(420);
    const small = boardPicture(122, { x: 132, y: 26, width: 50, height: 70 });
    assert.equal(boardScale(small), SCALE);
    assert.equal(boardOf(large), "o1");
    assert.equal(boardOf(small), "o1-small");
    // At 10 pixels per mm, as xTool Studio keeps it.
    assert.equal(boardOf({ width: 3400, height: 4300 }), "o1");
    assert.equal(boardOf({ width: 3400, height: 1320 }), "o1-small");
    const cut = boardCrop(small) as Rgba;
    assert.deepEqual([cut.width, cut.height], [660, 244]);
    assert.deepEqual(boardColour(cut, SCALE), [84, 84, 84]);
    assert.equal(boardCrop({ ...small, height: 8 }), null);
    const found = onBoard(cut, SCALE);
    assert.equal(found.pieces.length, 1);
    const box = found.pieces[0]?.box;
    assert.deepEqual(
      [box?.x, box?.y, box?.width, box?.height].map((each) =>
        Math.round(each ?? 0),
      ),
      [132, 26, 50, 70],
    );
    // The bare board is no material.
    assert.equal(onBoard(boardCrop(large) as Rgba, SCALE).pieces.length, 0);
    // Found again from the photo under the drawing, where it lies.
    const again = foundAgain(
      {
        src: "data:,",
        x: 10,
        y: 20,
        width: 330,
        height: 122,
        taken: "2026-12-12T10:00:00.000Z",
        camera: "board",
        thickness: 0,
      },
      () => cut,
      { width: 330, height: 122 },
    );
    assert.equal(again?.pieces[0]?.box.x, (box?.x ?? 0) + 10);
  });
});

describe("the O1 of the user", () => {
  it("pairs by its button, keeps it, and forgets it", async () => {
    const { printer, kept, links } = service();
    assert.deepEqual(printer.status(), UNPAIRED_STATUS);
    let pressed = 0;
    const status = await printer.pair(
      { ip: "192.0.2.20", name: "xTool O1", serial: "O1-SERIAL" },
      () => (pressed += 1),
    );
    assert.equal(pressed, 1);
    assert.deepEqual(status, {
      paired: true,
      ip: "192.0.2.20",
      name: "xTool O1",
      serial: "O1-SERIAL",
      busy: false,
    });
    assert.deepEqual(kept(), PAIRED);
    assert.deepEqual(links, [["192.0.2.20", null]]);
    printer.forget();
    assert.deepEqual(printer.status(), UNPAIRED_STATUS);
  });

  it("finds O1s, and passes over other devices", async () => {
    const { printer, setUdp, clock } = service();
    const { createCipheriv, createDecipheriv, randomBytes } = await import(
      "node:crypto"
    );
    let listener: ((bytes: Uint8Array, from: string) => void) | null = null;
    setUdp({
      send: (bytes) => {
        const decipher = createDecipheriv(
          "aes-256-cbc",
          Buffer.from("makeblockmakeblockmakeblock-2025"),
          bytes.subarray(0, 16),
        );
        const id = JSON.parse(
          Buffer.concat([
            decipher.update(bytes.subarray(16)),
            decipher.final(),
          ]).toString(),
        ).data.requestId;
        for (const code of [O1_CODE, "JS001", ""]) {
          const iv = randomBytes(16);
          const cipher = createCipheriv(
            "aes-256-cbc",
            Buffer.from("makeblocsdbfjssjkkejqbcsdjfbqlla"),
            iv,
          );
          const answer = {
            type: "deviceFind",
            method: "response",
            data: { requestId: id, deviceSn: code || "none", deviceCode: code },
          };
          listener?.(
            Buffer.concat([
              iv,
              cipher.update(JSON.stringify(answer)),
              cipher.final(),
            ]),
            "192.0.2.20",
          );
        }
      },
      listen: (message) => {
        listener = message;
      },
      close: () => undefined,
    });
    const finding = printer.discover(["192.0.2.20"]);
    await settle();
    clock.fire(2500);
    const found = await finding;
    assert.deepEqual(
      found.map((each) => each.serial),
      [O1_CODE],
    );
  });

  it("reads the board that lies in it, and nothing else of it moves", async () => {
    const { printer, o1, kept } = service(PAIRED);
    for (const [pallet, board] of [
      [1, "o1"],
      [2, "o1-small"],
      [3, null],
      [0, null],
    ] as const) {
      o1.answers.set(PERIPHERALS, {
        code: 0,
        data: { doors: [], filter: 0, lid: 0, pallet },
      });
      assert.equal(await printer.board(), board);
    }
    // Only the pairing and the status were asked for.
    assert.deepEqual(
      [...new Set(o1.requests.map((request) => request.url))].sort(),
      ["/v1/user/parity", PERIPHERALS].sort(),
    );
    // A token that the O1 issues anew is kept.
    o1.token = "token-2";
    o1.answers.set("/v1/user/parity", {
      code: 0,
      data: { token: "token-2", sessionToken: "session-2" },
    });
    await printer.board();
    assert.equal(kept()?.token, "token-2");
    // Forgotten while the O1 issues it, the O1 stays forgotten.
    const forgetting = service(PAIRED);
    forgetting.o1.answers.set(PERIPHERALS, { code: 0, data: { pallet: 1 } });
    forgetting.o1.answers.set("/v1/user/parity", () => {
      forgetting.printer.forget();
      return { code: 0, data: { token: "token-2", sessionToken: "session-2" } };
    });
    await forgetting.printer.board();
    assert.equal(forgetting.kept(), null);
    // One request at a time.
    const first = printer.board();
    await assert.rejects(printer.board(), problem("refused"));
    await first;
    assert.equal(printer.status().busy, false);
    // Not paired: it asks to pair.
    printer.forget();
    await assert.rejects(printer.board(), problem("pairing"));
  });

  it("fetches xTool Studio's last scan of its board, paired or not, cut to the board with the material on it", async () => {
    const { printer, pictures, setScan, asked, encoded } = service();
    await assert.rejects(() => printer.lastScan(), problem("no-scan"));
    assert.deepEqual(asked, [null]);
    let reads = 0;
    setScan({
      read: () => {
        reads += 1;
        return new Uint8Array([7]);
      },
      taken: new Date("2026-12-12T10:00:00Z"),
    });
    await assert.rejects(() => printer.lastScan(), problem("transfer"));
    pictures.set(7, { ...boardPicture(122), height: 8 });
    await assert.rejects(() => printer.lastScan(), problem("transfer"));
    pictures.set(
      7,
      boardPicture(122, { x: 132, y: 26, width: 50, height: 70 }),
    );
    const scan = await printer.lastScan();
    assert.equal(scan.board, "o1-small");
    assert.deepEqual(scan.photo, {
      src: "data:image/jpeg;base64,/9j/",
      x: 0,
      y: 0,
      width: 330,
      height: 122,
      taken: "2026-12-12T10:00:00.000Z",
      camera: "board",
      thickness: 0,
    });
    assert.equal(scan.pieces.length, 1);
    assert.equal(scan.zone.length, 1);
    assert.equal(scan.blanks?.length, 1);
    assert.equal(typeof scan.time, "number");
    // The same scan of Studio again takes no new search, and isn't read again.
    assert.equal(reads, 3);
    assert.equal(await printer.lastScan(), scan);
    assert.equal(reads, 3);
    assert.deepEqual([encoded[0]?.width, encoded[0]?.height], [660, 244]);
    assert.equal(printer.picture(scan.photo.src), null);
    assert.equal(printer.picture("no data URL"), null);
    // Paired, it asks xTool Studio for the scans of the O1 of its serial number.
    const paired = service(PAIRED);
    paired.setScan({ read: () => new Uint8Array([1]), taken: new Date(0) });
    paired.pictures.set(1, boardPicture(420));
    assert.equal((await paired.printer.lastScan()).board, "o1");
    assert.deepEqual(paired.asked, ["O1-SERIAL"]);
    // One that Studio took away, or still writes, says to try again.
    paired.setScan({
      read: () => {
        throw new Error("EBUSY");
      },
      taken: new Date(1),
    });
    await assert.rejects(() => paired.printer.lastScan(), problem("transfer"));
  });
});

describe("xTool Studio's scans of the O1's board", () => {
  it("lie in its folder of the user's app data, on macOS in Application Support", () => {
    assert.equal(
      studioRoot("darwin", "/Users/a", undefined),
      path.join(
        "/Users/a",
        "Library",
        "Application Support",
        "xTool Studio",
        "atomm",
      ),
    );
    assert.equal(
      studioRoot("win32", "C:/Users/a", "C:/Users/a/AppData/Roaming"),
      path.join("C:/Users/a/AppData/Roaming", "xTool Studio", "atomm"),
    );
    assert.equal(
      studioRoot("win32", "C:/Users/a", undefined),
      path.join("C:/Users/a", "AppData", "Roaming", "xTool Studio", "atomm"),
    );
  });

  it("are the newest that Studio showed, of the O1 of a serial number where it has one", () => {
    const root = tempFolder("promptline-studio-");
    try {
      assert.equal(studioScan(root, null), null);
      const shown = (
        serial: string,
        board: string,
        step: string,
        seconds: number,
        bytes: number,
      ) => {
        const folder = path.join(
          root,
          "DT002",
          "diagnostic",
          serial,
          "backup",
          "board-background",
          board,
          "UV_PRINT",
          step,
          "output",
        );
        mkdirSync(folder, { recursive: true });
        const file = path.join(folder, "1.jpeg");
        writeFileSync(file, new Uint8Array([bytes]));
        utimesSync(file, seconds, seconds);
      };
      shown("A", "small-board", "02_UV_PRINT_getACBSImage", 1000, 1);
      shown("A", "large-board", "02_UV_PRINT_getACBSImage", 3000, 2);
      shown("B", "small-board", "02_UV_PRINT_getACBSImage", 2000, 3);
      // The stitching before it, which Studio doesn't show.
      shown("B", "small-board", "01_UV_PRINT_imgStitching", 9000, 4);
      // A step without its output.
      mkdirSync(
        path.join(
          root,
          "DT002/diagnostic/B/backup/board-background/large-board/UV_PRINT/02_UV_PRINT_getACBSImage",
        ),
        { recursive: true },
      );
      const newest = studioScan(root, null);
      assert.deepEqual([...(newest?.read() ?? [])], [2]);
      assert.equal(newest?.taken.getTime(), 3_000_000);
      assert.deepEqual([...(studioScan(root, "B")?.read() ?? [])], [3]);
      // An O1 that Studio keeps nothing of: the newest of any.
      assert.deepEqual([...(studioScan(root, "C")?.read() ?? [])], [2]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

/** ipcMain as a map of its handlers, each called with an event whose sender records. */
function fakeIpc() {
  const handlers = new Map<
    string,
    (event: unknown, ...args: unknown[]) => unknown
  >();
  const sent: unknown[] = [];
  const ipc: LaserIpc = {
    handle: (channel, run) => {
      handlers.set(channel, run as never);
    },
  };
  const invoke = (channel: string, ...args: unknown[]) =>
    Promise.resolve(
      handlers.get(channel)?.(
        { sender: { send: (name: string) => sent.push(name) } },
        ...args,
      ),
    );
  return { ipc, invoke, sent };
}

describe("the calls of the window to the O1", () => {
  const scanOf = (board: BoardScan["board"]): BoardScan => ({
    photo: {
      src: "data:image/jpeg;base64,/9j/",
      x: 0,
      y: 0,
      width: 330,
      height: board === "o1" ? 420 : 122,
      taken: "2026-12-12T10:00:00.000Z",
      camera: "board",
      thickness: 0,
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
    outlines: { pieces: [], holders: [] },
    board,
  });

  it("put the scan under the drawing as one step, the artboard its board, and answer each call", async () => {
    const { ipc, invoke, sent } = fakeIpc();
    const history = new History(createDocument());
    const changes: unknown[] = [];
    let board: "o1" | "o1-small" | null = "o1-small";
    let scan = scanOf("o1-small");
    printerHandlers(
      ipc,
      {
        status: () => UNPAIRED_STATUS,
        discover: async () => [],
        pair: async (_chosen, button) => {
          button();
          return { ...UNPAIRED_STATUS, paired: true };
        },
        forget: () => undefined,
        board: async () => board,
        lastScan: async () => scan,
        picture: () => null,
        scanBoard: async () => null,
      },
      history,
      (document) => changes.push(document),
    );
    assert.deepEqual(await invoke("printer-status"), UNPAIRED_STATUS);
    assert.deepEqual(await invoke("printer-discover", ["192.0.2.20"]), {
      ok: true,
      value: [],
    });
    assert.deepEqual(
      await invoke("printer-pair", { ip: "192.0.2.20", name: "", serial: "" }),
      { ok: true, value: { ...UNPAIRED_STATUS, paired: true } },
    );
    assert.deepEqual(sent, ["printer-button"]);
    assert.deepEqual(await invoke("printer-forget"), UNPAIRED_STATUS);
    assert.deepEqual(await invoke("printer-board"), {
      ok: true,
      value: "o1-small",
    });
    board = null;
    assert.deepEqual(await invoke("printer-board"), { ok: true, value: null });
    assert.deepEqual(await invoke("printer-scan"), {
      ok: true,
      value: {
        width: 330,
        height: 122,
        taken: "2026-12-12T10:00:00.000Z",
        pieces: [],
        loops: 1,
        area: 1000,
        board: "o1-small",
        unsure: 0,
      },
    });
    assert.equal(changes.length, 1);
    const { document } = history;
    assert.deepEqual(document.artboard, {
      width: 330,
      height: 122,
      machine: "o1-small",
    });
    assert.equal(document.bed?.photo?.camera, "board");
    assert.equal(history.steps.length, 1);
    // On that board already, only the scan changes.
    scan = { ...scanOf("o1-small"), zone: [] };
    assert.deepEqual(
      boardScanOperations(document, scan, 0).map((each) => each.type),
      ["set-bed"],
    );
    assert.deepEqual(
      boardScanOperations(document, scanOf("o1"), 0).map((each) => each.type),
      ["set-artboard", "set-bed"],
    );
    // A call that fails says why.
    const failing = fakeIpc();
    printerHandlers(
      failing.ipc,
      {
        status: () => UNPAIRED_STATUS,
        discover: async () => [],
        pair: async () => UNPAIRED_STATUS,
        forget: () => undefined,
        board: async () => null,
        scanBoard: async () => null,
        lastScan: async () => {
          throw Object.assign(new Error("none"), { problem: "no-scan" });
        },
        picture: () => null,
      },
      history,
      () => undefined,
    );
    const answer = (await failing.invoke("printer-scan")) as { ok: boolean };
    assert.equal(answer.ok, false);
  });
});
