import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addMenu,
  commandForKey,
  contextMenu,
  MENU_COMMANDS,
} from "../src/renderer/menu.ts";

const labels = (items: ReturnType<typeof contextMenu>) =>
  items.map((item) => ("separator" in item ? "—" : item.label));

describe("the context menu", () => {
  it("offers the commands on the selection when there is one", () => {
    const items = contextMenu({
      selected: 2,
      canPaste: false,
      gridShown: true,
      snapping: true,
    });
    assert.deepEqual(labels(items), [
      "Cut",
      "Copy",
      "Paste",
      "Paste in Place",
      "Duplicate",
      "Delete",
      "Export Selection…",
      "Add to Chat as Reference",
      "Copy Style",
      "Paste Style",
      "—",
      "Bring to Front",
      "Bring Forward",
      "Send Backward",
      "Send to Back",
      "—",
      "Zoom to Selection",
      "—",
      "Select Same Colours",
      "Select Same Process",
      "—",
      "Flip Horizontally",
      "Flip Vertically",
      "As Stamp…",
      "—",
      "Group",
      "—",
      "Unite",
      "Subtract",
      "Intersect",
      "Exclude",
      "—",
      "Undo",
      "Redo",
    ]);
    // Promptline copied nothing yet that could go right where it was; what another
    // program copied shows only once Paste asks for it.
    const enabled = [items[2], items[3]].map(
      (item) => item && !("separator" in item) && item.enabled !== false,
    );
    assert.deepEqual(enabled, [true, false]);
  });

  it("offers a series of names where the selection holds a text", () => {
    const items = contextMenu(
      {
        selected: 2,
        canPaste: false,
        gridShown: true,
        snapping: true,
        texts: true,
      },
      "de",
    );
    const at = labels(items).indexOf("Serie mit Namen …");
    assert.ok(at > 0);
    assert.equal(labels(items)[at + 1], "—");
    assert.ok(
      items.some((item) => !("separator" in item) && item.id === "series"),
    );
  });

  it("offers a list of names where the selection holds a marked one", () => {
    const ids = (lettered: boolean) =>
      contextMenu({
        selected: 1,
        canPaste: false,
        gridShown: true,
        snapping: true,
        stretchable: true,
        lettered,
      }).flatMap((item) => ("separator" in item ? [] : [item.id]));
    assert.equal(ids(false).includes("names-list"), false);
    const all = ids(true);
    assert.equal(all.indexOf("names-list"), all.indexOf("name-in-design") + 1);
  });

  it("offers those of the canvas without one, with the grid and snapping as they are", () => {
    const items = contextMenu({
      selected: 0,
      canPaste: true,
      gridShown: false,
      snapping: true,
    });
    assert.deepEqual(labels(items), [
      "Paste",
      "Paste in Place",
      "Select All",
      "—",
      "Polygon",
      "Star",
      "Living Hinge",
      "Box with Finger Joints…",
      "QR Code…",
      "—",
      "Fit the Artboard",
      "Actual Size",
      "Show the Grid",
      "Snap to the Grid",
      "Outline View",
      "Material Preview",
      "Save the Material Preview…",
      "—",
      "Undo",
      "Redo",
    ]);
    const checked = items.flatMap((item) =>
      "separator" in item || item.checked === undefined
        ? []
        : [[item.id, item.checked]],
    );
    assert.deepEqual(checked, [
      ["grid", false],
      ["snap", true],
      ["outline-view", false],
      ["material-view", false],
    ]);
    // Every command of a menu is one that the page runs.
    for (const item of items) {
      assert.ok("separator" in item || MENU_COMMANDS.includes(item.id));
    }
    // With an X1 paired, the live video of its camera under the drawing, on or off.
    const live = contextMenu(
      {
        selected: 0,
        canPaste: true,
        gridShown: false,
        snapping: true,
        liveView: true,
      },
      "de",
    );
    assert.deepEqual(
      live.flatMap((item) =>
        "separator" in item || item.id !== "live-view"
          ? []
          : [[item.label, item.checked]],
      ),
      [["Livebild des X1", true]],
    );
    // With a photo or a scan under the drawing and what was found on it, their toggles
    // after the material preview, and the photo removed beside what was found on it.
    const bed = contextMenu(
      {
        selected: 0,
        canPaste: true,
        gridShown: true,
        snapping: true,
        photoView: false,
        foundView: true,
        removable: true,
      },
      "de",
    );
    const bedLabels = bed.map((item) =>
      "separator" in item ? "—" : item.label,
    );
    assert.deepEqual(bedLabels.slice(0, 5), [
      "Einfügen",
      "An Originalposition einfügen",
      "Alles auswählen",
      "—",
      "Foto/Scan entfernen",
    ]);
    assert.deepEqual(
      bed.flatMap((item) =>
        "separator" in item || !["photo-view", "found-view"].includes(item.id)
          ? []
          : [[item.label, item.checked]],
      ),
      [
        ["Foto/Scan einblenden", false],
        ["Materialerkennung einblenden", true],
      ],
    );
    assert.equal(
      bedLabels.indexOf("Foto/Scan einblenden"),
      bedLabels.indexOf("Materialvorschau") + 1,
    );
  });
});

