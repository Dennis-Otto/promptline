import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOLS } from "../src/main/mcp/tools.ts";
import type { Workspace } from "../src/main/mcp/workspace.ts";
import { addMenuHtml } from "../src/renderer/add-menu.ts";
import { fieldEdit, inspect } from "../src/renderer/inspector.ts";
import { stepLabel } from "../src/renderer/step-labels.ts";
import { transformEdit } from "../src/renderer/tools/transform.ts";
import { checkDocument } from "../src/shared/document/check.ts";
import {
  GENERATOR_KEYS,
  type Generator,
  generatorPath,
  generatorProblem,
  generatorWith,
  scaledGenerator,
} from "../src/shared/document/generator.ts";
import { History } from "../src/shared/document/history.ts";
import {
  createDocument,
  type Document,
  type Path,
} from "../src/shared/document/model.ts";
import { applyAll } from "../src/shared/document/operations.ts";
import {
  MIN_PIECE,
  PUZZLE_DEFAULTS,
  type PuzzleNumbers,
  puzzleEdit,
  puzzlePath,
  puzzleProblem,
} from "../src/shared/document/puzzle.ts";
import { welcomeDocument } from "../src/shared/document/welcome.ts";

const PUZZLE: PuzzleNumbers = {
  width: 100,
  height: 75,
  ...PUZZLE_DEFAULTS,
};
const bounds = () => [0, 0, 1, 1] as const;

/** The points of path data as pairs of numbers, curves' handles too. */
function pointsOf(d: string): [number, number][] {
  const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  return Array.from({ length: numbers.length / 2 }, (_, at) => [
    numbers[2 * at] as number,
    numbers[2 * at + 1] as number,
  ]);
}

/** A picture of 80 × 60 mm, turned a quarter, on the layer that engraves. */
function withPicture(): Document {
  return applyAll(welcomeDocument(), [
    {
      type: "add-object",
      layer: "engrave",
      index: 0,
      object: {
        id: "photo",
        kind: "image",
        name: "Photo",
        transform: [0, 1, -1, 0, 150, 20],
        style: { fill: null, stroke: null, strokeWidth: 0 },
        process: null,
        width: 80,
        height: 60,
        src: "data:image/png;base64,AAAA",
      },
    },
  ]).document;
}

