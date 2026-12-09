import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { build } from "esbuild";
import { mainFont, mainFontBytes } from "../src/main/font.ts";
import {
  fillShown,
  inProcessThread,
  Nesting,
  type NestMessage,
  type NestThread,
  nestShown,
  personalShown,
  threadOf,
} from "../src/main/nesting.ts";
import {
  createDocument,
  type Document,
  DocumentError,
} from "../src/shared/document/model.ts";
import type {
  NestProgress,
  NestRequest,
  NestResult,
} from "../src/shared/document/nest-job.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type {
  PersonalJob,
  PersonalResult,
} from "../src/shared/document/personal-job.ts";
import { personalRequest } from "../src/shared/document/personalize.ts";
import { nestParts } from "../src/shared/document/plates.ts";
import { FONT_FAMILY, textOutline } from "../src/shared/document/text.ts";
import type { NestLook } from "../src/shared/nest-look.ts";
import { drawing, rectangle } from "./nest-fixtures.ts";

/** Squares to nest, and the request that nests them. */
function squares(count = 6, turn = false): NestRequest {
  const document = drawing(
    300,
    200,
    Array.from({ length: count }, (_, at) => rectangle(30 + at, 20)),
  );
  return {
    document,
    parts: nestParts(document, Object.keys(document.objects)),
    turn,
  };
}

/** A tag with a name in a group, and a series of names of it, laid out as asked. */
function series(
  names: readonly string[],
  layout: PersonalJob["layout"] = "nest",
): { document: Document; job: Omit<PersonalJob, "personal" | "document"> } {
  const document = applyAll(createDocument({ width: 300, height: 200 }), [
    { type: "add-group", group: { id: "g", name: "Muster" } },
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "frame",
        name: "Frame",
        kind: "rect",
        transform: [1, 0, 0, 1, 10, 10],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        width: 40,
        height: 15,
        cornerRadius: 0,
        group: "g",
      },
    },
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "name",
        name: "Name",
        kind: "text",
        transform: [1, 0, 0, 1, 14, 14],
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        text: "Anna",
        fontFamily: FONT_FAMILY,
        fontSize: 5,
        d: textOutline(mainFont(), "Anna", 5) as string,
        group: "g",
      },
    },
  ]).document;
  return {
    document,
    job: {
      request: personalRequest(document, {
        design: ["name"],
        rows: names.map((name) => ({ Name: name })),
      }),
      layout,
      fonts: { [FONT_FAMILY]: mainFontBytes() },
      budget: 300,
    },
  };
}

/** A thread that tells what a test says, and how it was ended. */
function fakeThread() {
  const listeners = new Map<string, ((value: never) => void)[]>();
  const thread = {
    asked: null as NestRequest | null,
    terminated: 0,
    postMessage(request: NestRequest) {
      thread.asked = request;
    },
    on(event: string, listener: (value: never) => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      return thread;
    },
    terminate() {
      thread.terminated += 1;
    },
    emit(event: string, value: unknown) {
      for (const listener of listeners.get(event) ?? []) {
        listener(value as never);
      }
    },
  };
  return thread;
}

