/**
 * The tools that arrange the drawing: its layers and groups, objects in line, in rows and
 * nested on the material.
 */

import { z } from "zod";
import {
  ALIGNMENTS,
  alignEdit,
  DISTRIBUTIONS,
} from "../../shared/document/align.ts";
import { IRON_ON_MATERIALS } from "../../shared/document/c1-tools.ts";
import { boxOf } from "../../shared/document/check.ts";
import { layerCopyEdit } from "../../shared/document/copies.ts";
import { groupOperations } from "../../shared/document/group.ts";
import {
  deleteLayerEdit,
  mergeLayerEdit,
} from "../../shared/document/layer-removal.ts";
import {
  laserOnModule,
  layerModuleEdit,
  valuesOfProcess,
} from "../../shared/document/material-library.ts";
import {
  LASER_MODULES,
  type LaserModule,
  moduleKind,
  moduleOf,
} from "../../shared/document/materials.ts";
import {
  CUT_MODES,
  type Document,
  DocumentError,
  type DrawObject,
  type Layer,
  newId,
  plateAt,
  plateLeft,
  plateTop,
} from "../../shared/document/model.ts";
import type { NestAsk, NestResult } from "../../shared/document/nest-job.ts";
import type { Operation } from "../../shared/document/operations.ts";
import {
  looseParts,
  partsToNest,
  platesOf,
} from "../../shared/document/plates.ts";
import { type Repeat, repeatEdit } from "../../shared/document/repeat.ts";
import {
  SHEET_MACHINES,
  sharedSheet,
  sheetMarksAfter,
} from "../../shared/document/shared-sheet.ts";
import { nestShown } from "../nesting.ts";
import { c1Input, c1LayerPatch, ironOnNote } from "./c1-input.ts";
import {
  laserInput,
  libraryOf,
  modulesHere,
  newLayer,
} from "./material-help.ts";
import { LISTED_IDS, listedIds } from "./reading.ts";
import { process } from "./style-input.ts";
import {
  boxAfter,
  checkFreeName,
  definedOf,
  GROUPED,
  groupNamed,
  idsOf,
  layerNamed,
  mm,
  nestingOf,
  noLocked,
  plateInput,
  plateNamed,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * What a layer takes with another module of the X1, null for that of the settings, as its
 * select in the layers panel gives it: the power, the speed and the kerf of the drawing's
 * material on it; and what the agent hears of them, also where the material has none and
 * the values of the module before stay. Null where the same module goes on running it.
 */
function movedToModule(
  workspace: Workspace,
  layer: Layer,
  module: LaserModule | null,
) {
  const document = workspace.history.document;
  const modules = modulesHere(workspace);
  const before = moduleOf(layer, modules);
  const after = moduleOf(
    { process: layer.process, module: module ?? undefined },
    modules,
  );
  if (before === after || moduleKind(layer.process) === null) {
    return null;
  }
  const library = libraryOf(workspace);
  // Never null, as the layer runs on another module after it.
  const { operations } = layerModuleEdit(
    document,
    layer.id,
    after,
    modules,
    library,
  ) as NonNullable<ReturnType<typeof layerModuleEdit>>;
  const { laser, kerf } = (
    operations[0] as Extract<Operation, { type: "update-layer" }>
  ).patch;
  return {
    values: definedOf({ laser, kerf }),
    said: laser
      ? {
          laser,
          laserFrom: `the drawing's material, for ${layer.process} on ${after}`,
        }
      : layer.laser && !laserOnModule(document, layer, after, library)
        ? {
            laserKept: `the power and the speed of before, which were for ${before}: the drawing has no material with values for ${layer.process} on ${after}. Give laser, or have the user check them with a material test before they start.`,
          }
        : {},
  };
}

export const ARRANGE_TOOLS: readonly Tool[] = [
  tool({
    name: "add_layer",
    title: "Add a layer",
    description:
      "Adds a layer on top, with a name and what the machine does with its objects, and with the power, speed, passes and kerf that the drawing's material has for that, as set_material sets them; or with from, a copy of a layer with its objects and its settings right above it, open, as Duplicate of the menu of a layer does, under the name given, else the name of the layer and copy. Returns its id, the laser and the kerf that it took from the material, and the ids of the copied objects, of many the first and how many more; get_document with the layer lists all.",
    input: {
      name: z.string().min(1).optional(),
      process: process.optional(),
      from: z
        .string()
        .optional()
        .describe(
          "A layer, by id or name, to copy with its objects and settings",
        ),
    },
    readOnly: false,
    run: (workspace, { name, process: chosen, from }) => {
      const document = workspace.history.document;
      if (from !== undefined) {
        const source = layerNamed(document, from);
        const made = layerCopyEdit(
          document,
          source.id,
          (of) => name ?? `${of} copy`,
        ) as NonNullable<ReturnType<typeof layerCopyEdit>>;
        const operations = chosen
          ? [
              ...made.edit.operations,
              {
                type: "update-layer",
                id: made.layer,
                patch: {
                  process: chosen,
                  ...valuesOfProcess(
                    document,
                    source,
                    chosen,
                    modulesHere(workspace),
                    libraryOf(workspace),
                  ),
                },
              } as Operation,
            ]
          : made.edit.operations;
        const after = step(workspace, made.edit.label, operations);
        const layer = after.layers.find(
          (each) => each.id === made.layer,
        ) as Layer;
        return {
          id: made.layer,
          name: layer.name,
          ...listedIds("objects", layer.objects),
        };
      }
      if (name === undefined || chosen === undefined) {
        throw new DocumentError(
          "Give the name and the process of the new layer, or from, a layer to copy.",
        );
      }
      const id = newId(document, "layer");
      const layer = newLayer(workspace, id, name, chosen);
      step(workspace, `Add the layer ${name}`, [
        { type: "add-layer", layer, index: document.layers.length },
      ]);
      return { id, ...definedOf({ laser: layer.laser, kerf: layer.kerf }) };
    },
  }),
  tool({
    name: "update_layer",
    title: "Change a layer",
    description:
      "Changes the name, the process, with which the values of the laser become those of the drawing's material for it, whether a layer shows or is locked; the laser values that xTool Studio gets for its objects, all of its settings: power, speed and passes, lines per cm, and for a picture on the X1's diode, fiber, UV or MOPA its dpi and its dot duration in µs (xTool Studio's Punktdauer), and the beam of the galvo; the module of the X1 that runs it, with which they become those of the material for that module, and laserKept says where it has none; its kerf: the width in mm that the laser burns away where it cuts, which every export makes up for by moving each outline cut half of it outwards and each hole in one half of it inwards, 0 taking the kerf away; how deep the knife of the C1 cuts it; or, on the artboard of the C1, the tool that runs it with its values, as xTool Studio has them: a layer that cuts takes a knife (fine-cut, the fine-point blade, the default; deep-cut; knife, the cutting blade; rotary, the rotary blade for fabric and felt; ultrasonic, the ultrasonic cutter; ultrasonic-chop and ultrasonic-punch, which xTool Studio 1.11 doesn't offer yet), one that scores a tool that follows lines (emboss-line, the default, embossing or cold foil; foil-line, the hot foil pen; pen-line, the pen), one that engraves shapes the ink (print, the default) or a tool that fills closed shapes (emboss-fill, foil-fill, pen-fill), and one that prints the ink; and the material ironed onto fabric that a layer is cut or printed in (ironOn), heat transfer vinyl or transfer paper, put on both the print and the cut of paper. A tool that fills is refused for open paths, and a tool that follows lines for text of an outline font, which it draws twice round each letter: give the text a single-line font, or take the tool that fills. Never tell the user to type a value into xTool Studio that a layer here takes.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      name: z.string().min(1).optional(),
      process: process.optional(),
      visible: z.boolean().optional(),
      locked: z.boolean().optional(),
      laser: laserInput
        .nullable()
        .optional()
        .describe(
          "What the laser does on the layer, which the export to xTool Studio gives its objects; null takes it away",
        ),
      kerf: mm("The width that a cut burns away, 0 for none")
        .min(0)
        .max(2)
        .optional(),
      cutMode: z
        .enum(CUT_MODES)
        .nullable()
        .optional()
        .describe(
          "How deep the knife of the C1 cuts on a layer that cuts: kiss, through a sticker only, its backing left whole (xTool Studio's half cut), or through, both (its full cut); null leaves it to the material",
        ),
      module: z
        .enum(LASER_MODULES)
        .nullable()
        .optional()
        .describe(
          "The module of the X1 that runs the layer, of its own: 55@co2, 20@blue (the diode), 30@red (fiber), 5@uv or 60@red (MOPA); null runs it as the settings say for its process. It keeps its laser values; set_laser_modules sets the module of each process with the material's values",
        ),
      c1: c1Input
        .nullable()
        .optional()
        .describe(
          "The tool of the C1 that runs the layer on its artboard, and its values: those given change, the others keep the layer's for the same tool, else xTool Studio's; null puts back the first tool of the process with xTool Studio's values",
        ),
      ironOn: z
        .enum(IRON_ON_MATERIALS)
        .nullable()
        .optional()
        .describe(
          "The material ironed onto fabric that the layer is cut or printed in: vinyl, heat transfer vinyl, only cut; light-paper, transfer paper for light fabric, and dark-paper, for dark fabric, printed and cut. vinyl and light-paper go to the C1 mirrored, as they are laid face down; null for none",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      { id: ref, kerf, laser, cutMode, module, c1, ironOn, ...rest },
    ) => {
      const document = workspace.history.document;
      const layer = layerNamed(document, ref);
      const { id } = layer;
      const tools = c1LayerPatch(document, layer, {
        process: rest.process,
        c1,
        ironOn,
      });
      // Another process takes the material's values for it, never those of the one before.
      const values = rest.process
        ? valuesOfProcess(
            document,
            {
              ...layer,
              module:
                module === undefined ? layer.module : (module ?? undefined),
            },
            rest.process,
            modulesHere(workspace),
            libraryOf(workspace),
          )
        : {};
      // So does another module: the power of the diode, up to its 100 %, sets what the CO2
      // cuts on fire, and that of the CO2 leaves the diode a scratch.
      const moved =
        module !== undefined &&
        (rest.process === undefined || rest.process === layer.process)
          ? movedToModule(workspace, layer, module)
          : null;
      const patch = {
        ...(module === undefined ? {} : { module: module ?? undefined }),
        ...Object.fromEntries(
          Object.entries(rest).filter(([, value]) => value !== undefined),
        ),
        ...values,
        ...moved?.values,
        ...(kerf === undefined ? {} : { kerf: kerf > 0 ? kerf : undefined }),
        ...(laser === undefined ? {} : { laser: laser ?? undefined }),
        ...(cutMode === undefined ? {} : { cutMode: cutMode ?? undefined }),
        ...tools,
      };
      step(workspace, `Change the layer ${id}`, [
        { type: "update-layer", id, patch },
      ]);
      return {
        id,
        changed: Object.keys(patch),
        // The values that came or went with the process, where the call gives none.
        ...("laser" in values && laser === undefined
          ? {
              laser: values.laser ?? null,
              laserFrom: values.laser
                ? `the drawing's material, for ${rest.process}`
                : `none: the values before were for ${layer.process}, and the drawing has no material with values for ${rest.process}. Give laser, or set_material.`,
            }
          : {}),
        ...(moved && laser === undefined ? moved.said : {}),
        ...(ironOn ? { note: ironOnNote(ironOn) } : {}),
      };
    },
  }),
  tool({
    name: "move_layer",
    title: "Move a layer",
    description:
      "Moves a layer to a place in the order of the layers, counted from the top as get_document lists them: 0 is the top layer, whose objects cover those below. Cut and score lines show above everything whatever the order.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      position: z
        .number()
        .int()
        .nonnegative()
        .describe("The place from the top: 0 for the top layer"),
    },
    readOnly: false,
    run: (workspace, { id: ref, position }) => {
      const document = workspace.history.document;
      const layer = layerNamed(document, ref);
      const { id } = layer;
      const count = document.layers.length;
      const index = Math.max(0, count - 1 - Math.min(position, count - 1));
      // Where it lies there already no step, whose undo would change nothing.
      if (document.layers[index] !== layer) {
        step(workspace, `Move the layer ${layer.name}`, [
          { type: "move-layer", id, index },
        ]);
      }
      return { id, position: count - 1 - index };
    },
  }),
  tool({
    name: "remove_layer",
    title: "Remove a layer",
    description:
      "Removes a layer, named by its id or its name. An empty one simply goes. One that holds objects needs to say what happens to them: objects delete deletes them with it, unless one of them is locked; objects move moves them, in their order, onto the top of the layer to (its id or name), the layer below it unless given (above it for the bottom layer), each object without a process of its own keeping that of its old layer. A document keeps one layer at least. One step, which undo takes back. Layers that an agent made and its tools leave empty go by themselves.",
    input: {
      id: z.string().describe("The id or the name of the layer"),
      objects: z
        .enum(["delete", "move"])
        .optional()
        .describe(
          "What happens to its objects: deleted with it, or moved onto another layer",
        ),
      to: z
        .string()
        .optional()
        .describe(
          "The id or the name of the layer that takes its objects, with objects move",
        ),
    },
    readOnly: false,
    run: (workspace, { id: ref, objects, to }) => {
      const document = workspace.history.document;
      const { id } = layerNamed(document, ref);
      const index = document.layers.findIndex((layer) => layer.id === id);
      const layer = document.layers[index] as Document["layers"][number];
      if (document.layers.length === 1) {
        throw new DocumentError(
          `${layer.name} is the only layer, which a document keeps: add another first, or remove its objects.`,
        );
      }
      const count = layer.objects.length;
      const how = to === undefined ? objects : "move";
      if (count > 0 && how === undefined) {
        throw new DocumentError(
          `${layer.name} holds ${count} object(s): say whether they go with it (objects delete) or onto another layer (objects move, to).`,
        );
      }
      if (count === 0 || how === "delete") {
        noLocked(document, layer.objects);
        const edit = deleteLayerEdit(document, id) as {
          label: string;
          operations: Operation[];
        };
        step(workspace, edit.label, edit.operations);
        return { removed: id, deleted: count };
      }
      const into =
        to === undefined
          ? (
              document.layers[
                index > 0 ? index - 1 : index + 1
              ] as Document["layers"][number]
            ).id
          : layerNamed(document, to).id;
      const edit = mergeLayerEdit(document, id, into);
      if (!edit) {
        throw new DocumentError(
          "The layer that takes the objects is the layer that goes: name another.",
        );
      }
      step(workspace, edit.label, edit.operations);
      return { removed: id, moved: count, to: into };
    },
  }),
  tool({
    name: "align_objects",
    title: "Align or distribute objects",
    description:
      "Lines objects up on the left, centre or right, or the top, middle or bottom of the box around them all, or spaces three or more evenly between the outer two (horizontal, vertical); with a gap, two or more go side by side or one under another that far apart, the first staying. A group moves as one; a single object lines up on the plate that it lies on. A locked object stays where it is, and the others line up on it. Returns the ids that moved, those that stayed as they are locked, and the box of them all after it, in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      how: z.enum([...ALIGNMENTS, ...DISTRIBUTIONS]),
      gap: mm(
        "For horizontal or vertical: the space between the objects, instead of spreading them between the outer two",
      )
        .nonnegative()
        .optional(),
    },
    readOnly: false,
    run: (workspace, { ids, how, gap }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const made = alignEdit(document, found, how, boxOf, gap);
      const held = found.filter((id) => document.objects[id]?.locked);
      const locked = held.length > 0 ? { locked: held } : {};
      if (!made) {
        return { moved: [], ...locked };
      }
      const after = step(workspace, made.label, made.operations);
      return {
        // Each of its operations moves one object.
        moved: made.operations.map(
          (operation) => (operation as { id: string }).id,
        ),
        ...locked,
        ...boxAfter(after, found),
      };
    },
  }),
  tool({
    name: "repeat_objects",
    title: "Repeat objects",
    description:
      "Copies objects in a grid of columns and rows with a gap between the copies, or as a count around a circle whose centre lies the radius below their middle, the copies turned with it. The objects count as the first; a group is copied as a group of its own. Returns the ids of the copies and the box of the objects and all the copies in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      columns: z.number().int().min(1).optional(),
      rows: z.number().int().min(1).optional(),
      gap: mm("The space between the copies of a grid").optional(),
      count: z
        .number()
        .int()
        .min(2)
        .optional()
        .describe("How many around a circle, the objects included"),
      radius: mm("The radius of the circle").positive().optional(),
    },
    readOnly: false,
    run: (workspace, { ids, columns, rows, gap, count, radius }) => {
      const document = workspace.history.document;
      const found = idsOf(document, ids);
      const repeat: Repeat =
        count === undefined
          ? {
              kind: "grid",
              columns: columns ?? 1,
              rows: rows ?? 1,
              gap: gap ?? 5,
            }
          : { kind: "circle", count, radius: radius ?? 30 };
      const made = repeatEdit(document, found, repeat, boxOf);
      if (typeof made === "string") {
        throw new DocumentError(made);
      }
      const after = step(workspace, made.label, made.operations);
      return {
        ...listedIds("copies", made.ids),
        ...boxAfter(after, [...found, ...made.ids]),
      };
    },
  }),
  tool({
    name: "nest_objects",
    title: "Nest objects onto the plates",
    description:
      "Nests objects onto the artboard, the material of the laser, by their real shapes, not their boxes, with the gap between them: the points of a star reach into the gaps of the next, an L lies into the next L, and small parts lie in the holes that the laser cuts out of a large one, so that as little material as possible is lost between the parts. Of the layouts that leave out the fewest parts on the fewest plates, it keeps the one whose largest free rectangle, the rest for the next job, is the largest. It tries a fixed set of orders, widths and rows, so the same parts give the same layout. A part may lie half round, which keeps the grain of wood; with turn, at any whole degree, so that a rectangle drawn askew lies flat. Name a group by its id or name to move it as one, as a sign with its holes and text; objects named one by one move with their group, unless all are of one group, whose cut pieces are then each nested on their own; a material test, a jig, a folding box or a drawing that is only engraved never comes apart; with together, all that is named moves as one part, such as a whole test sheet of loose pieces onto an offcut; the panels of a box are always nested each on its own and stay in their group, so the box keeps its numbers: don't ungroup it. What lies on a part goes with it, in a group or not: the text engraved on a tag, a hole drawn inside a panel, the print inside the outline of a sticker; shapes that lie inside each other to be spread, move apart first. A locked object stays where it is, with the group that would move with it, and the answer names it. The parts keep at least a margin from the edges of the artboard, and their gap from what lies there already and isn't nested, helpers included, which keep a place of the material free. What doesn't fit goes onto the next plate, a sheet of the size of the artboard beside it to the right, and on, with as many new plates as it takes, each a job of its own for the laser: each plate takes as much of the parts by their area as it can, from all of them still to lay, whichever plate they lay on before, so that the large parts fill the first plates and the small ones that they leave fill the gaps of the next, and plates at the end that the nesting emptied go; a plate of two sides (set_plate_back) takes no part and keeps those that it has, as its back is engraved onto them there; with plates false, it stays where it is, and the plate takes as many parts as fit. With plate, it nests onto that plate, and with plates true onto the plates after it, while the plates before it stay as they are, such as to lay one plate anew without touching the others. With sheet, the machines that one sheet goes into, such as o1 and x1, the parts lie within the sheet that all of them take, from the top left corner of each plate, and open corner marks show it: the O1's large board and the X1 share 330 × 320 mm, its small board 330 × 122, with the C1 304.8 × 304.8, so that the O1 prints and the X1 or the C1 cuts the same layout on one sheet, laid into the corner that each counts from; a plate opens in xTool Studio for each machine, which leaves out what it doesn't do. Where the bed has a material zone, from capture_bed or set_material_zone, the parts on the first plate go only inside it, on the material, clear of its edges, holes and burns, and the margin doesn't count there. The search runs beside the app, which stays responsive and shows each layout as it tries it; the user may end it with Escape, and then nothing moves. Returns the ids that moved, how many parts no plate took (left), how many stay on a plate of two sides (kept), how many turned, how many plates the drawing takes, where each part went (the id of its group or object, its plate counted from 1, x and y of the corner of its box on that plate, in mm, and the degrees it turned clockwise), of more than 200 parts the first (moreParts says how many more; list_plates has them by plate), and the largest free rectangle of the last plate (its plate, x, y, width and height in mm, and its share of the room for parts in percent).",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .describe("Ids or names of objects, or of groups to move as one"),
      gap: mm(
        "The space between the parts, 2 mm unless given; at least twice the kerf of their layers to cut, as each cut burns that much away beside its part, and the answer says where it took more",
      )
        .nonnegative()
        .optional(),
      margin: mm("The space from the edges of the artboard, 3 mm unless given")
        .nonnegative()
        .optional(),
      turn: z
        .boolean()
        .optional()
        .describe(
          "Whether a part may turn by the degree rather than only half round, false unless given",
        ),
      together: z
        .boolean()
        .optional()
        .describe(
          "Whether all of it moves as one part and keeps its layout, false unless given",
        ),
      plates: z
        .boolean()
        .optional()
        .describe(
          "Whether what doesn't fit goes onto further plates, true unless given; false keeps to the first, or to plate",
        ),
      plate: plateInput
        .optional()
        .describe(
          "The plate to nest onto, by its number counted from 1 or its name, the plates before it left as they are; the first unless given",
        ),
      sheet: z
        .array(z.enum(SHEET_MACHINES))
        .min(1)
        .max(4)
        .optional()
        .describe(
          "The machines that one sheet goes into, such as o1 and x1: the parts lie within the sheet that all of them take, from each plate's top left corner, and corner marks show it",
        ),
    },
    readOnly: false,
    run: async (
      workspace,
      { ids, gap, margin, turn, plates, plate, sheet, together },
    ) => {
      const document = workspace.history.document;
      const from =
        plate === undefined ? undefined : plateNamed(document, plate);
      const whole = new Set(
        ids.flatMap((ref) => {
          const group = groupNamed(document, ref);
          return group ? [group.id] : [];
        }),
      );
      // A locked object, such as the outline of the material, stays where it is, and the
      // parts keep off it as off all that isn't nested.
      const { parts: found, locked } = partsToNest(
        document,
        idsOf(document, ids),
        { whole, together, margin },
      );
      if (found.length === 0) {
        noLocked(document, locked);
      }
      if (
        found.flat().every((id) => !boxOf(document.objects[id] as DrawObject))
      ) {
        throw new DocumentError("None of the objects has a size to nest.");
      }
      const { parts, kept } = looseParts(document, found);
      if (parts.length === 0) {
        throw new DocumentError(
          "All of them lie on a plate of two sides, which keeps its parts where they are, as its back is engraved onto them there: move them by hand with what is drawn on the back, or make the plate one of one side first.",
        );
      }
      const shared = sheet ? sharedSheet(sheet) : undefined;
      const ask: NestAsk = {
        parts,
        gap,
        margin,
        turn,
        limit: plates === false ? (from ?? 0) + 1 : undefined,
        from,
        ...(shared ? { sheet: shared } : {}),
      };
      const commit = (made: NestResult) => {
        if (made.operations.length > 0) {
          step(workspace, made.label, [
            ...made.operations,
            ...(shared
              ? sheetMarksAfter(
                  document,
                  made.operations,
                  shared,
                  made.placed.map((part) => part.plate),
                )
              : []),
          ]);
        }
      };
      const outcome = await nestShown(
        nestingOf(workspace),
        workspace.history,
        ask,
        (look) => workspace.progress?.(look),
        commit,
      );
      if (outcome.kind === "cancelled") {
        throw new DocumentError(
          "The nesting ended before its result, as the user pressed Escape or the drawing changed meanwhile, so nothing moved; nest again if the user still wants it.",
        );
      }
      // There are parts to nest, as each id names an object.
      const made = outcome.result as NestResult;
      const after = workspace.history.document;
      const rest = made.rest;
      const restPlate = rest
        ? plateAt(after, rest.x + rest.width / 2, rest.y + rest.height / 2)
        : 0;
      return {
        ...listedIds("moved", [
          ...new Set(
            made.operations.flatMap((operation) =>
              operation.type === "update-object" ? [operation.id] : [],
            ),
          ),
        ]),
        left: made.left,
        // More than asked where the kerf needs it.
        ...(gap !== undefined && made.gap > gap
          ? {
              gap: made.gap,
              note: `The parts lie ${made.gap} mm apart, not ${gap}: each cut burns ${made.gap / 2} mm away beside its part.`,
            }
          : {}),
        ...(kept > 0 ? { kept } : {}),
        ...(locked.length > 0 ? { locked } : {}),
        turned: made.turned,
        plates: platesOf(after),
        parts: made.placed
          .slice(0, LISTED_IDS)
          .map((part) => ({ ...part, plate: part.plate + 1 })),
        ...(made.placed.length > LISTED_IDS
          ? { moreParts: made.placed.length - LISTED_IDS }
          : {}),
        ...(shared
          ? {
              sheet: {
                width: shared.width,
                height: shared.height,
                machines: shared.machines,
              },
            }
          : {}),
        remnant: rest
          ? {
              plate: restPlate + 1,
              x: Math.round((rest.x - plateLeft(after, restPlate)) * 100) / 100,
              y: Math.round((rest.y - plateTop(after, restPlate)) * 100) / 100,
              width: rest.width,
              height: rest.height,
              percent: Math.round((made.remnant as number) * 1000) / 10,
            }
          : null,
      };
    },
  }),
];

