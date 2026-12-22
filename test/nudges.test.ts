import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NUDGE_SHOWN, NudgesSent } from "../src/renderer/tools/nudges.ts";
import { moveEdit } from "../src/renderer/tools/select.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";
import { browserTimer } from "./browser-timer.ts";

/** Nudges with a clock of their own, and a nudge of objects as the window makes it. */
function nudging() {
  const waiting: { go: () => void; ms: number }[] = [];
  const sent = new NudgesSent((go, ms) => waiting.push({ go, ms }));
  const nudge = (
    shown: Document,
    ids: readonly string[],
    dx: number,
    dy: number,
  ) => {
    const edit = moveEdit(sent.from(shown, ids), ids, dx, dy);
    assert.ok(edit);
    sent.sent(ids, edit.operations);
    return edit.operations;
  };
  return { sent, nudge, waiting };
}

const at = (document: Document, id: string) =>
  document.objects[id]?.transform.slice(4);

describe("the nudges that the drawing doesn't show yet", () => {
  const start = welcomeDocument();
  const [x, y] = at(start, "star") as [number, number];

  it("add up, though all were pressed before the first came back", () => {
    const { nudge } = nudging();
    nudge(start, ["star"], 1, 0);
    nudge(start, ["star"], 1, 0);
    // To the right and then down keeps the way to the right.
    const last = nudge(start, ["star"], 0, 1);
    assert.deepEqual(at(applyAll(start, last).document, "star"), [
      x + 2,
      y + 1,
    ]);
  });

  it("go on as the steps come back one by one, until the last was shown", () => {
    const { sent, nudge, waiting } = nudging();
    const first = nudge(start, ["star"], 1, 0);
    nudge(start, ["star"], 1, 0);
    // The first is there, the second still on its way.
    sent.answered(true);
    const now = applyAll(start, first).document;
    const third = nudge(now, ["star"], 1, 0);
    const shown = applyAll(now, third).document;
    assert.deepEqual(at(shown, "star"), [x + 3, y]);
    sent.answered(true);
    assert.equal(waiting.length, 0);
    sent.answered(true);
    assert.equal(waiting[0]?.ms, NUDGE_SHOWN);
    waiting[0]?.go();
    // From then on the drawing says where they lie, as after an undo.
    assert.equal(sent.from(start, ["star"]), start);
  });

  it("wait on where another nudge went before the drawing had its time", () => {
    const { sent, nudge, waiting } = nudging();
    nudge(start, ["star"], 1, 0);
    sent.answered(true);
    nudge(start, ["star"], 1, 0);
    waiting[0]?.go();
    assert.notEqual(sent.from(start, ["star"]), start);
  });

  it("count for their own objects alone, and those that are still there", () => {
    const { sent, nudge } = nudging();
    nudge(start, ["star", "circle"], 1, 0);
    assert.equal(sent.from(start, ["star"]), start);
    const gone = applyAll(start, [
      { type: "remove-object", id: "circle" },
    ]).document;
    const left = sent.from(gone, ["star", "circle"]);
    assert.deepEqual(at(left, "star"), [x + 1, y]);
    assert.equal(left.objects.circle, undefined);
  });

  it("wait by the timer of the page as a browser wants it called", (context) => {
    context.mock.method(globalThis, "setTimeout", browserTimer);
    const sent = new NudgesSent();
    const edit = moveEdit(start, ["star"], 1, 0);
    assert.ok(edit);
    sent.sent(["star"], edit.operations);
    sent.answered(true);
    assert.notEqual(sent.from(start, ["star"]), start);
  });

  it("are forgotten as one is refused, or another step comes", () => {
    const { sent, nudge } = nudging();
    nudge(start, ["star"], 1, 0);
    sent.answered(false);
    assert.equal(sent.from(start, ["star"]), start);
    nudge(start, ["star"], 1, 0);
    sent.forget();
    assert.equal(sent.from(start, ["star"]), start);
  });
});
