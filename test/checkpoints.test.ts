import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { historyHtml } from "../src/renderer/history-panel.ts";
import {
  History,
  historyList,
  MAX_CHECKPOINTS,
} from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  DocumentError,
  type DrawObject,
} from "../src/shared/document/model.ts";
import { apply, type Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const user = { kind: "user" } as const;
const move = (id: string, x: number): Operation => ({
  type: "update-object",
  id,
  patch: { transform: [1, 0, 0, 1, x, 0] },
});

function workspace() {
  const space: Workspace = {
    history: new History(welcomeDocument()),
    client: "Test agent",
    changed: () => {},
  };
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((each) => each.name === name);
    assert.ok(tool, name);
    return tool.run(space, args as never) as Record<string, unknown>;
  };
  return { space, call };
}

describe("a checkpoint of the history", () => {
  it("keeps the document under a name, and brings it back as one step that undo takes back", () => {
    const history = new History(welcomeDocument());
    const start = history.document;
    assert.equal(history.checkpoints.length, 0);
    assert.equal(historyList(history).checkpoints, undefined);
    const kept = history.checkpoint("Start", 1000);
    assert.deepEqual(
      { name: kept.name, at: kept.at, after: kept.after },
      { name: "Start", at: 1000, after: null },
    );
    // Going back where nothing changed is no step.
    assert.equal(history.restore("Start", user), start);
    assert.equal(history.steps.length, 0);
    history.commit({
      label: "Move",
      author: user,
      operations: [move("star", 50)],
    });
    history.commit({
      label: "Move again",
      author: user,
      operations: [move("star", 80)],
    });
    assert.equal(history.restore("Nowhere", user), null);
    const back = history.restore("Start", {
      kind: "agent",
      client: "Test agent",
    });
    assert.deepEqual(back, start);
    assert.equal(history.steps.at(-1)?.label, "Back to Start");
    assert.equal(history.steps.length, 3);
    history.undo();
    assert.deepEqual(
      (history.document.objects.star as DrawObject).transform,
      [1, 0, 0, 1, 80, 0],
    );
    history.redo();
    assert.deepEqual(history.document, start);
  });

  it("replaces one of the same name, and keeps the newest few", () => {
    const history = new History(welcomeDocument());
    history.checkpoint("A", 1);
    history.commit({
      label: "Move",
      author: user,
      operations: [move("star", 5)],
    });
    history.checkpoint("A", 2);
    assert.equal(history.checkpoints.length, 1);
    assert.equal(history.checkpoints[0]?.at, 2);
    for (let at = 0; at < MAX_CHECKPOINTS + 5; at += 1) {
      history.checkpoint(`C${at}`, at);
    }
    assert.equal(history.checkpoints.length, MAX_CHECKPOINTS);
    assert.equal(history.checkpoints[0]?.name, "C5");
    history.checkpoint("No time");
    assert.ok((history.checkpoints.at(-1)?.at ?? 0) > 1_000_000);
  });

  it("goes with its document into another tab and back, and goes away with a new document", () => {
    const history = new History(welcomeDocument());
    history.checkpoint("Kept", 1);
    const parked = history.park();
    history.reset(createDocument());
    assert.equal(history.checkpoints.length, 0);
    history.resume(parked);
    assert.deepEqual(
      history.checkpoints.map((each) => each.name),
      ["Kept"],
    );
    // A history parked before checkpoints were, as an older one, has none.
    const { checkpoints: _, ...older } = parked;
    history.resume(older);
    assert.equal(history.checkpoints.length, 0);
  });

  it("stands in the list where it was kept, or nowhere once the history went another way", () => {
    const history = new History(welcomeDocument());
    history.checkpoint("Opened", 1);
    history.commit({
      label: "One",
      author: user,
      operations: [move("star", 1)],
    });
    history.checkpoint("After one", 2);
    history.commit({
      label: "Two",
      author: user,
      operations: [move("star", 2)],
    });
    history.undo();
    assert.deepEqual(historyList(history).checkpoints, [
      { name: "Opened", position: 0 },
      { name: "After one", position: 1 },
    ]);
    history.checkpoint("After two", 3);
    history.redo();
    history.undo();
    history.undo();
    // A new step drops those undone, and with them the place of a checkpoint.
    history.commit({
      label: "Other",
      author: user,
      operations: [move("star", 9)],
    });
    assert.deepEqual(historyList(history).checkpoints, [
      { name: "Opened", position: 0 },
      { name: "After one", position: null },
      { name: "After two", position: null },
    ]);
  });
});

