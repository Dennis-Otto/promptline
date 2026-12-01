import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chatEventHtml } from "../src/renderer/page.ts";
import { History } from "../src/shared/document/history.ts";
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

describe("the steps of a turn of the agent", () => {
  it("go back at once, as long as the newest step is the agent's, at most as many as asked", () => {
    const history = new History(welcomeDocument());
    history.commit(hide({ kind: "user" }));
    history.commit(show(claude));
    history.commit(hide(claude));
    history.commit(show(claude));
    assert.equal(history.undoAgent(2, "Claude Code"), 2);
    assert.equal(history.steps.length, 2);
    // A step of the user stops it, and so does one of another agent.
    assert.equal(history.undoAgent(5, "Claude Code"), 1);
    assert.equal(history.undoAgent(5, "Claude Code"), 0);
    assert.equal(history.steps.at(-1)?.author.kind, "user");
    history.commit(hide({ kind: "agent", client: "Codex" }));
    assert.equal(history.undoAgent(1, "Claude Code"), 0);
  });

  it("leave a look at the drawing before them, which takes nothing back", () => {
    const history = new History(welcomeDocument());
    const start = history.document;
    history.commit(hide({ kind: "user" }));
    const mine = history.document;
    history.commit(show(claude));
    const shown = history.document;
    history.commit(hide(claude));
    const now = history.document;
    assert.deepEqual(history.beforeAgent(1, "Claude Code"), shown);
    assert.deepEqual(history.beforeAgent(5, "Claude Code"), mine);
    assert.notDeepEqual(mine, start);
    // Nothing went back.
    assert.equal(history.document, now);
    assert.equal(history.steps.length, 3);
    history.commit(show({ kind: "agent", client: "Codex" }));
    assert.equal(history.beforeAgent(2, "Claude Code"), history.document);
  });

  it("show after the turn with a button that keeps them and one that takes them back", () => {
    assert.equal(
      chatEventHtml({ type: "changes", count: 3 }, textOf("de")),
      '<li class="turn-row" data-count="3"><span>Schritte des Agenten: 3</span><button type="button" class="before" title="Gedrückt halten, um die Zeichnung vor dem Zug zu sehen">Vorher</button><button type="button" class="keep">Behalten</button><button type="button" class="discard">Verwerfen</button></li>',
    );
  });
});
