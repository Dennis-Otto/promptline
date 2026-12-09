import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type JobEvent,
  type Made,
  PICTURE_WAIT,
  PictureJobs,
} from "../src/main/picture-jobs.ts";
import { chatEventHtml, jobTime } from "../src/renderer/page.ts";
import { textOf } from "../src/shared/i18n.ts";

describe("the pictures that are made in the background", () => {
  it("answers with the job at once, tells the chat as it runs and ends, and hands on what it made", async () => {
    const told: JobEvent[] = [];
    const jobs = new PictureJobs(
      (event) => told.push(event),
      1000,
      () => 42,
    );
    let finish: (made: Made) => void = () => {};
    const ready: Made[] = [];
    const id = jobs.start(
      2,
      () =>
        new Promise<Made>((resolve) => {
          finish = resolve;
        }),
      (made) => ready.push(made),
    );
    assert.equal(id, "pictures-1");
    assert.deepEqual(told, [
      { type: "picture-job", id, state: "running", count: 2, started: 42 },
    ]);
    const waiting = jobs.wait(id);
    finish({ files: ["a.png", "b.png"] });
    assert.deepEqual(await waiting, { files: ["a.png", "b.png"] });
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id,
      state: "done",
      count: 2,
    });
    assert.deepEqual(ready, [{ files: ["a.png", "b.png"] }]);
    // Once done, a wait answers at once.
    assert.deepEqual(await jobs.wait(id), { files: ["a.png", "b.png"] });
  });

  it("says why a job made nothing, as it failed or threw", async () => {
    const told: JobEvent[] = [];
    const jobs = new PictureJobs((event) => told.push(event));
    const refused = jobs.start(1, async () => ({
      why: "Codex isn't installed",
    }));
    assert.deepEqual(await jobs.wait(refused), {
      why: "Codex isn't installed",
    });
    const thrown = jobs.start(1, async () => {
      throw new Error("The network is gone");
    });
    assert.equal(thrown, "pictures-2");
    assert.deepEqual(await jobs.wait(thrown), { why: "The network is gone" });
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: thrown,
      state: "failed",
      why: "The network is gone",
    });
  });

  it("waits only so long for a job that runs, and knows no job that there is not", async () => {
    const jobs = new PictureJobs(() => {}, 5);
    const id = jobs.start(1, () => new Promise<Made>(() => {}));
    assert.equal(await jobs.wait(id), null);
    assert.equal(await jobs.wait("pictures-9"), undefined);
    assert.equal(PICTURE_WAIT, 300_000);
  });
});

describe("a job of pictures in the chat", () => {
  it("turns its ring with the time it runs, says why it failed, and gives way to its pictures", () => {
    const de = textOf("de");
    assert.equal(
      chatEventHtml(
        {
          type: "picture-job",
          id: "pictures-1",
          state: "running",
          count: 2,
          started: 42,
        },
        de,
      ),
      '<li class="tool picture-job" data-job="pictures-1" data-started="42"><span class="state" aria-label="Läuft"></span>Bilder in Arbeit: 2<span class="job-time">0:00</span></li>',
    );
    assert.match(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-1",
        state: "running",
      }) ?? "",
      /data-started="0".*Pictures in the making: 1/,
    );
    assert.equal(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-1",
        state: "failed",
        why: "<no key>",
      }),
      '<li class="message failure" data-job="pictures-1">No pictures: &lt;no key&gt;</li>',
    );
    assert.match(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-1",
        state: "failed",
      }) ?? "",
      /No pictures: </,
    );
    // A refusal by the rules of the picture model says what Promptline can't change,
    // and what works without it.
    const refusal =
      "I made three image generation calls, but a safety rejection interrupted the batch before any images were delivered.";
    assert.equal(
      chatEventHtml(
        {
          type: "picture-job",
          id: "pictures-2",
          state: "failed",
          why: refusal,
        },
        de,
      ),
      `<li class="message failure" data-job="pictures-2">Keine Bilder: ${refusal} Das Bildmodell von OpenAI hat das nach seinen eigenen Regeln abgelehnt, wie oft bei Figuren aus Spielen und Filmen, Logos und echten Personen; Promptline kann das nicht abschalten. Ein Bild des Motivs, das du selbst schickst, zeichnet Promptline mit „Für den Laser vektorisieren“ ohne Bildmodell in Linien nach.</li>`,
    );
    for (const why of [
      "Your request was rejected as a result of our safety system.",
      "This request violates our content policy.",
      "Request blocked by moderation.",
    ]) {
      assert.match(
        chatEventHtml({
          type: "picture-job",
          id: "pictures-3",
          state: "failed",
          why,
        }) ?? "",
        /Promptline can&#39;t switch that off\. A picture of the motif that you send yourself/,
      );
    }
    assert.doesNotMatch(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-4",
        state: "failed",
        why: "Codex isn't installed here.",
      }) ?? "",
      /switch that off/,
    );
    assert.equal(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-1",
        state: "done",
        count: 2,
      }),
      null,
    );
  });

  it("shows the time as minutes and seconds", () => {
    assert.equal(jobTime(0), "0:00");
    assert.equal(jobTime(65_400), "1:05");
    assert.equal(jobTime(-5), "0:00");
  });
});
