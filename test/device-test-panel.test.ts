// The panel of the guided test of the devices, its card on the phone, and the mark
// Experimental that goes with its results, as HTML.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { c1RowHtml } from "../src/renderer/c1-row.ts";
import { markHtml, markWords } from "../src/renderer/device-mark.ts";
import {
  type DeviceTestPanel,
  deviceTestPanelHtml,
  stepRun,
} from "../src/renderer/device-test-panel.ts";
import {
  laserSheetHtml,
  laserSheetState,
} from "../src/renderer/laser-sheet.ts";
import { layerRows } from "../src/renderer/layers.ts";
import {
  PASS_UI,
  type PassStack,
  passStackHtml,
} from "../src/renderer/pass-stack.ts";
import { testCardHtml } from "../src/renderer/phone/view.ts";
import { DEVICE_TESTS } from "../src/shared/device-test-list.ts";
import {
  type DeviceTestsState,
  type MarkStates,
  type StepView,
  stepView,
  TEST_DEVICES,
  type TestResult,
} from "../src/shared/device-tests.ts";
import { createDocument, type Layer } from "../src/shared/document/model.ts";
import { textOf } from "../src/shared/i18n.ts";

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
const panel = (
  state: Partial<DeviceTestsState> = {},
  more: Partial<DeviceTestPanel> = {},
): DeviceTestPanel => ({
  state: {
    results: {},
    now: null,
    devices: TEST_DEVICES,
    marks: {},
    drawing: true,
    shows: "list",
    ...state,
  },
  paired: { x1: true, c1: false, o1: false },
  doing: null,
  photo: false,
  note: "",
  keepPhoto: false,
  message: "",
  ...more,
});
const now = (test: string, step: number) => ({
  test,
  step,
  note: "",
  said: [],
});

