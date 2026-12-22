// The guided test of the user's devices: its tests as data, held to what the window has
// and to the rule that nothing moves unasked, and what an answer does to them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { COMMANDS } from "../src/renderer/commands.ts";
import { DEVICE_TESTS } from "../src/shared/device-test-list.ts";
import {
  dayText,
  deviceTestReport,
  withoutSecrets,
} from "../src/shared/device-test-report.ts";
import {
  bladeLines,
  bladeOffered,
  bladeSettings,
  bladeTools,
  commandName,
  DEVICE_MARKS,
  type DeviceMark,
  type DeviceTest,
  markStates,
  nextTest,
  runLabel,
  type Said,
  said,
  stepDevice,
  stepped,
  stepView,
  stepWarning,
  TEST_BLADES,
  TEST_DESIGNS,
  TEST_STAGES,
  type TestBlade,
  type TestNow,
  type TestResult,
  type TestStep,
  testCount,
  testDoes,
  testsFor,
} from "../src/shared/device-tests.ts";
import { c1Problem, c1ToolsFor } from "../src/shared/document/c1-tools.ts";
import { MESSAGES } from "../src/shared/i18n.ts";
import { windowActions } from "./window-actions.ts";

const steps = DEVICE_TESTS.flatMap((test) =>
  test.steps.map((step, at) => ({
    test,
    step: step as TestStep,
    name: `${test.id}, step ${at + 1}`,
  })),
);
const words = DEVICE_TESTS.flatMap((test) => [
  ...[test.title, test.what, test.needs, test.pass, test.wrong].map(
    (each) => [test.id, each] as const,
  ),
  ...test.steps.flatMap(({ say, look }, at) =>
    [say, look]
      .filter((each): each is Said => each !== undefined)
      .map((each) => [`${test.id}, step ${at + 1}`, each] as const),
  ),
]);
const testOf = (id: string) =>
  DEVICE_TESTS.find((test) => test.id === id) as DeviceTest;

const result = (more: Partial<TestResult> = {}): TestResult => ({
  answer: "works",
  step: 1,
  note: "",
  said: [],
  app: "1.49.0",
  firmware: {},
  at: "2026-12-22T10:00:00.000Z",
  photo: false,
  ...more,
});

/** The buttons of the sheet of the devices that move one: each asks in the main process first. */
const MOVING = new Set([
  "x1 capture-measured",
  "x1 on-material",
  "x1 measure",
  "x1 measure-points",
  "x1 capture-mosaic",
  "x1 align-marks",
  "c1 start-scan",
  "o1 board-start-scan",
]);

