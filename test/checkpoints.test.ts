import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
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

describe("the history from the chat", () => {
  /** Two steps of the agent with one of the user between them. */
  function mixed() {
    const { space, call } = workspace();
    call("update_object", { id: "star", x: 30 });
    space.history.commit({
      label: "Move Star by hand",
      author: user,
      operations: [move("star", 50)],
    });
    call("update_object", { id: "frame", x: 5 });
    call("update_object", { id: "frame", x: 6 });
    return { space, call };
  }

  it("is read with the number, the work and the author of each step, the newest first", () => {
    const { space, call } = mixed();
    call("checkpoint", { name: "Moved" });
    assert.deepEqual(call("read_history"), {
      done: 4,
      steps: [
        { step: 4, did: "Change Frame", by: "Test agent" },
        { step: 3, did: "Change Frame", by: "Test agent" },
        { step: 2, did: "Move Star by hand", by: "user" },
        { step: 1, did: "Change Star", by: "Test agent" },
      ],
      checkpoints: [{ name: "Moved", after: 4 }],
    });
    const page = call("read_history", { limit: 1 });
    assert.deepEqual(page.steps, [
      { step: 4, did: "Change Frame", by: "Test agent" },
    ]);
    assert.equal(page.more, "3 earlier step(s): read_history with before 4");
    assert.deepEqual(call("read_history", { limit: 5, before: 3 }).steps, [
      { step: 2, did: "Move Star by hand", by: "user" },
      { step: 1, did: "Change Star", by: "Test agent" },
    ]);
    space.history.goTo(1);
    const back = call("read_history", { limit: 2 });
    assert.equal(back.done, 1);
    assert.deepEqual(back.undone, [
      { step: 2, did: "Move Star by hand", by: "user" },
      { step: 3, did: "Change Frame", by: "Test agent" },
    ]);
    assert.equal(back.moreUndone, 1);
    assert.equal("moreUndone" in call("read_history"), false);
    assert.deepEqual(workspace().call("read_history"), { done: 0, steps: [] });
  });

  it("goes back and on by several steps at once, and says whose they were", () => {
    const { space, call } = mixed();
    const changes: Document[] = [];
    (space as { changed: Workspace["changed"] }).changed = (document) =>
      changes.push(document);
    assert.deepEqual(call("undo"), {
      undone: "Change Frame",
      by: "Test agent",
    });
    assert.deepEqual(call("redo"), {
      redone: "Change Frame",
      by: "Test agent",
    });
    assert.deepEqual(call("redo"), { redone: null });
    assert.deepEqual(call("undo", { steps: 2 }), {
      undone: [
        { step: 4, did: "Change Frame", by: "Test agent" },
        { step: 3, did: "Change Frame", by: "Test agent" },
      ],
      done: 2,
    });
    assert.deepEqual(call("undo"), { undone: "Move Star by hand", by: "user" });
    assert.deepEqual(call("redo", { steps: 1 }), {
      redone: [{ step: 2, did: "Move Star by hand", by: "user" }],
      done: 2,
    });
    assert.equal(call("redo", { to: 4 }).done, 4);
    assert.equal(changes.length, 7);
    assert.equal(space.history.steps.length, 4);
  });

  it("takes a step of the user with others only where the user asked for it", () => {
    const { space, call } = mixed();
    assert.throws(
      () => call("undo", { to: 1 }),
      /1 of these 3 steps are the user's own: 2 Move Star by hand\. Nothing was taken back/,
    );
    assert.equal(space.history.steps.length, 4);
    assert.equal(call("undo", { to: 0, users: true }).done, 0);
    assert.deepEqual(call("undo"), { undone: null });
  });

  it("refuses a place that the history doesn't have", () => {
    const { call } = mixed();
    assert.throws(
      () => call("undo", { steps: 9 }),
      /4 step\(s\) can be taken back, so 9 can't: read_history lists them/,
    );
    assert.throws(
      () => call("undo", { to: 5 }),
      /4 step\(s\) can be taken back, so the history can't go back to step 5/,
    );
    assert.throws(
      () => call("redo", { steps: 1 }),
      /0 step\(s\) can be brought back, so 1 can't/,
    );
    assert.throws(
      () => call("redo", { to: 2 }),
      /0 step\(s\) can be brought back, so the history can't go on to step 2/,
    );
    assert.throws(() => call("undo", { steps: 1, to: 1 }), /one of them/);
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
