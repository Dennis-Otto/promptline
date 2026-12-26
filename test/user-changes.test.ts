import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserChanges } from "../src/main/app/user-changes.ts";
import { History } from "../src/shared/document/history.ts";
import { createDocument } from "../src/shared/document/model.ts";

/** A drawing whose steps only name their layer, by an agent or by hand. */
function drawing() {
  const history = new History(createDocument());
  const [layer] = history.document.layers;
  const step = (label: string, agent = true) =>
    history.commit({
      label,
      author: agent
        ? { kind: "agent", client: "Claude Code" }
        : { kind: "user" },
      operations: [
        {
          type: "update-layer",
          id: layer?.id as string,
          patch: { name: `${label} ${history.revision}` },
        },
      ],
    });
  return { history, step, changes: new UserChanges(history) };
}

describe("what the user did to the drawing beside the chat", () => {
  it("is nothing where they did nothing, and nothing to an agent that begins", () => {
    const { step, changes } = drawing();
    step("By hand", false);
    assert.equal(changes.note(true), "");
    assert.equal(changes.note(), "");
    step("Holes");
    assert.equal(changes.note(), "");
  });

  it("names what they took back and brought back, and their own steps, once", () => {
    const { history, step, changes } = drawing();
    step("Frame");
    step("Stars");
    changes.byUser(() => history.undo());
    step("Move", false);
    step("Move", false);
    step("Delete", false);
    assert.equal(
      changes.note(),
      '\n\n(A note of Promptline: since your last answer the user took back "Stars", which stays away unless this message asks for it; changed by hand: "Move" 2 times, "Delete". Go on from the drawing as it is now, which get_document reads.)',
    );
    assert.equal(changes.note(), "");
    // Brought back, it is there again; what went and came back between two messages is
    // no word worth.
    step("Bow");
    changes.byUser(() => history.undo());
    assert.match(changes.note(), /took back "Bow"/);
    changes.byUser(() => history.redo());
    assert.match(changes.note(), /the user brought back "Bow"\. Go on/);
    changes.byUser(() => history.undo());
    changes.byUser(() => history.redo());
    assert.equal(changes.note(), "");
  });

  it("names the steps of an answer taken back as one, not those of the agent's own undo", () => {
    const { history, step, changes } = drawing();
    step("Plate");
    step("Hole");
    history.markTurn("turn-1", history.steps);
    changes.byUser(() => history.undoTurn("turn-1"));
    changes.byUser(() => history.redoTurn("turn-1"));
    assert.equal(changes.note(), "");
    changes.byUser(() => history.undoTurn("turn-1"));
    assert.match(changes.note(), /took back "Changes of the answer"/);
    step("Plate");
    step("Hole");
    history.markTurn("turn-2", history.steps);
    changes.byUser(() => history.undoTurn("turn-2"));
    assert.match(changes.note(), /took back "Plate", "Hole", which stays away/);
    step("Slot");
    history.undo();
    assert.equal(changes.note(), "");
  });

  it("names the first few, and counts the rest", () => {
    const { history, step, changes } = drawing();
    for (let at = 1; at <= 8; at += 1) {
      step(`Step ${at}`);
    }
    changes.byUser(() => history.goTo(0));
    assert.match(
      changes.note(),
      /took back "Step 1", "Step 2", "Step 3", "Step 4", "Step 5", "Step 6" and 2 more, which/,
    );
  });

  it("belongs to the drawing of its tab", () => {
    const { history, step, changes } = drawing();
    step("Frame");
    changes.byUser(() => history.undo());
    const parked = history.park();
    history.reset(createDocument());
    assert.equal(changes.note(), "");
    history.resume(parked);
    assert.match(changes.note(), /took back "Frame"/);
  });
});
