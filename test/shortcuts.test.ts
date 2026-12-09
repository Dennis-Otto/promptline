import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { keysOf, SHORTCUTS, shortcutsHtml } from "../src/renderer/shortcuts.ts";

describe("the sheet of the shortcuts", () => {
  it("writes the keys as each system does", () => {
    assert.equal(keysOf("Shift+CmdOrCtrl+Z", "darwin"), "⇧⌘Z");
    assert.equal(keysOf("Shift+CmdOrCtrl+Z", "win32"), "Ctrl+Shift+Z");
    assert.equal(keysOf("Delete", "darwin"), "⌫");
    assert.equal(keysOf("Delete", "linux"), "Delete");
    assert.equal(keysOf("Delete", "win32", "de"), "Entf");
    assert.equal(keysOf("Escape", "win32"), "Esc");
    assert.equal(keysOf("Escape", "darwin"), "esc");
    assert.equal(keysOf("Shift+Arrows", "darwin"), "⇧← ↑ → ↓");
    assert.equal(keysOf("CmdOrCtrl+Wheel", "win32", "de"), "Ctrl+Mausrad");
    assert.equal(keysOf("Middle", "win32"), "Middle button");
    assert.equal(keysOf("SpaceDrag", "darwin", "de"), "Leertaste + Ziehen");
    assert.equal(keysOf("Alt+F1", "darwin"), "⌥F1");
  });

  it("lists each group with what each key does, in the language of the window", () => {
    const html = shortcutsHtml("win32", "de");
    assert.equal(html.split("<section>").length - 1, SHORTCUTS.length);
    assert.match(html, /<h3>Werkzeuge<\/h3>/);
    assert.match(html, /<dt>Rückgängig<\/dt><dd><kbd>Ctrl\+Z<\/kbd><\/dd>/);
    assert.match(
      shortcutsHtml("darwin"),
      /<dt>Undo<\/dt><dd><kbd>⌘Z<\/kbd><\/dd>/,
    );
  });
});
