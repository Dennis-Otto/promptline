/**
 * A test grid of a material: a cell of each power with each speed, each on a layer
 * of its own whose laser has those values, the powers down the side and the speeds
 * along the top, as xTool Studio's material test array lays it out. Engraved, scored
 * or cut once on a new material, it shows which values suit it best; that cell's
 * values then become a preset of the material, such as Dark.
 *
 * A cell keeps its values on a layer of its own because the values of the laser live
 * on layers throughout Promptline: the export to xTool Studio gives each object the
 * values of its layer as a profile of its own, the import of a project of xTool Studio
 * makes a layer of each, and a preset is kept from a layer. A row or a column has at
 * most 10 cells, as in xTool Studio, so a grid has at most 100 layers of cells.
 */
import { boxOf } from "./check.ts";
import { type Laid, layOut } from "./free-corner.ts";
import type { MaterialTest } from "./material-test.ts";
import type { Laser, Material } from "./materials.ts";
import {
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DocumentMaterial,
  type DrawObject,
  type Id,
  type Layer,
  type Matrix,
  newId,
  type Process,
} from "./model.ts";
import { apply, type Operation } from "./operations.ts";

/** What a test grid tries: a process, its powers and its speeds. */
export interface TestGrid {
  readonly process: Process;
  readonly powers: readonly number[];
  readonly speeds: readonly number[];
  /** The side of a cell in mm. */
  readonly cell?: number;
  /** The space between the cells in mm. */
  readonly gap?: number;
  /** How often the laser runs over each cell, 1 unless said. */
  readonly passes?: number;
  /** Where its top left corner lies, in mm; where there is room for it unless said. */
  readonly x?: number;
  readonly y?: number;
  /** A title over it, such as the material, to tell several grids apart. */
  readonly title?: string;
  /** The words at the side of the powers and over the speeds, in the user's language. */
  readonly powerLabel?: string;
  readonly speedLabel?: string;
  /** The material of the library that it tests, whose presets a cell's values become. */
  readonly material?: DocumentMaterial;
  /** What the laser does on the labels: a light engraving unless said. */
  readonly labelLaser?: Laser;
  /** The mark between the whole and the fraction of a number on the labels, a point unless said. */
  readonly decimal?: "." | ",";
}

/** The words at the axes, unless the grid says others. */
export const AXIS_WORDS = { power: "Power (%)", speed: "Speed (mm/s)" };

/** The most cells that a test grid has in a row or a column, as xTool Studio's test array. */
export const MAX_TEST_SIDE = 10;

/** The processes that a test grid tries. */
export const TEST_PROCESSES = ["engrave-vector", "score", "cut"] as const;

/** The light engraving of the labels, where the material has no values of its own for it. */
export const LABEL_LASER: Laser = { power: 15, speed: 300, passes: 1 };

/** A test grid of each process, as a new material starts: wide enough to find the best. */
export function defaultTestGrid(process: Process): TestGrid {
  return process === "cut"
    ? { process, powers: [40, 55, 70, 85, 100], speeds: [5, 10, 15, 20, 25] }
    : process === "score"
      ? {
          process,
          powers: [5, 10, 15, 20, 25],
          speeds: [100, 200, 300, 400, 500],
        }
      : {
          process,
          powers: [10, 20, 30, 40, 50],
          speeds: [100, 200, 300, 400, 500],
        };
}

/** A value as the laser takes it: below 10 to a tenth, else whole. */
function laserValue(value: number): number {
  return value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
}

/** Values from one to another in so many even steps, rounded as the laser takes them. */
export function evenValues(from: number, to: number, count: number): number[] {
  if (count <= 1) {
    return [from];
  }
  return Array.from({ length: count }, (_, at) =>
    laserValue(from + ((to - from) * at) / (count - 1)),
  );
}

/** The values from one to another in so many steps, which a test tries along one side. */
export interface TestRange {
  readonly from: number;
  readonly to: number;
  readonly steps: number;
}

/** What a test of a process starts with: its range of power, its range of speed, its passes. */
export interface TestRanges {
  readonly power: TestRange;
  readonly speed: TestRange;
  readonly passes: number;
}

/**
 * The ranges that a test of a process starts with: from half to one and a half times
 * the standard values of the material, in 5 steps each, and its passes; without
 * values of the material, the wide ranges of a new material.
 */
