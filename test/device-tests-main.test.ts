// What the main process keeps of the guided test of the devices: the results, the photos
// kept with them, the test under way and its drawing, and the calls of the window.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  type DeviceTestHost,
  DeviceTests,
  deviceTestHandlers,
  keptOf,
  saveReport,
  searched,
  type TestedDevice,
} from "../src/main/device-tests.ts";
import type { FoundLaser } from "../src/main/x1/discovery.ts";
import type { LaserIpc } from "../src/main/x1/ipc.ts";
import type { LaserStatus } from "../src/main/x1/laser.ts";
import { DEVICE_TESTS } from "../src/shared/device-test-list.ts";
import type {
  DeviceTestsState,
  TestAction,
} from "../src/shared/device-tests.ts";
import { createDocument, type Document } from "../src/shared/document/model.ts";
import { tempFolder } from "./temp.ts";

const status = (more: Partial<LaserStatus> = {}): LaserStatus => ({
  paired: true,
  ip: "192.0.2.41",
  name: "X1",
  serial: "SN0041XYZ",
  busy: false,
  ...more,
});
const found = (more: Partial<FoundLaser> = {}): FoundLaser => ({
  ip: "192.0.2.41",
  name: "X1",
  serial: "SN0041XYZ",
  firmware: "40.51.1",
  code: "JS001",
  ...more,
});
/** A drawing with a photo of the bed, or without. */
const drawing = (src?: string): Document => ({
  ...createDocument({ width: 615, height: 320 }),
  ...(src
    ? {
        bed: {
          shown: true,
          kept: false,
          photo: {
            src,
            x: 0,
            y: 0,
            width: 615,
            height: 320,
            taken: "2026-12-22T10:00:00.000Z",
            camera: "far" as const,
            thickness: 3,
          },
        },
      }
    : {}),
});
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 1]).toString("base64")}`;
const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 2]).toString("base64")}`;

/** The tests in a folder, or in memory, with tabs of its own and what it told the window. */
function made(more: Partial<DeviceTestHost> = {}) {
  const tabs = { active: 1, ids: [1] };
  const told: DeviceTestsState[] = [];
  const opened: string[] = [];
  const saved: number[] = [];
  const state = { document: drawing() };
  const host: DeviceTestHost = {
    folder: null,
    app: "1.49.0",
    locale: () => "en",
    devices: {},
    document: () => state.document,
    tabs: () => tabs,
    selectTab: (id) => {
      tabs.active = id;
      return true;
    },
    putAway: (id) => {
      const away = !saved.includes(id);
      if (away) {
        tabs.ids = tabs.ids.filter((each) => each !== id);
      }
      return away;
    },
    openDrawing: async (_document, name) => {
      opened.push(name);
      tabs.active = Math.max(...tabs.ids) + 1;
      tabs.ids.push(tabs.active);
      return true;
    },
    draw: async () => drawing(),
    changed: (each) => told.push(each),
    now: () => new Date("2026-12-22T10:00:00.000Z"),
    ...more,
  };
  const tests = new DeviceTests(host);
  return { tests, tabs, told, opened, saved, state, host };
}
/** Answers each step of the test under way with Works, up to its end. */
function pass(tests: DeviceTests, test: string) {
  tests.act({ do: "show", test });
  for (;;) {
    const { now, results } = tests.state();
    if (results[test] || now?.test !== test) {
      return;
    }
    tests.act({ do: "answer", answer: "works" });
  }
}

