import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CANCELLED,
  type JobEvent,
  type JobRun,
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

  it("shows what a job will cost while it runs, and what it cost as it ends, cancelled or failed", async () => {
    const told: JobEvent[] = [];
    const asked: number[] = [];
    const jobs = new PictureJobs(
      (event) => told.push(event),
      1000,
      () => 7,
      (count) => {
        asked.push(count);
        return count === 3 ? undefined : count * 0.0336;
      },
    );
    let run: JobRun | undefined;
    let finish: (made: Made) => void = () => {};
    const id = jobs.start(
      2,
      (each) =>
        new Promise<Made>((resolve) => {
          run = each;
          finish = resolve;
        }),
    );
    assert.deepEqual(asked, [2]);
    assert.deepEqual(told[0], {
      type: "picture-job",
      id,
      state: "running",
      count: 2,
      started: 7,
      estimate: 0.0672,
    });
    assert.deepEqual(jobs.running(), [
      { id, count: 2, started: 7, ready: 0, estimate: 0.0672 },
    ]);
    run?.landed(["a.png"]);
    assert.equal((told.at(-1) as { estimate?: number }).estimate, 0.0672);
    finish({ files: ["a.png", "b.png"], cost: 0.07 });
    assert.deepEqual(await jobs.wait(id), {
      files: ["a.png", "b.png"],
      cost: 0.07,
    });
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id,
      state: "done",
      count: 2,
      cost: 0.07,
    });
    // Without an estimate, the job says none.
    const free = jobs.start(3, async () => ({ why: "refused", cost: 0.001 }));
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: free,
      state: "running",
      count: 3,
      started: 7,
    });
    await jobs.wait(free);
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: free,
      state: "failed",
      why: "refused",
      cost: 0.001,
    });
    // A job cancelled owes for the requests that went out.
    let stop: () => void = () => {};
    const cancelled = jobs.start(
      1,
      (each) =>
        new Promise<Made>((resolve) => {
          stop = () => resolve({ files: ["c.png"], cost: 0.03 });
          each.signal.addEventListener("abort", () => stop());
        }),
    );
    jobs.cancel(cancelled);
    assert.deepEqual(await jobs.wait(cancelled), {
      why: CANCELLED,
      cancelled: true,
      cost: 0.03,
    });
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: cancelled,
      state: "cancelled",
      count: 0,
      cost: 0.03,
    });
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

  it("tells the chat of each picture as it comes, fills the placeholder with the first, and takes none after the end", async () => {
    const told: JobEvent[] = [];
    const jobs = new PictureJobs(
      (event) => told.push(event),
      1000,
      () => 7,
    );
    let run = undefined as JobRun | undefined;
    let finish: (made: Made) => void = () => {};
    const firsts: (readonly string[])[] = [];
    const ready: Made[] = [];
    const id = jobs.start(
      3,
      (given) => {
        run = given;
        return new Promise<Made>((resolve) => {
          finish = resolve;
        });
      },
      {
        first: (files) => firsts.push(files),
        ready: (made) => ready.push(made),
      },
    );
    assert.ok(run);
    assert.equal(run.id, id);
    assert.equal(run.signal.aborted, false);
    // A phone that comes now sees the job that runs, and none of its pictures yet.
    assert.deepEqual(jobs.running(), [{ id, count: 3, started: 7, ready: 0 }]);
    // Nothing that came tells nothing.
    run.landed([]);
    assert.equal(told.length, 1);
    run.landed(["a.png"]);
    run.landed(["b.png", "c.png"]);
    assert.deepEqual(told.slice(1), [
      {
        type: "picture-job",
        id,
        state: "running",
        count: 3,
        started: 7,
        ready: 1,
      },
      {
        type: "picture-job",
        id,
        state: "running",
        count: 3,
        started: 7,
        ready: 3,
      },
    ]);
    // Only the first pictures fill the placeholder.
    assert.deepEqual(firsts, [["a.png"]]);
    assert.deepEqual(jobs.running(), [{ id, count: 3, started: 7, ready: 3 }]);
    finish({ files: ["a.png", "b.png", "c.png"] });
    assert.deepEqual(await jobs.wait(id), {
      files: ["a.png", "b.png", "c.png"],
    });
    assert.deepEqual(ready, [{ files: ["a.png", "b.png", "c.png"] }]);
    // Once it ended, a late picture tells nothing, and the job runs no more.
    const before = told.length;
    run.landed(["d.png"]);
    assert.equal(told.length, before);
    assert.deepEqual(jobs.running(), []);
    // With only a function to hand on what it made, the first picture fills nothing.
    const handed: Made[] = [];
    const plain = jobs.start(
      1,
      async (given) => {
        given.landed(["e.png"]);
        return { files: ["e.png"] };
      },
      (made) => handed.push(made),
    );
    assert.deepEqual(await jobs.wait(plain), { files: ["e.png"] });
    assert.deepEqual(handed, [{ files: ["e.png"] }]);
  });

  it("grows while it runs, and only says that it is done where its list says how it ended", async () => {
    const told: JobEvent[] = [];
    const jobs = new PictureJobs(
      (event) => told.push(event),
      1000,
      () => 7,
      (count) => count * 0.1,
    );
    let run: JobRun | undefined;
    let finish: (made: Made) => void = () => {};
    const start = () =>
      jobs.start(
        2,
        (each) =>
          new Promise<Made>((resolve) => {
            run = each;
            finish = resolve;
          }),
        { said: true },
      );
    const id = start();
    run?.landed(["a.png"]);
    jobs.more(id, 2);
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id,
      state: "running",
      count: 4,
      started: 7,
      ready: 1,
      estimate: 0.4,
    });
    assert.equal(jobs.running()[0]?.count, 4);
    finish({ why: "The limit is reached.", cost: 0.1 });
    assert.deepEqual(await jobs.wait(id), {
      why: "The limit is reached.",
      cost: 0.1,
    });
    const done = { type: "picture-job", state: "done", count: 1 };
    assert.deepEqual(told.at(-1), { ...done, id, cost: 0.1 });
    // A job that ended, or that there is not, makes no more.
    const before = told.length;
    jobs.more(id, 2);
    jobs.more("pictures-9", 2);
    assert.equal(told.length, before);
    const cancelled = start();
    jobs.cancel(cancelled);
    finish({ files: [] });
    assert.equal((await jobs.wait(cancelled))?.cancelled, true);
    assert.deepEqual(told.at(-1), { ...done, id: cancelled, count: 0 });
  });

  it("cancels a job that runs, keeps the pictures that came before, and says so", async () => {
    const told: JobEvent[] = [];
    const jobs = new PictureJobs((event) => told.push(event));
    const ready: Made[] = [];
    const id = jobs.start(
      2,
      (run) => {
        run.landed(["a.png"]);
        // The runs of Codex end as the job is cancelled.
        return new Promise<Made>((resolve) => {
          run.signal.addEventListener("abort", () =>
            resolve({ why: "Codex was stopped." }),
          );
        });
      },
      { ready: (made) => ready.push(made) },
    );
    assert.equal(jobs.cancel(id), true);
    // Cancelled once, it can't be cancelled again.
    assert.equal(jobs.cancel(id), false);
    assert.deepEqual(await jobs.wait(id), {
      files: ["a.png"],
      cancelled: true,
    });
    assert.deepEqual(ready, [{ files: ["a.png"], cancelled: true }]);
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id,
      state: "cancelled",
      count: 1,
    });
    // Before the first picture came: no pictures, and why.
    const early = jobs.start(
      1,
      (run) =>
        new Promise<Made>((_, reject) => {
          run.signal.addEventListener("abort", () =>
            reject(new Error("The request was aborted.")),
          );
        }),
    );
    assert.equal(jobs.cancel(early), true);
    assert.deepEqual(await jobs.wait(early), {
      why: CANCELLED,
      cancelled: true,
    });
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: early,
      state: "cancelled",
      count: 0,
    });
    // A job that ended, or that there is not, isn't cancelled.
    const done = jobs.start(1, async () => ({ files: ["b.png"] }));
    await jobs.wait(done);
    assert.equal(jobs.cancel(done), false);
    assert.equal(jobs.cancel("pictures-99"), false);
    assert.deepEqual(told.at(-1), {
      type: "picture-job",
      id: done,
      state: "done",
      count: 1,
    });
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
      '<li class="tool picture-job" data-job="pictures-1" data-started="42"><span class="state" role="img" aria-label="Läuft"></span>Bilder in Arbeit: 2<span class="job-time">0:00</span><button type="button" class="job-cancel" data-cancel-job="pictures-1">Abbrechen</button></li>',
    );
    assert.match(
      chatEventHtml({
        type: "picture-job",
        id: "pictures-1",
        state: "running",
      }) ?? "",
      /data-started="0".*Pictures in the making: 1/,
    );
    // With what it will cost, where the provider prices a picture.
    assert.equal(
      chatEventHtml(
        {
          type: "picture-job",
          id: "pictures-1",
          state: "running",
          count: 2,
          started: 42,
          estimate: 0.0672,
        },
        de,
      ),
      '<li class="tool picture-job" data-job="pictures-1" data-started="42"><span class="state" role="img" aria-label="Läuft"></span>Bilder in Arbeit: 2<span class="job-cost">≈ 0,067 $</span><span class="job-time">0:00</span><button type="button" class="job-cancel" data-cancel-job="pictures-1">Abbrechen</button></li>',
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
      `<li class="message failure" data-job="pictures-2">Keine Bilder: ${refusal} Das Bildmodell hat das nach seinen eigenen Regeln abgelehnt, wie oft bei Figuren aus Spielen und Filmen, Logos und echten Personen; Promptline kann das nicht abschalten. Ein Bild des Motivs, das du selbst schickst, zeichnet Promptline mit „Für den Laser vektorisieren“ ohne Bildmodell in Linien nach.</li>`,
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
    // No rules of a model where a computer refused the connection.
    for (const why of [
      "Codex isn't installed here.",
      "OpenRouter couldn't be reached: net::ERR_CONNECTION_REFUSED",
      "The OpenAI API couldn't be reached: connect ECONNREFUSED 127.0.0.1:443",
      "The OpenAI API couldn't be reached: Connection refused",
    ]) {
      assert.doesNotMatch(
        chatEventHtml({
          type: "picture-job",
          id: "pictures-4",
          state: "failed",
          why,
        }) ?? "",
        /switch that off/,
        why,
      );
    }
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
