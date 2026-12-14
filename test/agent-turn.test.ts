import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chatEventHtml, turnStateHtml } from "../src/renderer/page.ts";
import { History, TURN_LABEL } from "../src/shared/document/history.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { textOf } from "../src/shared/i18n.ts";

const hide = (author: { kind: "user" } | { kind: "agent"; client: string }) =>
  ({
    label: "Hide",
    author,
    operations: [
      { type: "update-layer", id: "engrave", patch: { visible: false } },
    ],
  }) as never;
const show = (author: { kind: "user" } | { kind: "agent"; client: string }) =>
  ({
    label: "Show",
    author,
    operations: [
      { type: "update-layer", id: "engrave", patch: { visible: true } },
    ],
  }) as never;
const claude = { kind: "agent", client: "Claude Code" } as const;

describe("the steps of an answer of the agent", () => {
  it("go back as one step, which redo brings back as one", () => {
    const history = new History(welcomeDocument());
    history.commit(hide({ kind: "user" }));
    const mine = history.document;
    history.commit(show(claude));
    history.commit(hide(claude));
    history.commit(show(claude));
    const after = history.document;
    history.markTurn("turn-a", history.steps.slice(1));
    assert.deepEqual(history.turns(), {
      "turn-a": { done: true, later: 0 },
    });
    assert.deepEqual(history.beforeTurn("turn-a"), mine);
    // A look takes nothing back.
    assert.equal(history.document, after);
    assert.equal(history.undoTurn("turn-a"), 3);
    assert.deepEqual(history.document, mine);
    assert.equal(history.steps.length, 1);
    assert.deepEqual(
      history.undone.map((step) => step.label),
      [TURN_LABEL],
    );
    assert.deepEqual(history.turns(), {
      "turn-a": { done: false, next: true },
    });
    // Nothing more of it to take back, and its look is the drawing as it is.
    assert.equal(history.undoTurn("turn-a"), 0);
    assert.equal(history.beforeTurn("turn-a"), history.document);
    assert.equal(history.redo(), TURN_LABEL);
    assert.deepEqual(history.document, after);
    assert.equal(history.steps.length, 2);
    assert.deepEqual(history.turns(), {
      "turn-a": { done: true, later: 0 },
    });
    // Undo takes it back as one again.
    assert.equal(history.undo(), TURN_LABEL);
    assert.deepEqual(history.document, mine);
  });

  it("go back with the steps after them, which an answer of before then counts", () => {
    const history = new History(welcomeDocument());
    const start = history.document;
    history.commit(hide(claude));
    history.markTurn("turn-a", history.steps);
    history.commit(show({ kind: "user" }));
    history.commit(hide(claude));
    history.markTurn("turn-b", history.steps.slice(2));
    assert.deepEqual(history.turns(), {
      "turn-a": { done: true, later: 2 },
      "turn-b": { done: true, later: 0 },
    });
    assert.deepEqual(history.beforeTurn("turn-a"), start);
    assert.equal(history.undoTurn("turn-a"), 3);
    assert.deepEqual(history.document, start);
    // The later answer went into it.
    assert.deepEqual(history.turns(), {
      "turn-a": { done: false, next: true },
    });
  });

  it("come back from the button of their answer only while redo would bring them next", () => {
    const history = new History(welcomeDocument());
    history.commit(hide(claude));
    history.markTurn("turn-a", history.steps);
    history.commit(show(claude));
    history.markTurn("turn-b", history.steps.slice(1));
    assert.equal(history.redoTurn("turn-a"), false);
    assert.equal(history.undoTurn("turn-b"), 1);
    assert.equal(history.undoTurn("turn-a"), 1);
    assert.deepEqual(history.turns(), {
      "turn-a": { done: false, next: true },
      "turn-b": { done: false, next: false },
    });
    assert.equal(history.redoTurn("turn-b"), false);
    assert.equal(history.redoTurn("turn-a"), true);
    assert.equal(history.redoTurn("turn-b"), true);
    assert.equal(history.redoTurn("turn-b"), false);
    assert.equal(history.steps.length, 2);
  });

  it("stay to take back where undo took back some of them", () => {
    const history = new History(welcomeDocument());
    history.commit(hide(claude));
    history.commit(show(claude));
    history.markTurn("turn-a", history.steps);
    history.undo();
    assert.deepEqual(history.turns(), {
      "turn-a": { done: true, later: 0 },
    });
    assert.equal(history.undoTurn("turn-a"), 1);
    assert.equal(history.steps.length, 0);
    assert.equal(history.undone.length, 2);
  });

  it("show under their answer, with what the history offers", () => {
    const de = textOf("de");
    assert.equal(
      chatEventHtml({ type: "changes", turn: "turn-a", count: 3 }, de),
      '<li class="turn-row" data-turn="turn-a" data-count="3"><span class="turn-text">Schritte des Agenten: 3</span><span class="turn-state"></span></li>',
    );
    assert.equal(turnStateHtml(undefined, de), "");
    assert.equal(
      turnStateHtml({ done: true, later: 0 }, de),
      '<button type="button" class="before" title="Gedrückt halten, um die Zeichnung vor dieser Antwort zu sehen">Vorher</button><button type="button" class="undo-answer">Änderungen dieser Antwort zurücknehmen</button>',
    );
    assert.equal(
      turnStateHtml({ done: true, later: 2 }, de, false),
      '<button type="button" class="undo-answer">Änderungen dieser Antwort zurücknehmen</button>',
    );
    assert.equal(
      turnStateHtml({ done: false, next: true }, de),
      '<span class="turn-undone">Änderungen zurückgenommen</span><button type="button" class="redo-answer">Wiederherstellen</button>',
    );
    assert.equal(
      turnStateHtml({ done: false, next: false }),
      '<span class="turn-undone">Changes taken back</span>',
    );
  });
});
