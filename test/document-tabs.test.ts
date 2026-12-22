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

/**
 * Tabs over a history, a project with dialogs that answer as given, once `asking`
 * settles, and a chat; an agent at work where `busy` says so, for which a project waits
 * where `later` hears of it.
 */
function tabs(
  answers: ("save" | "discard" | "cancel")[] = [],
  busy: boolean | (() => boolean) = false,
  asking: Promise<void> = Promise.resolve(),
  later?: () => void,
  platform?: string,
) {
  const history = new History(welcomeDocument());
  const asked: string[] = [];
  const dialogs = {
    unsaved: async (name: string) => {
      asked.push(name);
      await asking;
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
    typeof busy === "function" ? busy : () => busy,
    later,
    platform,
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

/** Waits until something holds, half a minute at most on a busy computer. */
async function until(holds: () => boolean) {
  const end = Date.now() + 30_000;
  while (Date.now() < end && !holds()) {
    await new Promise((done) => setTimeout(done, 5));
  }
  assert.ok(holds());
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
    // A project would come into the tab that the agent, or a device with its photo, works on.
    assert.equal(await working.open(async () => true), false);
    // With changes, it would need a tab of its own, which an agent keeps from it.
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
    // Nor does one that breaks leave a tab, or keep the others.
    await assert.rejects(
      made.open(async () => {
        throw new Error("The thread broke.");
      }),
      /The thread broke/,
    );
    assert.equal(made.list().tabs.length, 2);
    assert.equal(made.select(1), true);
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

  it("put a drawing made for a moment away without a question, for reopen to bring back", () => {
    const { history, made, asked } = tabs();
    made.add();
    history.commit(hide);
    // Not the one worked on; another with its changes, which come back with it.
    assert.equal(made.putAway(2), false);
    made.select(1);
    assert.equal(made.putAway(2), true);
    assert.deepEqual(
      made.list().tabs.map(({ id }) => id),
      [1],
    );
    assert.deepEqual(asked, []);
    assert.equal(made.putAway(2), false);
    assert.equal(made.reopen(), true);
    assert.equal(history.canUndo, true);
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

  it("ask about the changes of every tab as the window closes while an agent keeps one", async () => {
    let busy = false;
    const { history, made, asked } = tabs(["discard", "cancel"], () => busy);
    history.commit(hide);
    made.add();
    busy = true;
    // The agent works in the second tab, which has no changes; the first has some.
    assert.deepEqual(
      made.list().tabs.map((tab) => tab.dirty),
      [true, false],
    );
    assert.equal(await made.mayLeave(), true);
    assert.equal(asked.length, 1);
    assert.equal(made.active, 1);
    assert.equal(await made.mayLeave(), false);
  });

  it("keep the tab until a project is read into it, whatever else is chosen meanwhile", async () => {
    const { history, made, project } = tabs();
    history.commit(hide);
    let read: () => void = () => {};
    const reading = new Promise<void>((resolve) => {
      read = resolve;
    });
    const opening = made.open(async () => {
      await reading;
      project.restore(startDocument(), EMPTY_CHAT);
      return true;
    });
    await Promise.resolve();
    // Neither another tab, a new one, one closed before nor a copy takes its place.
    assert.equal(made.active, 2);
    assert.equal(made.select(1), false);
    assert.equal(made.add(), null);
    assert.equal(made.duplicate(), false);
    // Closing the first waits until the project is there.
    const closing = made.close(1);
    read();
    assert.equal(await opening, true);
    assert.equal(await closing, false);
    // The drawing of the first tab and its steps are as they were.
    assert.equal(made.active, 1);
    assert.equal(history.canUndo, true);
    assert.deepEqual(
      made.list().tabs.map((tab) => tab.id),
      [1, 2],
    );
  });

  it("show the project of a file in the tab that has it, never in a second", async () => {
    let busy = false;
    const { history, made, project } = tabs(
      [],
      () => busy,
      undefined,
      undefined,
      "win32",
    );
    let read = 0;
    /** Opens the project of a file, as Project does once it has read it. */
    const open = (file: string) =>
      made.open(async () => {
        read += 1;
        project.resume({ file, named: null, saved: history.revision });
        return true;
      }, file);
    assert.equal(await open("/a/Lid.promptline"), true);
    history.commit(hide);
    assert.equal(await open("/a/Box.promptline"), true);
    assert.deepEqual([made.active, read], [2, 2]);
    // From another tab, however the system writes its name: the tab with the changes.
    assert.equal(await open("/A/lid.PROMPTLINE"), true);
    assert.deepEqual([made.active, read], [1, 2]);
    assert.equal(history.canUndo, true);
    assert.equal(made.list().tabs.length, 2);
    // From a new tab as it began, which goes; one with a drawing stays.
    made.add();
    assert.equal(await open("/a/Box.promptline"), true);
    assert.deepEqual(
      made.list().tabs.map((tab) => tab.id),
      [1, 2],
    );
    made.add();
    history.commit(hide);
    assert.equal(await open("/a/Lid.promptline"), true);
    assert.deepEqual([made.active, made.list().tabs.length], [1, 3]);
    // It shows already, also while an agent works in it; another tab waits for the agent.
    busy = true;
    assert.equal(await open("/a/Lid.promptline"), true);
    assert.equal(await open("/a/Box.promptline"), false);
    assert.deepEqual([made.active, read], [1, 2]);
  });

  it("keep what the user draws in a tab while a project is read for it", async () => {
    const { history, made, project } = tabs();
    const load = (reading: () => void) => async (place: () => boolean) => {
      reading();
      if (!place()) {
        return false;
      }
      project.restore(startDocument(), EMPTY_CHAT);
      return true;
    };
    // In the new document, and in the tab that a project gets of its own.
    for (const [drawn, opened] of [
      [1, 2],
      [4, 5],
    ] as const) {
      assert.equal(await made.open(load(() => history.commit(hide))), true);
      assert.equal(made.active, opened);
      assert.equal(history.canUndo, false);
      made.select(drawn);
      assert.deepEqual(
        history.steps.map((step) => step.label),
        ["Hide"],
      );
      made.add();
      history.commit(hide);
    }
    // One that doesn't open leaves a tab with a drawing where it is.
    const count = made.list().tabs.length;
    const failing = made.open(async () => {
      history.commit(hide);
      return false;
    });
    assert.equal(await failing, false);
    assert.equal(made.list().tabs.length, count + 1);
    assert.equal(history.canUndo, true);
  });

  it("open a project once an agent is done that began while it was read", async () => {
    let busy = false;
    let told = 0;
    let read = 0;
    const { history, made, project } = tabs(
      [],
      () => busy,
      undefined,
      () => {
        told += 1;
      },
    );
    const opening = made.open(async (place) => {
      read += 1;
      if (read === 1) {
        busy = true;
      }
      if (!place()) {
        return false;
      }
      project.restore(startDocument(), EMPTY_CHAT);
      return true;
    });
    await until(() => told === 1);
    assert.equal(made.list().tabs.length, 1);
    history.commit(hide);
    busy = false;
    assert.equal(await opening, true);
    assert.deepEqual([made.active, read], [2, 2]);
    made.select(1);
    assert.equal(history.canUndo, true);
  });

  it("keep the tab that is asked about, and one where an agent began meanwhile", async () => {
    let answer: () => void = () => {};
    const asking = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let busy = false;
    const { history, made } = tabs(["discard"], () => busy, asking);
    made.add();
    await made.close();
    made.add();
    history.commit(hide);
    const closing = made.close(3);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(made.select(1), false);
    assert.equal(made.reopen(), false);
    busy = true;
    answer();
    assert.equal(await closing, false);
    assert.equal(made.active, 3);
    assert.equal(history.canUndo, true);
  });

  it("open a project that came while an agent worked once it is done", async () => {
    let busy = true;
    let told = 0;
    const { history, made } = tabs(
      [],
      () => busy,
      undefined,
      () => {
        told += 1;
      },
    );
    history.commit(hide);
    const opening = made.open(async () => true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(made.list().tabs.length, 1);
    busy = false;
    assert.equal(await opening, true);
    assert.equal(told, 1);
    assert.equal(made.list().tabs.length, 2);
  });

  it("count what the user said in a chat as changes, not the notes of the app", async () => {
    const { made, chat, project, asked } = tabs(["discard"]);
    const say = (entries: ChatLog["entries"]) => {
      const log = chat.get();
      chat.set({ ...log, entries: [...log.entries, ...entries] });
    };
    say([{ type: "note", text: "Pictures cancelled." }]);
    assert.equal(project.pristine, true);
    say([{ type: "user", prompt: "A box, please", chips: [] }]);
    assert.equal(project.dirty, true);
    assert.equal(project.pristine, false);
    // Parked it counts as well, and back again; the new tab in between has none.
    made.add();
    assert.deepEqual(
      made.list().tabs.map((tab) => tab.dirty),
      [true, false],
    );
    assert.equal(made.unsaved().length, 1);
    made.select(1);
    assert.equal(made.dirty, true);
    assert.equal(await made.close(1), true);
    assert.equal(asked.length, 1);
    // Closed and opened again, it is still not saved.
    assert.equal(made.reopen(), true);
    assert.equal(project.dirty, true);
  });

  it("take what comes late for the chat of a parked tab, or of a closed one, by its drawing", async () => {
    const { history, made, chat } = tabs(["discard", "discard"]);
    const note = (text: string) => (log: ChatLog) => ({
      ...log,
      entries: [...log.entries, { type: "note" as const, text }],
    });
    const { drawing } = history;
    // The tab worked on takes its entries itself.
    assert.equal(made.changeChat(drawing, note("none")), false);
    made.add();
    made.add();
    assert.equal(made.changeChat(drawing, note("one")), true);
    assert.deepEqual(chat.get(), EMPTY_CHAT);
    made.select(1);
    assert.deepEqual(chat.get().entries, [{ type: "note", text: "one" }]);
    assert.equal(history.drawing, drawing);
    // Closed, it gets them all the same, for the time that it is opened again.
    await made.close(1);
    assert.equal(made.changeChat(drawing, note("two")), true);
    assert.equal(made.reopen(), true);
    assert.equal(chat.get().entries.length, 2);
    // A copy is a drawing of its own.
    assert.equal(made.duplicate(), true);
    assert.notEqual(history.drawing, drawing);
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
