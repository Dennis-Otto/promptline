import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  ADD_COLUMNS,
  ADD_GROUPS,
  addMatches,
  addMenuHtml,
} from "../src/renderer/add-menu.ts";
import { addMenu } from "../src/renderer/menu.ts";
import {
  gridSize,
  readTestGridSheet,
  testGridSheetHtml,
  testGridSummary,
} from "../src/renderer/test-grid-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { evenValues } from "../src/shared/document/test-grid.ts";

/** A material of the user's own, whose name lacks its thickness. */
const OWN = {
  id: "own-felt",
  name: { en: "Felt", de: "Filz" },
  thickness: 4,
  laser: { cut: { power: 30, speed: 20, passes: 1 } },
};

/** The values that the sheet starts with, for the engraving of a vector. */
const START = {
  process: "engrave-vector",
  powerFrom: "10",
  powerTo: "50",
  powerSteps: "5",
  speedFrom: "100",
  speedTo: "300",
  speedSteps: "5",
  passes: "1",
  cell: "10",
  gap: "4",
};

describe("the sheet of a material test", () => {
  it("spreads values evenly, rounded as the laser takes them", () => {
    assert.deepEqual(evenValues(10, 50, 5), [10, 20, 30, 40, 50]);
    assert.deepEqual(evenValues(1, 2, 3), [1, 1.5, 2]);
    assert.deepEqual(evenValues(100, 300, 3), [100, 200, 300]);
    assert.deepEqual(evenValues(7, 99, 1), [7]);
    assert.deepEqual(
      gridSize({ process: "cut", powers: [1, 2], speeds: [3] }),
      {
        width: 26,
        height: 36,
      },
    );
  });

  it("starts with the values of the process, each field labelled", () => {
    const html = testGridSheetHtml("cut", "de");
    assert.match(html, /<option value="cut" selected>/);
    assert.match(html, /<option value="score">/);
    assert.match(html, /name="powerFrom" value="40"/);
    assert.match(html, /name="passes" value="1"/);
    assert.match(html, /title="Von der niedrigsten bis zur höchsten Leistung/);
    assert.match(html, /data-grid="cancel"/);
    // Without a material, none is chosen, and the title suggests one; the picker still
    // edits the materials.
    assert.match(
      html,
      /<select name="material" data-picker data-chosen="" data-none="Kein Material" data-none-always><option value="" selected>Kein Material<\/option><hr><option value="::edit">Materialien bearbeiten …<\/option><\/select>/,
    );
    assert.match(html, /placeholder="z\. B\. Birke Sperrholz 3 mm"/);
    assert.match(
      testGridSheetHtml(),
      /<option value="engrave-vector" selected>/,
    );
  });

  it("keeps the cell, the gap and the title typed for another material or process", () => {
    const html = testGridSheetHtml("score", "de", MATERIALS, "slate", {
      process: "score",
      material: "slate",
      powerFrom: "77",
      cell: "6,5",
      gap: "2",
      title: 'Rest "A"',
    });
    assert.ok(html.includes('name="cell" value="6,5"'));
    assert.ok(html.includes('name="gap" value="2"'));
    assert.ok(html.includes('value="Rest &quot;A&quot;" maxlength="60"'));
    // The ranges start with the values of the material and the process.
    assert.ok(!html.includes('value="77"'));
  });

  it("starts around the standard values of the material chosen, under its name", () => {
    const html = testGridSheetHtml("cut", "de", MATERIALS, "plywood-3");
    // Half to one and a half times 60 % at 12 mm/s, as birch plywood cuts.
    assert.match(html, /name="powerFrom" value="30"/);
    assert.match(html, /name="powerTo" value="90"/);
    assert.match(html, /name="speedFrom" value="6"/);
    assert.match(html, /name="speedTo" value="18"/);
    assert.match(html, /name="powerSteps" value="5"/);
    assert.match(
      html,
      /<option value="plywood-3" selected>Birkensperrholz 3 mm<\/option>/,
    );
    assert.match(html, /<option value="">Kein Material/);
    assert.match(html, /placeholder="Birkensperrholz 3 mm"/);
    // A material that doesn't score starts with the wide ranges.
    assert.match(
      testGridSheetHtml("score", "en", MATERIALS, "slate"),
      /name="powerFrom" value="5"/,
    );
    // The same picker as everywhere, with the materials of the user's own first.
    assert.match(
      testGridSheetHtml("cut", "en", [...MATERIALS, OWN], "own-felt"),
      /<option value="">No material<\/option><optgroup label="Your materials"><option value="own-felt" selected>Felt · 4 mm<\/option><\/optgroup><optgroup label="From Promptline">/,
    );
  });

  it("makes the grid of its values, and says how large it is", () => {
    const grid = readTestGridSheet({
      ...START,
      process: "score",
      passes: "2",
      title: "  Birch 3 mm ",
      speedFrom: "2,5",
      speedTo: "5",
      speedSteps: "2",
    });
    assert.deepEqual(grid, {
      process: "score",
      title: "Birch 3 mm",
      powerLabel: "Power (%)",
      speedLabel: "Speed (mm/s)",
      powers: [10, 20, 30, 40, 50],
      speeds: [2.5, 5],
      passes: 2,
      cell: 10,
      gap: 4,
      decimal: ".",
    });
    assert.equal(testGridSummary(grid, "de"), "10 Felder, etwa 40 × 86 mm");
    // Of a material, its name is the title, and its engraving writes the labels.
    const birch = readTestGridSheet(
      { ...START, material: "plywood-3", title: "" },
      "de",
      MATERIALS,
    );
    assert.ok(typeof birch !== "string");
    assert.equal(birch.title, "Birkensperrholz 3 mm");
    assert.deepEqual(birch.material, {
      id: "plywood-3",
      name: "Birkensperrholz 3 mm",
    });
    assert.deepEqual(birch.labelLaser, { power: 20, speed: 300, passes: 1 });
    assert.equal(birch.decimal, ",");
    assert.equal(testGridSummary(birch), "25 cells, about 82 × 86 mm");
    // A material that the library lacks makes a test of no material.
    const lost = readTestGridSheet({ ...START, material: "own-lost" });
    assert.ok(typeof lost !== "string" && lost.material === undefined);
    // Without a title, the words at the axes in the language of the window.
    const german = readTestGridSheet({ ...START, title: " " }, "de");
    assert.ok(typeof german !== "string" && german.title === undefined);
    assert.equal(
      typeof german !== "string" && german.powerLabel,
      "Leistung (%)",
    );
    // A process that it doesn't try engraves.
    const odd = readTestGridSheet({ ...START, process: "fill" });
    assert.equal(typeof odd === "string" ? odd : odd.process, "engrave-vector");
    assert.equal(
      (readTestGridSheet({ powerFrom: "10" }) as string).length > 0,
      true,
    );
  });

  it("says why values are no grid", () => {
    const refused = (values: Record<string, string>) =>
      readTestGridSheet({ ...START, ...values }, "en");
    assert.equal(refused({ powerTo: "120" }), "The power is 1 to 100 %.");
    assert.equal(refused({ powerFrom: "x" }), "The power is 1 to 100 %.");
    assert.equal(refused({ speedFrom: "0" }), "The speed is 0.1 to 1000 mm/s.");
    assert.equal(
      refused({ speedTo: "2000" }),
      "The speed is 0.1 to 1000 mm/s.",
    );
    assert.match(refused({ powerSteps: "2.5" }) as string, /Rows and columns/);
    assert.match(refused({ speedSteps: "0" }) as string, /Rows and columns/);
    assert.equal(refused({ passes: "0" }), "The passes are 1 to 50.");
    assert.equal(refused({ passes: "1.5" }), "The passes are 1 to 50.");
    assert.equal(refused({ passes: "" }), "The passes are 1 to 50.");
    assert.match(refused({ cell: "1" }) as string, /A cell is/);
    assert.match(refused({ gap: "60" }) as string, /A cell is/);
    assert.equal(testGridSummary("The passes are 1 to 50."), "");
  });

  it("runs each cell as often as the agent asks, labelled in the user's language", async () => {
    const space: Workspace = {
      history: new History(startDocument()),
      client: "Claude Code",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "make_material_test");
    assert.ok(tool);
    const made = await tool.run(space, {
      process: "cut",
      power: { from: 50, to: 50, steps: 1 },
      speed: { from: 10.5, to: 10.5, steps: 1 },
      passes: 3,
      title: "Birke",
      language: "de",
    } as never);
    const { cells } = made as { cells: { id: string }[] };
    assert.deepEqual(cells, [
      { id: cells[0]?.id, power: 50, speed: 10.5, passes: 3 },
    ]);
    const names = Object.values(space.history.document.objects).map(
      (object) => object.name,
    );
    assert.ok(
      ["Birke", "Leistung (%)", "Geschwindigkeit (mm/s)", "10,5"].every(
        (name) => names.includes(name),
      ),
    );
    const lasers = Object.values(space.history.document.layers).flatMap(
      (layer) => (layer.laser ? [layer.laser] : []),
    );
    assert.ok(lasers.some((laser) => laser.passes === 3));
  });
});

describe("the menu of the +", () => {
  it("has every entry of the menu once, in groups under headings, each tile with its icon and what it is for", () => {
    const commands = ADD_GROUPS.flatMap((group) => group.commands);
    const entries = addMenu("en").flatMap((item) =>
      "id" in item ? [item.id] : [],
    );
    assert.deepEqual(commands, entries);
    assert.deepEqual(
      ADD_COLUMNS.flat(),
      ADD_GROUPS.map((group) => group.group),
    );
    const html = addMenuHtml("de");
    // The search at the top, then the groups in their columns.
    assert.match(
      html,
      /^<label class="add-search"><svg [^>]*>.*?<\/svg><input type="search" name="add-search" placeholder="Suchen" aria-label="Suchen" autocomplete="off" spellcheck="false"><\/label><div class="add-columns"><div class="add-column"><div class="add-group" role="group" aria-label="Formen" data-group="shapes"><h3>Formen<\/h3>/,
    );
    assert.equal(html.match(/class="add-column"/g)?.length, ADD_COLUMNS.length);
    for (const title of [
      "Formen",
      "Codes &amp; Text",
      "Konstruktion",
      "Karten &amp; Papier",
      "Testen",
      "Einfügen",
    ]) {
      assert.match(html, new RegExp(`<h3>${title}</h3>`));
    }
    assert.match(
      html,
      /<div class="add-group" role="group" aria-label="Testen" data-group="test"><h3>Testen<\/h3><div class="add-tiles"><button type="button" role="menuitem" data-add="test-grid"><strong>Materialtest …<\/strong><span>[^<]+<\/span><svg class="lucide add-icon" [^>]*>.*?<\/svg><\/button>/,
    );
    assert.match(
      html,
      /data-add="registration"><strong>Passermarken<\/strong><span>[^<]{20,}<\/span><svg class="lucide add-icon" [^>]*>.*?<\/svg><\/button><button type="button" role="menuitem" data-add="align-marks"><strong>Ausrichtmarken<\/strong><span>[^<]{20,}<\/span><svg class="lucide add-icon" [^>]*>.*?<\/svg><\/button><\/div><\/div>/,
    );
    // Each tile has its icon, and the line at the bottom says what one is for.
    assert.equal(
      html.match(/<svg class="lucide add-icon" /g)?.length,
      commands.length,
    );
    assert.match(
      html,
      /<\/div><\/div><\/div><\/div><p class="add-none" hidden><\/p><p class="add-line" aria-hidden="true"><\/p>$/,
    );
    assert.match(addMenuHtml(), /<h3>Shapes<\/h3>/);
  });

  it("finds its entries as one types, by name, in either language, by other words and what they are for", () => {
    assert.deepEqual(
      addMatches("", "de"),
      ADD_GROUPS.flatMap((group) => group.commands),
    );
    assert.deepEqual(addMatches("qr", "de"), ["qr-code"]);
    assert.deepEqual(addMatches("Barcode", "de")[0], "barcode");
    assert.equal(addMatches("falt", "de")[0], "folding-box");
    assert.ok(addMatches("schachtel", "de").includes("folding-box"));
    assert.equal(addMatches("box", "de")[0], "finger-box");
    // English words find the German names, and the other way round.
    assert.equal(addMatches("gear", "de")[0], "gear");
    assert.equal(addMatches("Zahnrad", "en")[0], "gear");
    assert.equal(addMatches("Stempel", "de").length, 0);
    assert.ok(addMatches("kerf", "de").includes("kerf-test"));
    assert.ok(addMatches("Material", "de").includes("test-grid"));
    assert.deepEqual(addMatches("zzzz", "de"), []);
  });
});
