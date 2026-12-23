import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import {
  fieldEdit,
  inspect,
  inspectorHtml,
} from "../src/renderer/inspector.ts";
import { addMenu } from "../src/renderer/menu.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { generatedEdit } from "../src/renderer/tools/shapes.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { boxOf } from "../src/shared/document/check.ts";
import {
  type Generator,
  generatorPath,
  generatorProblem,
  PART_DEFAULTS,
  PART_TYPES,
  type Part,
  scaledGenerator,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import type { DrawObject, Path } from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const bounds = () => [0, 0, 1, 1] as const;

/** The box of a part's outline where it lies by itself. */
const boxOfPart = (part: Generator) =>
  boxOf({
    kind: "path",
    d: generatorPath(part),
    transform: [1, 0, 0, 1, 0, 0],
  } as unknown as DrawObject);

const subpaths = (part: Generator) =>
  generatorPath(part).match(/M/g)?.length ?? 0;

describe("the parts of the workshop", () => {
  it("are all right as they start, and each draws an outline of its size", () => {
    for (const type of PART_TYPES) {
      assert.equal(generatorProblem(PART_DEFAULTS[type]), null, type);
    }
    const gear = boxOfPart(PART_DEFAULTS.gear);
    // 20 teeth of module 2: a tip circle of 2 × 11 mm, centred.
    assert.ok(gear);
    assert.ok(Math.abs(gear.width - 44) < 0.2 && Math.abs(gear.x + 22) < 0.2);
    assert.equal(subpaths(PART_DEFAULTS.gear), 2);
    assert.equal(subpaths({ ...PART_DEFAULTS.gear, bore: 0 } as Generator), 1);
    // More teeth than the base circle is below the root: the flanks start at the root.
    const large = boxOfPart({ type: "gear", teeth: 60, module: 1, bore: 0 });
    assert.ok(large && Math.abs(large.width - 62) < 0.2);

    const comb = PART_DEFAULTS.comb as Extract<Part, { type: "comb" }>;
    assert.deepEqual(boxOfPart(comb), {
      x: 0,
      y: 0,
      width: comb.slots * (comb.material + 6) + 6,
      height: comb.slotDepth + 10,
    });
    // The narrowest slot is the material less five steps.
    assert.match(
      generatorPath(comb),
      /L51\.125 0 L51\.125 8 L53\.875 8 L53\.875 0 L60 0/,
    );

    const dovetail = boxOfPart(PART_DEFAULTS.dovetail);
    assert.deepEqual(dovetail, { x: 0, y: 0, width: 165, height: 46 });
    assert.equal(subpaths(PART_DEFAULTS.dovetail), 2);

    assert.deepEqual(boxOfPart(PART_DEFAULTS.tslot), {
      x: -2.85,
      y: 0,
      width: 5.7,
      height: 12,
    });
    assert.deepEqual(boxOfPart(PART_DEFAULTS.tag), {
      x: 0,
      y: 0,
      width: 60,
      height: 25,
    });
    assert.equal(subpaths(PART_DEFAULTS.tag), 2);
    assert.equal(subpaths({ ...PART_DEFAULTS.tag, hole: 0 } as Generator), 1);

    const coaster = boxOfPart(PART_DEFAULTS.coaster);
    assert.ok(coaster && coaster.width <= 95 && coaster.width > 90);
    const round = boxOfPart({ type: "coaster", diameter: 90, scallops: 0 });
    assert.ok(round && Math.abs(round.width - 90) < 1e-6);
  });

  it("refuse numbers that make no part", () => {
    const wrong = (part: object) =>
      generatorProblem({ ...PART_DEFAULTS.gear, ...part });
    assert.equal(wrong({ module: 0 }), "its lengths are more than 0 mm");
    assert.equal(wrong({ teeth: 5 }), "its teeth are 6 to 200");
    assert.equal(wrong({ teeth: 6.5 }), "its teeth are 6 to 200");
    assert.equal(
      wrong({ bore: 40 }),
      "its bore is 0 or more and leaves a rim of a module",
    );
    assert.equal(
      wrong({ bore: "5" }),
      "its bore is 0 or more and leaves a rim of a module",
    );
    assert.equal(
      generatorProblem({ ...PART_DEFAULTS.comb, slotStep: 1 }),
      "its narrowest slot is wider than 0 mm",
    );
    const tails = (part: object) =>
      generatorProblem({ ...PART_DEFAULTS.dovetail, ...part });
    for (const part of [{ tailAngle: -1 }, { tailAngle: 31 }, { tails: 20 }]) {
      assert.equal(
        tails(part),
        "its tails have an angle of 0 to 30 ° and room between them",
      );
    }
    for (const part of [{ nut: 3 }, { nutAt: 10 }]) {
      assert.equal(
        generatorProblem({ ...PART_DEFAULTS.tslot, ...part }),
        "its nut is wider than the screw and lies within its length",
      );
    }
    for (const part of [
      { tagCorner: -1 },
      { tagCorner: 13 },
      { tagCorner: "1" },
      { hole: -1 },
      { hole: 24 },
      { hole: null },
    ]) {
      assert.equal(
        generatorProblem({ ...PART_DEFAULTS.tag, ...part }),
        "its corners fit it and its hole leaves 1 mm around",
      );
    }
    assert.equal(
      generatorProblem({ ...PART_DEFAULTS.coaster, scallops: 97 }),
      "its scallops are 0 to 96",
    );
  });

  it("scale the same both ways with their lengths, their counts as they were", () => {
    assert.deepEqual(scaledGenerator(PART_DEFAULTS.gear, 2), {
      type: "gear",
      teeth: 20,
      module: 4,
      bore: 10,
    });
    assert.deepEqual(scaledGenerator(PART_DEFAULTS.tag, 0.5), {
      type: "tag",
      tagLength: 30,
      tagBreadth: 12.5,
      tagCorner: 2,
      hole: 2.5,
    });
    assert.deepEqual(scaledGenerator(PART_DEFAULTS.coaster, 2), {
      type: "coaster",
      diameter: 190,
      scallops: 12,
    });
    const hinge: Generator = {
      type: "hinge",
      width: 1,
      height: 1,
      slit: 1,
      bridge: 0.5,
      spacing: 1,
    };
    assert.equal(scaledGenerator(hinge, 2), hinge);
  });
});

describe("the parts in the window", () => {
  it("come from the + menu, cut, and the inspector changes their numbers", () => {
    assert.ok(addMenu("de").some((item) => "id" in item && item.id === "gear"));
    const welcome = welcomeDocument();
    const edit = generatedEdit(welcome, "gear", [100, 80]);
    assert.equal(edit?.label, "Draw a gear");
    assert.equal(stepLabel("Draw a gear", "de"), "Zahnrad zeichnen");
    assert.equal(
      generatedEdit(welcome, "tslot", [0, 0])?.label,
      "Draw a T-slot",
    );
    assert.equal(
      generatedEdit(welcome, "coaster", [0, 0])?.label,
      "Draw a coaster",
    );
    const document = applyAll(welcome, edit?.operations ?? []).document;
    const gear = document.objects["path-1"] as Path;
    assert.equal(gear.process, "cut");
    assert.deepEqual(gear.generator, PART_DEFAULTS.gear);
    const inspection = inspect(document, ["path-1"], bounds, "de");
    assert.equal(inspection.detail, "Zahnrad");
    assert.deepEqual(
      inspection.fields.slice(0, 3).map((field) => [field.key, field.value]),
      [
        ["teeth", "20"],
        ["module", "2"],
        ["bore", "5"],
      ],
    );
    assert.match(inspectorHtml(inspection, "de"), /Zähne/);
    const more = fieldEdit(document, ["path-1"], "teeth", "30", bounds);
    assert.ok(more && typeof more === "object");
    assert.equal(more.label, "Change the teeth");
    assert.equal(stepLabel(more.label, "de"), "Zähne ändern");
    const changed = applyAll(document, more.operations).document;
    assert.equal(
      ((changed.objects["path-1"] as Path).generator as { teeth: number })
        .teeth,
      30,
    );
    assert.equal(
      typeof fieldEdit(document, ["path-1"], "teeth", "3", bounds),
      "string",
    );
    // The angle of a dovetail is in degrees.
    const dovetail = applyAll(
      welcome,
      generatedEdit(welcome, "dovetail", [0, 0])?.operations ?? [],
    ).document;
    const angle = inspect(dovetail, ["path-1"], bounds).fields.find(
      (field) => field.key === "tailAngle",
    );
    assert.equal(angle?.kind, "deg");
    // Scaled the same both ways, a part keeps its numbers, larger.
    const scaled = transformEdit(
      document,
      ["path-1"],
      [2, 0, 0, 2, 0, 0],
      "Scale",
      (d) => d,
    );
    assert.ok(scaled);
    const patch = (scaled.operations[0] as unknown as { patch: Path }).patch;
    assert.deepEqual(patch.generator, {
      ...PART_DEFAULTS.gear,
      module: 4,
      bore: 10,
    });
  });

  it("come from the chat, and change there", () => {
    const space: Workspace = {
      history: new History(welcomeDocument()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_part");
    assert.ok(tool);
    const call = (args: object) =>
      tool.run(space, args as never) as { id: string };
    const { id } = call({ type: "coaster", numbers: { scallops: 0 }, x: 60 });
    const coaster = space.history.document.objects[id] as Path;
    assert.deepEqual(coaster.generator, {
      type: "coaster",
      diameter: 95,
      scallops: 0,
    });
    assert.deepEqual(coaster.transform, [1, 0, 0, 1, 60, 50]);
    assert.equal(space.history.steps.at(-1)?.label, "Add a coaster");
    assert.equal(stepLabel("Add a coaster", "de"), "Untersetzer hinzufügen");
    // With its id, its numbers change, the others kept.
    assert.equal(
      call({ type: "coaster", id, numbers: { diameter: 80 } }).id,
      id,
    );
    assert.deepEqual((space.history.document.objects[id] as Path).generator, {
      type: "coaster",
      diameter: 80,
      scallops: 0,
    });
    assert.equal(stepLabel("Change the coaster", "de"), "Untersetzer ändern");
    // A part of another type with that id starts from its defaults instead.
    call({ type: "tag", id, numbers: {} });
    assert.deepEqual(
      (space.history.document.objects[id] as Path).generator,
      PART_DEFAULTS.tag,
    );
    assert.throws(
      () => call({ type: "gear", numbers: { teeth: 2 } }),
      /The gear is wrong: its teeth are 6 to 200/,
    );
    // A number that the part doesn't have was kept without a word, and the part drawn
    // by its defaults.
    assert.throws(
      () => call({ type: "gear", numbers: { toothCount: 12, modul: 3 } }),
      /A gear has no toothCount, modul: its numbers are teeth, module, bore\./,
    );
    const answer = call({ type: "slot", numbers: { slotLength: 30 } });
    assert.deepEqual(answer, {
      id: answer.id,
      numbers: { slotLength: 30, slotWidth: 6 },
      box: { x: 35, y: 47, width: 30, height: 6 },
    });
    // What was drawn stays what it is: a gear in its place lost the outline.
    for (const drawn of ["star", "frame"]) {
      assert.throws(
        () => call({ type: "gear", id: drawn }),
        /is no part of numbers, so add_part would draw over it/,
      );
    }
    for (const place of [{ x: 0 }, { y: 0 }, { layer: "engrave" }]) {
      assert.throws(
        () => call({ type: "tag", id, ...place }),
        /changes the numbers of the part alone: update_object moves it/,
      );
    }
    const placed = call({ type: "tslot", y: 0, layer: "engrave" });
    assert.deepEqual(
      (space.history.document.objects[placed.id] as Path).transform,
      [1, 0, 0, 1, 50, 0],
    );
  });
});
