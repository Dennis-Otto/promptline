import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type JobHost,
  jobKey,
  notBusy,
  SOLIDCRAFT_BUDGET,
  solidcraftJob,
  waitForSolidcraft,
  workText,
} from "../src/main/mcp/solid-jobs.ts";
import type { SolidcraftWork } from "../src/main/solidcraft/build.ts";
import { createDocument } from "../src/shared/document/model.ts";

/** A promise with its resolve and reject, for a job that ends when the test says. */
function later<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** A build of SolidCraft that came so far. */
function building(more: Partial<SolidcraftWork> = {}): SolidcraftWork {
  return {
    kind: "build",
    started: Date.now() - 12_000,
    done: 87,
    total: 156,
    part: "Rad 3",
    stage: null,
    ...more,
  };
}

/** SolidCraft for the jobs, busy as the test says, with a budget of a few ms. */
function host(budget = 20) {
  let work: SolidcraftWork | null = null;
  const idle = later<void>();
  const solid: JobHost & {
    work(next: SolidcraftWork | null): void;
    done(): void;
  } = {
    budget,
    busy: () => work,
    idle: () => idle.promise,
    work: (next) => {
      work = next;
    },
    done: () => idle.resolve(),
  };
  return solid;
}

describe("the jobs of SolidCraft for the chat", () => {
  it("answer a call that is done within the budget at once, as the tool does", async () => {
    // A SolidCraft without a budget of its own waits as long as SOLIDCRAFT_BUDGET.
    const solid: JobHost = {};
    assert.equal(SOLIDCRAFT_BUDGET, 300_000);
    assert.equal(
      await solidcraftJob(
        solid,
        "build_in_solidcraft",
        "1",
        async () => "built",
      ),
      "built",
    );
    // The next call starts a job of its own.
    assert.equal(
      await solidcraftJob(
        solid,
        "build_in_solidcraft",
        "1",
        async () => "again",
      ),
      "again",
    );
  });

  it("say what runs already where another call comes, also of a SolidCraft that never says what it does", async () => {
    // Without busy(), as the interface allows, there is no work to name.
    const solid: JobHost = { budget: 20 };
    const build = later<string>();
    await solidcraftJob(solid, "build_in_solidcraft", "1", () => build.promise);
    await assert.rejects(
      solidcraftJob(solid, "export_model", "1", async () => "never"),
      /still busy with an earlier build_in_solidcraft \(for \d+ s: [^)]+\), so this call didn't run/,
    );
    build.resolve("built");
  });

  it("answer how far a job came where it runs past the budget, and give its answer to the same call again", async () => {
    const solid = host();
    const build = later<string>();
    let started = 0;
    // SolidCraft is busy with the job once it starts.
    const work = () => {
      started += 1;
      solid.work(building());
      return build.promise;
    };
    const first = await solidcraftJob(solid, "build_in_solidcraft", "1", work);
    assert.deepEqual(
      { ...(first as object), seconds: undefined },
      {
        running: true,
        tool: "build_in_solidcraft",
        seconds: undefined,
        progress: "the build built 87 of 156 parts, the last Rad 3",
        next: "SolidCraft goes on with it: call wait_for_solidcraft to wait for its answer, and tell the user how far it is.",
      },
    );
    // The same call waits for the same job, which it doesn't start again.
    const again = solidcraftJob(solid, "build_in_solidcraft", "1", work);
    const waiting = waitForSolidcraft(solid);
    build.resolve("built");
    assert.equal(await again, "built");
    assert.equal(await waiting, "built");
    assert.equal(started, 1);
    // Once taken, nothing runs for the chat.
    solid.work(null);
    assert.deepEqual(await waitForSolidcraft(solid), {
      running: false,
      note: "SolidCraft does nothing for the chat.",
    });
  });

  it("refuse another call at once while a job runs, saying what runs and how far", async () => {
    const solid = host();
    const build = later<string>();
    await solidcraftJob(solid, "build_in_solidcraft", "1", () => {
      solid.work(building({ stage: "joints" }));
      return build.promise;
    });
    await assert.rejects(
      solidcraftJob(solid, "show_3d", "1:{}", async () => "view"),
      /^DocumentError: SolidCraft is still busy with an earlier build_in_solidcraft \(for \d+ s: the build built all 156 parts and sweeps the joints\), so this call didn't run\. wait_for_solidcraft waits for it; then call this again\.$/,
    );
    // A build of the design as it changed since waits too.
    await assert.rejects(
      solidcraftJob(solid, "build_in_solidcraft", "2", async () => "built"),
      /busy with an earlier build_in_solidcraft/,
    );
    // Its failure is the answer of the call that waits for it.
    build.reject(new Error("SolidCraft closed."));
    await assert.rejects(waitForSolidcraft(solid), /SolidCraft closed\./);
  });

  it("let go of a job that no call took once another call comes", async () => {
    const solid = host();
    const build = later<string>();
    await solidcraftJob(solid, "build_in_solidcraft", "1", () => build.promise);
    build.resolve("built");
    await build.promise;
    // SolidCraft is done: the new call runs.
    assert.equal(
      await solidcraftJob(
        solid,
        "read_from_solidcraft",
        "1:false",
        async () => "read",
      ),
      "read",
    );
  });

  it("refuse a call at once while SolidCraft builds what the user started in the window, and wait for it", async () => {
    const solid = host();
    solid.work(building({ total: 0, done: 0, part: null }));
    await assert.rejects(
      solidcraftJob(solid, "build_in_solidcraft", "1", async () => "built"),
      /busy with what the user started in Promptline's window \(for \d+ s: the build has built no part yet\)/,
    );
    assert.throws(() => notBusy(solid), /busy with something else/);
    const waited = (await waitForSolidcraft(solid)) as { running: boolean };
    assert.equal(waited.running, true);
    solid.done();
    assert.deepEqual(await waitForSolidcraft(solid), {
      running: false,
      note: "SolidCraft is done with what the user started in the window.",
    });
    // Without a way to wait for it, nothing runs for the chat.
    assert.deepEqual(
      await waitForSolidcraft({ busy: () => solid.busy?.() ?? null }),
      {
        running: false,
        note: "SolidCraft does nothing for the chat.",
      },
    );
  });

  it("let a call run where SolidCraft says nothing of what it does", async () => {
    const solid: JobHost = { budget: 20 };
    const build = later<string>();
    const first = (await solidcraftJob(
      solid,
      "build_in_solidcraft",
      "1",
      () => build.promise,
    )) as { progress: string };
    assert.equal(first.progress, "SolidCraft is done");
    build.resolve("built");
    assert.equal(await waitForSolidcraft(solid), "built");
    notBusy(solid);
    notBusy(undefined);
  });

  it("know the same design again by its key, with what else the call asks", () => {
    const document = createDocument({ width: 100, height: 100 });
    assert.equal(jobKey(document), jobKey(document));
    assert.notEqual(jobKey(document, { apply: true }), jobKey(document));
    assert.notEqual(
      jobKey(createDocument({ width: 100, height: 100 })),
      jobKey(document),
    );
  });

  it("say how far SolidCraft came, in words for the agent", () => {
    assert.equal(workText(null), "SolidCraft is done");
    assert.equal(
      workText(building({ stage: "check" })),
      "the build built all 156 parts and checks the model against the plates",
    );
    assert.equal(
      workText(building({ stage: "picture" })),
      "the build built all 156 parts and takes the picture of the model",
    );
    assert.equal(
      workText(building({ kind: "view", total: 0 })),
      "takes the view",
    );
    assert.equal(
      workText(building({ kind: "view" })),
      "the build for the view built 87 of 156 parts, the last Rad 3",
    );
    assert.equal(workText(building({ kind: "read" })), "reads the design back");
    assert.equal(
      workText(building({ kind: "mesh" })),
      "reads the model of a body",
    );
  });
});