describe("the results of the tests of the devices", () => {
  it("come to a folder of their own, with the photo that the user kept, and go on there after a restart", () => {
    const folder = path.join(tempFolder("device-tests-"), "device-tests");
    const { tests, state, told, host } = made({ folder });
    assert.equal(tests.state().shows, null);
    assert.equal(existsSync(folder), false);
    tests.act({ do: "show", test: "x1-photo" });
    assert.deepEqual(tests.state().now, {
      test: "x1-photo",
      step: 0,
      note: "",
      said: [],
    });
    tests.act({ do: "answer", answer: "next" });
    tests.act({ do: "answer", answer: "next" });
    tests.act({ do: "said", text: "Nothing found", failed: true });
    tests.act({ do: "said", text: "1 piece found", failed: false });
    tests.act({ do: "answer", answer: "works", note: "  Line is true " });
    assert.equal(tests.state().now?.note, "Line is true");
    state.document = drawing(JPEG);
    tests.act({ do: "answer", answer: "works", photo: true });
    const { results, now } = tests.state();
    assert.deepEqual(results["x1-photo"], {
      answer: "works",
      step: 3,
      note: "Line is true",
      said: [{ step: 2, text: "1 piece found", failed: false }],
      app: "1.49.0",
      firmware: {},
      at: "2026-12-22T10:00:00.000Z",
      photo: true,
    });
    assert.deepEqual(readdirSync(folder).sort(), [
      "results.json",
      "x1-photo.jpg",
    ]);
    assert.deepEqual([...(tests.photo("x1-photo") ?? [])], [0xff, 0xd8, 1]);
    assert.equal(now?.test, "x1-live");
    assert.equal(told.at(-1)?.now?.test, "x1-live");
    // Another day: the same results, and the test under way where it was.
    const again = new DeviceTests(host);
    assert.deepEqual(again.state().results, results);
    assert.deepEqual(again.state().now, now);
    assert.equal(again.state().shows, null);
    // Made again with a PNG, the photo of before goes; without one, none is kept.
    state.document = drawing(PNG);
    // A slip: the result taken back leaves the test open, and its photo goes.
    again.act({ do: "forget", test: "x1-photo" });
    assert.equal(again.state().results["x1-photo"], undefined);
    assert.deepEqual(readdirSync(folder), ["results.json"]);
    again.act({ do: "forget", test: "x1-photo" });
    again.act({ do: "show", test: "x1-photo" });
    again.act({ do: "answer", answer: "fails", photo: true });
    assert.deepEqual(readdirSync(folder).sort(), [
      "results.json",
      "x1-photo.png",
    ]);
    assert.deepEqual([...(again.photo("x1-photo") ?? [])], [0x89, 0x50, 2]);
    rmSync(path.join(folder, "x1-photo.png"));
    assert.equal(again.photo("x1-photo"), null);
    again.act({ do: "show", test: "x1-photo" });
    again.act({ do: "answer", answer: "fails" });
    assert.equal(again.state().results["x1-photo"]?.photo, false);
    assert.equal(again.photo("x1-photo"), null);
  });

  it("stay in memory without a folder, and take no photo that is none", () => {
    const { tests, state } = made();
    state.document = drawing(PNG);
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({ do: "answer", answer: "fails", photo: true });
    assert.deepEqual([...(tests.photo("x1-photo") ?? [])], [0x89, 0x50, 2]);
    state.document = drawing("data:text/plain,hello");
    tests.act({ do: "show", test: "x1-live" });
    tests.act({ do: "answer", answer: "fails", photo: true });
    assert.equal(tests.state().results["x1-live"]?.photo, false);
    assert.equal(tests.photo("nothing"), null);
  });

  it("carry the time of the answer", () => {
    const { host } = made();
    const { now: _now, ...rest } = host;
    const tests = new DeviceTests(rest);
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({ do: "answer", answer: "fails" });
    const at = Date.parse(tests.state().results["x1-photo"]?.at ?? "");
    assert.ok(Math.abs(Date.now() - at) < 60_000);
  });

  it("leave a test done before as it was where the user skips it as they make it again", () => {
    const { tests } = made();
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({ do: "answer", answer: "skipped" });
    assert.equal(tests.state().results["x1-photo"]?.answer, "skipped");
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({ do: "answer", answer: "fails" });
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({ do: "answer", answer: "skipped" });
    assert.equal(tests.state().results["x1-photo"]?.answer, "fails");
  });

  it("end on the list once every test is answered, and take no answer then", () => {
    const { tests } = made();
    tests.act({ do: "devices", devices: ["x1", "nothing"] as never });
    assert.deepEqual(tests.state().devices, ["x1"]);
    tests.act({ do: "devices", devices: [] });
    assert.deepEqual(tests.state().devices, ["x1"]);
    for (const { id, devices } of DEVICE_TESTS) {
      if (devices.join() === "x1") {
        pass(tests, id);
      }
    }
    assert.equal(tests.state().now, null);
    assert.equal(tests.state().shows, "list");
    assert.equal(tests.state().marks["x1-height"]?.state, "works");
    const { results } = tests.state();
    tests.act({ do: "answer", answer: "works" });
    tests.act({ do: "said", text: "late", failed: false });
    tests.act({ do: "show" });
    assert.deepEqual(tests.state().results, results);
  });

  it("read their file with care: what isn't a result, or of a test that is gone, stays out", () => {
    const at = "2026-12-22T10:00:00.000Z";
    const kept = keptOf({
      results: {
        "x1-photo": {
          answer: "works",
          step: 3,
          at,
          note: 5,
          said: [{ step: 1, text: "Hello" }, { step: "x" }, null],
          firmware: { x1: "1.2", z9: "3", c1: 4 },
          app: 1,
          photo: "yes",
        },
        "x1-live": { answer: "works", step: 1, at: "never" },
        "x1-height": { answer: "maybe", step: 1, at },
        gone: { answer: "works", step: 1, at },
      },
      now: { test: "x1-photo", step: 99.5, note: 1, said: "no" },
      devices: ["o1", "x1", "zz"],
    });
    assert.deepEqual(kept, {
      results: {
        "x1-photo": {
          answer: "works",
          step: 3,
          note: "",
          said: [{ step: 1, text: "Hello", failed: false }],
          app: "",
          firmware: { x1: "1.2" },
          at,
          photo: false,
        },
      },
      now: { test: "x1-photo", step: 3, note: "", said: [] },
      devices: ["x1", "o1"],
    });
    assert.deepEqual(keptOf(null), {
      results: {},
      now: null,
      devices: ["x1", "c1", "o1"],
    });
    assert.equal(keptOf({ now: { test: "gone", step: 1 } }).now, null);
    assert.deepEqual(
      keptOf({
        results: {
          "x1-photo": { answer: "works", step: 1, at, note: "Fine", app: "2" },
        },
        now: { test: "x1-photo", step: 1, note: "Half", said: [] },
      }).now?.note,
      "Half",
    );
    // A file that is no JSON is put aside, and the tests start anew.
    const folder = tempFolder("device-tests-");
    writeFileSync(path.join(folder, "results.json"), "{");
    assert.deepEqual(made({ folder }).tests.state().results, {});
  });
});