describe("the nesting beside the main process", () => {
  it("nests in the main process a slice at a time, and tells the ways", async () => {
    const nesting = new Nesting(() => inProcessThread(0, 0));
    assert.equal(nesting.drawing, null);
    const request = squares();
    const told: unknown[] = [];
    const running = nesting.run(request, (progress) => told.push(progress));
    assert.equal(nesting.drawing, request.document);
    const outcome = await running;
    assert.equal(outcome.kind, "done");
    const result = (outcome as { result: NestResult }).result;
    assert.equal(result.left, 0);
    assert.equal(result.placed.length, 6);
    assert.ok(told.length > 1);
    assert.equal(nesting.drawing, null);
    // Without a nesting that runs, there is nothing to end.
    assert.equal(nesting.cancel(), false);
  });

  it("ends a nesting that a new one, or a cancel, takes the place of", async () => {
    const nesting = new Nesting(() => inProcessThread(0));
    const first = nesting.run(squares(8, true), () => {});
    const second = nesting.run(squares(3), () => {});
    assert.deepEqual(await first, { kind: "cancelled" });
    assert.equal((await second).kind, "done");
    const third = nesting.run(squares(8, true), () => {});
    assert.equal(nesting.cancel(), true);
    assert.deepEqual(await third, { kind: "cancelled" });
  });

  it("fails where the worker does, however it fails, and hears nothing after", async () => {
    const threads: ReturnType<typeof fakeThread>[] = [];
    const nesting = new Nesting(() => {
      const thread = fakeThread();
      threads.push(thread);
      return thread as unknown as NestThread;
    });
    const told: unknown[] = [];
    const failed = nesting.run(squares(), (progress) => told.push(progress));
    const [thread] = threads as [ReturnType<typeof fakeThread>];
    assert.ok(thread.asked);
    const progress: NestProgress = {
      plate: 0,
      tried: 1,
      planned: 2,
      best: 0.5,
      operations: [],
    };
    thread.emit("message", { type: "progress", progress } as NestMessage);
    thread.emit("message", { type: "failed", message: "Out of cells" });
    await assert.rejects(failed, /Out of cells/);
    // What comes after the end is not heard.
    thread.emit("message", { type: "progress", progress } as NestMessage);
    thread.emit("exit", 1);
    assert.deepEqual(told, [progress]);
    assert.equal(thread.terminated, 1);
    const errs = nesting.run(squares(), () => {});
    threads[1]?.emit("error", new Error("No memory"));
    await assert.rejects(errs, /No memory/);
    const exits = nesting.run(squares(), () => {});
    threads[2]?.emit("exit", 3);
    await assert.rejects(exits, /ended without a result \(3\)/);
    // The end of a nesting before leaves the one after it running.
    const kept = nesting.run(squares(), () => {});
    const after = nesting.run(squares(), () => {});
    threads[3]?.emit("message", { type: "done", result: null });
    assert.deepEqual(await kept, { kind: "cancelled" });
    assert.notEqual(nesting.drawing, null);
    threads[4]?.emit("message", { type: "done", result: null });
    assert.deepEqual(await after, { kind: "done", result: null });
  });

  it("says why a nesting in the main process failed", async () => {
    const nesting = new Nesting(() => inProcessThread());
    await assert.rejects(
      nesting.run({ document: undefined } as unknown as NestRequest, () => {}),
      /undefined/,
    );
    const odd = {
      document: squares().document,
      get parts(): Document {
        throw "no parts";
      },
    };
    await assert.rejects(
      nesting.run(odd as unknown as NestRequest, () => {}),
      /no parts/,
    );
  });

  it("shows each way, then the step, and moves nothing where the drawing changed", async () => {
    const nesting = new Nesting(() => inProcessThread(0, 0));
    const request = squares();
    const history = { document: request.document };
    const looks: (NestLook | null)[] = [];
    const committed: NestResult[] = [];
    const outcome = await nestShown(
      nesting,
      history,
      { parts: request.parts },
      (look) => {
        // The step comes before the window shows the drawing again.
        assert.equal(committed.length, look ? 0 : 1);
        looks.push(look);
      },
      (result) => committed.push(result),
    );
    assert.equal(outcome.kind, "done");
    assert.equal(committed.length, 1);
    assert.deepEqual(looks[0], {
      kind: "nesting",
      document: request.document,
      tries: 0,
    });
    assert.ok(looks.length > 2);
    assert.equal(looks.at(-1), null);
    // Nothing to nest makes no step.
    const none = await nestShown(
      nesting,
      history,
      { parts: [] },
      () => {},
      () => assert.fail("no step"),
    );
    assert.deepEqual(none, { kind: "done", result: null });
    // A step of the drawing meanwhile cancels it.
    const changed = await nestShown(
      nesting,
      history,
      { parts: request.parts },
      (look) => {
        if (look?.kind === "nesting" && look.tries > 0) {
          history.document = { ...history.document };
        }
      },
      () => assert.fail("no step"),
    );
    assert.deepEqual(changed, { kind: "cancelled" });
    // As does Escape.
    history.document = request.document;
    const ended = nestShown(
      nesting,
      history,
      { parts: request.parts },
      () => {},
      () => assert.fail("no step"),
    );
    nesting.cancel();
    assert.deepEqual(await ended, { kind: "cancelled" });
  });

  it("makes a series of names beside the app, each copy and each way shown, then one step", async () => {
    const nesting = new Nesting(() => inProcessThread(0, 0));
    const { document, job } = series(["Anna", "Ben", "Carla", "Dieter"]);
    const history = { document };
    const looks: (NestLook | null)[] = [];
    const committed: PersonalResult[] = [];
    const outcome = await personalShown(
      nesting,
      history,
      job,
      (look) => looks.push(look),
      (made) => committed.push(made),
    );
    assert.equal(outcome.kind, "done");
    assert.equal(committed.length, 1);
    assert.equal(committed[0]?.label, "Make a series of 4 names");
    assert.deepEqual(looks[0], { kind: "series", document, made: 0, of: 4 });
    const made = looks.flatMap((look) =>
      look?.kind === "series" ? [look.made] : [],
    );
    assert.equal(made.at(-1), 4);
    // The copies show on the canvas as they come, then the ways of their nesting.
    const last = looks.findLast((look) => look?.kind === "series");
    assert.equal(
      Object.keys(last?.document.objects ?? {}).length,
      Object.keys(document.objects).length * 4,
    );
    assert.ok(looks.some((look) => look?.kind === "nesting"));
    assert.equal(looks.at(-1), null);
    // The window's own sheet marks what it shows, which the chat then doesn't.
    const own: (NestLook | null)[] = [];
    await personalShown(
      nesting,
      history,
      series(["Anna", "Ben"], "rows").job,
      (look) => own.push(look),
      () => {},
      true,
    );
    assert.ok(
      own.slice(0, -1).every((look) => look && "window" in look && look.window),
    );
    // A step of the drawing meanwhile cancels it, and nothing changes.
    const changed = await personalShown(
      nesting,
      history,
      job,
      (look) => {
        if (look?.kind === "series" && look.made > 0) {
          history.document = { ...history.document };
        }
      },
      () => assert.fail("no step"),
    );
    assert.deepEqual(changed, { kind: "cancelled" });
    // As does Escape.
    history.document = document;
    const ended = personalShown(
      nesting,
      history,
      job,
      () => {},
      () => assert.fail("no step"),
    );
    nesting.cancel();
    assert.deepEqual(await ended, { kind: "cancelled" });
  });

  it("fills the material with the drawings of files at the largest size, beside the app", async () => {
    const files = [
      {
        name: "Muster.svg",
        markup:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10mm" height="10mm"><rect x="1" y="1" width="8" height="8"/></svg>',
      },
    ];
    const nesting = new Nesting(() => inProcessThread(25, 0));
    const history = { document: createDocument({ width: 100, height: 100 }) };
    const looks: (NestLook | null)[] = [];
    const made: unknown[] = [];
    const outcome = await fillShown(
      nesting,
      history,
      files,
      {},
      (look) => looks.push(look),
      (filled) => made.push(filled),
    );
    assert.equal(outcome.kind, "done");
    assert.equal(made.length, 1);
    // Each size that it tried, then the ways at the size found, then nothing.
    assert.ok(looks.some((look) => look?.kind === "size"));
    assert.ok(looks.some((look) => look?.kind === "placing"));
    assert.equal(looks.at(-1), null);
    // A step of the drawing meanwhile cancels it.
    const changed = await fillShown(
      nesting,
      history,
      files,
      {},
      (look) => {
        if (look) {
          history.document = { ...history.document };
        }
      },
      () => assert.fail("no step"),
    );
    assert.deepEqual(changed, { kind: "cancelled" });
    // Where the drawing refuses, it fails as a DocumentError, which the chat reads.
    await assert.rejects(
      fillShown(
        nesting,
        history,
        files,
        { layer: "nowhere" },
        () => {},
        () => {},
      ),
      DocumentError,
    );
  });

  it("runs the bundle of the worker in a thread of its own", async () => {
    const folder = mkdtempSync(path.join(tmpdir(), "promptline-nest-"));
    try {
      const file = path.join(folder, "nest-worker.cjs");
      await build({
        entryPoints: ["src/main/nest-worker/index.ts"],
        outfile: file,
        bundle: true,
        format: "cjs",
        platform: "node",
        logLevel: "warning",
      });
      const nesting = new Nesting(() => threadOf(file));
      const told: unknown[] = [];
      const outcome = await nesting.run(squares(), (progress) =>
        told.push(progress),
      );
      assert.equal(outcome.kind, "done");
      assert.equal((outcome as { result: NestResult }).result.placed.length, 6);
      assert.ok(told.length > 0);
      // A worker that fails says why.
      await assert.rejects(
        nesting.run(
          { document: undefined } as unknown as NestRequest,
          () => {},
        ),
        /undefined/,
      );
      // A series of names, its copies told before the ways of their nesting.
      const { document, job } = series(["Anna", "Ben", "Carla"]);
      const heard: unknown[] = [];
      const personal = await nesting.run<PersonalResult>(
        { personal: true, document, ...job },
        (each) => heard.push(each),
      );
      assert.equal(personal.kind, "done");
      assert.equal(
        (personal as { result: PersonalResult }).result.copies.length,
        3,
      );
      assert.ok(heard.some((each) => (each as { made?: number }).made === 3));
      // A worker ended at once gives nothing.
      const ended = nesting.run(squares(20, true), () => {});
      nesting.cancel();
      assert.deepEqual(await ended, { kind: "cancelled" });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
