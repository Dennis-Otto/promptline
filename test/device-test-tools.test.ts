// The chat's side of the guided test of the devices: read_device_tests, which reads what
// the user found and gives no answer itself.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { DEVICE_TESTS } from "../src/shared/device-test-list.ts";
import type { TestResults } from "../src/shared/device-tests.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

const RESULTS: TestResults = {
  "x1-photo": {
    answer: "works",
    step: 3,
    note: "",
    said: [],
    app: "1.49.0",
    firmware: { x1: "40.51.1" },
    at: "2026-12-22T10:00:00.000Z",
    photo: false,
  },
  "c1-fine-cut": {
    answer: "fails",
    step: 4,
    note: "Stopped, 192.0.2.41",
    said: [
      { step: 3, text: "Opened", failed: false },
      { step: 4, text: "No answer from 192.0.2.41", failed: true },
    ],
    app: "1.49.0",
    firmware: {},
    at: "2026-12-22T11:00:00.000Z",
    photo: true,
  },
  "x1-live": {
    answer: "fails",
    step: 99,
    note: "",
    said: [],
    app: "1.48.0",
    firmware: {},
    at: "2026-12-21T11:00:00.000Z",
    photo: false,
  },
};

function read(
  args: { test?: string } = {},
  photo: Uint8Array | null = null,
  tests: Workspace["deviceTests"] | null = {
    results: () => RESULTS,
    photo: () => photo,
  },
) {
  const tool = TOOLS.find(({ name }) => name === "read_device_tests");
  assert.ok(tool?.readOnly);
  return tool.run(
    {
      history: new History(createDocument({ width: 100, height: 100 })),
      client: "Test",
      changed: () => {},
      ...(tests ? { deviceTests: tests } : {}),
    },
    args as never,
  ) as Record<string, unknown> & { text: string; tests: { id: string }[] };
}

describe("read_device_tests", () => {
  it("lists every test with its answer, and what is known of one that failed", () => {
    const all = read();
    assert.deepEqual(
      [all.done, all.failed, all.of],
      [3, 2, DEVICE_TESTS.length],
    );
    const of = (id: string) => all.tests.find((test) => test.id === id);
    assert.deepEqual(of("x1-photo"), {
      id: "x1-photo",
      title: "Photo of the bed",
      devices: ["x1"],
      answer: "works",
      day: "2026-12-22",
      promptline: "1.49.0",
      firmware: { x1: "40.51.1" },
    });
    assert.deepEqual(of("c1-fine-cut"), {
      id: "c1-fine-cut",
      title: "Fine-point blade",
      devices: ["c1"],
      answer: "fails",
      day: "2026-12-22",
      promptline: "1.49.0",
      firmware: {},
      userSaw: "Stopped, […]",
      failedAt: {
        step: 4,
        of: 5,
        does: "Start the job in xTool Studio. Wait until the C1 is done.",
      },
      promptlineSaid: [
        { step: 3, text: "Opened" },
        { step: 4, text: "No answer from […]", failed: true },
      ],
      photo: true,
    });
    assert.deepEqual(of("x1-height"), {
      id: "x1-height",
      title: "Measure the height",
      devices: ["x1"],
      answer: "open",
    });
  });

  it("gives one test whole, with the photo that the user kept", () => {
    const whole = read({ test: "x1-height" });
    assert.equal(whole.answer, "open");
    assert.deepEqual((whole.steps as object[])[2], {
      step: 3,
      say: "Press the button. Click the middle of the plywood. Allow the measurement in the window.",
      lookAt:
        "The head goes there, measures and goes back. Promptline names a height, about 49 mm.",
      runs: "Measure Height",
      device: "moves",
    });
    const blade = read(
      { test: "c1-fine-cut" },
      new Uint8Array([0xff, 0xd8, 1]),
    );
    assert.equal(blade.type, "image/jpeg");
    const told = JSON.parse(blade.text) as {
      answer: string;
      steps: { values?: string[] }[];
    };
    assert.equal(told.answer, "fails");
    assert.equal(told.steps[2]?.values?.length, 2);
    assert.equal(
      read({ test: "x1-photo" }, new Uint8Array([0x89, 0x50])).type,
      "image/png",
    );
  });

  it("says which test there isn't, and that it takes the window", () => {
    assert.throws(() => read({ test: "x9" }), /There is no test x9/);
    assert.throws(() => read({}, null, null), /takes the window of Promptline/);
  });
});
