import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { z } from "zod";
import {
  KEPT_CHARACTERS,
  KEPT_ITEMS,
  LEAST_RESULT,
  LIVE_PAUSE,
  livePause,
  MAX_ANSWERS,
  MAX_RESULT,
  REFUSED,
  type RunAnswer,
  refusedWith,
  runTools,
  trimmed,
} from "../src/main/mcp/run-tools.ts";
import { INSTRUCTIONS, startMcp } from "../src/main/mcp/server.ts";
import { TOOLS } from "../src/main/mcp/tools.ts";
import {
  isToolImage,
  type Tool,
  type ToolImage,
  type Workspace,
} from "../src/main/mcp/workspace.ts";
import { chatEventHtml, toolLabel } from "../src/renderer/page.ts";
import { phoneChatHtml } from "../src/renderer/phone/view.ts";
import {
  type Author,
  History,
  type Transaction,
} from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";
import { wholeChat } from "./whole-chat.ts";

const agent = { kind: "agent", client: "Test agent" } as const;
const user = { kind: "user" } as const;
const move = (id: string, x: number): Operation => ({
  type: "update-object",
  id,
  patch: { transform: [1, 0, 0, 1, x, 0] },
});

/** A workspace of the tools that notes each document the window got and each pause it had to draw. */
function workspace(document: Document = welcomeDocument()) {
  const changes: Document[] = [];
  let pauses = 0;
  const space: Workspace = {
    history: new History(document),
    client: "Test agent",
    changed: (changed) => changes.push(changed),
    drawn: async () => {
      pauses += 1;
    },
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never);
  };
  return { space, changes, pauses: () => pauses, call };
}

/** The words of a text of a document. */
const textOfObject = (document: Document | undefined, id: string) =>
  (document?.objects[id] as (DrawObject & { text: string }) | undefined)?.text;

/** A tool of a test, which runs what it is given with the workspace that run_tools gives it. */
function fakeTool(
  name: string,
  run: (workspace: Workspace) => unknown,
  input: z.ZodRawShape = {},
): Tool {
  return { name, title: name, description: name, input, readOnly: false, run };
}

/** A step of the agent that moves the star, as a tool commits it. */
const starMoved = (x: number) => (workspace: Workspace) => {
  workspace.history.commit({
    label: `Move to ${x}`,
    author: agent,
    operations: [move("star", x)],
  });
  return { moved: x };
};

describe("steps of the history made one", () => {
  it("make each run of them in a row one step under a label, which undo and redo take as one", () => {
    const history = new History(welcomeDocument());
    const start = history.document;
    const commit = (label: string, x: number, author: Author = agent) =>
      history.commit({ label, author, operations: [move("star", x)] });
    commit("A", 10);
    commit("B", 20);
    const [a, b] = history.steps;
    commit("By hand", 30, user);
    commit("C", 40);
    const c = history.steps.at(-1) as Transaction;
    commit("D", 50);
    history.undo();
    const d = history.undone[0] as Transaction;
    // D was undone: it stays as it is, and the others make two steps around the user's.
    assert.equal(
      history.merge([a as Transaction, b as Transaction, c, d], "Batch"),
      2,
    );
    assert.deepEqual(
      history.steps.map((step) => step.label),
      ["Batch", "By hand", "Batch"],
    );
    assert.deepEqual(history.steps[0]?.author, agent);
    assert.equal(history.steps[0]?.operations.length, 2);
    const revision = history.revision;
    history.undo();
    history.undo();
    history.undo();
    assert.deepEqual(history.document, start);
    assert.ok(history.revision > revision);
    history.redo();
    assert.deepEqual(
      (history.document.objects.star as DrawObject).transform,
      [1, 0, 0, 1, 20, 0],
    );
    // Steps that aren't done make nothing.
    assert.equal(history.merge([], "Nothing"), 0);
  });

  it("are taken back as though never made, the newest first, while the newest is one of them", () => {
    const history = new History(welcomeDocument());
    const start = history.document;
    history.commit({
      label: "A",
      author: agent,
      operations: [move("star", 5)],
    });
    history.commit({
      label: "B",
      author: agent,
      operations: [move("star", 9)],
    });
    const revision = history.revision;
    assert.equal(history.drop([...history.steps]), 2);
    assert.deepEqual(history.document, start);
    assert.equal(history.canRedo, false);
    assert.equal(history.steps.length, 0);
    assert.ok(history.revision > revision);
    // A step of someone else on top keeps those under it.
    history.commit({
      label: "A",
      author: agent,
      operations: [move("star", 5)],
    });
    const ours = [...history.steps];
    history.commit({
      label: "By hand",
      author: user,
      operations: [move("star", 7)],
    });
    const before = history.revision;
    assert.equal(history.drop(ours), 0);
    assert.equal(history.revision, before);
    assert.equal(history.steps.length, 2);
  });
});