describe("the guide of the tests in the app", () => {
  it("asks the network once for the firmware of the devices that say it, and keeps it with their results", async () => {
    let asked = 0;
    const x1: TestedDevice = {
      status: () => status(),
      discover: async () => {
        asked += 1;
        return [found({ serial: "another", firmware: "1" }), found()];
      },
    };
    const { tests } = made({
      devices: {
        x1,
        o1: {
          status: () => status({ serial: null }),
          discover: async () => [found({ serial: "", firmware: "7.1" })],
        },
        c1: {
          status: () => status({ ip: "192.0.2.42", serial: "C1" }),
          discover: () => Promise.reject(new Error("no network")),
        },
      },
    });
    tests.act({ do: "list" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    tests.act({ do: "list" });
    assert.equal(asked, 1);
    tests.act({ do: "show", test: "o1-parts" });
    tests.act({ do: "answer", answer: "fails" });
    assert.deepEqual(tests.state().results["o1-parts"]?.firmware, {
      x1: "40.51.1",
      o1: "7.1",
    });
    // Its report names neither the serial numbers nor the addresses.
    tests.act({ do: "show", test: "x1-photo" });
    tests.act({
      do: "answer",
      answer: "fails",
      note: "SN0041XYZ at 192.0.2.41",
    });
    const report = tests.report();
    assert.match(report, /X1 40\.51\.1/);
    assert.doesNotMatch(report, /SN0041XYZ|192\.0\.2/);
    // One that isn't paired is not asked.
    const { tests: none } = made({
      devices: {
        x1: { status: () => status({ paired: false }), discover: x1.discover },
      },
    });
    none.act({ do: "list" });
    assert.equal(asked, 1);
    assert.match(none.report(), /^0 of \d+ tests done$/m);
  });

  it("searches a device at the address of its pairing as well", async () => {
    const addresses: (readonly string[] | undefined)[] = [];
    let ip: string | null = "192.0.2.41";
    const device = searched({
      status: () => status({ ip }),
      discover: async (given) => {
        addresses.push(given);
        return [];
      },
    });
    await device.discover();
    ip = null;
    await device.discover();
    assert.equal(device.status().ip, null);
    assert.deepEqual(addresses, [["192.0.2.41"], []]);
  });

  it("brings the drawing of a test to the front: the one that shows, another tab, or a new one", async () => {
    const { tests, tabs, opened, saved } = made({ locale: () => "de" });
    assert.equal(await tests.open(), false);
    tests.act({ do: "show", test: "x1-photo" });
    assert.equal(tests.state().drawing, false);
    assert.equal(await tests.open(), true);
    assert.equal(tests.state().drawing, true);
    assert.equal(await tests.open(), true);
    assert.deepEqual(opened, ["Test – X1"]);
    // A drawing of a test of its own is named after it, and the one before gives way,
    // but for one that the user saved.
    saved.push(tabs.active);
    tests.act({ do: "show", test: "c1-stickers" });
    assert.equal(tests.state().drawing, false);
    await tests.open();
    assert.deepEqual(opened, ["Test – X1", "Test – Stickerbogen"]);
    assert.deepEqual(tabs.ids, [1, 2, 3]);
    // The next test of the X1 takes the tab that is there.
    tests.act({ do: "show", test: "x1-height" });
    assert.equal(await tests.open(), true);
    assert.equal(tabs.active, 2);
    // Closed meanwhile, the drawing comes anew.
    tabs.ids = [1, 3];
    tabs.active = 1;
    assert.equal(await tests.open(), true);
    assert.equal(opened.length, 3);
    assert.deepEqual(tabs.ids, [1, 4]);
    // One that couldn't open is none.
    const { tests: held } = made({ openDrawing: async () => false });
    held.act({ do: "show", test: "x1-photo" });
    assert.equal(await held.open(), false);
    assert.equal(held.state().drawing, false);
  });

  it("gives the phone the step that shows, and nothing while the guide is closed", () => {
    const { tests } = made();
    tests.act({ do: "show", test: "x1-photo" });
    assert.equal(tests.step(), null);
    tests.act({ do: "answer", answer: "next" });
    assert.equal(tests.step()?.at, 1);
    tests.act({ do: "list" });
    assert.equal(tests.step(), null);
    tests.act({ do: "show" });
    assert.equal(tests.step()?.at, 1);
    tests.act({ do: "close" });
    assert.equal(tests.step(), null);
    assert.equal(tests.state().shows, null);
    // What is no action changes nothing.
    for (const action of [null, 7, { do: "show", test: "gone" }, {}]) {
      tests.act(action);
    }
    assert.equal(tests.state().shows, null);
    tests.act({ do: "answer", answer: "perhaps" });
    assert.equal(tests.state().now?.step, 1);
  });
});

describe("the calls of the window for the tests", () => {
  const calls = (more: Partial<DeviceTestHost> = {}, file?: string) => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const copied: string[] = [];
    const asked: Electron.SaveDialogOptions[] = [];
    const { tests } = made(more);
    deviceTestHandlers(
      {
        handle: (channel, run) => {
          handlers.set(channel, (...args) => run({} as never, ...args));
        },
      } as LaserIpc,
      tests,
      (text) => copied.push(text),
      {
        showSaveDialog: async (options: unknown) => {
          asked.push(options as Electron.SaveDialogOptions);
          return { canceled: file === undefined, filePath: file ?? "" };
        },
      } as never,
      () => "de",
    );
    const call = (channel: string, ...args: unknown[]) =>
      handlers.get(channel)?.(...args);
    return { call, copied, asked };
  };

  it("read, act and open, and copy the report", async () => {
    const { call, copied } = calls();
    const act = (action: TestAction) => call("device-tests-act", action);
    assert.equal((act({ do: "list" }) as DeviceTestsState).shows, "list");
    assert.equal((call("device-tests") as DeviceTestsState).shows, "list");
    act({ do: "show", test: "x1-photo" });
    assert.equal(await call("device-tests-open"), true);
    assert.equal(await call("device-tests-report", "copy"), true);
    assert.match(copied[0] as string, /^# Test of the xTool devices/);
  });

  it("save the report where the user chooses, and say why it couldn't be", async () => {
    const folder = tempFolder("device-tests-");
    const file = path.join(folder, "report.md");
    const { call, asked } = calls({}, file);
    assert.equal(await call("device-tests-report", "save"), true);
    assert.equal(asked[0]?.defaultPath, "Test der xTool-Geräte.md");
    assert.match(readFileSync(file, "utf8"), /^# Test/);
    assert.equal(await calls().call("device-tests-report", "save"), null);
    mkdirSync(path.join(folder, "taken"));
    const why = await saveReport(
      {
        showSaveDialog: async () => ({
          canceled: false,
          filePath: path.join(folder, "none", "report.md"),
        }),
      } as never,
      "report.md",
      "text",
    );
    assert.match(String(why), /ENOENT/);
  });
});