describe("the tests of the devices", () => {
  it("say each thing in both languages, in short sentences, with the names that the window has", () => {
    for (const [where, each] of words) {
      for (const locale of ["en", "de"] as const) {
        const text = said(each, locale);
        assert.doesNotMatch(text, /[{}]/, `${where}: ${text}`);
        assert.doesNotMatch(text, /[a-z]\.[a-z]+\.[a-z]/i, `${where}: ${text}`);
        assert.match(text, /[.?]$|^[^.]{3,60}$/, `${where}: ${text}`);
        for (const sentence of text.split(/(?<=[.:?])\s+/)) {
          assert.ok(
            sentence.split(" ").length <= 23,
            `${where} says too much at once: ${sentence}`,
          );
        }
        for (const [, key] of each[locale].matchAll(/\{([^}]+)\}/g)) {
          const text = MESSAGES[locale][key as "laser.measure"];
          assert.ok(text, `${where} names ${key}, which the window lacks`);
          assert.doesNotMatch(text, /\{/, `${key} takes values`);
        }
      }
      // German with its own letters, never their stand-ins.
      assert.doesNotMatch(
        said(each, "de"),
        /\b(?:fuer|ueber|Pruef|Oeffne|groess|Schliess)/,
        where,
      );
    }
    assert.equal(
      said({ en: "“{quote.menu}”", de: "„{quote.menu}“" }, "de"),
      "„Angebot“",
    );
    assert.equal(commandName("laser.measure", "en"), "Measure Height");
  });

  it("run only commands that the window has, by the names that it gives them", () => {
    const buttons = new Set(
      windowActions()
        .filter((each) => each.where === "laser")
        .map((each) => each.key),
    );
    for (const { step, name } of steps) {
      const { run } = step;
      if (run?.kind === "device") {
        assert.ok(
          buttons.has(`laser:${run.action}`),
          `${name} presses ${run.action}, which the sheet of the devices lacks`,
        );
      } else if (run?.kind === "command") {
        assert.ok(
          COMMANDS.some(({ id }) => id === run.id),
          `${name} runs ${run.id}, which no command is`,
        );
      }
    }
  });

  it("warn before everything that moves, and never start a job themselves", () => {
    for (const { test, step, name } of steps) {
      const { run, does } = step;
      if (run?.kind === "device") {
        assert.equal(
          MOVING.has(`${run.device} ${run.action}`),
          does === "moves" || does === "refuses"
            ? run.action !== "scan"
            : false,
          `${name} says ${does ?? "nothing"} of ${run.action}`,
        );
      }
      // A job is started by the user in xTool Studio, never by a button of the guide.
      if (does === "makes") {
        assert.equal(run, undefined, `${name} runs a command as it cuts`);
      }
      assert.equal(
        /\bstart(?:e|est)? (?:the|den|print|druck)/i.test(
          `${step.say.en} ${step.say.de}`,
        ),
        does === "makes",
        `${name}: ${step.say.en}`,
      );
      assert.equal(
        stepWarning(test, step, "de") === null,
        does === undefined,
        name,
      );
      // Only a step that asks whether the user has something has no command and nothing to look at.
      if (step.have) {
        assert.ok(!run && !step.look && !does, name);
        assert.match(step.say.en, /\?/);
      }
    }
    for (const test of DEVICE_TESTS.filter(({ stage }) => stage === "look")) {
      assert.equal(testDoes(test), null, `${test.id} moves something`);
    }
    assert.equal(testDoes(testOf("x1-height")), "moves");
    assert.equal(testDoes(testOf("x1-cross")), "makes");
    // The lid of the lasers and the printer, and to stay beside each machine.
    for (const [locale, lid, stay] of [
      ["en", /[Ll]id/, /Stay beside the machine/],
      ["de", /Deckel/, /Bleib neben der Maschine/],
    ] as const) {
      for (const device of ["x1", "o1", "c1"] as const) {
        for (const does of ["moves", "makes"] as const) {
          const warning = stepWarning(
            testOf("x1-photo"),
            { say: { en: "", de: "" }, does, device },
            locale,
          ) as string;
          assert.match(warning, stay);
          assert.equal(lid.test(warning), device !== "c1", warning);
        }
      }
    }
  });

  it("come in their order: those that look, those that move, those that make", () => {
    const stages = DEVICE_TESTS.map(({ stage }) => TEST_STAGES.indexOf(stage));
    assert.deepEqual(stages, [...stages].sort());
    assert.equal(
      new Set(DEVICE_TESTS.map(({ id }) => id)).size,
      DEVICE_TESTS.length,
    );
    // The C1 keeps its fine-point blade in until every test with it is through, and
    // changes each other blade once.
    const c1 = DEVICE_TESTS.filter(
      ({ stage, devices }) => stage === "make" && devices[0] === "c1",
    ).map(({ id }) => id);
    assert.deepEqual(c1.slice(-5), [
      "c1-deep-cut",
      "c1-knife",
      "c1-rotary",
      "c1-ultrasonic",
      "c1-chop",
    ]);
    // Each drawing serves a test, and each test ends with something to look at.
    assert.deepEqual(
      [...new Set(DEVICE_TESTS.map(({ design }) => design))].sort(),
      [...TEST_DESIGNS].sort(),
    );
    for (const test of DEVICE_TESTS) {
      assert.ok(test.steps.at(-1)?.look, `${test.id} ends on nothing to see`);
      assert.ok(test.minutes > 0);
    }
  });

  it("hold each mark of the window, and each mark hangs on a test", () => {
    for (const mark of Object.keys(DEVICE_MARKS) as DeviceMark[]) {
      assert.ok(
        DEVICE_TESTS.some((test) => test.marks.includes(mark)),
        `Nothing tests ${mark}`,
      );
    }
  });

  it("stand in the tables of the documentation as they are", () => {
    const docs = readFileSync(
      new URL("../docs/xtool-devices.md", import.meta.url),
      "utf8",
    );
    const rows = DEVICE_TESTS.map(
      (test) =>
        `| ${said(test.title, "en")} | ${said(test.what, "en")} | ${said(test.needs, "en")} | ${test.minutes} min |`,
    );
    for (const row of rows) {
      assert.ok(
        docs.includes(`\n${row}\n`),
        `docs/xtool-devices.md lacks\n${row}`,
      );
    }
    assert.equal(docs.match(/ \| \d+ min \|$/gm)?.length, rows.length);
  });

  it("test every blade of the C1 with values that it takes, and say where xTool Studio has none yet", () => {
    const tested = new Set(
      (Object.keys(TEST_BLADES) as TestBlade[]).flatMap(bladeTools),
    );
    assert.deepEqual([...tested].sort(), [...c1ToolsFor("cut")].sort());
    for (const blade of Object.keys(TEST_BLADES) as TestBlade[]) {
      for (const tool of bladeTools(blade)) {
        for (const cut of ["through", "kiss"] as const) {
          assert.equal(c1Problem({ tool, ...bladeSettings(blade, cut) }), null);
        }
      }
      const test = testOf(`c1-${blade}`);
      assert.equal(test.steps[0].have, true, "A blade may be skipped");
      assert.equal(
        /doesn't offer/.test(test.steps[0].say.en),
        !bladeOffered(blade),
        blade,
      );
    }
    assert.deepEqual(bladeLines("fine-cut", "de"), [
      "Halbschnitt: Druck 100 g · Geschwindigkeit 50 mm/s · Durchgänge 1",
      "Durchschnitt: Druck 250 g · Geschwindigkeit 50 mm/s · Durchgänge 1",
    ]);
    assert.deepEqual(bladeLines("ultrasonic", "en"), [
      "Die cut: Pressure 200 g · Speed 10 mm/s · Passes 1 · Ultrasonic power 60 %",
    ]);
  });
});

