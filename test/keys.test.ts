import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canvasTakes,
  enterIsCanvas,
  HeldFocus,
  type KeyFocus,
  keyFocus,
} from "../src/renderer/keys.ts";

const at = { sheet: false, canvas: false, field: false, held: false };
const press = (key: string, ctrlKey = false, metaKey = false) => ({
  key,
  ctrlKey,
  metaKey,
});

describe("whose a key of the window is", () => {
  it("knows a sheet before all, then the canvas, a field and a control", () => {
    assert.equal(keyFocus({ ...at, sheet: true, canvas: true }), "sheet");
    assert.equal(keyFocus({ ...at, canvas: true }), "canvas");
    assert.equal(keyFocus({ ...at, field: true, held: true }), "field");
    assert.equal(keyFocus({ ...at, held: true }), "held");
    assert.equal(keyFocus(at), "clicked");
  });

  it("keeps each key of a sheet from the canvas behind it", () => {
    for (const key of ["Escape", "Delete", "ArrowDown", "r", "Enter"]) {
      assert.equal(canvasTakes(press(key), "sheet"), false, key);
    }
    assert.equal(canvasTakes(press("v", true), "sheet"), false);
  });

  it("leaves a control that the keyboard reached all but Escape and the shortcuts", () => {
    for (const key of ["Delete", "ArrowDown", "r", "Enter", " "]) {
      assert.equal(canvasTakes(press(key), "held"), false, key);
    }
    assert.equal(canvasTakes(press("Escape"), "held"), true);
    assert.equal(canvasTakes(press("d", true), "held"), true);
    assert.equal(canvasTakes(press("d", false, true), "held"), true);
  });

  it("gives the canvas its keys after a click on a button, as in every editor", () => {
    for (const focus of ["canvas", "clicked", "field"] as KeyFocus[]) {
      assert.equal(canvasTakes(press("ArrowRight"), focus), true, focus);
    }
  });

  it("lets Enter press the button that has the focus, however it came there", () => {
    assert.equal(enterIsCanvas("canvas"), true);
    for (const focus of ["clicked", "held", "field", "sheet"] as KeyFocus[]) {
      assert.equal(enterIsCanvas(focus), false, focus);
    }
  });
});

describe("the controls that the keyboard brought the focus to", () => {
  it("are those that took the focus while Tab went, until a click on them", () => {
    const held = new HeldFocus();
    const [first, second] = [{}, {}];
    held.focused(first);
    assert.equal(held.has(first), false);
    held.tab();
    held.focused(second);
    held.tabbed();
    held.focused(first);
    assert.deepEqual([held.has(first), held.has(second)], [false, true]);
    held.clicked(second);
    assert.equal(held.has(second), false);
  });

  it("are those that the arrows went to, and what takes their place", () => {
    const held = new HeldFocus();
    const [before, after, other, last] = [{}, {}, {}, {}];
    held.hold(before);
    held.passOn(before, after);
    held.passOn(other, last);
    assert.deepEqual([held.has(after), held.has(last)], [true, false]);
  });
});
