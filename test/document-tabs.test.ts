import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import { CLOSED_TABS, Tabs, unpackTabs } from "../src/main/document-tabs.ts";
import { type ChatHolder, type Dialogs, Project } from "../src/main/project.ts";
import { type ChatLog, EMPTY_CHAT } from "../src/shared/chat-log.ts";
import { packProject, unpackProjectFile } from "../src/shared/document/file.ts";
import { History } from "../src/shared/document/history.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const hide = {
  label: "Hide",
  author: { kind: "user" },
  operations: [
    { type: "update-layer", id: "engrave", patch: { visible: false } },
  ],
} as const;

/** Tabs over a history, a project with dialogs that answer as given, and a chat. */
function tabs(answers: ("save" | "discard" | "cancel")[] = [], busy = false) {
  const history = new History(welcomeDocument());
  const asked: string[] = [];
  const dialogs = {
    unsaved: async (name: string) => {
      asked.push(name);
      return answers.shift() ?? "cancel";
    },
  } as unknown as Dialogs;
  let log: ChatLog = EMPTY_CHAT;
  /** What the windows got, in the order they got it. */
  const shown: string[] = [];
  const chat: ChatHolder = {
    get: () => log,
    set: (next) => {
      shown.push("chat");
      log = next;
    },
  };
  const project = new Project(
    history,
    dialogs,
    "0.1.0",
    () => {},
    undefined,
    undefined,
    chat,
  );
  let changes = 0;
  const made = new Tabs(
    history,
    project,
    chat,
    () => startDocument(),
    () => {
      changes += 1;
      shown.push("document");
    },
    () => busy,
  );
  return {
    history,
    project,
    made,
    asked,
    chat,
    changes: () => changes,
    shown,
  };
}

