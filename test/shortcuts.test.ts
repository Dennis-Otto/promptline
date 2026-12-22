import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMMANDS } from "../src/renderer/commands.ts";
import { commandForKey, contextMenu } from "../src/renderer/menu.ts";
import {
  keysOf,
  menuHere,
  SHORTCUTS,
  shortcutHere,
  shortcutsHtml,
  typesBrackets,
} from "../src/renderer/shortcuts.ts";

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
    assert.equal(keysOf("Ctrl+Shift+Tab", "darwin"), "⌃⇧Tab");
    assert.equal(keysOf("Ctrl+Shift+Tab", "win32"), "Ctrl+Shift+Tab");
    assert.equal(keysOf("CmdOrCtrl+PageUp", "win32", "de"), "Ctrl+Bild ↑");
    assert.equal(keysOf("CmdOrCtrl+PageDown", "linux"), "Ctrl+Page Down");
    assert.equal(keysOf("Shift+CmdOrCtrl+PageUp", "darwin"), "⇧⌘⇞");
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

  it("lists the shortcut of every command", () => {
    // Whatever the order of its keys is written in.
    const keys = (accelerator: string) =>
      accelerator.split("+").sort().join("+");
    const listed = new Set(
      SHORTCUTS.flatMap((group) => group.items.map((item) => keys(item.press))),
    );
    assert.deepEqual(
      COMMANDS.flatMap(({ accelerator }) =>
        accelerator && !listed.has(keys(accelerator)) ? [accelerator] : [],
      ),
      [],
    );
  });

  it("shows Page Up and Page Down on a keyboard without a key for the brackets", () => {
    // The German keyboard has "ü" and "+" at the places of "[" and "]".
    assert.equal(typesBrackets(["q", "ü", "+"], "en"), false);
    assert.equal(typesBrackets(["q", "[", "]"], "de"), true);
    // Where the browser tells no keys, the language decides.
    assert.equal(typesBrackets([], "de"), false);
    assert.equal(typesBrackets([], "en"), true);
    assert.equal(
      shortcutHere("Shift+CmdOrCtrl+]", false),
      "Shift+CmdOrCtrl+PageUp",
    );
    assert.equal(shortcutHere("CmdOrCtrl+[", false), "CmdOrCtrl+PageDown");
    assert.equal(shortcutHere("CmdOrCtrl+[", true), "CmdOrCtrl+[");
    assert.equal(shortcutHere("CmdOrCtrl+D", false), "CmdOrCtrl+D");
    const german = shortcutsHtml("win32", "de", false);
    assert.match(
      german,
      /<dt>Schrittweise nach vorne<\/dt><dd><kbd>Ctrl\+Bild ↑<\/kbd>/,
    );
    assert.ok(!german.includes("]"));
    assert.match(shortcutsHtml("win32", "de"), /<kbd>Ctrl\+\]<\/kbd>/);
    // The context menu shows them too, and keeps its lines and the items without keys.
    const items = contextMenu({
      selected: 1,
      canPaste: true,
      gridShown: true,
      snapping: true,
    });
    const shown = menuHere(items, false);
    assert.equal(shown.length, items.length);
    assert.deepEqual(menuHere(items, true), items);
    assert.deepEqual(
      shown.filter(
        (item) => "accelerator" in item && /Page/.test(item.accelerator ?? ""),
      ),
      [
        ["front", "Bring to Front", "Shift+CmdOrCtrl+PageUp"],
        ["forward", "Bring Forward", "CmdOrCtrl+PageUp"],
        ["backward", "Send Backward", "CmdOrCtrl+PageDown"],
        ["back", "Send to Back", "Shift+CmdOrCtrl+PageDown"],
      ].map(([id, label, accelerator]) => ({ id, label, accelerator })),
    );
  });

  it("runs the order of objects by the brackets and by Page Up and Page Down", () => {
    const run = (key: string, shiftKey = false, more = {}) =>
      commandForKey(
        {
          key,
          shiftKey,
          ctrlKey: true,
          metaKey: false,
          altKey: false,
          inField: false,
          ...more,
        },
        "win32",
      );
    for (const [up, down] of [
      ["]", "["],
      ["PageUp", "PageDown"],
    ] as const) {
      assert.equal(run(up), "forward");
      assert.equal(run(up, true), "front");
      assert.equal(run(down), "backward");
      assert.equal(run(down, true), "back");
    }
    // In a field, or without Ctrl, they scroll.
    assert.equal(run("PageUp", false, { inField: true }), null);
    assert.equal(run("PageDown", false, { ctrlKey: false }), null);
  });
});