describe("the shortcuts of the commands", () => {
  const press = (key: string, more = {}) => ({
    key,
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    inField: false,
    ...more,
  });

  it("run with Ctrl elsewhere, copy, cut and paste among them", () => {
    assert.equal(commandForKey(press("d"), "win32"), "duplicate");
    assert.equal(commandForKey(press("A"), "linux"), "select-all");
    assert.equal(commandForKey(press("]"), "win32"), "forward");
    assert.equal(
      commandForKey(press("}", { shiftKey: true }), "win32"),
      "front",
    );
    assert.equal(
      commandForKey(press("]", { shiftKey: true }), "win32"),
      "front",
    );
    assert.equal(commandForKey(press("["), "win32"), "backward");
    assert.equal(
      commandForKey(press("{", { shiftKey: true }), "win32"),
      "back",
    );
    assert.equal(commandForKey(press("c"), "win32"), "copy");
    assert.equal(commandForKey(press("x"), "win32"), "cut");
    assert.equal(commandForKey(press("v"), "win32"), "paste");
  });

  it("run with Cmd on macOS, whose menu bar sends copy, cut and paste itself", () => {
    const mac = { ctrlKey: false, metaKey: true };
    assert.equal(commandForKey(press("d", mac), "darwin"), "duplicate");
    assert.equal(commandForKey(press("c", mac), "darwin"), null);
    assert.equal(commandForKey(press("x", mac), "darwin"), null);
    assert.equal(commandForKey(press("v", mac), "darwin"), null);
    // Paste in Place has no role of the menu Edit, so the page takes it everywhere.
    assert.equal(
      commandForKey(press("v", { ...mac, shiftKey: true }), "darwin"),
      "paste-in-place",
    );
    assert.equal(
      commandForKey(press("v", { shiftKey: true }), "win32"),
      "paste-in-place",
    );
    assert.equal(commandForKey(press("d"), "darwin"), null);
  });

  it("leave other keys, Shift where it means something else, Alt and fields alone", () => {
    for (const key of ["d", "a", "c", "x"]) {
      assert.equal(
        commandForKey(press(key, { shiftKey: true }), "win32"),
        null,
      );
    }
    assert.equal(commandForKey(press("q"), "win32"), null);
    assert.equal(commandForKey(press("d", { altKey: true }), "win32"), null);
    assert.equal(commandForKey(press("d", { inField: true }), "win32"), null);
    assert.equal(commandForKey(press("d", { ctrlKey: false }), "win32"), null);
  });

  it("search the chat with Ctrl+F, from a field too, as a browser finds", () => {
    assert.equal(commandForKey(press("f"), "win32"), "chat-find");
    assert.equal(
      commandForKey(press("F", { inField: true }), "linux"),
      "chat-find",
    );
    assert.equal(
      commandForKey(press("f", { ctrlKey: false, metaKey: true }), "darwin"),
      "chat-find",
    );
    assert.equal(commandForKey(press("f", { shiftKey: true }), "win32"), null);
    assert.equal(commandForKey(press("f", { altKey: true }), "win32"), null);
  });
});

describe("the menu of the + of the tools", () => {
  it("adds shapes, codes and text, parts to build, paper, tests and what is inserted", () => {
    assert.deepEqual(labels(addMenu("de")), [
      "Vieleck",
      "Stern",
      "Anhänger",
      "Untersetzer",
      "QR-Code …",
      "Barcode …",
      "Tortenstecker …",
      "Box mit Fingerzinken …",
      "Scharnier, Riegel oder Schloss …",
      "Biegescharnier",
      "Puzzle",
      "Zahnrad",
      "Schwalbenschwanz-Verbindung",
      "T-Nut für Schraube",
      "Langloch",
      "3D-Modell in flache Teile …",
      "Grußkarte …",
      "Briefumschlag …",
      "Faltschachtel …",
      "Papercraft …",
      "Materialtest …",
      "Fugentest …",
      "Passermarken",
      "Ausrichtmarken",
      "Icon …",
      "Meine Vorlagen …",
      "Bild rund um den Becher …",
      "Bild importieren …",
    ]);
    for (const item of addMenu()) {
      assert.ok("id" in item && MENU_COMMANDS.includes(item.id));
    }
  });
});