describe("the guide through the tests", () => {
  const test = testOf("x1-height");
  const now = (step: number): TestNow => ({
    test: test.id,
    step,
    note: "",
    said: [],
  });

  it("goes on with a step that works, ends the test after the last or where one fails, and goes back", () => {
    const { length } = test.steps;
    assert.deepEqual(stepped(test, now(1), "next"), { now: now(2) });
    assert.deepEqual(stepped(test, now(2), "works"), { now: now(3) });
    assert.deepEqual(stepped(test, now(length), "works"), {
      ended: "works",
      now: now(length),
    });
    assert.deepEqual(stepped(test, now(3), "fails"), {
      ended: "fails",
      now: now(3),
    });
    assert.deepEqual(stepped(test, now(0), "skipped"), {
      ended: "skipped",
      now: now(0),
    });
    assert.deepEqual(stepped(test, now(3), "back"), { now: now(2) });
    assert.deepEqual(stepped(test, now(0), "back"), { now: now(0) });
  });

  it("shows each step in words, with its device, its command and its answers", () => {
    const measure = stepView(DEVICE_TESTS, now(3), "de");
    assert.equal(measure?.title, "Höhe messen");
    assert.equal(measure?.device, "X1");
    assert.equal(measure?.run, "Höhe messen");
    assert.match(measure?.warning ?? "", /Kopf des X1/);
    assert.deepEqual(
      measure?.answers.map(({ label }) => label),
      ["Geht", "Geht nicht", "Überspringen"],
    );
    const lay = stepView(DEVICE_TESTS, now(1), "en");
    assert.equal(lay?.look, null);
    assert.equal(lay?.run, null);
    assert.equal(lay?.warning, null);
    assert.deepEqual(
      lay?.answers.map(({ answer }) => answer),
      ["next", "skipped"],
    );
    const blade = { test: "c1-fine-cut", note: "", said: [] };
    assert.equal(
      stepView(DEVICE_TESTS, { ...blade, step: 1 }, "de")?.answers[0]?.label,
      "Ja, weiter",
    );
    assert.equal(
      stepView(DEVICE_TESTS, { ...blade, step: 3 }, "en")?.values.length,
      2,
    );
    assert.equal(stepView(DEVICE_TESTS, now(0), "en"), null);
    assert.equal(stepView(DEVICE_TESTS, null, "en"), null);
    assert.equal(
      stepView(DEVICE_TESTS, { ...now(1), test: "gone" }, "en"),
      null,
    );
  });

  it("names the device of a job, and takes a step for the device of its command", () => {
    const marks = testOf("x1-marks");
    const [first] = marks.steps;
    assert.equal(
      runLabel(first.run as NonNullable<TestStep["run"]>, "de"),
      "In xTool Studio öffnen · O1",
    );
    assert.equal(stepDevice(marks, first), "o1");
    assert.equal(stepDevice(marks, { say: first.say }), "x1");
    assert.equal(stepDevice(marks, { say: first.say, device: "c1" }), "c1");
    assert.equal(
      stepDevice(marks, {
        say: first.say,
        run: { kind: "command", id: "grid", label: "menu.grid" },
      }),
      "x1",
    );
  });

  it("goes on with the next open test, then with those skipped, of the devices that the user has", () => {
    const x1 = testsFor(DEVICE_TESTS, ["x1"]);
    assert.ok(x1.every(({ devices }) => devices.join() === "x1"));
    assert.equal(nextTest(x1, {})?.id, "x1-photo");
    assert.equal(nextTest(x1, {}, "x1-photo")?.id, "x1-live");
    const last = x1.at(-1) as DeviceTest;
    assert.equal(nextTest(x1, {}, last.id)?.id, "x1-photo");
    const all = Object.fromEntries(x1.map(({ id }) => [id, result()]));
    assert.equal(nextTest(x1, all), null);
    assert.equal(
      nextTest(x1, { ...all, "x1-live": result({ answer: "skipped" }) })?.id,
      "x1-live",
    );
    assert.deepEqual(
      testCount(x1, {
        ...all,
        "x1-live": result({ answer: "skipped" }),
        "x1-photo": result({ answer: "fails" }),
      }),
      { done: x1.length - 1, failed: 1, of: x1.length },
    );
  });

  it("takes a mark away once each test that hangs on it passed, and says where one failed", () => {
    const works = result();
    const fails = result({ answer: "fails", note: "The bed stayed up." });
    assert.deepEqual(markStates(DEVICE_TESTS, {}), {});
    assert.deepEqual(markStates(DEVICE_TESTS, { "x1-height": works }), {});
    assert.deepEqual(
      markStates(DEVICE_TESTS, {
        "x1-height": works,
        "x1-low": result({ answer: "skipped" }),
      }),
      {},
    );
    assert.deepEqual(
      markStates(DEVICE_TESTS, { "x1-height": works, "x1-low": works }),
      { "x1-height": { state: "works", at: works.at, note: "" } },
    );
    assert.deepEqual(
      markStates(DEVICE_TESTS, { "x1-height": works, "x1-low": fails }),
      {
        "x1-height": {
          state: "fails",
          at: fails.at,
          note: "The bed stayed up.",
        },
      },
    );
  });
});

