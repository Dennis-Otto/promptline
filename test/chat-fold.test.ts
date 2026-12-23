import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  foldRowHtml,
  foldsOf,
  foldTitle,
  type RowKind,
} from "../src/renderer/chat-fold.ts";
import { textOf } from "../src/shared/i18n.ts";

/** Rows by a letter each: s a step, t a thought, f a fold, and any other. */
function rows(letters: string): RowKind[] {
  const kinds: Record<string, RowKind> = { s: "step", t: "thought", f: "fold" };
  return [...letters].map((letter) => kinds[letter] ?? "other");
}

describe("the steps of a finished answer", () => {
  it("fold from four rows in a row that ended well, and leave the rest in sight", () => {
    // The question, a thought with its steps, one that failed, too few steps, the answer.
    assert.deepEqual(foldsOf(rows("utssssxsssa")), [
      { from: 1, to: 5, steps: 4 },
    ]);
    assert.deepEqual(foldsOf(rows("ssss")), [{ from: 0, to: 3, steps: 4 }]);
    assert.deepEqual(foldsOf(rows("sss")), []);
    // The thoughts count as rows, not as steps, and don't fold alone.
    assert.deepEqual(foldsOf(rows("tstt")), [{ from: 0, to: 3, steps: 1 }]);
    assert.deepEqual(foldsOf(rows("ttttt")), []);
    assert.deepEqual(foldsOf([]), []);
  });

  it("stay in sight while their answer goes on", () => {
    // The last question at 6, whose answer isn't done.
    assert.deepEqual(foldsOf(rows("ussssausssss"), 6), [
      { from: 1, to: 4, steps: 4 },
    ]);
    // No question drawn, as in the middle of a long answer.
    assert.deepEqual(foldsOf(rows("sssss"), -1), []);
  });

  it("become one run with those that come in above them", () => {
    // Two more drawn above a run that is folded already.
    assert.deepEqual(foldsOf(rows("ssfssssa")), [{ from: 0, to: 6, steps: 6 }]);
    // One that lost its steps folds nothing.
    assert.deepEqual(foldsOf(rows("afsa")), []);
  });

  it("show how many they are, with the names of the first few", () => {
    assert.equal(
      foldRowHtml(
        5,
        ["Add a <text>", "Nest parts", "Nest parts"],
        textOf("de"),
      ),
      '<li class="step-fold" data-steps="5"><button type="button" aria-expanded="false" title="Add a &lt;text&gt; · Nest parts"><span class="fold-state" aria-hidden="true"></span>5 Schritte</button></li>',
    );
    assert.match(foldRowHtml(1, ["Undo"], textOf("en")), />1 step</);
    const names = Array.from({ length: 9 }, (_, at) => `Step ${at}`);
    assert.equal(foldTitle(names), `${names.slice(0, 8).join(" · ")} · …`);
    assert.equal(foldTitle(names.slice(0, 8)), names.slice(0, 8).join(" · "));
  });
});
