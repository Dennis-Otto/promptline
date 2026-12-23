/**
 * The tools for parametric parts, puzzles and dimensions, and the one that measures.
 */

import { z } from "zod";
import {
  DIMENSION_LAYERS,
  dimensionEdit,
} from "../../shared/document/dimension.ts";
import {
  type Generator,
  generatorPath,
  generatorProblem,
  MAX_CORNERS,
  PART_DEFAULTS,
  PART_TYPES,
} from "../../shared/document/generator.ts";
import { LISTED_BOXES, measureReport } from "../../shared/document/measure.ts";
import {
  type Document,
  DocumentError,
  type DrawObject,
  newId,
} from "../../shared/document/model.ts";
import {
  PUZZLE_DEFAULTS,
  PUZZLE_LIMITS,
  puzzleEdit,
} from "../../shared/document/puzzle.ts";
import { FONT_FAMILY } from "../../shared/document/text.ts";
import {
  boxAfter,
  definedOf,
  fontFor,
  hundredth,
  idsOf,
  layerHolding,
  mm,
  newPlace,
  noLocked,
  objectId,
  outlineOf,
  plateInput,
  plateNamed,
  step,
  targetLayer,
  then,
  unlessGiven,
} from "./tool-help.ts";
import { type Tool, tool } from "./workspace.ts";

/** The numbers of each parametric shape of add_shape, which update_shape changes. */
const SHAPE_NUMBERS = {
  polygon: ["sides", "radius"],
  star: ["points", "outer", "inner"],
  hinge: ["slit", "bridge", "spacing"],
} as const;