describe("run_tools", () => {
  /** A drawing of twenty texts and ten rectangles, each a step of its own. */
  async function drawing() {
    const made = workspace(createDocument());
    for (let at = 0; at < 20; at += 1) {
      await made.call("add_text", {
        text: `Name ${at + 1}`,
        x: 10,
        y: 10 + at * 8,
        name: `Name ${at + 1}`,
      });
    }
    for (let at = 0; at < 10; at += 1) {
      made.call("add_shape", {
        kind: "rect",
        x: 100,
        y: 10 + at * 15,
        width: 20,
        height: 10,
        name: `Box ${at + 1}`,
      });
    }
    return made;
  }

  /** The calls of the sample flow: twenty new names, ten moves and an align. */
  const sampleCalls = [
    ...Array.from({ length: 20 }, (_, at) => ({
      tool: "update_object",
      args: { id: `Name ${at + 1}`, text: `Muster ${at + 1}` },
    })),
    ...Array.from({ length: 10 }, (_, at) => ({
      tool: "update_object",
      args: { id: `Box ${at + 1}`, left: 150 + at },
    })),
    {
      tool: "align_objects",
      args: {
        ids: Array.from({ length: 10 }, (_, at) => `Box ${at + 1}`),
        how: "left",
      },
    },
  ];

  it("runs twenty names, ten moves and an align as one step of the agent, which one undo takes back", async () => {
    const { space, changes, pauses, call } = await drawing();
    const history = space.history;
    const before = history.document;
    const steps = history.steps.length;
    changes.length = 0;
    const answer = (await call("run_tools", {
      label: "Namen eintragen",
      calls: sampleCalls,
    })) as RunAnswer;
    assert.equal(answer.label, "Namen eintragen");
    assert.equal(answer.steps, 1);
    assert.deepEqual(
      answer.results.map((each) => each.tool),
      sampleCalls.map((each) => each.tool),
    );
    assert.deepEqual(
      (answer.results[0]?.result as { changed: string[] } | undefined)?.changed,
      ["text", "d"],
    );
    assert.deepEqual(
      (answer.results[30]?.result as { box: unknown } | undefined)?.box,
      {
        x: 150,
        y: 10,
        width: 20,
        height: 145,
      },
    );
    assert.equal(history.steps.length, steps + 1);
    assert.deepEqual(history.steps.at(-1)?.label, "Namen eintragen");
    assert.deepEqual(history.steps.at(-1)?.author, agent);
    const after = history.document;
    assert.equal(
      (after.objects["text-20"] as DrawObject & { text: string }).text,
      "Muster 20",
    );
    // The window got each change as it came, with a pause to draw it before the next,
    // and the step once more at the end for its list.
    assert.equal(changes.length, 32);
    assert.equal(pauses(), 30);
    assert.equal(textOfObject(changes[0], "text-1"), "Muster 1");
    assert.equal(textOfObject(changes[0], "text-2"), "Name 2");
    assert.equal(changes.at(-1), after);
    history.undo();
    assert.deepEqual(history.document, before);
    history.redo();
    assert.deepEqual(history.document, after);
  });

  it("reads and changes in turn, pausing only after a change that another call follows", async () => {
    const { space, changes, pauses, call } = workspace();
    const answer = (await call("run_tools", {
      label: "Probe",
      calls: [
        { tool: "get_document" },
        {
          tool: "add_shape",
          args: { kind: "rect", x: 0, y: 0, width: 5, height: 5 },
        },
        { tool: "measure", args: { ids: ["rect-1"] } },
        {
          tool: "add_shape",
          args: { kind: "ellipse", x: 9, y: 9, radiusX: 2, radiusY: 2 },
        },
      ],
    })) as RunAnswer;
    assert.equal(answer.steps, 1);
    assert.deepEqual(answer.results[1]?.result, {
      id: "rect-1",
      layer: "engrave",
      box: { x: 0, y: 0, width: 5, height: 5 },
    });
    assert.equal(pauses(), 1);
    assert.equal(changes.length, 3);
    assert.equal(space.history.steps.at(-1)?.label, "Probe");
    // Reading alone makes no step, and tells the window nothing.
    changes.length = 0;
    const read = (await call("run_tools", {
      label: "Lesen",
      calls: [{ tool: "get_document" }, { tool: "list_checkpoints" }],
    })) as RunAnswer;
    assert.equal(read.steps, 0);
    assert.equal(changes.length, 0);
    assert.equal(space.history.steps.length, 1);
  });

  it("takes back the changes before a call that fails, and says which failed, why and what those before answered", async () => {
    const { space, changes, call } = workspace();
    const before = space.history.document;
    await assert.rejects(
      async () =>
        call("run_tools", {
          label: "Probe",
          calls: [
            {
              tool: "add_shape",
              args: { kind: "rect", x: 0, y: 0, width: 5, height: 5 },
            },
            { tool: "get_feature_tree" },
            { tool: "update_object", args: { id: "Nope", left: 3 } },
            {
              tool: "add_shape",
              args: { kind: "rect", x: 9, y: 9, width: 5, height: 5 },
            },
          ],
        }),
      (error: Error) => {
        assert.ok(error instanceof DocumentError);
        assert.match(
          error.message,
          /Call 3 of 4, update_object, failed: The document has no object, group or layer with the id or the name Nope\..* The calls after it didn't run, and the changes before it were taken back, so nothing of run_tools stays\. The answers before it: \[\{"tool":"add_shape","result":\{"id":"rect-1".*\{"tool":"get_feature_tree"/,
        );
        return true;
      },
    );
    assert.deepEqual(space.history.document, before);
    assert.equal(space.history.steps.length, 0);
    assert.equal(space.history.canRedo, false);
    assert.deepEqual(changes.at(-1), before);
    // A first call that fails had nothing before it.
    changes.length = 0;
    await assert.rejects(
      async () =>
        call("run_tools", {
          label: "Probe",
          calls: [{ tool: "remove_objects", args: { ids: ["Nope"] } }],
        }),
      /Call 1 of 1, remove_objects, failed: .* The calls after it didn't run, and nothing had changed before it\. The answers before it: none$/s,
    );
    assert.equal(changes.length, 0);
  });

  it("goes on past a call that only reads and fails, which changed nothing, and says why", async () => {
    const late = (thrown: Error) => ({
      ...fakeTool("late_picture", () => {
        throw thrown;
      }),
      readOnly: true,
    });
    const { space } = workspace();
    const answer = (await runTools(
      space,
      {
        label: "Move and look",
        calls: [
          { tool: "move_star", args: {} },
          { tool: "late_picture" },
          { tool: "move_again", args: {} },
        ],
      },
      [
        fakeTool("move_star", starMoved(10)),
        late(new DocumentError("The window drew no picture.")),
        fakeTool("move_again", starMoved(20)),
      ],
      isToolImage,
    )) as RunAnswer;
    assert.deepEqual(answer.results, [
      { tool: "move_star", result: { moved: 10 } },
      {
        tool: "late_picture",
        result: null,
        failed: "The window drew no picture.",
      },
      { tool: "move_again", result: { moved: 20 } },
    ]);
    assert.equal(answer.steps, 1);
    // A failure that is no refusal, or a reading call that changed the drawing, still
    // takes all back.
    for (const tool of [
      late(new Error("Broken")),
      {
        ...fakeTool("late_picture", (changing) => {
          starMoved(30)(changing);
          throw new DocumentError("Too late.");
        }),
        readOnly: true,
      },
    ]) {
      const again = workspace();
      await assert.rejects(
        runTools(
          again.space,
          { label: "Look", calls: [{ tool: "late_picture" }] },
          [tool],
          isToolImage,
        ),
        /Call 1 of 1, late_picture, failed/,
      );
      assert.equal(again.space.history.steps.length, 0);
    }
  });

  it("keeps a layer that a call left empty until its end, for a later call to fill, and then takes it where it stays empty", async () => {
    const { space, call } = workspace(createDocument());
    const layers = space.history.document.layers.length;
    await call("run_tools", {
      label: "Holes",
      calls: [
        { tool: "add_layer", args: { name: "Holes", process: "cut" } },
        {
          tool: "add_shape",
          args: {
            kind: "rect",
            x: 0,
            y: 0,
            width: 5,
            height: 5,
            layer: "holes",
            name: "Hole 1",
          },
        },
        { tool: "remove_objects", args: { ids: ["Hole 1"] } },
        {
          tool: "add_shape",
          args: {
            kind: "rect",
            x: 9,
            y: 9,
            width: 5,
            height: 5,
            layer: "Holes",
            name: "Hole 2",
          },
        },
      ],
    });
    const holes = space.history.document.layers.find(
      (layer) => layer.name === "Holes",
    );
    assert.equal(holes?.objects.length, 1);
    assert.equal(space.history.steps.length, 1);
    await call("run_tools", {
      label: "Gone",
      calls: [
        { tool: "add_layer", args: { name: "Spare", process: "cut" } },
        {
          tool: "add_shape",
          args: {
            kind: "rect",
            x: 0,
            y: 0,
            width: 5,
            height: 5,
            layer: "Spare",
            name: "Spare 1",
          },
        },
        { tool: "remove_objects", args: { ids: ["Spare 1"] } },
      ],
    });
    assert.equal(space.history.document.layers.length, layers + 1);
    assert.equal(
      space.history.document.layers.some((layer) => layer.name === "Spare"),
      false,
    );
    // One step, which undo takes back with the layer.
    assert.equal(space.history.steps.length, 2);
    space.history.undo();
    assert.equal(space.history.document.layers.length, layers + 1);
  });

  it("keeps a step that the user made meanwhile, its own steps around it each one step", async () => {
    let space: Workspace | null = null;
    const byHand = fakeTool("by_hand", async () => {
      await Promise.resolve();
      // The user drags the circle while the call waits, as for the window.
      space?.history.commit({
        label: "By hand",
        author: user,
        operations: [move("circle", 3)],
      });
      return { waited: true };
    });
    const failing = fakeTool("failing", () => {
      throw new DocumentError("It went wrong.");
    });
    const tools = [fakeTool("move_star", starMoved(10)), byHand, failing];
    const made = workspace();
    space = made.space;
    const answer = (await runTools(
      made.space,
      {
        label: "Batch",
        calls: [
          { tool: "move_star" },
          { tool: "by_hand" },
          { tool: "move_star" },
        ],
      },
      tools,
      isToolImage,
    )) as RunAnswer;
    assert.equal(answer.steps, 2);
    assert.deepEqual(
      made.space.history.steps.map((step) => step.label),
      ["Batch", "By hand", "Batch"],
    );
    // A call that fails with the user's step on top: the changes under it stay, as one step.
    const again = workspace();
    space = again.space;
    again.changes.length = 0;
    await assert.rejects(
      runTools(
        again.space,
        {
          label: "Batch",
          calls: [
            { tool: "move_star" },
            { tool: "by_hand" },
            { tool: "failing" },
          ],
        },
        tools,
        isToolImage,
      ),
      /Call 3 of 3, failing, failed: It went wrong\. The calls after it didn't run, and a step was made meanwhile on top of changes before it, which stay as one step that undo takes back\./,
    );
    assert.deepEqual(
      again.space.history.steps.map((step) => step.label),
      ["Batch", "By hand"],
    );
    // The window hears of the step under its new label.
    assert.equal(again.changes.length, 1);
  });

  it("refuses, before any call runs, a call that names no tool, has wrong arguments or can't run inside it", async () => {
    const { space, changes, call } = workspace();
    const refused = async (calls: unknown[], pattern: RegExp) => {
      await assert.rejects(
        async () => call("run_tools", { label: "Probe", calls }),
        pattern,
      );
    };
    const first = {
      tool: "add_shape",
      args: { kind: "rect", x: 0, y: 0, width: 5, height: 5 },
    };
    await refused(
      [first, { tool: "draw_magic" }],
      /Call 2 of 2, draw_magic, names no tool of Promptline\. Nothing ran, so nothing changed\.$/,
    );
    await refused(
      [first, { tool: "update_object", args: { id: 3 } }],
      /Call 2 of 2, update_object, has wrong arguments: id: .*\. Nothing ran, so nothing changed\.$/,
    );
    await refused(
      [first, { tool: "run_tools", args: { label: "Inner", calls: [first] } }],
      /Call 2 of 2, run_tools, can't run inside run_tools: run_tools doesn't run inside itself/,
    );
    await refused(
      [{ tool: "undo" }],
      /can't run inside run_tools: run_tools is one step of the history itself/,
    );
    await refused(
      [{ tool: "generate_pictures", args: { prompt: "A tree" } }],
      /waits for the picture model and for the user's choice/,
    );
    await refused(
      [
        {
          tool: "vectorize_picture",
          args: { id: "Picture", prepare: "line-art" },
        },
      ],
      /with prepare, it waits for a model that prepares the picture/,
    );
    await refused(
      [{ tool: "remove_background", args: { id: "Picture" } }],
      /unless method is plain, ISNet may download first/,
    );
    await refused(
      [{ tool: "vectorize_picture", args: { id: "Picture", saveSvg: true } }],
      /with saveSvg, the user chooses where to save the drawing/,
    );
    await refused(
      [{ tool: "cut_scan" }],
      /it may fetch the last scan of the user's C1 or O1/,
    );
    await refused(
      [
        {
          tool: "make_depth_map",
          args: { id: "Picture", method: "picture-model" },
        },
      ],
      /with the picture model, the depth map comes after the call/,
    );
    assert.equal(space.history.steps.length, 0);
    assert.equal(changes.length, 0);
    // Arguments that don't wait run, and say what they find.
    assert.equal(
      refusedWith("vectorize_picture", { id: "Picture", prepare: "none" }),
      null,
    );
    assert.equal(refusedWith("cut_scan", { fetch: false }), null);
    assert.equal(
      refusedWith("remove_background", { id: "Picture", method: "plain" }),
      null,
    );
    assert.equal(
      refusedWith("make_depth_map", { id: "Picture", method: "local" }),
      null,
    );
    assert.equal(refusedWith("add_shape", { kind: "rect" }), null);
    // Saving where the user chooses waits for the dialog; reading the SVG doesn't.
    assert.match(
      refusedWith("export_svg", { save: true }) ?? "",
      /with save, the user chooses where to save it/,
    );
    assert.equal(refusedWith("export_svg", { ids: ["a"] }), null);
  });

  it("lets a call change a layer by the name that a call before it gave it", async () => {
    const { space, call } = workspace();
    await call("run_tools", {
      label: "A lid",
      calls: [
        { tool: "add_layer", args: { name: "Lid", process: "cut" } },
        {
          tool: "add_shape",
          args: { kind: "rect", x: 0, y: 0, width: 5, height: 5, layer: "Lid" },
        },
        { tool: "update_layer", args: { id: "lid", kerf: 0.1 } },
        { tool: "move_layer", args: { id: "Lid", position: 9 } },
      ],
    });
    const { layers } = space.history.document;
    assert.deepEqual([layers[0]?.name, layers[0]?.kerf], ["Lid", 0.1]);
    assert.equal(space.history.steps.length, 1);
    // Of two of one name, the call names one by its id; an unknown one is said.
    call("add_layer", { name: "Lid", process: "score" });
    assert.throws(
      () => call("update_layer", { id: "Lid", kerf: 0.2 }),
      /2 layers have the name Lid: .*name one by its id/,
    );
    assert.throws(
      () => call("move_layer", { id: "Box", position: 0 }),
      /The document has no layer Box\. Its layers: /,
    );
  });

  it("names each tool that it refuses, which is a tool of Promptline, in its description", () => {
    const run = TOOLS.find((each) => each.name === "run_tools") as Tool;
    for (const name of Object.keys(REFUSED)) {
      assert.ok(
        TOOLS.some((each) => each.name === name),
        name,
      );
      assert.match(run.description, new RegExp(`\\b${name}\\b`), name);
    }
    assert.match(INSTRUCTIONS, /run_tools/);
  });

  it("says what is wrong with arguments that aren't an object at all", async () => {
    const { space } = workspace();
    await assert.rejects(
      runTools(
        space,
        {
          label: "Probe",
          calls: [{ tool: "add_shape", args: "a rectangle" as never }],
        },
        TOOLS,
        isToolImage,
      ),
      /Call 1 of 1, add_shape, has wrong arguments: Invalid input: expected object, received string\. Nothing ran/,
    );
  });

  it("makes no step of a transaction without operations, and passes on the rest of the history", async () => {
    const { space, changes } = workspace();
    const quiet = fakeTool("quiet", (workspace) => {
      workspace.history.commit({
        label: "Nothing",
        author: agent,
        operations: [],
      });
      // A method of the history, through the history that run_tools gives.
      return { parked: workspace.history.park().done.length };
    });
    const answer = (await runTools(
      space,
      { label: "Quiet", calls: [{ tool: "quiet" }, { tool: "quiet" }] },
      [quiet],
      isToolImage,
    )) as RunAnswer;
    assert.deepEqual(answer, {
      label: "Quiet",
      steps: 0,
      results: [
        { tool: "quiet", result: { parked: 0 } },
        { tool: "quiet", result: { parked: 0 } },
      ],
    });
    assert.equal(space.history.steps.length, 0);
    assert.equal(changes.length, 0);
  });

  it("gives the pictures of its calls after its answer, each call saying how many it showed", async () => {
    const { space } = workspace();
    const png = new Uint8Array([137, 80, 78, 71]);
    const jpeg = new Uint8Array([255, 216]);
    const tools = [
      fakeTool(
        "two_pictures",
        (): ToolImage => ({
          image: jpeg,
          type: "image/jpeg",
          more: [{ image: png }],
          text: JSON.stringify({ width: 3 }),
        }),
      ),
      fakeTool(
        "one_picture",
        (): ToolImage => ({ image: png, text: "A picture." }),
      ),
      fakeTool("nothing", () => undefined),
    ];
    const answer = (await runTools(
      space,
      {
        label: "Look",
        calls: [
          { tool: "two_pictures" },
          { tool: "nothing" },
          { tool: "one_picture" },
        ],
      },
      tools,
      isToolImage,
    )) as ToolImage;
    assert.ok(isToolImage(answer));
    assert.equal(answer.image, jpeg);
    assert.equal(answer.type, "image/jpeg");
    assert.deepEqual(answer.more, [{ image: png }, { image: png }]);
    assert.deepEqual(JSON.parse(answer.text), {
      label: "Look",
      steps: 0,
      results: [
        { tool: "two_pictures", result: { width: 3 }, pictures: 2 },
        { tool: "nothing", result: null },
        { tool: "one_picture", result: "A picture.", pictures: 1 },
      ],
    });
    // One picture alone comes without more.
    const one = (await runTools(
      space,
      { label: "Look", calls: [{ tool: "one_picture" }] },
      tools,
      isToolImage,
    )) as ToolImage;
    assert.equal(one.more, undefined);
    assert.equal(one.type, undefined);
  });

  it("cuts a long answer short: its long lists and texts, and else its JSON", async () => {
    assert.deepEqual(trimmed({ id: "rect-1" }), { result: { id: "rect-1" } });
    assert.deepEqual(trimmed(undefined), { result: null });
    const ids = Array.from({ length: 400 }, (_, at) => `object-${at}`);
    const long = "x".repeat(4000);
    const listed = trimmed({ ids, note: long, count: 400, sure: true });
    assert.equal(
      listed.cut,
      JSON.stringify({ ids, note: long, count: 400, sure: true }).length,
    );
    assert.deepEqual(listed.result, {
      ids: [...ids.slice(0, KEPT_ITEMS), `… and ${400 - KEPT_ITEMS} more`],
      note: `${"x".repeat(KEPT_CHARACTERS)}… (4000 characters)`,
      count: 400,
      sure: true,
    });
    // Many short fields stay too long even so: the JSON is cut.
    const wide = Object.fromEntries(
      Array.from({ length: 300 }, (_, at) => [`field${at}`, "y".repeat(20)]),
    );
    const cut = trimmed(wide);
    assert.equal(typeof cut.result, "string");
    assert.equal((cut.result as string).length, MAX_RESULT + 1);
    assert.match(cut.result as string, /^\{"field0":"y+".*…$/);
    // A large document read inside run_tools comes cut, with how long it was.
    const { call } = await (async () => {
      const made = workspace(createDocument());
      for (let at = 0; at < 120; at += 1) {
        made.call("add_shape", {
          kind: "rect",
          x: at,
          y: 0,
          width: 1,
          height: 1,
        });
      }
      return made;
    })();
    const answer = (await call("run_tools", {
      label: "Lesen",
      calls: [{ tool: "get_document" }],
    })) as RunAnswer;
    assert.ok((answer.results[0]?.cut ?? 0) > MAX_RESULT);
    assert.ok(
      JSON.stringify(answer.results[0]?.result).length <= MAX_RESULT + 2,
    );
  });

  it("cuts each answer shorter where all of them together are longer than an agent takes", async () => {
    const list = (count: number) =>
      Array.from({ length: count }, (_, at) => `object-${at}`);
    const tools = [
      fakeTool("long", () => ({ ids: list(150), note: "as it was" })),
      fakeTool("short", () => ({ id: "rect-1" })),
      fakeTool("failing", () => {
        throw new DocumentError("It went wrong.");
      }),
    ];
    const run = (calls: readonly string[]) =>
      runTools(
        workspace().space,
        { label: "Read", calls: calls.map((tool) => ({ tool })) },
        tools,
        isToolImage,
      ) as Promise<RunAnswer>;
    const whole = JSON.stringify({ ids: list(150), note: "as it was" }).length;
    assert.ok(whole < MAX_RESULT);
    // A few come whole.
    const few = await run(["long", "short"]);
    assert.equal(few.results[0]?.cut, undefined);
    // 60 of them are more than all may be together; the short ones stay whole.
    const many = Array.from({ length: 60 }, () => ["long", "short"]).flat();
    const answer = await run(many);
    assert.ok(JSON.stringify(answer.results).length <= MAX_ANSWERS);
    assert.equal(answer.results.length, 120);
    assert.equal(answer.results[0]?.cut, whole);
    assert.deepEqual(answer.results[1], {
      tool: "short",
      result: { id: "rect-1" },
    });
    // As many as run_tools takes, each cut to the least at most.
    const most = await run(Array.from({ length: 200 }, () => "long"));
    assert.ok(
      most.results.every(
        (each) => JSON.stringify(each.result).length <= LEAST_RESULT * 2,
      ),
    );
    // The answers in the error of a call that fails, too.
    await assert.rejects(
      run([...many, "failing"]),
      (error: Error) => error.message.length < MAX_ANSWERS + 1_000,
    );
  });

  it("pauses LIVE_PAUSE for the window to draw", async () => {
    const start = performance.now();
    await livePause();
    assert.ok(performance.now() - start >= LIVE_PAUSE - 5);
  });

  it("runs over the MCP server, which gives the pause of the window", async () => {
    const history = new History(welcomeDocument());
    let pauses = 0;
    const running = await startMcp({
      history,
      clients: new Map([["secret", "Claude Code"]]),
      changed: () => {},
      drawn: async () => {
        pauses += 1;
      },
    });
    try {
      const client = new Client({ name: "test", version: "1.0.0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(running.url), {
          requestInit: { headers: { authorization: "Bearer secret" } },
        }),
      );
      const answer = await client.callTool({
        name: "run_tools",
        arguments: {
          label: "  Zwei Formen  ",
          calls: [
            {
              tool: "add_shape",
              args: { kind: "rect", x: 1, y: 2, width: 3, height: 4 },
            },
            {
              tool: "add_shape",
              args: { kind: "rect", x: 9, y: 2, width: 3, height: 4 },
            },
          ],
        },
      });
      const said = JSON.parse(
        (answer.content as { text: string }[])[0]?.text ?? "",
      ) as RunAnswer;
      assert.equal(said.label, "Zwei Formen");
      assert.equal(said.steps, 1);
      assert.equal(pauses, 1);
      assert.equal(history.steps.at(-1)?.label, "Zwei Formen");
      assert.deepEqual(history.steps.at(-1)?.author, {
        kind: "agent",
        client: "Claude Code",
      });
      const failed = await client.callTool({
        name: "run_tools",
        arguments: { label: "Fehler", calls: [{ tool: "redo" }] },
      });
      assert.equal(failed.isError, true);
      await client.close();
    } finally {
      await running.close();
    }
  });
});