describe("a whole document as one operation", () => {
  it("takes the place of the document, and its inverse brings the old one back", () => {
    const welcome = welcomeDocument();
    const other = createDocument();
    const applied = apply(welcome, { type: "set-document", document: other });
    assert.equal(applied.document, other);
    assert.deepEqual(applied.inverse, {
      type: "set-document",
      document: welcome,
    });
  });

  it("refuses a document that isn't one", () => {
    const welcome = welcomeDocument();
    const frame = welcome.objects.frame as DrawObject;
    const refused = (document: unknown, message: RegExp) =>
      assert.throws(
        () =>
          apply(welcome, {
            type: "set-document",
            document: document as Document,
          }),
        (error: unknown) =>
          error instanceof DocumentError && message.test(error.message),
      );
    const whole = /measures in mm and has its layers and its objects/;
    refused(null, whole);
    refused("a document", whole);
    refused({ ...welcome, units: "in" }, whole);
    refused({ ...welcome, layers: [] }, whole);
    refused({ ...welcome, layers: "none" }, whole);
    refused({ ...welcome, objects: null }, whole);
    refused({ ...welcome, objects: "none" }, whole);
    refused({ ...welcome, artboard: { width: -1 } }, /./);
    refused(
      { ...welcome, layers: [welcome.layers[0], welcome.layers[0]] },
      /two layers layer-1/,
    );
    refused({ ...welcome, layers: [{ ...welcome.layers[0], name: 5 }] }, /./);
    refused(
      {
        ...welcome,
        layers: [
          { ...welcome.layers[0], objects: ["frame", "frame"] },
          welcome.layers[1],
        ],
      },
      /names the object frame, which the document lacks or another layer holds/,
    );
    refused(
      {
        ...welcome,
        objects: { ...welcome.objects, frame: { ...frame, id: "other" } },
      },
      /names the object frame/,
    );
    refused(
      { ...welcome, objects: { ...welcome.objects, loose: frame } },
      /Every object of a document lies on a layer/,
    );
    refused(
      {
        ...welcome,
        objects: {
          ...welcome.objects,
          frame: { ...frame, transform: [1, 0, 0, 1, 0] },
        },
      },
      /takes six finite numbers/,
    );
    refused(
      {
        ...welcome,
        objects: { ...welcome.objects, frame: { ...frame, group: "none" } },
      },
      /./,
    );
  });
});

describe("the checkpoints in the list of the history", () => {
  it("stand right above the step after which they were kept, with a flag, the newest first", () => {
    const html = historyHtml(
      {
        done: [
          { label: "Draw a rectangle", agent: null },
          { label: "Move", agent: null },
        ],
        undone: [{ label: "Hide", agent: null }],
        checkpoints: [
          { name: "Opened", position: 0 },
          { name: "First", position: 1 },
          { name: "Second <b>", position: 1 },
          { name: "Ahead", position: 3 },
          { name: "Lost", position: null },
        ],
      },
      "de",
    );
    const order = [...html.matchAll(/data-(step|checkpoint)="([^"]+)"/g)].map(
      (match) => match[2],
    );
    assert.deepEqual(order, [
      "Lost",
      "Ahead",
      "3",
      "2",
      "Second &lt;b&gt;",
      "First",
      "1",
      "Opened",
      "0",
    ]);
    assert.match(
      html,
      /<li class="checkpoint"><button type="button" data-checkpoint="First" title="Zurück zum Zwischenstand „First“, als ein Schritt, den Rückgängig zurücknimmt">.*<span class="label">First<\/span><span class="who">Zwischenstand<\/span>/,
    );
  });
});

