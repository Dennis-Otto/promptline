/**
 * A test grid of a material: a square of each power with each speed, each on a layer
 * of its own whose laser has those values, the powers down the side and the speeds
 * along the top. Engraved or cut once on a new material, it shows which values suit
 * it best; the layer of that square then has them, to set another layer by.
 */
import { boxOf } from "./check.ts";
import type { Laser } from "./materials.ts";
import {
  DEFAULT_STYLE,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  type Matrix,
  newId,
  type Process,
} from "./model.ts";
import type { Operation } from "./operations.ts";

/** What a test grid tries: a process, its powers and its speeds. */
export interface TestGrid {
  readonly process: Process;
  readonly powers: readonly number[];
  readonly speeds: readonly number[];
  /** The side of a square in mm. */
  readonly cell?: number;
  /** The space between the squares in mm. */
  readonly gap?: number;
  /** How often the laser runs over each square, 1 unless said. */
  readonly passes?: number;
  /** Where its top left corner lies, in mm. */
  readonly x?: number;
  readonly y?: number;
  /** A title over it, such as the material, to tell several grids apart. */
  readonly title?: string;
  /** The words at the side of the powers and over the speeds, in the user's language. */
  readonly powerLabel?: string;
  readonly speedLabel?: string;
}

/** The words at the axes, unless the grid says others. */
export const AXIS_WORDS = { power: "Power (%)", speed: "Speed (mm/s)" };

/** The most squares that a test grid has, a row or a column at most 10. */
export const MAX_TEST_SIDE = 10;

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

/** The words of the labels: the outline of a text of a size, as SVG path data; null without a font. */
export type Outline = (words: string, size: number) => string | null;

/**
 * The step that adds a test grid at the top left of the artboard, or where it says:
 * a layer of each square with its laser, and a layer of the labels to engrave lightly.
 */
export function testGridEdit(
  document: Document,
  grid: TestGrid,
  outline: Outline,
): { label: string; operations: Operation[]; group: Id } {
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
  const operations: Operation[] = [];
  const ids: Id[] = [];
  let working = document;
  const add = (operation: Operation) => {
    operations.push(operation);
    // Each new layer and object takes the next free id.
    working = {
      ...working,
      ...(operation.type === "add-layer"
        ? { layers: [...working.layers, operation.layer] }
        : {}),
      ...(operation.type === "add-group"
        ? {
            groups: {
              ...working.groups,
              [operation.group.id]: operation.group,
            },
          }
        : {}),
      ...(operation.type === "add-object"
        ? {
            objects: {
              ...working.objects,
              [operation.object.id]: operation.object,
            },
          }
        : {}),
    };
  };
  // The squares and their labels go together, as one group.
  const group = newId(working, "group");
  add({
    type: "add-group",
    group: { id: group, name: grid.title?.trim() || "Test grid" },
  });
  // The labels: lightly engraved, under the squares.
  const labels = newId(working, "layer");
  add({
    type: "add-layer",
    layer: {
      id: labels,
      name: "Test labels",
      visible: true,
      locked: false,
      process: "engrave-vector",
      laser: { power: 15, speed: 300, passes: 1 },
      objects: [],
    },
    index: working.layers.length,
  });
  // The words, each measured first where it lies by itself, then placed.
  type Words = {
    d: string;
    box: { x: number; y: number; width: number; height: number };
  };
  const measured = (words: string, size: number): Words | null => {
    const d = outline(words, size);
    const box = d
      ? boxOf({
          kind: "path",
          d,
          transform: [1, 0, 0, 1, 0, 0],
        } as unknown as DrawObject)
      : null;
    return d && box ? { d, box } : null;
  };
  let written = 0;
  const place = (
    words: string,
    measure: Words | null,
    transform: (box: Words["box"]) => Matrix,
  ) => {
    if (!measure) {
      return;
    }
    const id = newId(working, "path");
    ids.push(id);
    written += 1;
    add({
      type: "add-object",
      layer: labels,
      index: written - 1,
      object: {
        id,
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
  const SIZE = 4;
  const x0 = grid.x ?? 10;
  const y0 = grid.y ?? 10;
  const across = speeds.length * (cell + gap) - gap;
  const down = powers.length * (cell + gap) - gap;
  // The word of the powers turned upright at the left, then the powers right-aligned.
  const powerWords = grid.powerLabel?.trim() || AXIS_WORDS.power;
  const speedWords = grid.speedLabel?.trim() || AXIS_WORDS.speed;
  const powerAxis = measured(powerWords, SIZE);
  const powerTexts = powers.map((power) => measured(String(power), SIZE));
  const widest = Math.max(0, ...powerTexts.map((each) => each?.box.width ?? 0));
  const left =
    x0 + (powerAxis ? powerAxis.box.height + 3 : 0) + (widest ? widest + 3 : 0);
  // From the top: the title, the word of the speeds, the speeds, then the squares.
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
  const speedTexts = speeds.map((speed) => measured(String(speed), SIZE));
  speeds.forEach((speed, column) => {
    place(String(speed), speedTexts[column] ?? null, (box) => [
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
    place(String(power), powerTexts[row] ?? null, (box) => [
      1,
      0,
      0,
      1,
      left - 3 - box.x - box.width,
      top + row * (cell + gap) + cell / 2 - box.height / 2 - box.y,
    ]);
  });
  powers.forEach((power, row) => {
    speeds.forEach((speed, column) => {
      const laser: Laser = { power, speed, passes: grid.passes ?? 1 };
      const layer = newId(working, "layer");
      add({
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
        index: working.layers.length,
      });
      const id = newId(working, "rect");
      ids.push(id);
      // An engraving fills its square; a cut or a score draws its outline.
      const fills =
        grid.process === "engrave-vector" || grid.process === "engrave-raster";
      add({
        type: "add-object",
        layer,
        index: 0,
        object: {
          id,
          kind: "rect",
          name: `${power} % · ${speed} mm/s`,
          transform: [
            1,
            0,
            0,
            1,
            left + column * (cell + gap),
            top + row * (cell + gap),
          ],
          style: fills
            ? { fill: "#000000", stroke: null, strokeWidth: 0 }
            : { ...DEFAULT_STYLE, fill: null },
          process: null,
          group,
          width: cell,
          height: cell,
          cornerRadius: 0,
        },
      });
    });
  });
  return {
    label: `Add a test grid of ${powers.length * speeds.length} squares`,
    operations,
    group,
  };
}