describe("a jigsaw puzzle", () => {
  it("draws a line with a knob on every edge between two pieces, and its edge around them", () => {
    const d = puzzlePath(PUZZLE);
    const lines = d.split("M").filter(Boolean);
    // 3 lines between the 4 columns, 2 between the 3 rows, and the edge.
    assert.equal(lines.length, 3 + 2 + 1);
    // Each line between two pieces has four curves for each piece it passes.
    assert.equal(lines[0]?.match(/C/g)?.length, 3 * 4);
    assert.equal(lines[3]?.match(/C/g)?.length, 4 * 4);
    assert.equal(lines.at(-1), "0 0 L100 0 L100 75 L0 75 Z");
    // Every point lies inside the area, the knobs too.
    for (const [x, y] of pointsOf(d)) {
      assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 75, `${x} ${y}`);
    }
    // The same seed draws the same knobs, another seed others.
    assert.equal(puzzlePath(PUZZLE), d);
    assert.notEqual(puzzlePath({ ...PUZZLE, seed: 2 }), d);
  });

  it("keeps each knob within a quarter of a piece or so, by the shorter side", () => {
    // Pieces of 25 × 50 mm: knobs of 25 % reach about 6 mm, never more than 7.
    const tall = { ...PUZZLE, width: 100, height: 150 };
    const d = puzzlePath(tall);
    const lines = d.split("M").filter(Boolean);
    for (const [at, line] of lines.slice(0, 3).entries()) {
      const x = 25 * (at + 1);
      const reach = Math.max(...pointsOf(line).map(([px]) => Math.abs(px - x)));
      assert.ok(reach > 5 && reach <= 25 * 0.25 * 1.08 + 1e-9, `${reach}`);
    }
    // Bigger knobs reach farther.
    const big = puzzlePath({ ...tall, knob: 30 });
    const reachOf = (path: string) =>
      Math.max(
        ...pointsOf(path.split("M")[1] as string).map(([px]) =>
          Math.abs(px - 25),
        ),
      );
    assert.ok(reachOf(big) > reachOf(d));
  });

  it("holds its pieces in a frame inside its area", () => {
    const d = puzzlePath({ ...PUZZLE, frame: 10 });
    const lines = d.split("M").filter(Boolean);
    assert.equal(lines.length, 3 + 2 + 2);
    assert.equal(lines.at(-2)?.trim(), "10 10 L90 10 L90 65 L10 65 Z");
    assert.equal(lines.at(-1), "0 0 L100 0 L100 75 L0 75 Z");
    // The first line between two columns runs from the top of the pieces, 20 mm in.
    assert.match(lines[0] as string, /^30 10 /);
  });

  it("refuses numbers that make no puzzle", () => {
    assert.equal(puzzleProblem({ ...PUZZLE }), null);
    for (const [wrong, problem] of [
      [{ width: 0 }, /more than 0 mm/],
      [{ height: Number.NaN }, /more than 0 mm/],
      [{ columns: 2.5 }, /1 to 50 pieces/],
      [{ rows: 51 }, /1 to 50 pieces/],
      [{ columns: 1, rows: 1 }, /2 at least/],
      [{ knob: 40 }, /10 to 30 %/],
      [{ seed: 0 }, /whole number from 1/],
      [{ seed: 1.5 }, /whole number from 1/],
      [{ frame: -1 }, /frame is 0 mm or more/],
      [{ frame: "5" }, /frame is 0 mm or more/],
      [{ columns: 50 }, new RegExp(`${MIN_PIECE} mm or more`)],
      [{ frame: 40 }, /inside the frame/],
    ] as const) {
      assert.match(
        String(puzzleProblem({ ...PUZZLE, ...wrong })),
        problem,
        JSON.stringify(wrong),
      );
    }
  });

  it("is a parametric shape: its numbers, a formula's counts, its scale", () => {
    const generator: Generator = { type: "puzzle", ...PUZZLE };
    assert.equal(generatorProblem(generator), null);
    assert.match(String(generatorProblem({ ...generator, knob: 5 })), /knobs/);
    assert.equal(generatorPath(generator), puzzlePath(PUZZLE));
    for (const key of ["columns", "rows", "knob", "seed", "frame"] as const) {
      assert.ok(GENERATOR_KEYS.includes(key));
    }
    // A formula's count is rounded; a length kept as it is.
    assert.deepEqual(generatorWith(generator, "columns", 5.4), {
      ...generator,
      columns: 5,
    });
    assert.deepEqual(generatorWith(generator, "frame", 2.5), {
      ...generator,
      frame: 2.5,
    });
    assert.equal(generatorWith(generator, "rows", 0), null);
    assert.equal(scaledGenerator(generator, 2), generator);
  });

  it("comes over an area onto a new layer that cuts, or onto the one there is", () => {
    const paper = createDocument({ width: 300, height: 200 });
    const made = puzzleEdit(
      paper,
      { x: 10, y: 20, width: 100, height: 75 },
      PUZZLE_DEFAULTS,
      "Schneiden",
    );
    assert.equal(made.label, "Add a jigsaw puzzle");
    const document = applyAll(paper, made.operations).document;
    const added = document.layers.at(-1);
    assert.deepEqual(
      [added?.name, added?.process, added?.objects],
      ["Schneiden", "cut", [made.id]],
    );
    const puzzle = document.objects[made.id] as Path;
    assert.deepEqual(puzzle.transform, [1, 0, 0, 1, 10, 20]);
    assert.equal(puzzle.process, null);
    assert.equal(puzzle.style.stroke, "#e03131");
    assert.deepEqual(puzzle.generator, { type: "puzzle", ...PUZZLE });
    // The open lines between the pieces are no open cuts.
    assert.equal(
      checkDocument(document).some(
        (finding) =>
          finding.kind === "open-cut" && finding.ids.includes(made.id),
      ),
      false,
    );
    // A layer that cuts is there: the puzzle goes onto it, unless it is locked.
    const welcome = welcomeDocument();
    const onto = puzzleEdit(
      welcome,
      { x: 0, y: 0, width: 100, height: 75 },
      PUZZLE_DEFAULTS,
      "Cut",
    );
    assert.deepEqual(
      onto.operations.map((operation) => [
        operation.type,
        operation.type === "add-object" && operation.layer,
      ]),
      [["add-object", "layer-1"]],
    );
    const locked = {
      ...welcome,
      layers: welcome.layers.map((layer) => ({ ...layer, locked: true })),
    };
    assert.equal(
      puzzleEdit(
        locked,
        { x: 0, y: 0, width: 100, height: 75 },
        PUZZLE_DEFAULTS,
        "Cut",
      ).operations[0]?.type,
      "add-layer",
    );
    assert.throws(
      () =>
        puzzleEdit(
          paper,
          { x: 0, y: 0, width: 10, height: 10 },
          PUZZLE_DEFAULTS,
          "Cut",
        ),
      /The puzzle is wrong: its pieces are 5 mm or more/,
    );
  });

  it("covers a picture, turned with it, its frame around it, the picture left to engrave", () => {
    const document = withPicture();
    const made = puzzleEdit(
      document,
      { picture: "photo" },
      { ...PUZZLE_DEFAULTS, frame: 5 },
      "Cut",
    );
    const after = applyAll(document, made.operations).document;
    const puzzle = after.objects[made.id] as Path;
    // The picture turned a quarter: the frame's corner 5 mm before its own each way.
    assert.deepEqual(puzzle.transform, [0, 1, -1, 0, 155, 15]);
    assert.deepEqual(
      [
        puzzle.generator?.type === "puzzle" && puzzle.generator.width,
        puzzle.generator?.type === "puzzle" && puzzle.generator.height,
      ],
      [90, 70],
    );
    assert.equal(
      after.layers.find((layer) => layer.objects.includes("photo"))?.id,
      "engrave",
    );
    assert.equal(
      after.layers.find((layer) => layer.objects.includes(made.id))?.process,
      "cut",
    );
    assert.throws(
      () => puzzleEdit(document, { picture: "star" }, PUZZLE_DEFAULTS, "Cut"),
      /star is no picture/,
    );
  });

  it("changes in the inspector, and fills a new area as many pieces when scaled", () => {
    const welcome = welcomeDocument();
    const made = puzzleEdit(
      welcome,
      { x: 0, y: 0, width: 100, height: 75 },
      PUZZLE_DEFAULTS,
      "Cut",
    );
    const document = applyAll(welcome, made.operations).document;
    const inspection = inspect(document, [made.id], bounds, "de");
    assert.equal(inspection.detail, "Puzzle");
    assert.deepEqual(
      inspection.fields.slice(0, 5).map((each) => [each.label, each.value]),
      [
        ["Spalten", "4"],
        ["Zeilen", "3"],
        ["Nasengröße (%)", "25"],
        ["Variante", "1"],
        ["Rahmen", "0"],
      ],
    );
    const wider = fieldEdit(document, [made.id], "columns", "5", bounds);
    assert.ok(wider && typeof wider !== "string");
    assert.equal(wider.label, "Change the columns");
    assert.equal(stepLabel(wider.label, "de"), "Spalten ändern");
    const changed = applyAll(document, wider.operations).document.objects[
      made.id
    ] as Path;
    assert.equal(
      changed.generator?.type === "puzzle" && changed.generator.columns,
      5,
    );
    assert.equal(changed.d, generatorPath(changed.generator as Generator));
    assert.match(
      String(fieldEdit(document, [made.id], "knob", "50", bounds)),
      /./,
    );
    // Scaled, it fills its new area with as many pieces.
    const scaled = applyAll(
      document,
      transformEdit(
        document,
        [made.id],
        [2, 0, 0, 2, 0, 0],
        "Scale",
        (d) => `${d} `,
      )?.operations ?? [],
    ).document.objects[made.id] as Path;
    assert.deepEqual(scaled.generator, {
      type: "puzzle",
      ...PUZZLE,
      width: 200,
      height: 150,
    });
    assert.equal(stepLabel("Add a jigsaw puzzle", "de"), "Puzzle hinzufügen");
    assert.match(addMenuHtml("de"), /data-add="puzzle"><strong>Puzzle</);
  });

  it("comes from the chat over an area or a picture, and changes there", () => {
    const space: Workspace = {
      history: new History(withPicture()),
      client: "Test agent",
      changed: () => {},
    };
    const tool = TOOLS.find((each) => each.name === "add_puzzle");
    assert.ok(tool);
    const call = (args: Record<string, unknown>) =>
      tool.run(space, args as never) as { id: string; pieces: number };
    const objects = () => space.history.document.objects;
    const over = call({ picture: "Photo", columns: 8, rows: 6, seed: 7 });
    assert.equal(over.pieces, 48);
    const puzzle = objects()[over.id] as Path;
    assert.deepEqual(puzzle.generator, {
      type: "puzzle",
      width: 80,
      height: 60,
      columns: 8,
      rows: 6,
      knob: 25,
      seed: 7,
      frame: 0,
    });
    const area = call({ x: 5, y: 6, width: 60, height: 40, frame: 4 });
    assert.equal(area.pieces, 12);
    assert.deepEqual(
      (objects()[area.id] as Path).transform,
      [1, 0, 0, 1, 5, 6],
    );
    // Changed by its id: the numbers given, the rest as they were.
    const changed = call({ id: area.id, knob: 20, width: 80 });
    assert.equal(changed.id, area.id);
    assert.equal(changed.pieces, 12);
    assert.deepEqual((objects()[area.id] as Path).generator, {
      type: "puzzle",
      width: 80,
      height: 40,
      columns: 4,
      rows: 3,
      knob: 20,
      seed: 1,
      frame: 4,
    });
    assert.equal(space.history.steps.at(-1)?.label, "Change the jigsaw puzzle");
    assert.equal(
      (call({ id: area.id, height: 50 }) as { pieces: number }).pieces,
      12,
    );
    assert.throws(() => call({ id: "star" }), /star is no jigsaw puzzle/);
    assert.throws(
      () => call({ id: area.id, frame: 30 }),
      /The puzzle is wrong: its pieces/,
    );
    assert.throws(() => call({ columns: 3 }), /Give the picture/);
    assert.throws(() => call({ width: 30 }), /Give the picture/);
    // Without a place, the area from the corner of the artboard.
    const corner = call({ width: 50, height: 50, rows: 2, columns: 2 });
    assert.deepEqual(
      (objects()[corner.id] as Path).transform,
      [1, 0, 0, 1, 0, 0],
    );
  });
});
