import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { distinctNames, tabsHtml } from "../src/renderer/doc-tabs.ts";
import { zoomStepForKey } from "../src/renderer/page.ts";
import {
  typedDistance,
  typedMove,
  typedText,
} from "../src/renderer/size-tag.ts";
import {
  moveEdit,
  NUDGE_PAUSE,
  nudgeRun,
} from "../src/renderer/tools/select.ts";
import { History } from "../src/shared/document/history.ts";
import type { DrawObject } from "../src/shared/document/model.ts";
import type { Operation } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("the nudges in a row", () => {
  it("keep one update for each object, however long the key is held", () => {
    const start = welcomeDocument();
    const ids = Object.keys(start.objects).slice(0, 3);
    const first = start.objects[ids[0] as string] as DrawObject;
    const history = new History(start);
    for (let at = 1; at <= 200; at += 1) {
      const edit = moveEdit(history.document, ids, 1, 0);
      assert.ok(edit);
      // One of them takes another name on the way, and its own again.
      const named: Operation[] =
        at === 50 || at === 150
          ? [
              {
                type: "update-object",
                id: ids[0] as string,
                patch: { name: at === 50 ? "Other" : first.name },
              },
            ]
          : [];
      history.commit({
        label: edit.label,
        author: { kind: "user" },
        joins: "run",
        operations: [...edit.operations, ...named],
      });
    }
    const [step] = history.steps;
    assert.equal(history.steps.length, 1);
    assert.equal(step?.operations.length, ids.length);
    const moved = history.document;
    assert.equal(moved.objects[first.id]?.name, first.name);
    history.undo();
    assert.deepEqual(history.document, start);
    history.redo();
    assert.deepEqual(history.document, moved);
    // A step that does more than update keeps all that it did.
    history.undo();
    for (const operations of [
      moveEdit(start, ids, 1, 0)?.operations ?? [],
      [{ type: "remove-object", id: ids[1] as string }] as Operation[],
    ]) {
      history.commit({
        label: "Move and remove",
        author: { kind: "user" },
        joins: "other",
        operations,
      });
    }
    assert.equal(history.steps[0]?.operations.length, ids.length + 1);
    history.undo();
    assert.deepEqual(history.document, start);
  });

  it("are one step to undo, as long as nothing else comes between", () => {
    const start = welcomeDocument();
    const history = new History(start);
    const id = Object.keys(start.objects)[0] as string;
    // Three nudges of 1 mm draw what one move of 3 mm does.
    const once = new History(start);
    const far = moveEdit(start, [id], 3, 0);
    assert.ok(far);
    once.commit({ ...far, author: { kind: "user" } });
    const nudge = (joins?: string) => {
      const edit = moveEdit(history.document, [id], 1, 0);
      assert.ok(edit);
      history.commit({ ...edit, author: { kind: "user" }, joins });
    };
    nudge("run-1");
    nudge("run-1");
    nudge("run-1");
    assert.equal(history.steps.length, 1);
    assert.deepEqual(history.document, once.document);
    // Another run, a step without a key, and one after an undo each stand alone.
    nudge("run-2");
    assert.equal(history.steps.length, 2);
    nudge();
    nudge();
    assert.equal(history.steps.length, 4);
    history.undo();
    nudge();
    assert.equal(history.steps.length, 4);
    // One undo takes the whole first run back.
    history.goTo(1);
    assert.deepEqual(history.document, once.document);
    history.undo();
    assert.deepEqual(history.document, start);
  });

  it("go on while the same selection moves again within a moment", () => {
    const first = nudgeRun(null, ["a", "b"], 1000);
    assert.deepEqual(first, { key: "nudge-1000", at: 1000, ids: "a,b" });
    const second = nudgeRun(first, ["a", "b"], 1000 + NUDGE_PAUSE);
    assert.equal(second.key, first.key);
    assert.equal(second.at, 1000 + NUDGE_PAUSE);
    assert.notEqual(
      nudgeRun(second, ["a", "b"], second.at + NUDGE_PAUSE + 1).key,
      first.key,
    );
    assert.notEqual(nudgeRun(second, ["a"], second.at + 10).key, first.key);
  });
});

describe("a distance typed while dragging", () => {
  it("takes digits and one comma or point, and Backspace takes one back", () => {
    let typed = "";
    for (const key of ["1", "2", ",", "5", ".", "x"]) {
      typed = typedDistance(typed, key) ?? `${typed}?`;
    }
    assert.equal(typed, "12,5?");
    assert.equal(typedDistance("12,5", "Backspace"), "12,");
    assert.equal(typedDistance("", "Backspace"), "");
    assert.equal(typedDistance("12345678", "9"), "12345678");
    assert.equal(typedDistance("1", "Enter"), null);
  });

  it("moves along the direction dragged, straight within 10° of an axis", () => {
    assert.deepEqual(typedMove(30, 2, "25"), [25, 0]);
    assert.deepEqual(typedMove(-1, -40, "12,5"), [0, -12.5]);
    assert.deepEqual(typedMove(10, 10, "10"), [7.07, 7.07]);
    assert.deepEqual(typedMove(0, 0, "5"), [5, 0]);
    assert.equal(typedMove(10, 0, ""), null);
    assert.equal(typedMove(10, 0, ","), null);
    assert.equal(typedText("12.5"), "→ 12.5 mm ↵");
    assert.equal(typedText("12.5", "de"), "→ 12,5 mm ↵");
  });
});

describe("the keys that zoom by a step", () => {
  it("are Ctrl, or Cmd on macOS, with plus or minus", () => {
    const keys = (key: string, more: object = {}) => ({
      key,
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      inField: false,
      ...more,
    });
    assert.equal(zoomStepForKey(keys("+"), "win32"), "zoom-in");
    assert.equal(zoomStepForKey(keys("="), "linux"), "zoom-in");
    assert.equal(zoomStepForKey(keys("-"), "win32"), "zoom-out");
    assert.equal(zoomStepForKey(keys("0"), "win32"), null);
    assert.equal(zoomStepForKey(keys("-"), "darwin"), null);
    assert.equal(
      zoomStepForKey(keys("-", { metaKey: true, ctrlKey: false }), "darwin"),
      "zoom-out",
    );
    assert.equal(zoomStepForKey(keys("-", { altKey: true }), "win32"), null);
    assert.equal(zoomStepForKey(keys("-", { inField: true }), "win32"), null);
  });
});

describe("the names of the tabs", () => {
  it("tell those of the same name apart", () => {
    assert.deepEqual(
      distinctNames(["Sample", "Sample", "Untitled", "Sample", "Sample 2"]),
      ["Sample", "Sample 3", "Untitled", "Sample 4", "Sample 2"],
    );
    const html = tabsHtml({
      tabs: [
        { id: 1, name: "Beispielprojekt", dirty: false },
        { id: 2, name: "Beispielprojekt", dirty: false },
      ],
      active: 2,
    });
    assert.match(html, /<span class="doc-name">Beispielprojekt 2<\/span>/);
    assert.match(html, /aria-label="Close Beispielprojekt 2"/);
  });
});