describe("the tabs of the documents", () => {
  it("park each document with its steps, its file and its chat, and take it up again", () => {
    const { history, made, chat, changes } = tabs();
    history.commit(hide);
    chat.set({ session: "s-1", entries: [] });
    assert.equal(made.add(), 2);
    assert.equal(changes(), 1);
    assert.deepEqual(Object.keys(history.document.objects), []);
    assert.equal(history.canUndo, false);
    assert.deepEqual(chat.get(), EMPTY_CHAT);
    assert.deepEqual(made.list(), {
      active: 2,
      tabs: [
        { id: 1, name: "Untitled", dirty: true },
        { id: 2, name: "Untitled", dirty: false },
      ],
    });
    assert.equal(made.dirty, true);
    assert.equal(made.select(1), true);
    assert.equal(history.canUndo, true);
    assert.equal(chat.get().session, "s-1");
    assert.equal(
      history.document.layers.find((layer) => layer.id === "engrave")?.visible,
      false,
    );
    // Undo goes on with the steps of the tab.
    assert.equal(history.undo(), "Hide");
    // Not the tab worked on, nor one that isn't there.
    assert.equal(made.select(1), false);
    assert.equal(made.select(9), false);
    assert.equal(made.active, 1);
  });

  it("show the document of the tab chosen before its chat, which takes the window longer", async () => {
    const { made, shown } = tabs();
    made.add();
    shown.length = 0;
    made.select(1);
    assert.deepEqual(shown, ["document", "chat"]);
    shown.length = 0;
    await made.close(1);
    assert.deepEqual(shown, ["document", "chat"]);
    shown.length = 0;
    await made.close(2);
    assert.deepEqual(shown, ["document", "chat"]);
  });

  it("go round from tab to tab, and keep the tab while an agent works", async () => {
    const { made } = tabs();
    made.add();
    made.add();
    assert.equal(await made.run("next-tab"), true);
    assert.equal(made.active, 1);
    assert.equal(await made.run("previous-tab"), true);
    assert.equal(made.active, 3);
    assert.equal(await made.run("new-tab"), true);
    assert.deepEqual(
      made.list().tabs.map((tab) => tab.id),
      [1, 2, 3, 4],
    );
    const working = tabs([], true).made;
    assert.equal(working.add(), null);
    assert.equal(await working.run("new-tab"), false);
    assert.equal(await working.close(), false);
    assert.equal(await working.open(async () => true), true);
    // With changes, a project would need a tab of its own, which an agent keeps from it.
    const changed = tabs([], true);
    changed.history.commit(hide);
    assert.equal(await changed.made.open(async () => true), false);
  });

  it("close a tab once its changes are safe, and leave a new document after the last", async () => {
    const { history, made, asked } = tabs([
      "cancel",
      "discard",
      "cancel",
      "discard",
    ]);
    history.commit(hide);
    made.add();
    // The tab with changes asks, as the tab worked on; Cancel keeps it.
    assert.equal(await made.close(1), false);
    assert.deepEqual(asked, ["Untitled"]);
    assert.equal(made.active, 1);
    assert.equal(await made.run("close-tab"), true);
    assert.equal(made.active, 2);
    assert.equal(await made.close(9), false);
    // The last goes: a new document takes its place.
    history.commit(hide);
    assert.equal(await made.close(), false);
    assert.equal(await made.close(), true);
    assert.equal(made.list().tabs.length, 1);
    assert.equal(made.dirty, false);
    assert.deepEqual(Object.keys(history.document.objects), []);
  });

  it("open a project in the new tab as it began, else in one of its own", async () => {
    const { history, made } = tabs();
    // The first tab holds the welcome drawing, unsaved but without steps.
    assert.equal(await made.open(async () => true), true);
    assert.equal(made.list().tabs.length, 1);
    history.commit(hide);
    assert.equal(await made.open(async () => true), true);
    assert.equal(made.list().tabs.length, 2);
    // One that doesn't open takes its tab away again.
    history.commit(hide);
    assert.equal(await made.open(async () => false), false);
    assert.equal(made.list().tabs.length, 2);
  });

  it("bring closed tabs back, copy a tab, move one and close the others", async () => {
    const { history, made } = tabs(["discard"]);
    assert.equal(made.reopen(), false);
    history.commit(hide);
    made.add();
    // The first tab, closed without saving, comes back as it was, with its steps.
    assert.equal(await made.close(1), true);
    assert.equal(await made.run("reopen-tab"), true);
    assert.equal(history.canUndo, true);
    assert.equal(made.list().tabs.length, 2);
    // A copy has the steps, but no file, and counts as changed.
    const before = made.list().tabs.length;
    const copied = history.drawing;
    assert.equal(made.duplicate(), true);
    assert.equal(made.list().tabs.length, before + 1);
    // It is a drawing of its own, which no call at work on the other one changes.
    assert.notEqual(history.drawing, copied);
    assert.equal(
      made.list().tabs.find((tab) => tab.id === made.active)?.dirty,
      true,
    );
    assert.equal(made.duplicate(99), false);
    // A tab moves to a place in the row, kept within it.
    const ids = () => made.list().tabs.map((tab) => tab.id);
    const last = ids().at(-1) as number;
    assert.equal(made.move(last, 0), true);
    assert.equal(ids()[0], last);
    assert.equal(made.move(last, 99), true);
    assert.equal(ids().at(-1), last);
    assert.equal(made.move(99, 0), false);
    assert.equal(made.move(last, 1.5), false);
    // The others close, each asked about; a cancel keeps it.
    const clean = tabs().made;
    clean.add();
    clean.add();
    assert.equal(await clean.closeOthers(2), true);
    assert.deepEqual(
      clean.list().tabs.map((tab) => tab.id),
      [2],
    );
    assert.equal(await clean.closeOthers(9), false);
    const asking = tabs(["cancel"]);
    asking.history.commit(hide);
    asking.made.add();
    assert.equal(await asking.made.closeOthers(2), false);
    // While an agent works, nothing is copied or brought back.
    const working = tabs([], true).made;
    assert.equal(working.duplicate(), false);
  });

  it("keep as many closed tabs as reopen brings back", async () => {
    const { made } = tabs();
    for (let count = 0; count < CLOSED_TABS + 2; count += 1) {
      made.add();
      await made.close();
    }
    let reopened = 0;
    while (made.reopen()) {
      reopened += 1;
    }
    assert.equal(reopened, CLOSED_TABS);
  });

  it("ask about each tab with changes before the window closes", async () => {
    const { history, made, asked } = tabs(["discard", "cancel"]);
    history.commit(hide);
    made.add();
    made.add();
    history.commit(hide);
    assert.equal(await made.mayLeave(), false);
    assert.deepEqual(asked, ["Untitled", "Untitled"]);
    const clean = tabs().made;
    clean.add();
    assert.equal(await clean.mayLeave(), true);
  });

  it("keep the tabs with changes for after a crash: one as its file, several in an archive", async () => {
    const { history, made } = tabs();
    history.commit(hide);
    made.add();
    const one = await made.packed("0.1.0");
    assert.deepEqual(unpackTabs(one), [one]);
    // What the copy holds: the document and the chat of the one tab with changes.
    const parts = made.unsavedParts();
    assert.equal(parts.length, 2);
    assert.deepEqual(made.unsavedParts(), parts);
    assert.equal(
      unpackProjectFile(one).document.layers.find(
        (layer) => layer.id === "engrave",
      )?.visible,
      false,
    );
    history.commit(hide);
    const both = await made.packed("0.1.0");
    assert.deepEqual(Object.keys(unzipSync(both)).sort(), [
      "tab-1.promptline",
      "tab-2.promptline",
      "tabs.json",
    ]);
    assert.equal(unpackTabs(both).length, 2);
    // A parked tab without changes stays out.
    made.add();
    made.select(1);
    assert.equal(unpackTabs(await made.packed("0.1.0")).length, 2);
    // Something that is no archive, or an archive of another kind, is one copy.
    const plain = new Uint8Array([1, 2, 3]);
    assert.deepEqual(unpackTabs(plain), [plain]);
    const project = packProject(startDocument(), "0.1.0");
    assert.deepEqual(unpackTabs(project), [project]);
  });

  it("name a parked project by its file or its name", async () => {
    const { history, project, made } = tabs();
    history.commit(hide);
    assert.equal(project.pristine, false);
    made.add();
    assert.equal(project.pristine, true);
    assert.deepEqual(
      project.describe({ file: "/a/Lid.promptline", named: null, saved: 2 }, 2),
      { name: "Lid", dirty: false },
    );
    assert.deepEqual(
      project.describe({ file: null, named: "sample", saved: 1 }, 3),
      { name: "Sample Project", dirty: true },
    );
  });
});