describe("the panel of the tests of the devices", () => {
  it("shows nothing while it is closed", () => {
    assert.equal(deviceTestPanelHtml(panel({ shows: null })), "");
  });

  it("lists the tests by what they do, with what is done, and begins with the first", () => {
    const html = deviceTestPanelHtml(panel());
    assert.match(html, new RegExp(`0 of ${DEVICE_TESTS.length} tests done<`));
    assert.match(
      html,
      /data-device-test="show:x1-photo" class="device-test-button device-test-large primary">Begin: Photo of the bed</,
    );
    assert.match(
      html,
      /Only look<\/h3>[\s\S]*The device moves<\/h3>[\s\S]*Cut, engrave and print<\/h3>/,
    );
    // A device that isn't paired has its button, one that is has none.
    assert.match(html, /value="x1" checked> <b>X1<\/b> <span[^>]*>paired</);
    assert.match(html, /data-device-test="pair:c1"[^>]*>Pair C1</);
    assert.doesNotMatch(html, /pair:x1/);
    assert.equal(
      html.match(/device-test-row open/g)?.length,
      DEVICE_TESTS.length,
    );
  });

  it("goes on with the test under way, else the next open one, and says what became of each", () => {
    const results = {
      "x1-photo": result(),
      "x1-live": result({ answer: "fails" as const }),
      "x1-height": result({ answer: "skipped" as const }),
    };
    const html = deviceTestPanelHtml(
      panel({ results, devices: ["x1"] }, { message: "Copied <b>" }),
      "de",
    );
    assert.match(html, /2 von \d+ Tests erledigt · 1 ging nicht</);
    assert.match(html, />Weitermachen: Flaches Material und offener Deckel</);
    assert.match(html, /device-test-row works"[\s\S]*?· geht</);
    assert.match(html, /device-test-row fails"[\s\S]*?· geht nicht</);
    assert.match(html, /device-test-row skipped"[\s\S]*?· übersprungen</);
    assert.match(html, /role="status">Copied &lt;b&gt;</);
    // The tests that another device takes are away, and so is the button of one not chosen.
    assert.doesNotMatch(html, /show:c1-|pair:/);
    assert.match(
      deviceTestPanelHtml(panel({ results, now: now("x1-detail", 2) })),
      />Go On: Detail photo</,
    );
    const all = Object.fromEntries(
      DEVICE_TESTS.map(({ id }) => [id, result()]),
    );
    assert.match(
      deviceTestPanelHtml(panel({ results: all })),
      /Every test for these devices is done\./,
    );
  });

  it("says before a test what it takes, what moves, what is right and what may go wrong", () => {
    const html = deviceTestPanelHtml(
      panel({ shows: "test", now: now("x1-low", 0) }),
      "de",
    );
    assert.match(html, /<h2>Flaches Material und offener Deckel<\/h2>/);
    assert.match(
      html,
      /class="device-test-warning">[\s\S]*bewegt sich das Gerät/,
    );
    assert.match(html, /Was du brauchst<\/h3>/);
    assert.match(html, /„Experimentell“ bei: Höhe messen\./);
    assert.match(html, /data-device-test="start"[^>]*>Starten</);
    assert.doesNotMatch(html, /Letztes Mal/);
    // One that only looks has no warning, and no mark that the window shows.
    const photo = deviceTestPanelHtml(
      panel({
        shows: "test",
        now: now("x1-live", 0),
        results: { "x1-live": result({ note: "Slow & late" }) },
      }),
    );
    assert.match(photo, /class="hint"><span[^>]*>Nothing moves in this test\./);
    assert.doesNotMatch(photo, /“Experimental”/);
    assert.match(
      photo,
      /Last time: works, on 22\/12\/2026, with Promptline 1\.49\.0\. Slow &amp; late</,
    );
    assert.match(photo, />Test Again</);
    assert.match(
      photo,
      /data-device-test="forget:x1-live"[^>]*>Discard Result</,
    );
    assert.doesNotMatch(html, /forget:/);
    assert.match(
      deviceTestPanelHtml(
        panel({
          shows: "test",
          now: now("x1-live", 0),
          results: { "x1-live": result() },
        }),
      ),
      /with Promptline 1\.49\.0\.<\/p>/,
    );
    // A test that is gone from the list falls back to it.
    assert.match(
      deviceTestPanelHtml(panel({ shows: "test", now: now("gone", 1) })),
      /id="device-test-title">Test My Devices</,
    );
  });

  it("shows a step with its warning, its command, what to look at and the three answers", () => {
    const html = deviceTestPanelHtml(
      panel(
        { shows: "test", now: now("x1-height", 3), drawing: false },
        { note: 'It "moved"', photo: true, keepPhoto: true },
      ),
      "de",
    );
    assert.match(html, /<h2>Schritt 3 von 5<\/h2>/);
    assert.match(html, /role="note">[\s\S]*Deckel zu\./);
    assert.match(html, /data-device-test="run"[^>]*>[\s\S]*?Höhe messen</);
    assert.match(html, /Die Zeichnung dieses Tests liegt nicht vorn\./);
    assert.match(html, /value="It &quot;moved&quot;"/);
    assert.match(html, /name="photo" checked>/);
    for (const answer of ["works", "fails", "skipped", "back"]) {
      assert.ok(html.includes(`data-device-test="answer:${answer}"`), answer);
    }
    assert.doesNotMatch(html, /pair:x1/);
    // Without a photo there is none to keep, and with the drawing in front no button for it.
    const plain = deviceTestPanelHtml(
      panel({ shows: "test", now: now("x1-height", 3) }, { photo: true }),
    );
    assert.match(plain, /name="photo">/);
    assert.doesNotMatch(plain, /data-device-test="open"/);
    assert.doesNotMatch(
      deviceTestPanelHtml(panel({ shows: "test", now: now("x1-height", 3) })),
      /name="photo"/,
    );
  });

  it("has only a way on where there is nothing to look at, and says what the command said", () => {
    const lay = deviceTestPanelHtml(
      panel({ shows: "test", now: now("x1-height", 1) }),
    );
    assert.match(lay, /answer:next" class="[^"]* primary"><span>Next</);
    assert.doesNotMatch(lay, /answer:works|name="note"|data-device-test="run"/);
    const have = deviceTestPanelHtml(
      panel({ shows: "test", now: now("c1-knife", 1) }),
    );
    assert.match(have, /<span>Yes, Go On</);
    const saying = (more: Partial<DeviceTestPanel>, failed = false) =>
      deviceTestPanelHtml(
        panel(
          {
            shows: "test",
            now: {
              ...now("x1-height", 3),
              said: [{ step: 3, text: "Height 49.3 mm", failed }],
            },
          },
          more,
        ),
      );
    assert.match(
      saying({}),
      /device-test-said" role="status"><b>Promptline says:<\/b> Height 49\.3 mm/,
    );
    assert.match(saying({}, true), /device-test-said refusal"/);
    assert.match(saying({ doing: "Measuring …" }), /status">Measuring …</);
    assert.match(
      saying({ doing: "" }),
      /device-test-run" disabled>[\s\S]*status">Promptline is working …</,
    );
  });

  it("offers to pair the device of a step that isn't, and lists the values of a blade", () => {
    const scan = deviceTestPanelHtml(
      panel({ shows: "test", now: now("c1-scan", 3) }),
    );
    assert.match(
      scan,
      /C1: Not paired<\/span> [\s\S]*?data-device-test="pair:c1"/,
    );
    const blade = deviceTestPanelHtml(
      panel({ shows: "test", now: now("c1-fine-cut", 3) }),
    );
    assert.equal(blade.match(/class="device-test-line"/g)?.length, 2);
    assert.equal(stepRun(panel().state), null);
    assert.equal(
      stepRun(panel({ now: now("c1-fine-cut", 3) }).state)?.kind,
      "command",
    );
    assert.equal(stepRun(panel({ now: now("c1-fine-cut", 1) }).state), null);
  });
});

describe("the step of a test on the phone", () => {
  it("is a card with what to do, what to look at, the command of the computer and the answers", () => {
    const text = textOf("de");
    const step = stepView(DEVICE_TESTS, now("x1-height", 3), "de") as StepView;
    const card = testCardHtml(step, text);
    assert.match(
      card,
      /<summary>Höhe messen · Schritt 3 von 5 · X1<\/summary>/,
    );
    assert.match(card, /test-warning">Gleich fährt der Kopf/);
    assert.match(card, />Am Computer: Höhe messen</);
    assert.match(card, /class="test-note"/);
    assert.deepEqual(
      [...card.matchAll(/data-answer="(\w+)"/g)].map(([, answer]) => answer),
      ["works", "fails", "skipped"],
    );
    const lay = testCardHtml(
      stepView(DEVICE_TESTS, now("x1-height", 1), "de") as StepView,
      text,
    );
    assert.doesNotMatch(lay, /test-warning|test-run|test-look|test-note/);
  });
});

describe("the mark Experimental", () => {
  const passed: MarkStates = {
    "x1-height": { state: "works", at: "2026-12-22T10:00:00.000Z", note: "" },
    "o1-passes": { state: "works", at: "2026-12-22T10:00:00.000Z", note: "" },
    "c1-chop": { state: "works", at: "2026-12-22T10:00:00.000Z", note: "" },
  };
  const failed: MarkStates = {
    "x1-height": {
      state: "fails",
      at: "2026-12-22T10:00:00.000Z",
      note: "Bett blieb oben <",
    },
    "c1-chop": { state: "fails", at: "2026-12-22T10:00:00.000Z", note: "" },
  };

  it("goes once the tests passed, and says so where one failed", () => {
    assert.match(
      markHtml("x1-height", {}, "Not yet tested", "en"),
      /^<span class="experimental" title="Not yet tested">Experimental<\/span>$/,
    );
    assert.equal(markHtml("x1-height", passed, "Not yet tested", "en"), "");
    assert.equal(
      markHtml("x1-height", failed, "", "de"),
      '<span class="experimental failed" title="Bei deinem Test am 22.12.2026 ging es nicht. Bett blieb oben &lt;">Ging nicht</span>',
    );
    assert.equal(
      markWords("c1-chop", failed, "", "en")?.hint,
      "Your test on 22/12/2026 didn't work.",
    );
  });

  it("follows the tests in the sheet of the devices, at each button for itself", () => {
    const status = {
      paired: true,
      ip: "192.0.2.41",
      name: "X1",
      serial: "",
      busy: false,
    };
    const state = laserSheetState({ x1: status, c1: status, o1: status }, null);
    const count = (marks?: MarkStates, device: "x1" | "c1" = "x1") =>
      laserSheetHtml(
        { ...state, device, marks },
        undefined,
        "en",
        device,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      ).match(/class="experimental/g)?.length;
    assert.equal(count(), 5);
    assert.equal(count(passed), 4);
    assert.equal(count(failed), 5);
    assert.equal(count({}, "c1"), 2);
    const html = laserSheetHtml(state, undefined, "de", "x1");
    assert.match(html, /data-laser="test"><svg[\s\S]*?Meine Geräte testen …</);
  });

  it("follows them at the prints of the O1 and at the tools of the C1", () => {
    const stack = (marks?: MarkStates): PassStack => ({
      passes: null,
      scan: false,
      ui: { ...PASS_UI, ...(marks ? { marks } : {}) },
    });
    assert.match(passStackHtml(stack()), /pass-experimental" title="Not yet/);
    assert.doesNotMatch(passStackHtml(stack(passed)), /pass-experimental/);
    const layer: Layer = {
      id: "cut",
      name: "Cut",
      visible: true,
      locked: false,
      process: "cut",
      objects: [],
    };
    const text = textOf("en");
    assert.match(c1RowHtml(layer, text), />Ultrasonic chop \(experimental\)</);
    assert.match(c1RowHtml(layer, text, passed), />Ultrasonic chop</);
    assert.match(
      c1RowHtml(layer, text, failed),
      />Ultrasonic punch \(didn(?:'|&#39;)t work\)</,
    );
    const document = {
      ...createDocument({ width: 304.8, height: 304.8, machine: "c1" }),
      layers: [layer],
    };
    assert.match(
      layerRows(document, text, {
        selection: [],
        collapsed: new Set(),
        marks: passed,
      }),
      />Ultrasonic chop</,
    );
  });
});
