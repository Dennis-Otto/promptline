import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS, type Workspace } from "../src/main/mcp/tools.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import {
  defaultTestGrid,
  MAX_TEST_SIDE,
  testGridEdit,
} from "../src/shared/document/test-grid.ts";

const words = (text: string, size: number) =>
  `M0 0 L${text.length * size} ${size}`;

describe("the test grid of a material", () => {
  it("starts with the powers and speeds that suit each process", () => {
    assert.deepEqual(defaultTestGrid("cut").speeds, [5, 10, 15, 20, 25]);
    assert.deepEqual(defaultTestGrid("score").powers, [5, 10, 15, 20, 25]);
    assert.deepEqual(
      defaultTestGrid("engrave-raster").powers,
      [10, 20, 30, 40, 50],
    );
  });

  it("has a square of each power with each speed, each on a layer with its laser", () => {
    const document = startDocument();
    const made = testGridEdit(
      document,
      { process: "engrave-vector", powers: [10, 20], speeds: [100, 200, 300] },
      words,
    );
    assert.equal(made.label, "Add a test grid of 6 squares");
    const grid = applyAll(document, made.operations).document;
    const tests = grid.layers.filter((layer) => layer.name.startsWith("Test "));
    assert.deepEqual(
      tests.map((layer) => [layer.name, layer.laser]),
      [
        ["Test labels", { power: 15, speed: 300, passes: 1 }],
        ["Test 10 % · 100 mm/s", { power: 10, speed: 100, passes: 1 }],
        ["Test 10 % · 200 mm/s", { power: 10, speed: 200, passes: 1 }],
        ["Test 10 % · 300 mm/s", { power: 10, speed: 300, passes: 1 }],
        ["Test 20 % · 100 mm/s", { power: 20, speed: 100, passes: 1 }],
        ["Test 20 % · 200 mm/s", { power: 20, speed: 200, passes: 1 }],
        ["Test 20 % · 300 mm/s", { power: 20, speed: 300, passes: 1 }],
      ],
    );
    const objects = Object.values(grid.objects);
    // 6 squares, filled for an engraving, and 1 + 3 + 2 labels, all in the group.
    assert.equal(objects.filter((each) => each.kind === "rect").length, 6);
    assert.equal(objects.filter((each) => each.kind === "path").length, 6);
    assert.ok(objects.every((each) => each.group === made.group));
    assert.equal(grid.groups?.[made.group]?.name, "Test grid");
    const square = objects.find((each) => each.kind === "rect");
    assert.equal(square?.style.fill, "#000000");
    assert.equal(
      stepLabel(made.label, "de"),
      "Materialtest mit 6 Feldern hinzufügen",
    );
  });

  it("draws outlines to cut, labels only where a font is, and keeps its size", () => {
    const document = startDocument();
    const cut = applyAll(
      document,
      testGridEdit(
        document,
        { ...defaultTestGrid("cut"), x: 50, y: 20 },
        () => null,
      ).operations,
    ).document;
    const objects = Object.values(cut.objects);
    assert.equal(objects.length, 25);
    assert.ok(objects.every((each) => each.style.fill === null));
    for (const sides of [
      { powers: [], speeds: [1] },
      {
        powers: [1],
        speeds: Array.from({ length: MAX_TEST_SIDE + 1 }, () => 1),
      },
    ]) {
      assert.throws(
        () => testGridEdit(document, { process: "cut", ...sides }, words),
        /1 to 10 powers/,
      );
    }
  });

  it("is added by the agent, in Inter", async () => {
    const space: Workspace = {
      history: new History(startDocument()),
      client: "Claude Code",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_test_grid");
    assert.ok(tool);
    const made = (await tool.run(space, {
      process: "score",
      powers: [5, 10],
      speeds: [100],
      x: 5,
      y: 5,
    } as never)) as { group: string };
    assert.ok(space.history.document.groups?.[made.group]);
    assert.equal(
      Object.values(space.history.document.objects).filter(
        (each) => each.kind === "rect",
      ).length,
      2,
    );
    await tool.run(space, { process: "cut" } as never);
    assert.equal(
      stepLabel("Set the laser of Cut to 30 % at 10 mm/s", "de"),
      "Laser von Cut auf 30 % bei 10 mm/s setzen",
    );
    assert.equal(
      stepLabel("Take the laser of Cut away", "de"),
      "Laserwerte von Cut entfernen",
    );
    assert.equal(
      stepLabel("Set the material MDF 3 mm", "de"),
      "Material MDF 3 mm setzen",
    );
  });
});
