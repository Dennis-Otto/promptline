import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inlineWork, plateTime } from "../src/main/work/jobs.ts";
import {
  jobHtml,
  keptJob,
  minutesText,
  type RunningJob,
} from "../src/renderer/phone/job-left.ts";
import { EMPTY_CHAT } from "../src/shared/chat-log.ts";
import { MACHINES } from "../src/shared/document/machines.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll, type Operation } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { textOf } from "../src/shared/i18n.ts";
import { call, served } from "./phone-helpers.ts";

const en = textOf("en");
const de = textOf("de");
const START = Date.UTC(2026, 11, 23, 12, 0);
const time = {
  plate: 2,
  plates: 3,
  name: "",
  seconds: 700,
  guessed: false,
};
/** The words of a line, without its markup. */
const words = (html: string) =>
  html
    .replace(/<[^>]*>/g, "|")
    .split("|")
    .filter(Boolean);

describe("how long the job on the laser takes, on the phone", () => {
  const square = (id: string, x: number): Operation => ({
    type: "add-object",
    layer: "layer-1",
    index: 0,
    object: {
      id,
      kind: "rect",
      name: id,
      transform: [1, 0, 0, 1, x, 10],
      style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
      process: null,
      width: 100,
      height: 100,
      cornerRadius: 0,
    } as never,
  });
  const on = (machine: string): Document =>
    applyAll(
      startDocument(
        "en",
        MACHINES.find(({ id }) => id === machine),
      ),
      [square("square", 10)],
    ).document;

  it("is reckoned for the plate that the window shows, and says where it is only rough", async () => {
    // 400 mm to cut at the 10 mm/s that a material starts with, and the way there.
    const rough = plateTime(on("x1"), 0, []);
    assert.deepEqual(rough, {
      plate: 1,
      plates: 1,
      name: "",
      seconds: 40,
      guessed: true,
    });
    const known = applyAll(on("x1"), [
      {
        type: "update-layer",
        id: "layer-1",
        patch: { laser: { power: 50, speed: 20, passes: 2 } },
      },
    ]).document;
    assert.deepEqual(
      await inlineWork.run("plateTime", {
        document: known,
        at: 0,
        machines: [],
      }),
      { ...rough, guessed: false },
    );
    // The O1 prints and the C1 cuts with a blade.
    assert.equal(plateTime(on("o1"), 0, []), null);
    assert.equal(plateTime(on("c1"), 0, []), null);
  });

  it("goes to a paired phone alone, and is nothing for an app without it", async () => {
    const { running, pair } = await served({ time: async () => time });
    try {
      const path = "/api/time";
      assert.equal((await call(running.port, "GET", path)).status, 401);
      const cookie = await pair();
      const answer = await call(running.port, "GET", path, {
        headers: { cookie },
      });
      assert.deepEqual(JSON.parse(answer.body.toString()), time);
    } finally {
      await running.close();
    }
    const plain = await served({
      chat: () => ({ log: EMPTY_CHAT, working: false }),
    });
    try {
      const cookie = await plain.pair();
      const answer = await call(plain.running.port, "GET", "/api/time", {
        headers: { cookie },
      });
      assert.equal(answer.status, 204);
    } finally {
      await plain.running.close();
    }
  });

  it("shows under the live video with the button that starts its clock, nothing without a job", () => {
    assert.deepEqual(words(jobHtml(null, time, START, en, "en")), [
      "Takes about 12 min",
      "Plate 2 · estimated; the laser doesn&#39;t tell its time",
      "It Runs Now",
    ]);
    assert.deepEqual(
      words(
        jobHtml(
          null,
          { ...time, plates: 1, guessed: true, seconds: 4000 },
          START,
          de,
          "de",
        ),
      ),
      [
        "Dauert etwa 1 h 7 min",
        "grob geschätzt, es ist noch kein Material gewählt",
        "Läuft jetzt",
      ],
    );
    assert.equal(jobHtml(null, null, START, en, "en"), "");
    assert.equal(jobHtml(null, { ...time, seconds: 0 }, START, en, "en"), "");
  });

  it("counts from the tap that says that it runs, and says once its time is up", () => {
    const running: RunningJob = { name: "Oak", started: START, seconds: 700 };
    const at = (seconds: number, job = running) =>
      jobHtml(job, null, START + seconds * 1000, en, "en");
    const [left, end, button] = words(at(400));
    assert.equal(left, "About 5 min left");
    assert.match(end ?? "", /^Oak · done at about \d\d:11/);
    assert.equal(button, "Stop the Clock");
    assert.match(at(350), /<progress class="job-bar" max="1" value="0.500"/);
    assert.match(at(900), /value="1.000"/);
    assert.deepEqual(words(at(900, { ...running, name: "" })).slice(0, 1), [
      "The estimated time is up: look after the laser.",
    ]);
    assert.equal(words(at(900)).at(-1), "Done");
    assert.equal(minutesText(10), "1 min");
  });

  it("stays on the phone over a reload, until long after its end", () => {
    const running: RunningJob = { name: "", started: START, seconds: 700 };
    const kept = JSON.stringify(running);
    assert.deepEqual(keptJob(kept, START + 1000), running);
    assert.equal(keptJob(kept, START + 24 * 60 * 60 * 1000), null);
    for (const wrong of [
      null,
      "{",
      "5",
      '{"name":"x","started":"y"}',
      '{"name":"x","started":1}',
    ]) {
      assert.equal(keptJob(wrong, START), null);
    }
  });
});
