import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { panelTabStep } from "../src/renderer/page.ts";
import { tabbedSelection, tabbedUnits } from "../src/renderer/tools/groups.ts";
import type { Document } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

describe("Tab on the canvas", () => {
  it("selects what a click could, one by one, a group as one, and lets the focus go past the ends", () => {
    const welcome = welcomeDocument();
    const ids = welcome.layers.flatMap((layer) => layer.objects);
    assert.ok(ids.length >= 3, "the welcome has three objects or more");
    const [first, second, third] = ids as [string, string, string];
    // The first two in a group, the third locked.
    const shown: Document = applyAll(welcome, [
      { type: "add-group", group: { id: "pair", name: "Pair" } },
      { type: "update-object", id: first, patch: { group: "pair" } },
      { type: "update-object", id: second, patch: { group: "pair" } },
      { type: "update-object", id: third, patch: { locked: true } },
    ] as never).document;
    const units = tabbedUnits(shown);
    assert.deepEqual(units[0]?.sort(), [first, second].sort());
    assert.ok(units.every((unit) => !unit.includes(third)));
    assert.equal(units.length, ids.length - 2);
    // From nothing, Tab takes the first and Shift+Tab the last.
    assert.deepEqual(tabbedSelection(shown, [], false), units[0]);
    assert.deepEqual(tabbedSelection(shown, [], true), units.at(-1));
    // On, and back, and out past either end.
    assert.ok(units.length > 1, "two units or more");
    assert.deepEqual(
      tabbedSelection(shown, units[0] as string[], false),
      units[1],
    );
    assert.deepEqual(
      tabbedSelection(shown, units[1] as string[], true),
      units[0],
    );
    assert.equal(tabbedSelection(shown, units.at(-1) as string[], false), null);
    assert.equal(tabbedSelection(shown, units[0] as string[], true), null);
    // Hidden and locked layers hold nothing that Tab takes.
    const closed = applyAll(
      shown,
      shown.layers.map((layer, index) => ({
        type: "update-layer",
        id: layer.id,
        patch: index % 2 === 0 ? { visible: false } : { locked: true },
      })) as never,
    ).document;
    assert.deepEqual(tabbedUnits(closed), []);
    assert.equal(tabbedSelection(closed, [], false), null);
  });
});

describe("the arrows on the tabs of the sidebar", () => {
  it("go round the tabs, and Home and End to the first and the last", () => {
    assert.equal(panelTabStep("ArrowRight", 0, 5), 1);
    assert.equal(panelTabStep("ArrowDown", 4, 5), 0);
    assert.equal(panelTabStep("ArrowLeft", 0, 5), 4);
    assert.equal(panelTabStep("ArrowUp", 3, 5), 2);
    assert.equal(panelTabStep("Home", 3, 5), 0);
    assert.equal(panelTabStep("End", 1, 5), 4);
    assert.equal(panelTabStep("Enter", 1, 5), null);
    assert.equal(panelTabStep("ArrowRight", -1, 5), null);
    assert.equal(panelTabStep("ArrowRight", 0, 0), null);
  });
});