describe("the report of the tests", () => {
  it("hides what names or opens a device, and leaves versions and measures", () => {
    for (const [text, clean] of [
      ["at 192.168.1.20:28900 now", "at […] now"],
      ["MXABC123 answered", "[…] answered"],
      ["mxabc123.xtooldevice.com", "[…]"],
      ["fe80::1c2b:3d4e:5f60:7a8b or 00:1a:2b:3c:4d:5e", null],
      ["token eyJhbGciOiJIUzI1NiJ9abc", "token […]"],
      ["id 3f2b8a10-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "id […]"],
      ["Höhe 49,3 mm um 10:30 am 22.12.2026, 304.8 × 304.8 mm", undefined],
    ] as const) {
      const got = withoutSecrets(text, ["MXABC123", "X1"]);
      if (clean === null) {
        assert.doesNotMatch(got, /3d4e|3c:4d/);
      } else {
        assert.equal(got, clean ?? text);
      }
    }
    assert.equal(withoutSecrets("plain"), "plain");
    assert.equal(dayText("2026-12-22T10:00:00.000Z", "de"), "22.12.2026");
    assert.equal(dayText("2026-12-22T10:00:00.000Z", "en"), "22/12/2026");
  });

  it("lists each answer with its versions, tells what failed whole, and what is open", () => {
    const report = deviceTestReport(
      testsFor(DEVICE_TESTS, ["x1"]),
      {
        "x1-photo": result({ firmware: { x1: "40.51.1.12" } }),
        "x1-height": result({
          answer: "fails",
          step: 3,
          note: "Kopf | blieb\nstehen, SN42XYZ",
          said: [
            { step: 3, text: "Der X1 bei 192.0.2.9 schweigt.", failed: true },
          ],
          photo: true,
        }),
        "x1-live": result({ answer: "fails", step: 99 }),
      },
      ["SN42XYZ"],
      "de",
    );
    assert.match(report, /^# Test der xTool-Geräte mit Promptline\n/);
    assert.match(report, /3 von \d+ Tests erledigt · 2 gingen nicht/);
    assert.match(
      report,
      /\| Foto vom Bett \| X1 \| geht \| 22\.12\.2026 \| 1\.49\.0 \| X1 40\.51\.1\.12 \| {2}\|/,
    );
    assert.match(report, /Kopf \\\| blieb stehen, \[…\]/);
    assert.match(
      report,
      /- Schritt 3 von 5: Drück den Knopf[^\n]*\n- Gesehen: Kopf[^\n]*\n- Promptline sagte in Schritt 3: Der X1 bei \[…\] schweigt\.\n- Promptline hat ein Foto/,
    );
    assert.match(report, /## Noch offen\n\n- Flaches Material/);
    assert.doesNotMatch(report, /SN42XYZ|192\.0\.2\.9/);
    // Nothing answered yet, and everything.
    const none = deviceTestReport(DEVICE_TESTS, {}, [], "en");
    assert.doesNotMatch(none, /\| ---|What didn't work/);
    assert.match(
      none,
      new RegExp(`^0 of ${DEVICE_TESTS.length} tests done$`, "m"),
    );
    const all = deviceTestReport(
      [testOf("x1-photo")],
      { "x1-photo": result() },
      [],
      "en",
    );
    assert.doesNotMatch(all, /Still open/);
  });
});
