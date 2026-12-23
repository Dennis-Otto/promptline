// What a call of a tool may still change once whoever asked for it is gone, as after
// Stop, or once the user works on another drawing: nothing, in any tab.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { askedNow, stillAsked, whyEnded } from "../src/main/mcp/asked.ts";
import {
  fillPlaceholder,
  PLACEHOLDER_URL,
} from "../src/main/mcp/picture-maker-tools.ts";
import { startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import type { GeometryAnswer } from "../src/shared/geometry-request.ts";
import { encodePng } from "../src/shared/png.ts";

/** What a test closes after it, such as its server. */
const closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closing.splice(0)) {
    await close();
  }
});

/** A drawing of one square, whose id every drawing begins with. */
function square(x = 10): Document {
  return applyAll(createDocument(), [
    {
      type: "add-object",
      layer: "layer-1",
      index: 0,
      object: {
        id: "rect-1",
        kind: "rect",
        name: "Square",
        transform: [1, 0, 0, 1, x, 10],
        style: { fill: "#e03131", stroke: null, strokeWidth: 0 },
        process: null,
        width: 20,
        height: 20,
        cornerRadius: 0,
      },
    },
  ]).document;
}

/** The answer of the window to a contour: a path beside the square. */
const contour: GeometryAnswer = {
  label: "Contour",
  operations: [
    {
      type: "add-object",
      layer: "layer-1",
      index: 1,
      object: {
        id: "path-1",
        kind: "path",
        name: "Contour",
        transform: [1, 0, 0, 1, 0, 0],
        style: { fill: null, stroke: "#000000", strokeWidth: 0.1 },
        process: null,
        d: "M0 0 L10 0 L10 10 Z",
      },
    },
  ],
};

/** A window that answers once the test lets it, and says when it was asked. */
function slowWindow(answer: GeometryAnswer = contour) {
  const asked = Promise.withResolvers<void>();
  const open = Promise.withResolvers<void>();
  return {
    asked: asked.promise,
    answer: () => open.resolve(),
    geometry: async () => {
      asked.resolve();
      await open.promise;
      return answer;
    },
  };
}

