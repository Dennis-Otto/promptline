/**
 * The tools for the artboard and what the window shows, for copies and stacks, and for saving
 * the project and a machine.
 */

import { z } from "zod";
import {
  type Arrangement,
  arrangeEdit,
  COPY_OFFSET,
  copiesEdit,
  copyOf,
  type Sameness,
  selectAll,
  selectSame,
} from "../../shared/document/copies.ts";
import {
  bedAway,
  CUP_ENDS,
  CUP_GRIPS,
  cupArtboard,
  cupProblem,
  movedCup,
  narrower,
  ROTARIES,
  ROTARY,
  X1_ROTARY,
} from "../../shared/document/cup.ts";
import {
  allMachines,
  isLaserMachine,
  MACHINE_RANGES,
  MAX_OWN_MACHINES,
  type Machine,
  machineOf,
  newOwnMachine,
} from "../../shared/document/machines.ts";
import { boxOfIds, boxReport } from "../../shared/document/measure.ts";
import { DocumentError, type DrawObject } from "../../shared/document/model.ts";
import { artboardOperations, platesOf } from "../../shared/document/plates.ts";
import type { Bounds } from "../../shared/document/region.ts";
import {
  MAX_PROGRESS_ITEM,
  MAX_PROGRESS_ITEMS,
} from "../../shared/limit-stop.ts";
import { GRID_CHOICES } from "../../shared/settings.ts";
import {
  type WindowAsk,
  type WindowView,
  ZOOMS,
} from "../../shared/window-view.ts";
import {
  LISTED_IDS,
  LISTED_SELECTED,
  listedIds,
  selectedObjects,
} from "./reading.ts";
import {
  definedOf,
  GROUPED,
  idsOf,
  layerHolding,
  layerNamed,
  mm,
  namesOf,
  shownPlate,
  step,
  unselectable,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * The view of the window as asked: what it does of the ask, as a click of the user
 * would, and how it stands then; a DocumentError says why the agent sees none.
 */
async function askView(
  workspace: Workspace,
  ask: WindowAsk,
): Promise<WindowView> {
  if (!workspace.view) {
    throw new DocumentError(
      "This client sees no window of Promptline whose view it could read or change.",
    );
  }
  const view = await workspace.view(ask);
  if ("unavailable" in view) {
    throw new DocumentError(
      `The view of the window can't be read: ${view.unavailable}.`,
    );
  }
  return view;
}

/**
 * The view as the agent learns it: the selection (selectedObjects), the plate shown from
 * 1, and the rest as the window answered.
 */
function viewReport(workspace: Workspace, view: WindowView) {
  const document = workspace.history.document;
  return {
    ...selectedObjects(document, view.selection),
    plate: shownPlate(workspace) + 1,
    plates: platesOf(document),
    zoom: view.zoom,
    visible: view.visible,
    grid: view.grid,
    spacing: view.spacing,
    snap: view.snap,
    outline: view.outline,
    look: view.look,
    live: view.live,
    tool: view.tool,
    panel: view.panel,
  };
}

export const WINDOW_TOOLS: readonly Tool[] = [
  tool({
    name: "set_artboard",
    title: "Set the artboard",
    description:
      "Sets the size of the artboard, or makes it the working area of a machine, which the export to xTool Studio and check_document then go by: x1 (the xTool X1, 615 × 320 mm), c1 (the C1, its mat of 304.8 × 304.8 mm), o1 (the O1 printer on its large board, 330 × 420 mm), o1-small (the O1 on its small board, 330 × 122 mm), o1-rotary and x1-rotary (the O1 and the X1 round a cup on their rotary attachments, which set_cup sizes), x1-crystal (the X1 with its UV laser inside a block of crystal, the artboard its front, which set_crystal sizes with its depth), or one of the user's own that list_machines names. The O1 prints and cuts nothing: a layer of print-and-cut, engrave-vector or engrave-raster prints in colour, with white under it; cut and score stay out of its job. A machine without a size takes its working area; with a size, the artboard keeps the machine's name, as for a turned artboard. A size without a machine is paper or a size of the user's. The plates after the first and the drafts of variants move with what lies on them, as their places go by the artboard's size.",
    input: {
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      machine: z
        .string()
        .optional()
        .describe("The id of the machine, such as x1, from list_machines"),
    },
    readOnly: false,
    run: (workspace, { width, height, machine }) => {
      const machines = allMachines(workspace.machines?.() ?? []);
      const named = machines.find((each) => each.id === machine);
      if (machine !== undefined && !named) {
        throw new DocumentError(
          `There is no machine ${machine}; list_machines names those there are: ${machines.map((each) => each.id).join(", ")}.`,
        );
      }
      const size =
        width !== undefined && height !== undefined
          ? { width, height }
          : named && width === undefined && height === undefined
            ? { width: named.width, height: named.height }
            : null;
      if (!size) {
        throw new DocumentError(
          "Give the width and the height of the artboard, or a machine, or both.",
        );
      }
      // A crystal stays as deep, with its margin and its points, as its front changes.
      const was = workspace.history.document.artboard;
      const crystal =
        named?.crystal && was.crystal ? { crystal: was.crystal } : {};
      // The cup goes along from one rotary attachment to the other.
      const moved =
        named && width === undefined ? movedCup(was, named.id) : null;
      const artboard = moved ?? {
        ...size,
        ...(named ? { machine: named.id } : {}),
        ...crystal,
      };
      step(workspace, "Set the artboard", [
        ...artboardOperations(workspace.history.document, artboard),
        ...(named?.rotary ? bedAway(workspace.history.document) : []),
      ]);
      return { artboard };
    },
  }),
  tool({
    name: "set_cup",
    title: "Lay the artboard round a cup",
    description:
      "Makes the artboard the surface of a cup, a tumbler, a bottle or a ring unrolled, which the O1 prints round or the X1 engraves round on its rotary attachment (machine o1-rotary or x1-rotary): as wide as the cup is round at its widest end, less the degrees that its handle takes, and as high as the design is long along the cup. top and bottom are the diameters where the top and the bottom of the artboard lie on the cup standing upright; give only top for a straight cylinder. Without a handle, the left and the right edge meet on the back of the cup, so a design that goes all round ends at both edges alike. A cup that tapers comes out narrower towards its narrow end by the percent returned; the export turns on xTool Studio's image correction for it, which widens each area and picture there. Draw upright, as the cup stands: the export turns the design as the X1 holds the cup. The X1's attachment, the RA3, is experimental: it scores and engraves and cuts nothing, grip and motorEnd say how it holds the cup, and check_document what it doesn't hold. In xTool Studio the user measures the cup on the device before it runs and checks where the design lies.",
    input: {
      top: mm("The diameter at the top of the artboard").positive(),
      bottom: mm(
        "The diameter at its bottom; the top's for a straight cylinder",
      )
        .positive()
        .optional(),
      length: mm("How long the print is along the cup").positive(),
      handle: z
        .number()
        .min(0)
        .max(180)
        .optional()
        .describe(
          "The degrees round the cup that its handle takes, which nothing prints on; 0 without one",
        ),
      machine: z
        .enum(ROTARIES)
        .optional()
        .describe(
          "The device: unless given, the X1 where the artboard is one of the X1's or grip or motorEnd is given, else the O1",
        ),
      grip: z
        .enum(CUP_GRIPS)
        .optional()
        .describe(
          "What holds the cup on the X1: the jaws of its chuck from outside, unless given, or from inside, or its rollers, for straight cups of 5 to 100 mm across, where the CO2 module doesn't work",
        ),
      motorEnd: z
        .enum(CUP_ENDS)
        .optional()
        .describe(
          "Which end of the cup lies at the motor of the X1's attachment, at the left in xTool Studio: top unless given, as xTool shows a tumbler; the wide end of a cup that tapers belongs there",
        ),
    },
    readOnly: false,
    run: (
      workspace,
      { top, bottom, length, handle, machine, grip, motorEnd },
    ) => {
      const document = workspace.history.document;
      const held = grip !== undefined || motorEnd !== undefined;
      const on =
        machine ??
        (held || isLaserMachine(document.artboard.machine)
          ? X1_ROTARY
          : ROTARY);
      if (held && on === ROTARY) {
        throw new DocumentError(
          "grip and motorEnd are of the X1's rotary attachment: leave them out for the O1, or give the machine x1-rotary.",
        );
      }
      const cup = { top, bottom: bottom ?? top, handle: handle ?? 0 };
      const artboard = cupArtboard({ ...cup, grip, motorEnd }, length, on);
      const problem = cupProblem(artboard.cup);
      if (problem) {
        throw new DocumentError(`The cup is wrong: ${problem}.`);
      }
      step(workspace, "Lay the artboard round a cup", [
        ...artboardOperations(document, artboard),
        ...bedAway(document),
      ]);
      return { artboard, narrower: narrower(cup) };
    },
  }),
  tool({
    name: "list_machines",
    title: "List the machines",
    description:
      "The machines that a design can be made for: those of xTool and the user's own, each with its id, name, working area in mm, the finest detail that it makes in mm, the lines per mm at which it engraves a picture and the processes that it offers; and the id of the one whose working area the artboard is, or null. set_artboard takes an id.",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const own = workspace.machines?.() ?? [];
      return {
        machines: allMachines(own),
        artboard:
          machineOf(workspace.history.document.artboard, own)?.id ?? null,
      };
    },
  }),
  tool({
    name: "note_progress",
    title: "Note where the task stands",
    description:
      "Notes where the user's task stands, in a few short items in the user's language: what is done and what is still left. The chat shows it and keeps it, and when a limit of the user's plan stops you, Promptline gives it to you as the task goes on after the reset, or to the other agent that takes over, which knows only what you leave: name what is left so that it can go on without asking. Call it when Promptline asks you to, as a limit runs short, and in a long task after each large part that you finished, in one message with other calls rather than in a round of its own; a new note takes the place of the one before. It changes nothing of the drawing.",
    input: {
      done: z
        .array(z.string().trim().min(1).max(MAX_PROGRESS_ITEM))
        .max(MAX_PROGRESS_ITEMS)
        .optional()
        .describe("What of the task is done, briefly"),
      left: z
        .array(z.string().trim().min(1).max(MAX_PROGRESS_ITEM))
        .min(1)
        .max(MAX_PROGRESS_ITEMS)
        .describe(
          "What of the task is still left, in order, each a step that can be done on its own",
        ),
    },
    readOnly: true,
    run: (workspace, { done = [], left }) => {
      if (!workspace.noteProgress) {
        throw new DocumentError(
          "This client keeps no notes: the chat of Promptline does.",
        );
      }
      workspace.noteProgress({ done, left });
      return { noted: { done: done.length, left: left.length } };
    },
  }),
  tool({
    name: "get_view",
    title: "Read the view of the window",
    description: `How the window shows the drawing to the user now, without changing it: the objects selected there with their names, kinds and layers, in the order of their selection, which is what the user means by this one or the selected ones, of more than ${LISTED_SELECTED} the first of them, how many (selectedCount), the layers and groups selected whole, whose names stand for all of theirs (selectedWhole), and the ids of the others (selectedOthers); the plate shown, from 1, and how many there are; the zoom in percent of the real size and the part of the canvas in sight between the controls, in mm; whether the grid shows and its spacing, whether moves snap to it, whether the canvas shows the outlines alone (outline) or the design made of its material (look), and whether the live video of the X1 shows under it; the tool and the panel of the sidebar that the user chose. set_view and select_objects change it as the user would.`,
    input: {},
    readOnly: true,
    run: async (workspace) =>
      viewReport(workspace, await askView(workspace, {})),
  }),
  tool({
    name: "set_view",
    title: "Change the view of the window",
    description:
      "Changes how the window shows the drawing, as the buttons of the title bar and of the status bar do, for the user to watch: one zoom, fit (the whole drawing, every plate), actual (the real size, 100 %), in or out (a step to the next level, as the buttons) or selection (the box of what is selected); or a percent of the real size, as the user types it into the zoom of the status bar; or ids, whose box the canvas fits, such as to show the user what a call made; or a region in mm. Besides or alone: the grid on or off and its spacing, snapping to it, the outline view (each shape as the hairline of its outline, as the laser runs it) and the material preview (look: the design made of its material, as a customer sees it). It refuses objects on a hidden layer, which the canvas doesn't show, and the zoom to the selection while nothing is selected. It changes nothing of the drawing and makes no step of the history. Returns the view after, as get_view.",
    input: {
      zoom: z
        .enum(ZOOMS)
        .optional()
        .describe(
          "fit: the whole drawing; actual: the real size, 100 %; in or out: a step nearer or farther; selection: the box of what is selected",
        ),
      percent: z
        .number()
        .positive()
        .optional()
        .describe(
          "A zoom in percent of the real size, such as 200, about the middle of the canvas in sight; the canvas holds it to its least and most zoom",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Objects, groups or layers, by ids or names, whose box the canvas fits",
        ),
      region: z
        .object({
          x: mm("The left edge"),
          y: mm("The top edge"),
          width: mm("The width").positive(),
          height: mm("The height").positive(),
        })
        .optional()
        .describe("A box of the canvas that it fits"),
      grid: z.boolean().optional().describe("Whether the grid shows"),
      spacing: z
        .enum(GRID_CHOICES)
        .optional()
        .describe("The spacing of the grid in mm, or auto by the zoom"),
      snap: z
        .boolean()
        .optional()
        .describe("Whether moves and new shapes snap to the grid"),
      outline: z
        .boolean()
        .optional()
        .describe(
          "Whether the canvas shows each shape as the hairline of its outline",
        ),
      look: z
        .boolean()
        .optional()
        .describe("Whether the canvas shows the design made of its material"),
    },
    readOnly: true,
    run: async (
      workspace,
      { zoom, percent, ids: refs, region, ...switches },
    ) => {
      const ways = [zoom, percent, refs, region].filter(
        (each) => each !== undefined,
      ).length;
      const toggles = definedOf(switches);
      if (ways === 0 && Object.keys(toggles).length === 0) {
        throw new DocumentError(
          "Name what to change of the view: zoom, percent, ids or region, grid, spacing, snap, outline or look.",
        );
      }
      if (ways > 1) {
        throw new DocumentError(
          "Zoom one way at a time: zoom, percent, ids or region.",
        );
      }
      const document = workspace.history.document;
      let fitted = region;
      if (refs) {
        const ids = idsOf(document, refs);
        const hidden = ids.filter((id) => !layerHolding(document, id).visible);
        if (hidden.length > 0) {
          throw new DocumentError(
            `${namesOf(document, hidden)} lie(s) on a hidden layer, which the canvas doesn't show: show the layer first with update_layer and visible true, or leave them out.`,
          );
        }
        const box = boxOfIds(document, ids);
        if (!box) {
          throw new DocumentError(
            `${refs.join(", ")} draw(s) nothing whose box the canvas could fit.`,
          );
        }
        fitted = { x: box.x, y: box.y, width: box.width, height: box.height };
      }
      if (
        zoom === "selection" &&
        (await askView(workspace, {})).selection.length === 0
      ) {
        throw new DocumentError(
          "Nothing is selected in the window to zoom to: select it first with select_objects, or name ids.",
        );
      }
      const ask: WindowAsk = {
        ...toggles,
        ...(zoom ? { zoom } : {}),
        ...(percent ? { percent } : {}),
        ...(fitted ? { region: fitted } : {}),
      };
      return viewReport(workspace, await askView(workspace, ask));
    },
  }),
  tool({
    name: "select_objects",
    title: "Select objects in the window",
    description:
      "Selects objects in the window, as clicks of the user do, so that the user sees which ones the agent means and can go on with them by hand: ids (objects, or groups and layers for all their objects) in place of the selection, or added to it with add; all, every object that a click could select; same, every object like the first of ids, or of the selection, in its colours (color: fill, gradient and stroke) or in what the machine does with it (process), as Select Same does; none to select nothing. It refuses what a click can't select: an object on a hidden or a locked layer, or one locked itself. It changes nothing of the drawing. Returns the view after, as get_view.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Objects, groups or layers, by ids or names, which become the selection",
        ),
      add: z
        .boolean()
        .optional()
        .describe("Adds to the selection instead of replacing it"),
      all: z
        .boolean()
        .optional()
        .describe("Every object that a click could select"),
      same: z
        .enum(["color", "process"])
        .optional()
        .describe(
          "Every object like the first of ids, or of the selection, in its colours or its process",
        ),
      none: z.boolean().optional().describe("Selects nothing"),
    },
    readOnly: true,
    run: async (workspace, { ids: refs, add, all, same, none }) => {
      const ways = [
        refs !== undefined && same === undefined,
        all === true,
        none === true,
        same !== undefined,
      ].filter(Boolean).length;
      if (ways !== 1) {
        throw new DocumentError(
          "Name one way to select: ids, all, same (with ids or the selection) or none.",
        );
      }
      const document = workspace.history.document;
      const named = refs ? idsOf(document, refs) : [];
      const refused = unselectable(document, named);
      if (refused.length > 0) {
        throw new DocumentError(
          `The window can't select what a click can't: ${refused.join("; ")}. Show or unlock it first with update_layer or update_object, or leave it out.`,
        );
      }
      const before =
        add === true || (same !== undefined && !refs)
          ? (await askView(workspace, {})).selection.filter(
              (id) => document.objects[id] !== undefined,
            )
          : [];
      let chosen: string[] = named;
      if (all) {
        chosen = selectAll(document);
      } else if (none) {
        chosen = [];
      } else if (same) {
        const from = refs ? named : before;
        if (from.length === 0) {
          throw new DocumentError(
            "Nothing is selected to compare with: name the object to match in ids.",
          );
        }
        chosen = selectSame(document, from, same as Sameness);
      }
      const selection = add
        ? [...before, ...chosen.filter((id) => !before.includes(id))]
        : chosen;
      return viewReport(
        workspace,
        await askView(workspace, { select: selection }),
      );
    },
  }),
  tool({
    name: "duplicate_objects",
    title: "Duplicate objects",
    description:
      "Copies objects as one step, as Duplicate, Copy and Paste, and Paste in Place of the menu Edit do: each copy on the layer of its original where that is open, else on the top open layer, or all on the layer named; a group whose every object is copied comes as a group of its own, with the numbers of a box or a part. dx and dy move the copies from their originals, 5 mm each unless given; 0 and 0 lay them in place. It refuses a locked layer to put them on. Returns the ids of the copies, their layers and their box in mm.",
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      dx: mm("How far right of their originals the copies lie").optional(),
      dy: mm("How far down of their originals the copies lie").optional(),
      layer: z
        .string()
        .optional()
        .describe("The layer, by id or name, that takes all the copies"),
    },
    readOnly: false,
    run: (workspace, { ids: refs, dx, dy, layer }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const into =
        layer === undefined ? undefined : layerNamed(document, layer).id;
      const target = document.layers.find((each) => each.id === into);
      if (target?.locked) {
        throw new DocumentError(
          `The layer ${target.name} is locked: unlock it first with update_layer, or name another.`,
        );
      }
      const made = copiesEdit(
        document,
        copyOf(document, ids),
        dx ?? COPY_OFFSET,
        dy ?? COPY_OFFSET,
        "Duplicate",
        into,
      );
      if (!made) {
        throw new DocumentError(
          "Every layer is locked, so the copies have no layer to go onto: unlock one first with update_layer.",
        );
      }
      const after = step(workspace, made.edit.label, made.edit.operations);
      const box = boxOfIds(after, made.ids) as Bounds;
      return {
        ...listedIds("copies", made.ids),
        layers: [
          ...new Set(made.ids.map((id) => layerHolding(after, id).name)),
        ],
        box: boxReport(box),
      };
    },
  }),
  tool({
    name: "stack_objects",
    title: "Change where objects lie in their layer",
    description: `Changes where objects lie in the stack of their layer as one step, as Arrange of the context menu does: front and back to the top or the bottom, forward and backward one place past the next object that isn't named; each object stays on its layer. What lies above covers what lies below on the canvas, in the material preview and in the pictures of the export. It refuses locked objects and those on a locked layer, and a call that moves nothing. Returns each layer that changed with its objects from the bottom up; of a layer of more than ${LISTED_IDS}, how many it has (count) and the places of those named, counted from the bottom.`,
    input: {
      ids: z.array(z.string()).min(1).describe(GROUPED),
      to: z
        .enum(["front", "forward", "backward", "back"])
        .describe(
          "front: on top of the layer; forward: one place up; backward: one place down; back: at the bottom",
        ),
    },
    readOnly: false,
    run: (workspace, { ids: refs, to }) => {
      const document = workspace.history.document;
      const ids = idsOf(document, refs);
      const locked = ids.filter(
        (id) =>
          (document.objects[id] as DrawObject).locked === true ||
          layerHolding(document, id).locked,
      );
      if (locked.length > 0) {
        throw new DocumentError(
          `${namesOf(document, locked)} is locked or lies on a locked layer, which keeps its place in the stack: unlock it first, or leave it out.`,
        );
      }
      const edit = arrangeEdit(document, ids, to as Arrangement);
      if (!edit) {
        throw new DocumentError(
          `Nothing moves: ${namesOf(document, ids)} already lie(s) ${to === "front" || to === "forward" ? "on top" : "at the bottom"} of the stack of their layer.`,
        );
      }
      const after = step(workspace, edit.label, edit.operations);
      const touched = new Set(ids.map((id) => layerHolding(after, id).id));
      const named = new Set(ids);
      return {
        layers: after.layers
          .filter((each) => touched.has(each.id))
          .map((each) => ({
            id: each.id,
            name: each.name,
            // Of a layer of many, where those named lie now, counted from the bottom.
            ...(each.objects.length <= LISTED_IDS
              ? { objects: each.objects }
              : {
                  count: each.objects.length,
                  places: Object.fromEntries(
                    each.objects
                      .map((id, at) => [id, at + 1] as const)
                      .filter(([id]) => named.has(id))
                      .slice(0, LISTED_IDS),
                  ),
                }),
          })),
      };
    },
  }),
  tool({
    name: "save_project",
    title: "Save the project",
    description:
      "Saves the project as File > Save does, in its file; where it has none yet, or with as, as File > Save As, the user chooses the file in the dialog, which the call waits for. Returns whether it was saved, and its file then.",
    input: {
      as: z
        .boolean()
        .optional()
        .describe("Whether the user chooses a new file, as Save As"),
    },
    readOnly: true,
    run: async (workspace, { as }) => {
      if (!workspace.saveProject) {
        throw new DocumentError(
          "This client saves no project: the user saves it with File > Save.",
        );
      }
      return workspace.saveProject(as === true);
    },
  }),
  tool({
    name: "save_machine",
    title: "Keep the artboard as a machine of the user's own",
    description:
      "Keeps the size of the artboard as a machine of the user's own, as the button of the inspector of the artboard does, which list_machines, set_artboard and every project offer then and the artboard names, with a name, the finest detail it lasers and its lines per mm; or changes those of the own machine that the artboard names; or with remove deletes that one, the artboard keeping its size. The machines are a setting for every project. It refuses more than 20 own machines, and remove where the artboard names none of the user's own. Returns the machine.",
    input: {
      name: z.string().trim().min(1).max(60).optional(),
      finest: mm("The finest detail that it lasers")
        .min(MACHINE_RANGES.finest[0])
        .max(MACHINE_RANGES.finest[1])
        .optional(),
      linesPerMm: z
        .number()
        .min(MACHINE_RANGES.linesPerMm[0])
        .max(MACHINE_RANGES.linesPerMm[1])
        .optional()
        .describe("The lines per mm of its raster engraving"),
      remove: z
        .boolean()
        .optional()
        .describe("Deletes the own machine that the artboard names"),
    },
    readOnly: false,
    run: (workspace, { name, finest, linesPerMm, remove }) => {
      const keepMachines = workspace.keepMachines;
      if (!keepMachines) {
        throw new DocumentError(
          "This client keeps no machines of the user's own.",
        );
      }
      // The machine as the settings keep it; they refuse one that they can't take.
      const kept = (machines: readonly Machine[], id: string): Machine => {
        const machine = keepMachines(machines).find((each) => each.id === id);
        if (!machine) {
          throw new DocumentError(
            "The settings didn't keep the machine: its name, finest detail or lines per mm are out of range.",
          );
        }
        return machine;
      };
      const { artboard } = workspace.history.document;
      const own = workspace.machines?.() ?? [];
      const named = own.find((each) => each.id === artboard.machine);
      const fields = definedOf({ name, finest, linesPerMm });
      if (remove) {
        if (!named) {
          throw new DocumentError(
            "The artboard names no machine of the user's own, so there is none to delete; list_machines names them.",
          );
        }
        keepMachines(own.filter((each) => each !== named));
        step(workspace, `Delete the machine ${named.name}`, [
          {
            type: "set-artboard",
            artboard: { width: artboard.width, height: artboard.height },
          },
        ]);
        return {
          removed: named.id,
          artboard: workspace.history.document.artboard,
        };
      }
      if (named) {
        if (Object.keys(fields).length === 0) {
          throw new DocumentError(
            `The artboard names ${named.name}, a machine of the user's own already: give a name, finest or linesPerMm to change it, or remove.`,
          );
        }
        const changed: Machine = { ...named, ...fields };
        return {
          machine: kept(
            own.map((each) => (each === named ? changed : each)),
            named.id,
          ),
        };
      }
      if (own.length >= MAX_OWN_MACHINES) {
        throw new DocumentError(
          `The settings keep at most ${MAX_OWN_MACHINES} machines of the user's own: delete one first.`,
        );
      }
      const machine: Machine = {
        ...newOwnMachine(
          artboard,
          own,
          name ?? `${artboard.width} × ${artboard.height} mm`,
        ),
        ...definedOf({ finest, linesPerMm }),
      };
      const saved = kept([...own, machine], machine.id);
      step(workspace, `Keep the artboard as the machine ${saved.name}`, [
        {
          type: "set-artboard",
          artboard: {
            width: saved.width,
            height: saved.height,
            machine: saved.id,
          },
        },
      ]);
      return { machine: saved };
    },
  }),
];