export const GROUP_TOOLS: readonly Tool[] = [
  tool({
    name: "move_objects",
    title: "Move objects to a layer",
    description:
      "Moves objects onto a layer, above its other objects, in the order of the ids; the objects keep their place on the artboard and take the process of that layer unless they have their own.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      layer: z
        .string()
        .describe("The id or the name of the layer to move them to"),
    },
    readOnly: false,
    run: (workspace, { ids: refs, layer: ref }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const layer = layerNamed(document, ref).id;
      noLocked(document, ids);
      const there = new Set(
        document.layers.find((each) => each.id === layer)?.objects,
      );
      // How many the layer holds as each lands on its top: one of its own only goes up.
      let count = there.size;
      const operations = ids.map((id): Operation => {
        const index = there.has(id) ? count - 1 : count;
        count = index + 1;
        return { type: "move-object", id, layer, index };
      });
      step(workspace, `Move ${ids.length} object(s) to ${layer}`, operations);
      return { ...listedIds("moved", ids), layer };
    },
  }),
  tool({
    name: "group_objects",
    title: "Group objects",
    description:
      "Groups objects, named by ids or names, under a name that no other object or group has: each keeps its layer and so its process, as the outline to cut and the text to engrave of a sign do, and the canvas, moving and nesting take them as one. Returns the id of the group, its members and its box in mm.",
    input: {
      ids: z.array(z.string()).min(2).describe(GROUPED),
      name: z.string().min(1),
    },
    readOnly: false,
    run: (workspace, { ids: refs, name }) => {
      const document = workspace.history.document;
      const ids = new Set(idsOf(document, refs));
      checkFreeName(document, name, "");
      const order = document.layers.flatMap((layer) =>
        layer.objects.filter((id) => ids.has(id)),
      );
      const id = newId(document, "group");
      const after = step(
        workspace,
        `Group ${order.length} objects as ${name}`,
        groupOperations(document, order, { id, name }),
      );
      return {
        id,
        ...listedIds("members", order),
        ...boxAfter(after, order),
      };
    },
  }),
  tool({
    name: "ungroup",
    title: "Ungroup",
    description:
      "Takes a group apart, named by its id or its name: its objects stay where they are.",
    input: { group: z.string() },
    readOnly: false,
    run: (workspace, { group: ref }) => {
      const document = workspace.history.document;
      const group = groupNamed(document, ref);
      if (!group) {
        throw new DocumentError(
          `The document has no group ${ref}; get_document lists its groups.`,
        );
      }
      const members = Object.values(document.objects).filter(
        (object) => object.group === group.id,
      );
      step(workspace, `Ungroup ${group.name}`, [
        ...members.map(
          (object): Operation => ({
            type: "update-object",
            id: object.id,
            patch: { group: null },
          }),
        ),
        { type: "remove-group", id: group.id },
      ]);
      return listedIds(
        "ungrouped",
        members.map((object) => object.id),
      );
    },
  }),
];