describe("the checkpoints from the chat", () => {
  it("keep one, list them, and go back to one as a step of the agent", () => {
    const { space, call } = workspace();
    assert.throws(
      () => call("restore_checkpoint", { name: "Start" }),
      /There is no checkpoint Start: none was kept; checkpoint keeps one\./,
    );
    assert.deepEqual(call("checkpoint", { name: "Start" }), {
      name: "Start",
      replaced: false,
      steps: 0,
      checkpoints: 1,
    });
    call("update_object", { id: "star", x: 30 });
    assert.deepEqual(call("checkpoint", { name: "Moved" }), {
      name: "Moved",
      replaced: false,
      steps: 1,
      checkpoints: 2,
    });
    assert.equal(
      (call("checkpoint", { name: "Moved" }) as { replaced: boolean }).replaced,
      true,
    );
    const listed = call("list_checkpoints") as {
      checkpoints: { name: string; steps: number; objects: number }[];
    };
    assert.deepEqual(
      listed.checkpoints.map(({ name, steps, objects }) => ({
        name,
        steps,
        objects,
      })),
      [
        { name: "Start", steps: 0, objects: 4 },
        { name: "Moved", steps: 1, objects: 4 },
      ],
    );
    assert.throws(
      () => call("restore_checkpoint", { name: "Nowhere" }),
      /There is no checkpoint Nowhere; there are Start, Moved\./,
    );
    assert.deepEqual(call("restore_checkpoint", { name: "Start" }), {
      restored: "Start",
      changed: true,
    });
    assert.deepEqual(space.history.steps.at(-1)?.author, {
      kind: "agent",
      client: "Test agent",
    });
    assert.deepEqual(call("restore_checkpoint", { name: "Start" }), {
      restored: "Start",
      changed: false,
    });
  });

  it("lists none before one is kept, and no steps for one whose place the history left", () => {
    const { space, call } = workspace();
    assert.deepEqual(call("list_checkpoints"), { checkpoints: [] });
    call("update_object", { id: "star", x: 30 });
    call("checkpoint", { name: "Moved" });
    space.history.undo();
    call("update_object", { id: "star", x: 60 });
    const listed = call("list_checkpoints") as {
      checkpoints: { name: string; steps: number | null }[];
    };
    assert.deepEqual(
      listed.checkpoints.map(({ name, steps }) => ({ name, steps })),
      [{ name: "Moved", steps: null }],
    );
  });
});

describe("a note of where the task stands", () => {
  it("goes into the chat, which keeps it for the agent that goes on after a limit", () => {
    const { space, call } = workspace();
    assert.throws(
      () => call("note_progress", { left: ["Lid"] }),
      (error: unknown) =>
        error instanceof DocumentError && /keeps no notes/.test(error.message),
    );
    const noted: unknown[] = [];
    (space as { noteProgress?: Workspace["noteProgress"] }).noteProgress = (
      progress,
    ) => noted.push(progress);
    assert.deepEqual(call("note_progress", { left: ["Lid", "Hinge"] }), {
      noted: { done: 0, left: 2 },
    });
    assert.deepEqual(call("note_progress", { done: ["Box"], left: ["Lid"] }), {
      noted: { done: 1, left: 1 },
    });
    assert.deepEqual(noted, [
      { done: [], left: ["Lid", "Hinge"] },
      { done: ["Box"], left: ["Lid"] },
    ]);
    // It changes nothing of the drawing.
    assert.equal(space.history.steps.length, 0);
  });
});