describe("the web in the chat", () => {
  it("says what it looks for, and the site that it reads", () => {
    const de = textOf("de");
    for (const [name, input, label] of [
      [
        "web_search",
        { query: " Nistkasten Meise " },
        "Sucht im Internet: Nistkasten Meise",
      ],
      ["web_search", { url: "https://www.nabu.de/a" }, "Liest nabu.de"],
      ["web_search", {}, "Im Internet suchen"],
      ["read_web_page", { url: "https://rspb.org.uk/" }, "Liest rspb.org.uk"],
      ["read_web_page", null, "Eine Internetseite lesen"],
      ["read_web_page", { url: "nonsense" }, "Eine Internetseite lesen"],
    ] as const) {
      assert.equal(toolLabel(name, de, input), label);
    }
  });
});

describe("run_tools in the chat", () => {
  const de = textOf("de");
  const en = textOf("en");

  it("says what its steps do together, by its label, once its input came", () => {
    assert.equal(
      toolLabel("run_tools", de, { label: " Namen eintragen ", calls: [] }),
      "Mehrere Schritte auf einmal: Namen eintragen",
    );
    assert.equal(toolLabel("run_tools", en), "Several steps at once");
    assert.equal(
      toolLabel("run_tools", de, null),
      "Mehrere Schritte auf einmal",
    );
    assert.equal(
      toolLabel("run_tools", de, { label: "  " }),
      "Mehrere Schritte auf einmal",
    );
    assert.equal(
      toolLabel("run_tools", de, { label: 3 }),
      "Mehrere Schritte auf einmal",
    );
    assert.equal(
      toolLabel("add_shape", de, { label: "Probe" }),
      "Form hinzufügen",
    );
    const input = { label: "Namen eintragen", calls: [] };
    assert.match(
      chatEventHtml({ type: "tool", id: "t1", name: "run_tools", input }, de) ??
        "",
      /<li class="tool" data-call="t1">.*Mehrere Schritte auf einmal: Namen eintragen<\/li>$/,
    );
    assert.match(
      chatEventHtml({ type: "calling", id: "t1", name: "run_tools" }, de) ?? "",
      /Mehrere Schritte auf einmal<\/li>$/,
    );
    assert.match(
      wholeChat(
        [
          { type: "tool", id: "t1", name: "run_tools", input },
          { type: "tool-result", id: "t1", ok: true },
        ],
        de,
      ),
      /data-ok="true">.*Mehrere Schritte auf einmal: Namen eintragen<\/li>$/,
    );
    assert.match(
      phoneChatHtml([{ type: "tool", id: "t1", name: "run_tools", input }], de),
      /Mehrere Schritte auf einmal: Namen eintragen/,
    );
  });
});