export const PART_TOOLS: readonly Tool[] = [
  tool({
    name: "update_shape",
    title: "Change the numbers of a shape",
    description:
      "Changes the numbers of a parametric polygon, star or living hinge that add_shape made, as its fields in the inspector do, and draws its outline again from them, as one step: sides and radius of a polygon; points, outer and inner of a star; slit, bridge and spacing of a hinge. It refuses numbers that the shape doesn't have and numbers that it can't be drawn from, an object that is no such shape (update_object changes those, add_part and add_puzzle the parts) and one that is locked or lies on a locked layer. Returns its numbers and the box of what it draws after.",
    input: {
      id: z.string().describe("The id or name of the shape"),
      sides: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The corners of a polygon"),
      radius: mm("The radius of the corners of a polygon")
        .positive()
        .optional(),
      points: z
        .number()
        .int()
        .min(3)
        .max(MAX_CORNERS)
        .optional()
        .describe("The points of a star"),
      outer: mm("The radius of the points of a star").positive().optional(),
      inner: mm("The radius of the inner corners of a star")
        .positive()
        .optional(),
      slit: mm("How long a slit of a hinge is").positive().optional(),
      bridge: mm("How much material stays between two slits of a hinge")
        .positive()
        .optional(),
      spacing: mm("How far the columns of slits of a hinge lie apart")
        .positive()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, ...asked }) => {
      const document = workspace.history.document;
      const object = document.objects[objectId(document, id)] as DrawObject;
      const generator = object.kind === "path" ? object.generator : undefined;
      const names =
        generator &&
        SHAPE_NUMBERS[generator.type as keyof typeof SHAPE_NUMBERS];
      if (!(generator && names)) {
        throw new DocumentError(
          `${object.name} is no polygon, star or hinge of numbers: update_object changes it, add_part and add_puzzle change a part.`,
        );
      }
      if (object.locked === true || layerHolding(document, object.id).locked) {
        throw new DocumentError(
          `${object.name} is locked or lies on a locked layer: unlock it first.`,
        );
      }
      const numbers = definedOf(asked);
      const given = Object.keys(numbers);
      const foreign = given.filter(
        (name) => !(names as readonly string[]).includes(name),
      );
      if (given.length === 0 || foreign.length > 0) {
        throw new DocumentError(
          `${given.length === 0 ? "Name the numbers to change" : `A ${generator.type} has no ${foreign.join(", ")}`}: those of a ${generator.type} are ${names.join(", ")}.`,
        );
      }
      const next = { ...generator, ...numbers } as Generator;
      const problem = generatorProblem(next);
      if (problem) {
        throw new DocumentError(`The ${generator.type} is wrong: ${problem}.`);
      }
      const after = step(workspace, `Change the ${generator.type}`, [
        {
          type: "update-object",
          id: object.id,
          patch: { generator: next, d: generatorPath(next) },
        },
      ]);
      return {
        id: object.id,
        type: generator.type,
        numbers: Object.fromEntries(
          names.map((name) => [name, (next as Record<string, unknown>)[name]]),
        ),
        ...boxAfter(after, [object.id]),
      };
    },
  }),
  tool({
    name: "add_part",
    title: "Add or change a part of the workshop",
    description:
      "Adds a parametric part to cut, which keeps its numbers and which the inspector changes, or with id changes the numbers of one there is. The parts and their numbers (lengths in mm), each with its default: gear (teeth 20, module 2, bore 5; involute teeth, centred at x, y), comb (material 3, slots 6, slotStep 0.05, slotDepth 8; a kerf test: each slot a step narrower than the material, the one that holds tight tells the kerf), dovetail (boardLength 80, boardBreadth 40, tails 3, tailDepth 6, tailAngle 10 degrees; two boards side by side, tails and sockets), tslot (screw 3, screwLength 12, nut 5.7, nutThickness 2.6, nutAt 5; the slot of a screw and its nut, open at the top at x, y, to subtract from the edge of a board), tag (tagLength 60, tagBreadth 25, tagCorner 4, hole 5), coaster (diameter 95, scallops 12, 0 for a plain circle; centred), slot (slotLength 20, slotWidth 6; round ends, centred, along x; the width at most the length). A number that the part doesn't have is refused, and so is an id of anything but such a part. Returns its id, its numbers and the box of what it draws.",
    input: {
      type: z.enum(PART_TYPES),
      numbers: z
        .record(z.string(), z.number())
        .optional()
        .describe("The numbers that differ from the defaults, by name"),
      id: z
        .string()
        .optional()
        .describe("The id or name of a part whose numbers change"),
      x: mm(`Where it goes across, ${unlessGiven(50)}`).optional(),
      y: mm(`Where it goes down, ${unlessGiven(50)}`).optional(),
      layer: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer, the one that cuts unless given",
        ),
    },
    readOnly: false,
    run: (workspace, { type, numbers, id, x, y, layer }) => {
      const document = workspace.history.document;
      const before = id
        ? (document.objects[objectId(document, id)] as DrawObject)
        : undefined;
      const now = before?.kind === "path" ? before.generator : undefined;
      if (
        before &&
        !(PART_TYPES as readonly (string | undefined)[]).includes(now?.type)
      ) {
        throw new DocumentError(
          `${before.name} is no part of numbers, so add_part would draw over it: leave id out for a new part. update_shape changes a polygon, a star or a hinge, add_puzzle a puzzle, update_object anything else.`,
        );
      }
      if (before && (x ?? y ?? layer) !== undefined) {
        throw new DocumentError(
          "With id, add_part changes the numbers of the part alone: update_object moves it, and move_objects brings it onto another layer.",
        );
      }
      const known = Object.keys(PART_DEFAULTS[type]).filter(
        (key) => key !== "type",
      );
      const foreign = Object.keys(numbers ?? {}).filter(
        (key) => !known.includes(key),
      );
      if (foreign.length > 0) {
        throw new DocumentError(
          `A ${type} has no ${foreign.join(", ")}: its numbers are ${known.join(", ")}.`,
        );
      }
      const start = now?.type === type ? now : PART_DEFAULTS[type];
      const generator = { ...start, ...numbers, type } as Generator;
      const problem = generatorProblem(generator);
      if (problem) {
        throw new DocumentError(`The ${type} is wrong: ${problem}.`);
      }
      const answer = (after: Document, made: string) => ({
        id: made,
        numbers: Object.fromEntries(
          Object.entries(generator).filter(([key]) => key !== "type"),
        ),
        ...boxAfter(after, [made]),
      });
      if (before) {
        noLocked(document, [before.id]);
        const after = step(workspace, `Change the ${type}`, [
          {
            type: "update-object",
            id: before.id,
            patch: { generator, d: generatorPath(generator) },
          },
        ]);
        return answer(after, before.id);
      }
      const made = newId(document, "path");
      const place = newPlace(workspace, { x, y }, 50);
      const target = targetLayer(document, layer, true);
      const after = step(workspace, `Add a ${type}`, [
        {
          type: "add-object",
          layer: target,
          index: (
            document.layers.find((each) => each.id === target) as {
              objects: readonly string[];
            }
          ).objects.length,
          object: {
            id: made,
            kind: "path",
            name: made,
            transform: [1, 0, 0, 1, place.x, place.y],
            style: { fill: null, stroke: "#e03131", strokeWidth: 0.1 },
            process: "cut",
            d: generatorPath(generator),
            generator,
          },
        },
      ]);
      return answer(after, made);
    },
  }),
  tool({
    name: "add_puzzle",
    title: "Add or change a jigsaw puzzle",
    description:
      "Adds a jigsaw puzzle to cut, which keeps its numbers and which the inspector changes, or with id changes the numbers of one there is. Over a picture, its pieces cover the picture, turned with it, and a frame lies around it; else it fills the area x, y, width, height, its frame inside. Each line between two pieces has a knob into the one or the other, as the seed decides: another seed, other knobs. Its lines go onto the top layer that cuts, or a new one named Cut; a picture stays on its layer to engrave. Returns its id and the number of pieces.",
    input: {
      id: z
        .string()
        .optional()
        .describe("The id or name of a puzzle whose numbers change"),
      picture: z
        .string()
        .optional()
        .describe("The id or name of a picture that the pieces cover"),
      x: mm("Where the area starts across").optional(),
      y: mm("Where the area starts down").optional(),
      width: mm("How wide the area is, the frame inside it")
        .positive()
        .optional(),
      height: mm("How high the area is, the frame inside it")
        .positive()
        .optional(),
      columns: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.pieces[0])
        .max(PUZZLE_LIMITS.pieces[1])
        .optional()
        .describe(`The pieces across, ${PUZZLE_DEFAULTS.columns} unless given`),
      rows: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.pieces[0])
        .max(PUZZLE_LIMITS.pieces[1])
        .optional()
        .describe(`The pieces down, ${PUZZLE_DEFAULTS.rows} unless given`),
      knob: z
        .number()
        .min(PUZZLE_LIMITS.knob[0])
        .max(PUZZLE_LIMITS.knob[1])
        .optional()
        .describe(
          `The size of the knobs (the tabs of the pieces): how far one reaches into the next piece, in % of the shorter side of a piece, ${PUZZLE_DEFAULTS.knob} unless given`,
        ),
      seed: z
        .number()
        .int()
        .min(PUZZLE_LIMITS.seed[0])
        .max(PUZZLE_LIMITS.seed[1])
        .optional()
        .describe("The number that the knobs are drawn by, 1 unless given"),
      frame: mm("How wide the frame around the pieces is, 0 for none")
        .min(0)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { id, picture, x, y, width, height, ...numbers }) => {
      const document = workspace.history.document;
      const given = Object.fromEntries(
        Object.entries(numbers).filter(([, value]) => value !== undefined),
      );
      if (id) {
        const before = document.objects[objectId(document, id)];
        if (before?.kind !== "path" || before.generator?.type !== "puzzle") {
          throw new DocumentError(`${id} is no jigsaw puzzle.`);
        }
        noLocked(document, [before.id]);
        const generator = {
          ...before.generator,
          ...given,
          ...(width === undefined ? {} : { width }),
          ...(height === undefined ? {} : { height }),
        } as Generator;
        const problem = generatorProblem(generator);
        if (problem) {
          throw new DocumentError(`The puzzle is wrong: ${problem}.`);
        }
        step(workspace, "Change the jigsaw puzzle", [
          {
            type: "update-object",
            id: before.id,
            patch: { generator, d: generatorPath(generator) },
          },
        ]);
        const { columns, rows } = generator as {
          columns: number;
          rows: number;
        };
        return { id: before.id, pieces: columns * rows };
      }
      if (!picture && (width === undefined || height === undefined)) {
        throw new DocumentError(
          "Give the picture that the puzzle covers, or the width and the height of its area.",
        );
      }
      const chosen = { ...PUZZLE_DEFAULTS, ...given };
      const made = puzzleEdit(
        document,
        picture
          ? { picture: objectId(document, picture) }
          : {
              x: x ?? 0,
              y: y ?? 0,
              width: width as number,
              height: height as number,
            },
        chosen,
        "Cut",
      );
      step(workspace, made.label, made.operations);
      return { id: made.id, pieces: chosen.columns * chosen.rows };
    },
  }),
  tool({
    name: "add_dimensions",
    title: "Add dimension lines",
    description:
      "Adds dimension lines to objects, as in a workshop drawing for the user to see: their width above them and their height to their left, each with its length in mm, as helpers on a layer of their own that no export takes, grouped. To read a size yourself, measure does it without adding anything. Returns the group of the dimension lines and the box that they measure: x, y, width and height in mm.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of the objects, or of their groups"),
      offset: z
        .number()
        .min(2)
        .max(50)
        .optional()
        .describe("How far from the objects in mm, 6 unless said"),
    },
    readOnly: false,
    run: (workspace, { ids, offset }) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const document = workspace.history.document;
          const made = dimensionEdit(
            document,
            idsOf(document, ids),
            (words, size) => outlineOf(font, words, size, {}),
            (mm) => `${Math.round(mm * 10) / 10} mm`,
            DIMENSION_LAYERS[0],
            offset,
          );
          step(workspace, made.label, made.operations);
          // The numbers that the lines show, for the agent to read.
          return {
            group: made.group,
            x: hundredth(made.box.x),
            y: hundredth(made.box.y),
            width: hundredth(made.box.width),
            height: hundredth(made.box.height),
          };
        },
      ),
  }),
  tool({
    name: "measure",
    title: "Measure objects",
    description: `Measures what is drawn, without adding anything to the drawing. For each object, group or layer named: its box on the artboard in mm (x of its left edge, y of its top edge, width, height), by its outline, not by the handles of its curves. With diameter, also the diameter of its round part: the circle that fits its largest closed outline best, such as the outer diameter of a bauble without its hanger, with its middle and how round it is (1 for a circle; below 0.6 it isn't round). Of more than ${LISTED_BOXES} named at once, the first, and how many more (more): name the others in a call of their own. Several also as one box (together); two also how far apart they are (apart): outline to outline, which is the gap that nesting keeps and 0 where they cross, middle to middle, and whether they overlap. With free, the largest empty upright rectangle of a plate, clear of every object and on the first plate within the material zone, to about a 400th of the plate: whether the rest of the material grew.`,
    input: {
      ids: z
        .array(z.string())
        .optional()
        .describe(
          "Ids or names of objects, groups or layers, each measured on its own",
        ),
      diameter: z
        .boolean()
        .optional()
        .describe(
          "Whether to also fit the diameter of the round part of each, false unless given",
        ),
      free: plateInput
        .optional()
        .describe(
          "A plate, by its number counted from 1 or its name, whose largest empty rectangle to find",
        ),
    },
    readOnly: true,
    run: (workspace, { ids, diameter, free }) => {
      const document = workspace.history.document;
      if (!ids?.length && free === undefined) {
        throw new DocumentError(
          "Name the objects, groups or layers to measure, or the plate whose free rectangle to find.",
        );
      }
      return measureReport(document, ids ?? [], {
        diameter,
        free: free === undefined ? undefined : plateNamed(document, free),
      });
    },
  }),
];
