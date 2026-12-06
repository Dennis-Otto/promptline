import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { ADD_GROUPS, addMenuHtml } from "../src/renderer/add-menu.ts";
import { addMenu } from "../src/renderer/menu.ts";
import {
  gridSize,
  readTestGridSheet,
  spread,
  testGridSheetHtml,
  testGridSummary,
} from "../src/renderer/test-grid-sheet.ts";
import { History } from "../src/shared/document/history.ts";
import { startDocument } from "../src/shared/document/start.ts";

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
    assert.deepEqual(spread(10, 50, 5), [10, 20, 30, 40, 50]);
    assert.deepEqual(spread(1, 2, 3), [1, 1.5, 2]);
    assert.deepEqual(spread(100, 300, 3), [100, 200, 300]);
    assert.deepEqual(spread(7, 99, 1), [7]);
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
    assert.match(html, /name="powerFrom" value="\d+"/);
    assert.match(html, /name="passes" value="1"/);
    assert.match(html, /title="Von der niedrigsten bis zur höchsten Leistung/);
    assert.match(html, /data-grid="cancel"/);
    assert.match(
      testGridSheetHtml(),
      /<option value="engrave-vector" selected>/,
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
    });
    assert.equal(testGridSummary(grid, "de"), "10 Felder, etwa 40 × 86 mm");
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
    assert.match(refused({ cell: "1" }) as string, /A square is/);
    assert.match(refused({ gap: "60" }) as string, /A square is/);
    assert.equal(testGridSummary("The passes are 1 to 50."), "");
  });

  it("runs each square as often as the agent asks", async () => {
    const space: Workspace = {
      history: new History(startDocument()),
      client: "Claude Code",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_test_grid");
    assert.ok(tool);
    await tool.run(space, {
      process: "cut",
      powers: [50],
      speeds: [10],
      passes: 3,
      title: "Birke",
      powerLabel: "Leistung (%)",
      speedLabel: "Geschwindigkeit (mm/s)",
    } as never);
    const names = Object.values(space.history.document.objects).map(
      (object) => object.name,
    );
    assert.ok(
      ["Birke", "Leistung (%)", "Geschwindigkeit (mm/s)"].every((name) =>
        names.includes(name),
      ),
    );
    const lasers = Object.values(space.history.document.layers).flatMap(
      (layer) => (layer.laser ? [layer.laser] : []),
    );
    assert.ok(lasers.some((laser) => laser.passes === 3));
  });
});

describe("the menu of the +", () => {
  it("has every entry of the menu once, in groups of tiles, each with its icon and what it is for", () => {
    const commands = ADD_GROUPS.flatMap((group) => group.commands);
    const entries = addMenu("en").flatMap((item) =>
      "id" in item ? [item.id] : [],
    );
    assert.deepEqual([...commands].sort(), [...entries].sort());
    const html = addMenuHtml("de");
    // Each group under its title, its tiles side by side.
    assert.match(
      html,
      /<div class="add-group" role="group" aria-label="Werkstatt"><h3>Werkstatt<\/h3><div class="add-tiles"><button type="button" role="menuitem" data-add="test-grid"><strong>Materialtest …<\/strong><span>[^<]+<\/span><svg class="lucide add-icon" [^>]*>.*?<\/svg><\/button>/,
    );
    assert.match(
      html,
      /data-add="registration"><strong>Passermarken<\/strong><span>[^<]{20,}<\/span><svg class="lucide add-icon" [^>]*>.*?<\/svg><\/button><\/div><\/div>/,
    );
    // A group of more than four tiles takes the whole width; the others don't.
    assert.match(
      html,
      /<div class="add-group wide" role="group" aria-label="Teile zum Schneiden">/,
    );
    assert.equal(html.match(/class="add-group wide"/g)?.length, 1);
    assert.equal(
      html.match(/class="add-group"/g)?.length,
      ADD_GROUPS.length - 1,
    );
    // Each tile has its icon, and the line at the bottom says what one is for.
    assert.equal(
      html.match(/<svg class="lucide add-icon" /g)?.length,
      commands.length,
    );
    assert.match(
      html,
      /<\/div><\/div><p class="add-line" aria-hidden="true"><\/p>$/,
    );
    assert.match(addMenuHtml(), /<h3>Shapes<\/h3>/);
  });
});