export function startRanges(
  process: Process,
  laser?: Laser | null,
): TestRanges {
  if (!laser) {
    const { powers, speeds } = defaultTestGrid(process);
    return {
      power: {
        from: powers[0] as number,
        to: powers.at(-1) as number,
        steps: powers.length,
      },
      speed: {
        from: speeds[0] as number,
        to: speeds.at(-1) as number,
        steps: speeds.length,
      },
      passes: 1,
    };
  }
  return {
    power: {
      from: Math.max(1, laserValue(laser.power / 2)),
      to: Math.min(100, laserValue(laser.power * 1.5)),
      steps: 5,
    },
    speed: {
      from: Math.max(0.1, laserValue(laser.speed / 2)),
      to: Math.min(1000, laserValue(laser.speed * 1.5)),
      steps: 5,
    },
    passes: laser.passes,
  };
}

/**
 * What a material test asks for: what it tests, of which material, and what it
 * changes of the ranges, the passes and the cells that the material starts with.
 */
export interface GridRequest {
  readonly process: Process;
  /** The material of the library, whose standard values the ranges start from. */
  readonly material?: Material | null | undefined;
  /** The language of the title, the material's name in it. */
  readonly locale?: "en" | "de" | undefined;
  readonly power?: TestRange | undefined;
  readonly speed?: TestRange | undefined;
  readonly passes?: number | undefined;
  readonly cell?: number | undefined;
  readonly gap?: number | undefined;
  readonly x?: number | undefined;
  readonly y?: number | undefined;
  /** A title over it, the material's name unless given. */
  readonly title?: string | undefined;
  readonly powerLabel?: string | undefined;
  readonly speedLabel?: string | undefined;
  readonly decimal?: "." | "," | undefined;
}

/**
 * The test grid of a material: the ranges given, else those around its standard values
 * of the process, its name as the title, its engraving for the labels, and the
 * material kept, whose presets the values of a cell become.
 */
export function materialGrid(request: GridRequest): TestGrid {
  const { process, material, locale = "en" } = request;
  const start = startRanges(process, material?.laser[process]);
  const power = request.power ?? start.power;
  const speed = request.speed ?? start.speed;
  const title = request.title?.trim() || material?.name[locale];
  const label = material?.laser["engrave-vector"];
  return {
    process,
    powers: evenValues(power.from, power.to, power.steps),
    speeds: evenValues(speed.from, speed.to, speed.steps),
    passes: request.passes ?? start.passes,
    ...(request.cell === undefined ? {} : { cell: request.cell }),
    ...(request.gap === undefined ? {} : { gap: request.gap }),
    ...(request.x === undefined ? {} : { x: request.x }),
    ...(request.y === undefined ? {} : { y: request.y }),
    ...(title ? { title } : {}),
    ...(request.powerLabel ? { powerLabel: request.powerLabel } : {}),
    ...(request.speedLabel ? { speedLabel: request.speedLabel } : {}),
    ...(request.decimal ? { decimal: request.decimal } : {}),
    ...(material
      ? { material: { id: material.id, name: material.name[locale] } }
      : {}),
    ...(label ? { labelLaser: label } : {}),
  };
}

/** The words of the labels: the outline of a text of a size, as SVG path data; null without a font. */
export type Outline = (words: string, size: number) => string | null;