/** The server over a history, and a call of a tool over HTTP that a signal ends, as Stop does. */
async function served(options: Partial<Workspace> & { history: History }) {
  const running = await startMcp({
    clients: new Map([["token-of-the-chat", "Claude Code"]]),
    changed: () => {},
    ...options,
  });
  closing.push(() => running.close());
  return (name: string, args: object, signal: AbortSignal) =>
    fetch(running.url, {
      method: "POST",
      signal,
      headers: {
        authorization: "Bearer token-of-the-chat",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }).then(
      () => "answered",
      (error: Error) => error.name,
    );
}

/** Waits until something is so, for 5 seconds at most. */
async function until(so: () => boolean): Promise<void> {
  for (let tries = 0; !so() && tries < 500; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(so());
}

const run = (workspace: Workspace, name: string, args: object) =>
  (TOOLS.find((each) => each.name === name) as (typeof TOOLS)[number]).run(
    workspace,
    args as never,
  );

describe("a call that ended", () => {
  it("is one whose asker is gone, or whose drawing isn't the one that is open", () => {
    const history = new History(square());
    const stop = new AbortController();
    const asked = askedNow({ history }, stop.signal);
    assert.equal(whyEnded(asked), null);
    stillAsked(asked);
    // Another tab, then back on its own.
    const parked = history.park();
    history.resume({
      document: createDocument(),
      done: [],
      undone: [],
      revision: 0,
    });
    assert.match(whyEnded(asked) ?? "", /works on another drawing now/);
    assert.throws(() => stillAsked(asked), /works on another drawing now/);
    history.resume(parked);
    assert.equal(whyEnded(asked), null);
    // A file opened in the same tab is another drawing as well.
    history.reset(square());
    assert.match(whyEnded(asked) ?? "", /works on another drawing now/);
    // One that no server asked for has nobody who goes.
    assert.equal(whyEnded({ history }), null);
    stop.abort();
    assert.match(whyEnded(asked) ?? "", /was stopped/);
  });

  it("changes nothing after Stop, neither its own drawing nor that of another tab", async () => {
    for (const elsewhere of [false, true]) {
      const history = new History(square());
      const window = slowWindow();
      const call = await served({ history, geometry: window.geometry });
      const stop = new AbortController();
      const answered = call("make_sticker", { ids: ["rect-1"] }, stop.signal);
      await window.asked;
      stop.abort();
      assert.equal(await answered, "AbortError");
      // The server hears of the connection that closed a moment later.
      await new Promise((resolve) => setTimeout(resolve, 250));
      const parked = history.park();
      if (elsewhere) {
        // The other drawing has a square of the same id, as most do.
        history.resume({
          document: square(100),
          done: [],
          undone: [],
          revision: 0,
        });
      }
      const before = history.document;
      window.answer();
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(history.document, before);
      assert.equal(history.steps.length, 0);
      if (elsewhere) {
        history.resume(parked);
        assert.deepEqual(Object.keys(history.document.objects), ["rect-1"]);
      }
    }
  });

  it("ends run_tools at the next call, with the changes before it taken back", async () => {
    const history = new History(square());
    const call = await served({
      history,
      drawn: () => new Promise((resolve) => setTimeout(resolve, 5)),
    });
    const stop = new AbortController();
    const answered = call(
      "run_tools",
      {
        label: "Hundred rectangles",
        calls: Array.from({ length: 100 }, (_, at) => ({
          tool: "add_shape",
          args: { kind: "rect", x: at, y: 0, width: 1, height: 1 },
        })),
      },
      stop.signal,
    );
    await until(() => history.steps.length >= 3);
    stop.abort();
    assert.equal(await answered, "AbortError");
    await until(() => history.steps.length === 0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.deepEqual(Object.keys(history.document.objects), ["rect-1"]);
  });

  it("says in run_tools what stays in the drawing that the user left", async () => {
    const history = new History(square());
    const other = {
      document: square(100),
      done: [],
      undone: [],
      revision: 0,
    };
    const workspace: Workspace = {
      history,
      client: "Test agent",
      changed: () => {},
      // The user goes to another tab as the window draws the first change.
      drawn: async () => history.resume(other),
    };
    const shape = {
      tool: "add_shape",
      args: { kind: "rect", x: 0, y: 0, width: 1, height: 1 },
    };
    await assert.rejects(
      async () =>
        run(askedNow(workspace), "run_tools", {
          label: "Two",
          calls: [shape, { tool: "get_document" }, shape],
        }),
      /Call 2 of 3, get_document, failed: The user works on another drawing now.*the changes before it stay in the drawing that the user left/,
    );
    assert.equal(history.document, other.document);
  });

  it("asks no picture model in the place of what was stopped", async () => {
    const picture = {
      id: "image-1",
      kind: "image",
      name: "Photo",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 20,
      height: 20,
      src: `data:image/png;base64,${Buffer.from(encodePng({ width: 1, height: 1, rgba: new Uint8Array(4) })).toString("base64")}`,
    } as DrawObject;
    const document = applyAll(createDocument(), [
      { type: "add-object", layer: "layer-1", index: 0, object: picture },
    ]).document;
    for (const prepare of ["silhouette", "line-art"]) {
      const history = new History(document);
      const stop = new AbortController();
      let generated = 0;
      const workspace: Workspace = {
        history,
        client: "Test agent",
        changed: () => {},
        geometry: async () => {
          stop.abort();
          return { unavailable: "the model didn't come" };
        },
        generate: async () => {
          generated += 1;
          return { why: "none" };
        },
      };
      await assert.rejects(
        async () =>
          run(askedNow(workspace, stop.signal), "vectorize_picture", {
            id: "image-1",
            prepare,
          }),
        /The call was stopped/,
      );
      assert.equal(generated, 0);
    }
  });

  it("fills no placeholder of another drawing, which has the same id", () => {
    const holder = {
      id: "image-1",
      kind: "image",
      name: "Picture",
      transform: [1, 0, 0, 1, 0, 0],
      style: { fill: null, stroke: null, strokeWidth: 0 },
      process: null,
      width: 20,
      height: 20,
      src: PLACEHOLDER_URL,
    } as DrawObject;
    const document = applyAll(createDocument(), [
      { type: "add-object", layer: "layer-1", index: 0, object: holder },
    ]).document;
    const history = new History(document);
    const workspace = askedNow<Workspace>({
      history,
      client: "Test agent",
      changed: () => {},
    });
    history.resume({ document, done: [], undone: [], revision: 0 });
    fillPlaceholder(workspace, "image-1", { why: "no picture" });
    assert.equal(history.document, document);
  });
});

describe("the steps of an answer that run_tools makes one", () => {
  it("stay those of the answer, which the chat takes back", () => {
    const history = new History(square());
    const commit = (x: number) => {
      history.commit({
        label: `To ${x}`,
        author: { kind: "agent", client: "Claude Code" },
        operations: [
          {
            type: "update-object",
            id: "rect-1",
            patch: { transform: [1, 0, 0, 1, x, 0] },
          },
        ],
      });
      return history.steps.at(-1) as (typeof history.steps)[number];
    };
    const start = history.document;
    // The answer ended, as after Stop, before the last step and the merge.
    const first = commit(20);
    history.markTurn("turn-1", [first]);
    const last = commit(30);
    assert.equal(history.merge([first, last], "Moves"), 1);
    assert.deepEqual(history.turns(), { "turn-1": { done: true, later: 0 } });
    assert.equal(history.undoTurn("turn-1"), 1);
    assert.deepEqual(history.document, start);
  });
});
