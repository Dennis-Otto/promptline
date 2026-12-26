import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PROJECT_COMMANDS } from "../src/main/project.ts";
import {
  ADD_GROUPS,
  addCommands,
  COMMANDS,
  canRun,
  commandLabel,
  commandOf,
  commandOfAct,
  commandScore,
  FILE_COMMANDS,
  folded,
  MAX_RECENT,
  menuItem,
  PANEL_IDS,
  recentOf,
  TASKS,
  TOOL_IDS,
  usedNow,
} from "../src/renderer/commands.ts";
import { MENU_COMMANDS } from "../src/renderer/menu.ts";
import { MESSAGES, textOf } from "../src/shared/i18n.ts";

describe("the list of commands", () => {
  it("has every command of the menus once, with its name in both languages", () => {
    const ids = COMMANDS.map((command) => command.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of MENU_COMMANDS) {
      assert.ok(ids.includes(id), `${id} is missing`);
    }
    for (const command of COMMANDS) {
      assert.ok(TASKS.includes(command.task));
      for (const locale of ["en", "de"] as const) {
        const label = commandLabel(command, locale);
        assert.ok(label && !label.includes("{"), `${command.id}: ${label}`);
      }
      if (command.words) {
        assert.ok(command.words in MESSAGES.en);
      }
    }
    // The menu File, the panels, the tools and the settings.
    for (const file of FILE_COMMANDS) {
      assert.ok(ids.includes(`file:${file}`));
      assert.ok(
        (PROJECT_COMMANDS as readonly string[]).includes(file) ||
          file === "new-tab",
      );
    }
    for (const panel of PANEL_IDS) {
      assert.ok(ids.includes(`panel:${panel}`));
    }
    for (const tool of TOOL_IDS) {
      assert.ok(ids.includes(`tool:${tool}`));
    }
    assert.equal(commandLabel(commandOf("settings"), "de"), "Einstellungen …");
  });

  it("gives the + its groups, the inspector's buttons their commands", () => {
    assert.deepEqual(addCommands("build"), [
      "finger-box",
      "mechanism",
      "hinge",
      "puzzle",
      "gear",
      "dovetail",
      "tslot",
      "slot",
      "flat-parts",
    ]);
    assert.deepEqual(addCommands("test"), [
      "test-grid",
      "kerf-test",
      "registration",
      "align-marks",
    ]);
    assert.deepEqual(addCommands("insert"), [
      "icon",
      "template",
      "wrap-picture",
      "import",
    ]);
    assert.equal(
      ADD_GROUPS.flatMap(addCommands).length,
      COMMANDS.filter((command) => command.add).length,
    );
    assert.equal(commandOfAct("contour:out")?.id, "act:contour:out");
    assert.equal(commandOfAct("raster:compare")?.id, "compare-engraving");
    assert.equal(commandOfAct("menu:stamp")?.id, "stamp");
    assert.equal(commandOfAct("nest:turn"), undefined);
    assert.equal(
      commandLabel(commandOf("act:raster:atkinson"), "de"),
      "Gravieren als Atkinson",
    );
  });

  it("makes the items of the menus, with shortcuts and their state", () => {
    assert.deepEqual(menuItem("undo", "de"), {
      id: "undo",
      label: "Rückgängig",
      accelerator: "CmdOrCtrl+Z",
    });
    assert.deepEqual(menuItem("grid", "en", { checked: true }), {
      id: "grid",
      label: textOf("en")("menu.grid"),
      checked: true,
    });
    assert.deepEqual(menuItem("paste"), {
      id: "paste",
      label: "Paste",
      accelerator: "CmdOrCtrl+V",
    });
  });
});

describe("finding a command", () => {
  const score = (id: Parameters<typeof commandOf>[0], typed: string) =>
    commandScore(commandOf(id), typed, "de");

  it("by the start of its name, a word of it, its other name, another word, or inside", () => {
    assert.equal(score("qr-code", "qr"), 0);
    assert.equal(score("barcode", "Barcode"), 0);
    assert.equal(score("act:contour:out", "außen"), 1);
    assert.equal(score("act:contour:out", "outside"), 2);
    assert.equal(score("stamp", "Stempel"), 1);
    assert.equal(score("depth-map", "Tiefenkarte"), 0);
    assert.equal(score("act:nest", "verschachteln"), 1);
    assert.equal(score("materials", "Material"), 0);
    assert.equal(score("act:nest", "nest"), 2);
    // Inside a word of its name only.
    assert.equal(score("folding-box", "schachtel"), 3);
    // Accents and case don't matter; each word must fit.
    assert.equal(score("undo", "ruckgangig"), 0);
    assert.equal(score("undo", "rück zzz"), null);
    assert.equal(score("undo", "   "), null);
    // What the "+" says a tile is for finds it too.
    assert.equal(
      commandScore(commandOf("slot"), "screws", "en", "A slot for screws"),
      3,
    );
    assert.equal(commandScore(commandOf("slot"), "screws"), null);
    assert.equal(folded("Größe Ä"), "grosse a");
    // As a keyboard without ß types it.
    assert.equal(score("act:contour:out", "aussen"), 1);
  });

  it("cuts out an object only from the menu of a right click, whose point says which", () => {
    const cutOut = commandOf("cut-out-object");
    // The button of a picture that removes its background is another command.
    assert.equal(canRun(cutOut, { menus: [], acts: ["background"] }), false);
    assert.equal(
      canRun(commandOf("remove-background"), {
        menus: [],
        acts: ["background"],
      }),
      true,
    );
    assert.equal(
      canRun(cutOut, { menus: [[menuItem("cut-out-object")]], acts: [] }),
      true,
    );
  });

  it("runs only where the selection offers it", () => {
    const none = { menus: [], acts: [] };
    assert.equal(canRun(commandOf("undo"), none), true);
    assert.equal(canRun(commandOf("paste"), none), false);
    assert.equal(
      canRun(commandOf("paste"), {
        menus: [[{ separator: true }, menuItem("paste")]],
        acts: [],
      }),
      true,
    );
    assert.equal(
      canRun(commandOf("paste"), {
        menus: [[menuItem("paste", "en", { enabled: false })]],
        acts: [],
      }),
      false,
    );
    assert.equal(
      canRun(commandOf("act:contour:out"), {
        menus: [],
        acts: ["contour:out"],
      }),
      true,
    );
    assert.equal(
      canRun(commandOf("compare-engraving"), {
        menus: [],
        acts: ["raster:compare"],
      }),
      true,
    );
    assert.equal(
      canRun(commandOf("act:contour:out"), { menus: [], acts: ["contour:in"] }),
      false,
    );
  });

  it("keeps those used last, the one just used first", () => {
    assert.deepEqual(usedNow(["undo", "grid"], "grid"), ["grid", "undo"]);
    const many = Array.from({ length: MAX_RECENT + 3 }, (_, at) => `x${at}`);
    assert.equal(usedNow(many, "undo").length, MAX_RECENT);
    assert.deepEqual(recentOf(["grid", "gone", 3, "act:nest"]), [
      "grid",
      "act:nest",
    ]);
    assert.deepEqual(recentOf("grid"), []);
    assert.equal(
      recentOf(COMMANDS.map((command) => command.id)).length,
      MAX_RECENT,
    );
  });
});