/** Words measured where they lie by themselves: their outline and its box. */
export interface Words {
  readonly d: string;
  readonly box: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

/** The outline of words of a size and its box; null without a font or where it has no points. */
export function measuredWords(
  outline: Outline,
  words: string,
  size: number,
): Words | null {
  const d = outline(words, size);
  const box = d
    ? boxOf({
        kind: "path",
        d,
        transform: [1, 0, 0, 1, 0, 0],
      } as unknown as DrawObject)
    : null;
  return d && box ? { d, box } : null;
}

/**
 * A step made one operation after the other, each new layer, group and object with
 * the next free id of the document as the operations before it leave it.
 */
export function stepMaker(document: Document): {
  readonly operations: Operation[];
  /** The next free id of a kind, such as layer or rect. */
  id(prefix: string): Id;
  add(operation: Operation): void;
  /** How many layers the document has by now. */
  layers(): number;
} {
  const operations: Operation[] = [];
  let working = document;
  return {
    operations,
    id: (prefix) => newId(working, prefix),
    add: (operation) => {
      operations.push(operation);
      working = apply(working, operation).document;
    },
    layers: () => working.layers.length,
  };
}

/** A number of a label, with the decimal mark of the user's language. */
export function labelNumber(value: number, decimal: "." | "," = "."): string {
  return decimal === "," ? String(value).replace(".", ",") : String(value);
}

/** The step that adds a test grid, its group and its cells. */
interface TestGridEdit {
  readonly label: string;
  readonly operations: Operation[];
  readonly group: Id;
  readonly cells: Id[];
}

/**
 * The step that adds a test grid where it says, else where the plate shown, counted
 * from 0, has room for it (free-corner.ts): a layer of each cell with its laser, and a
 * layer of the labels to engrave lightly. An engraving fills its square, a score draws
 * its outline, and a cut a circle, which falls out where the laser cut through.
 */
export function testGridEdit(
  document: Document,
  grid: TestGrid,
  outline: Outline,
  shown = 0,
): TestGridEdit & Laid {
  return layOut(document, grid, shown, (x, y) =>
    gridAt(document, grid, outline, x, y),
  );
}

/** The step that adds a test grid whose top left corner lies at a place, in mm. */
function gridAt(
  document: Document,
  grid: TestGrid,
  outline: Outline,
  x0: number,
  y0: number,
): TestGridEdit {
  const { powers, speeds } = grid;
  if (
    powers.length === 0 ||
    speeds.length === 0 ||
    powers.length > MAX_TEST_SIDE ||
    speeds.length > MAX_TEST_SIDE
  ) {
    throw new DocumentError(
      `A test grid tries 1 to ${MAX_TEST_SIDE} powers and 1 to ${MAX_TEST_SIDE} speeds.`,
    );
  }
  const cell = grid.cell ?? 10;
  const gap = grid.gap ?? 4;
  const step = stepMaker(document);
  const cells: Id[] = [];
  // The cells and their labels go together, as one group that names its material.
  const group = step.id("group");
  step.add({
    type: "add-group",
    group: {
      id: group,
      name: grid.title?.trim() || "Test grid",
      test: {
        kind: "grid",
        ...(grid.material ? { material: grid.material } : {}),
      },
    },
  });
  // The labels: lightly engraved, under the cells.
  const labels = step.id("layer");
  step.add({
    type: "add-layer",
    layer: {
      id: labels,
      name: "Test labels",
      visible: true,
      locked: false,
      process: "engrave-vector",
      laser: grid.labelLaser ?? LABEL_LASER,
      objects: [],
    },
    index: step.layers(),
  });
  const measured = (words: string, size: number) =>
    measuredWords(outline, words, size);
  let written = 0;
  const place = (
    words: string,
    measure: Words | null,
    transform: (box: Words["box"]) => Matrix,
  ) => {
    if (!measure) {
      return;
    }
    written += 1;
    step.add({
      type: "add-object",
      layer: labels,
      index: written - 1,
      object: {
        id: step.id("path"),
        kind: "path",
        name: words,
        transform: transform(measure.box),
        style: { fill: "#000000", stroke: null, strokeWidth: 0 },
        process: null,
        group,
        d: measure.d,
      },
    });
  };
  const number = (value: number) => labelNumber(value, grid.decimal);
  const SIZE = 4;
  const across = speeds.length * (cell + gap) - gap;
  const down = powers.length * (cell + gap) - gap;
  // The word of the powers turned upright at the left, then the powers right-aligned.
  const powerWords = grid.powerLabel?.trim() || AXIS_WORDS.power;
  const speedWords = grid.speedLabel?.trim() || AXIS_WORDS.speed;
  const powerAxis = measured(powerWords, SIZE);
  const powerTexts = powers.map((power) => measured(number(power), SIZE));
  const widest = Math.max(0, ...powerTexts.map((each) => each?.box.width ?? 0));
  const left =
    x0 + (powerAxis ? powerAxis.box.height + 3 : 0) + (widest ? widest + 3 : 0);
  // From the top: the title, the word of the speeds, the speeds, then the cells.
  let y = y0;
  const title = grid.title?.trim();
  if (title) {
    const measure = measured(title, SIZE + 1);
    place(title, measure, (box) => [1, 0, 0, 1, x0 - box.x, y - box.y]);
    y += measure ? measure.box.height + 4 : 0;
  }
  const speedAxis = measured(speedWords, SIZE);
  place(speedWords, speedAxis, (box) => [
    1,
    0,
    0,
    1,
    left + across / 2 - box.width / 2 - box.x,
    y - box.y,
  ]);
  y += speedAxis ? speedAxis.box.height + 2.5 : 0;
  const speedTexts = speeds.map((speed) => measured(number(speed), SIZE));
  speeds.forEach((speed, column) => {
    place(number(speed), speedTexts[column] ?? null, (box) => [
      1,
      0,
      0,
      1,
      left + column * (cell + gap) + cell / 2 - box.width / 2 - box.x,
      y - box.y,
    ]);
  });
  const tallest = Math.max(
    0,
    ...speedTexts.map((each) => each?.box.height ?? 0),
  );
  const top = y + (tallest ? tallest + 2.5 : 0);
  // Turned a quarter to read from below, centred at the side of the rows.
  place(powerWords, powerAxis, (box) => [
    0,
    -1,
    1,
    0,
    x0 - box.y,
    top + down / 2 + box.x + box.width / 2,
  ]);
  powers.forEach((power, row) => {
    place(number(power), powerTexts[row] ?? null, (box) => [
      1,
      0,
      0,
      1,
      left - 3 - box.x - box.width,
      top + row * (cell + gap) + cell / 2 - box.height / 2 - box.y,
    ]);
  });
  const fills =
    grid.process === "engrave-vector" || grid.process === "engrave-raster";
  powers.forEach((power, row) => {
    speeds.forEach((speed, column) => {
      const laser: Laser = { power, speed, passes: grid.passes ?? 1 };
      const layer = step.id("layer");
      step.add({
        type: "add-layer",
        layer: {
          id: layer,
          name: `Test ${power} % · ${speed} mm/s`,
          visible: true,
          locked: false,
          process: grid.process,
          laser,
          objects: [],
        },
        index: step.layers(),
      });
      const [x, y] = [left + column * (cell + gap), top + row * (cell + gap)];
      const common = {
        name: `${power} % · ${speed} mm/s`,
        process: null,
        group,
      };
      // An engraving fills its square; a score draws its outline; a cut a circle.
      const object: DrawObject =
        grid.process === "cut"
          ? {
              ...common,
              id: step.id("ellipse"),
              kind: "ellipse",
              transform: [1, 0, 0, 1, x + cell / 2, y + cell / 2],
              style: { ...DEFAULT_STYLE, fill: null },
              radiusX: cell / 2,
              radiusY: cell / 2,
            }
          : {
              ...common,
              id: step.id("rect"),
              kind: "rect",
              transform: [1, 0, 0, 1, x, y],
              style: fills
                ? { fill: "#000000", stroke: null, strokeWidth: 0 }
                : { ...DEFAULT_STYLE, fill: null },
              width: cell,
              height: cell,
              cornerRadius: 0,
            };
      cells.push(object.id);
      step.add({ type: "add-object", layer, index: 0, object });
    });
  });
  return {
    label: `Add a test grid of ${powers.length * speeds.length} squares`,
    operations: step.operations,
    group,
    cells,
  };
}

/** The test that a group is, by its id; null for a group of no test. */
export function materialTestOf(
  document: Document,
  group: Id | null | undefined,
): MaterialTest | null {
  return (group ? document.groups?.[group]?.test : undefined) ?? null;
}

/** A cell of a test grid: its object, its group, the layer with its values, and the material that the grid tests. */
export interface TestCell {
  readonly id: Id;
  readonly group: Id;
  readonly layer: Layer;
  readonly laser: Laser;
  readonly material: DocumentMaterial | null;
}

/**
 * The cell of a test grid that an object is: a square or a circle of the grid's group
 * on a layer with values of the laser; null for any other object, such as a label.
 */
export function testCellOf(
  document: Document,
  id: Id | null | undefined,
): TestCell | null {
  const object = id ? document.objects[id] : undefined;
  const test = materialTestOf(document, object?.group);
  if (
    !(object && test?.kind === "grid") ||
    (object.kind !== "rect" && object.kind !== "ellipse")
  ) {
    return null;
  }
  const layer = document.layers.find((each) =>
    each.objects.includes(object.id),
  );
  return layer?.laser
    ? {
        id: object.id,
        group: object.group as Id,
        layer,
        laser: layer.laser,
        material: test.material ?? null,
      }
    : null;
}

/**
 * The material test whose objects are the selection, all of one test's group and
 * nothing else, with the name of its group; null for any other selection.
 */
export function selectedTest(
  document: Document,
  ids: readonly Id[],
): {
  readonly group: Id;
  readonly name: string;
  readonly test: MaterialTest;
} | null {
  const groups = new Set(ids.map((id) => document.objects[id]?.group));
  const [id] = [...groups];
  const group = groups.size === 1 && id ? document.groups?.[id] : undefined;
  return group?.test
    ? { group: group.id, name: group.name, test: group.test }
    : null;
}
