import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { History } from "../src/shared/document/history.ts";
import { MATERIALS } from "../src/shared/document/materials.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { startDocument } from "../src/shared/document/start.ts";
import { documentSvg } from "../src/shared/document/svg.ts";
import {
  defaultTestGrid,
  LABEL_LASER,
  labelNumber,
  MAX_TEST_SIDE,
  materialGrid,
  materialTestOf,
  selectedTest,
  startRanges,
  testCellOf,
  testGridEdit,
} from "../src/shared/document/test-grid.ts";
import { documentXs } from "../src/shared/document/xs.ts";
import { readXs } from "../src/shared/document/xs-import.ts";

const birch = MATERIALS.find((each) => each.id === "plywood-3");
assert.ok(birch);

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
    assert.equal(made.cells.length, 6);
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
    // 6 squares, filled for an engraving, and 2 words at the axes and 3 + 2 numbers.
    assert.equal(objects.filter((each) => each.kind === "rect").length, 6);
    assert.equal(objects.filter((each) => each.kind === "path").length, 7);
    assert.ok(objects.every((each) => each.group === made.group));
    assert.equal(grid.groups?.[made.group]?.name, "Test grid");
    const square = objects.find((each) => each.kind === "rect");
    assert.equal(square?.style.fill, "#000000");
    assert.equal(
      stepLabel(made.label, "de"),
      "Materialtest mit 6 Feldern hinzufügen",
    );
  });

  it("writes its words at the axes, the powers turned upright, under a title", () => {
    const document = startDocument();
    const made = testGridEdit(
      document,
      {
        process: "cut",
        powers: [10, 20],
        speeds: [100],
        x: 10,
        y: 10,
        title: " Birch ",
        powerLabel: "Leistung (%)",
        speedLabel: "Tempo",
      },
      words,
    );
    const grid = applyAll(document, made.operations).document;
    const at = (name: string) =>
      Object.values(grid.objects).find((each) => each.name === name)?.transform;
    assert.equal(grid.groups?.[made.group]?.name, "Birch");
    // The title at the top left, the word of the speeds centred over the columns.
    assert.deepEqual(at("Birch"), [1, 0, 0, 1, 10, 10]);
    assert.deepEqual(at("Tempo"), [1, 0, 0, 1, 23, 19]);
    // Each speed centred over its column, each power right of the turned word.
    assert.deepEqual(at("100"), [1, 0, 0, 1, 27, 25.5]);
    assert.deepEqual(at("Leistung (%)"), [0, -1, 1, 0, 10, 68]);
    assert.deepEqual(at("10"), [1, 0, 0, 1, 17, 35]);
    assert.deepEqual(at("20"), [1, 0, 0, 1, 17, 49]);
    // A cut cuts a circle, from the centre of its cell.
    assert.deepEqual(at("10 % · 100 mm/s"), [1, 0, 0, 1, 33, 37]);
    // Without a font, no words, and the squares from the corner.
    const bare = applyAll(
      document,
      testGridEdit(
        document,
        { process: "cut", powers: [10], speeds: [100], title: "Birch" },
        () => null,
      ).operations,
    ).document;
    assert.deepEqual(
      Object.values(bare.objects).map((each) => [each.kind, each.transform]),
      [["ellipse", [1, 0, 0, 1, 15, 15]]],
    );
    // A font without points measures nothing, so nothing is written.
    const empty = applyAll(
      document,
      testGridEdit(
        document,
        { process: "cut", powers: [10], speeds: [100] },
        () => "",
      ).operations,
    ).document;
    assert.equal(
      Object.values(empty.objects).filter((each) => each.kind === "path")
        .length,
      0,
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
    const tool = TOOLS.find((each) => each.name === "make_material_test");
    assert.ok(tool);
    const made = (await tool.run(space, {
      process: "score",
      power: { from: 5, to: 10, steps: 2 },
      speed: { from: 100, to: 100, steps: 1 },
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

describe("the material test of a material", () => {
  it("starts from half to one and a half times the standard values, within what the laser does", () => {
    assert.deepEqual(startRanges("cut", birch.laser.cut), {
      power: { from: 30, to: 90, steps: 5 },
      speed: { from: 6, to: 18, steps: 5 },
      passes: 1,
    });
    assert.deepEqual(startRanges("cut", { power: 80, speed: 800, passes: 2 }), {
      power: { from: 40, to: 100, steps: 5 },
      speed: { from: 400, to: 1000, steps: 5 },
      passes: 2,
    });
    assert.deepEqual(
      startRanges("score", { power: 1, speed: 0.1, passes: 1 }).power.from,
      1,
    );
    assert.deepEqual(
      startRanges("score", { power: 1, speed: 0.1, passes: 1 }).speed,
      { from: 0.1, to: 0.2, steps: 5 },
    );
    // Without values of the material, the wide ranges of a new material.
    assert.deepEqual(startRanges("score"), {
      power: { from: 5, to: 25, steps: 5 },
      speed: { from: 100, to: 500, steps: 5 },
      passes: 1,
    });
  });

  it("is of the material, under its name, its labels engraved as the material engraves", () => {
    const grid = materialGrid({
      process: "engrave-vector",
      material: birch,
      locale: "de",
    });
    assert.deepEqual(grid, {
      process: "engrave-vector",
      powers: [10, 15, 20, 25, 30],
      speeds: [150, 225, 300, 375, 450],
      passes: 1,
      title: "Birkensperrholz 3 mm",
      material: { id: "plywood-3", name: "Birkensperrholz 3 mm" },
      labelLaser: { power: 20, speed: 300, passes: 1 },
    });
    // What the request says goes before what the material starts with.
    const own = materialGrid({
      process: "cut",
      material: birch,
      power: { from: 50, to: 70, steps: 3 },
      speed: { from: 8, to: 8, steps: 1 },
      passes: 2,
      cell: 8,
      gap: 3,
      x: 20,
      y: 30,
      title: " Probe ",
      powerLabel: "P",
      speedLabel: "S",
      decimal: ",",
    });
    assert.deepEqual(
      [own.powers, own.speeds, own.passes, own.cell, own.gap, own.x, own.y],
      [[50, 60, 70], [8], 2, 8, 3, 20, 30],
    );
    assert.deepEqual(
      [own.title, own.powerLabel, own.speedLabel, own.decimal],
      ["Probe", "P", "S", ","],
    );
    assert.equal(own.material?.name, "Birch plywood 3 mm");
    // Of no material, no title and the light engraving of Promptline for the labels.
    const plain = materialGrid({ process: "score" });
    assert.equal(plain.title, undefined);
    assert.equal(plain.material, undefined);
    assert.equal(plain.labelLaser, undefined);
    const slate = MATERIALS.find((each) => each.id === "slate");
    assert.equal(
      materialGrid({ process: "cut", material: slate }).material?.id,
      "slate",
    );
    assert.equal(labelNumber(2.5, ","), "2,5");
    assert.equal(labelNumber(2.5), "2.5");
  });

  it("keeps the material it tests in its group, and knows each cell by its layer", () => {
    const document = startDocument();
    const made = testGridEdit(
      document,
      materialGrid({
        process: "score",
        material: birch,
        power: { from: 10, to: 20, steps: 2 },
        speed: { from: 100, to: 100, steps: 1 },
      }),
      words,
    );
    const grid = applyAll(document, made.operations).document;
    const test = {
      kind: "grid",
      material: { id: "plywood-3", name: "Birch plywood 3 mm" },
    };
    assert.deepEqual(grid.groups?.[made.group]?.test, test);
    assert.deepEqual(materialTestOf(grid, made.group), test);
    assert.equal(materialTestOf(grid, null), null);
    assert.equal(materialTestOf(grid, "group-none"), null);
    // The labels are engraved as birch plywood engraves.
    assert.deepEqual(
      grid.layers.find((layer) => layer.name === "Test labels")?.laser,
      birch.laser["engrave-vector"],
    );
    const [first, second] = made.cells;
    const cell = testCellOf(grid, first);
    assert.equal(cell?.group, made.group);
    assert.deepEqual(cell?.laser, { power: 10, speed: 100, passes: 1 });
    assert.equal(cell?.layer.name, "Test 10 % · 100 mm/s");
    assert.deepEqual(cell?.material, test.material);
    // A score draws the outline of its square.
    assert.equal(grid.objects[first as string]?.style.fill, null);
    assert.equal(testCellOf(grid, second)?.laser.power, 20);
    // A label, nothing, and a square without values are no cell.
    const label = Object.values(grid.objects).find(
      (each) => each.kind === "path",
    );
    assert.equal(testCellOf(grid, label?.id), null);
    assert.equal(testCellOf(grid, null), null);
    assert.equal(testCellOf(grid, "rect-none"), null);
    assert.equal(testCellOf(document, "rect-1"), null);
    const bare = applyAll(grid, [
      {
        type: "update-layer",
        id: cell?.layer.id as string,
        patch: { laser: undefined },
      },
    ]).document;
    assert.equal(testCellOf(bare, first), null);
    // The whole test selected is the test; anything with it, or a plain group, isn't.
    assert.deepEqual(selectedTest(grid, made.cells), {
      group: made.group,
      name: "Birch plywood 3 mm",
      test,
    });
    assert.equal(selectedTest(grid, [...made.cells, "rect-none"]), null);
    assert.equal(selectedTest(grid, []), null);
    const plain = applyAll(grid, [
      { type: "add-group", group: { id: "group-plain", name: "Plain" } },
      {
        type: "update-object",
        id: first as string,
        patch: { group: "group-plain" },
      },
    ]).document;
    assert.equal(selectedTest(plain, [first as string]), null);
    assert.equal(testCellOf(plain, first), null);
    // A grid of no material names none, and its labels are engraved lightly.
    const none = applyAll(
      document,
      testGridEdit(
        document,
        { process: "engrave-vector", powers: [10], speeds: [100], title: "  " },
        words,
      ).operations,
    ).document;
    const group = Object.values(none.groups ?? {})[0];
    assert.deepEqual(
      [group?.name, group?.test],
      ["Test grid", { kind: "grid" }],
    );
    assert.deepEqual(
      none.layers.find((layer) => layer.name === "Test labels")?.laser,
      LABEL_LASER,
    );
    const square = Object.values(none.objects).find(
      (each) => each.kind === "rect",
    );
    assert.equal(testCellOf(none, square?.id)?.material, null);
  });

  it("refuses what a group of a test keeps where it is wrong", () => {
    const document = startDocument();
    const add = (test: unknown) => () =>
      applyAll(document, [
        {
          type: "add-group",
          group: { id: "group-9", name: "Probe", test } as never,
        },
      ]);
    assert.throws(add({ kind: "dots" }), /it is a grid or a kerf test/);
    assert.throws(
      add({ kind: "grid", material: { id: "Bad Id", name: "Probe" } }),
      /its material is wrong/,
    );
    assert.throws(add({ kind: "grid", kerfs: [0.1] }), /and a grid none/);
    assert.throws(add({ kind: "kerf" }), /1 to 20 slots/);
    assert.throws(add({ kind: "kerf", kerfs: [] }), /1 to 20 slots/);
    assert.throws(add({ kind: "kerf", kerfs: [3] }), /0 to 2 mm/);
    assert.throws(add({ kind: "kerf", kerfs: ["0.1"] }), /0 to 2 mm/);
    assert.throws(
      add({ kind: "kerf", kerfs: Array.from({ length: 21 }, () => 0.1) }),
      /1 to 20 slots/,
    );
    assert.throws(add(null), /it is a grid or a kerf test/);
    const kept = applyAll(document, [
      {
        type: "add-group",
        group: {
          id: "group-9",
          name: "Probe",
          test: {
            kind: "kerf",
            material: { id: "own-probe", name: "Probe" },
            kerfs: [0, 0.1],
          },
        },
      },
    ]).document;
    assert.deepEqual(kept.groups?.["group-9"]?.test?.kerfs, [0, 0.1]);
  });
});

describe("the values of a material test in the exports", () => {
  it("stay with each cell in the SVG and in the project of xTool Studio", () => {
    const document = startDocument();
    const made = testGridEdit(
      document,
      materialGrid({
        process: "score",
        power: { from: 10, to: 20, steps: 2 },
        speed: { from: 2.5, to: 5, steps: 2 },
        passes: 2,
      }),
      words,
    );
    const grid = applyAll(document, made.operations).document;
    const { svg } = documentSvg(grid);
    assert.match(
      svg,
      /<g id="layer-\d+" data-name="Test 20 % · 2\.5 mm\/s" data-process="score" data-power="20" data-speed="2\.5" data-passes="2">/,
    );
    assert.match(
      svg,
      /data-name="Test labels" data-process="engrave-vector" data-power="15" data-speed="300" data-passes="1">/,
    );
    // xTool Studio keeps a profile of each cell's values, and opened again, so does Promptline.
    let counter = 0;
    const { bytes } = documentXs(grid, "Probe", 1, () => {
      counter += 1;
      return `id-${counter}`;
    });
    const read = readXs(bytes).document;
    const lasers = read.layers
      .flatMap((layer) => (layer.laser ? [layer.laser] : []))
      .map((laser) => [laser.power, laser.speed, laser.passes]);
    for (const cell of [
      [10, 2.5, 2],
      [10, 5, 2],
      [20, 2.5, 2],
      [20, 5, 2],
      [15, 300, 1],
    ]) {
      assert.ok(
        lasers.some((each) => each.join() === cell.join()),
        `The project keeps ${cell.join(", ")}.`,
      );
    }
  });
});
