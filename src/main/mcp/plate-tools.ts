/**
 * The tools for the plates and the steps of a project, its machines, and the way to xTool
 * Studio.
 */

import { z } from "zod";
import type { BedShape, Point } from "../../shared/document/bed.ts";
import {
  freeHolders,
  HOLDER_MARGIN,
  keepHoldersFreeEdit,
} from "../../shared/document/bed-shapes.ts";
import { cutsVinyl } from "../../shared/document/c1-tools.ts";
import { boxOf, leanDocument } from "../../shared/document/check.ts";
import {
  GROUPS,
  OFFSET_PAIRS,
  offsetFor,
  offsetReading,
  offsetsWith,
  pairName,
} from "../../shared/document/device-offset.ts";
import {
  isLaserMachine,
  isO1,
  machineOf,
} from "../../shared/document/machines.ts";
import {
  modulesEdit,
  ownWork,
} from "../../shared/document/material-library.ts";
import {
  LASER_MODULES,
  MODULE_KINDS,
  type ProcessModules,
} from "../../shared/document/materials.ts";
import {
  backAt,
  C1_MATS,
  canvasBed,
  type Document,
  DocumentError,
  type DrawObject,
  type Id,
  isReserved,
  type Layer,
  MAX_BLANK_MARGIN,
  MAX_PLATE_NAME,
  ownPlateMachine,
  PLATE_MACHINES,
  type PlateBack,
  plateArtboard,
  plateLeft,
  plateNameOf,
  plateTop,
  SIDE_ALIGNS,
  SIDE_FLIPS,
  STEP_CUTTERS,
} from "../../shared/document/model.ts";
import { applyAll } from "../../shared/document/operations.ts";
import { backEdit, oneSideEdit } from "../../shared/document/plate-sides.ts";
import {
  addPlateEdit,
  namePlateEdit,
  type PlateSummary,
  plateDocument,
  plateMachineEdit,
  plateObjects,
  plateOf,
  plateSummaries,
  platesOf,
  removePlateEdit,
} from "../../shared/document/plates.ts";
import {
  axisOf,
  backOf,
  blankOf,
  DEFAULT_BLANK_MARGIN,
  turnedFront,
} from "../../shared/document/sides.ts";
import {
  cutterEdit,
  type DeviceStep,
  deviceName,
  matEdit,
  nextStep,
  onSeveralDevices,
  projectSteps,
  stepStateEdit,
  stepTitle,
  waitingFor,
} from "../../shared/document/steps.ts";
import { workWithoutValues } from "../../shared/document/without-values.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import { textOf } from "../../shared/i18n.ts";
import { solidParts } from "../../shared/solid/parts.ts";
import { plateSheets } from "../../shared/solid/sheets.ts";
import type { MarksPlacedNote } from "../project.ts";
import { inlineWork } from "../work/jobs.ts";
import {
  libraryOf,
  modulesHere,
  modulesIn,
  NO_VINYL,
} from "./material-help.ts";
import {
  definedOf,
  idsOf,
  layerHolding,
  namesOf,
  plateInput,
  plateNamed,
  shownPlate,
  showPlateIn,
  step,
} from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * A step in words, as the agent reads it, such as "step 1, the O1 prints": a step that
 * waits, or shares its plate with another device, is always on a device of xTool.
 */
function stepWords(each: DeviceStep): string {
  return `step ${each.at + 1}, the ${deviceName(each.device)} ${each.role}s`;
}

/** The step of the drawing that the agent names by its number, counted from 1; a DocumentError where it has none. */
function stepNumbered(
  document: Document,
  number: number | undefined,
): DeviceStep {
  const all = projectSteps(document);
  const chosen = number === undefined ? undefined : all[number - 1];
  if (!chosen) {
    throw new DocumentError(
      all.length === 0
        ? "The drawing has no step: nothing on it is made by a device."
        : `Give a step from 1 to ${all.length}, as list_steps numbers them.`,
    );
  }
  return chosen;
}

/**
 * Refuses a step whose material goes through steps before it that aren't done, unless
 * the user said in so many words that it goes all the same, which anyway quotes.
 */
function waitedFor(
  workspace: Workspace,
  all: readonly DeviceStep[],
  chosen: DeviceStep,
  anyway: string | undefined,
): void {
  const before = waitingFor(all, chosen);
  if (before.length === 0) {
    return;
  }
  if (anyway !== undefined && workspace.said?.(anyway)) {
    return;
  }
  throw new DocumentError(
    anyway === undefined
      ? `Step ${chosen.at + 1} takes the material after ${before.map(stepWords).join(" and ")}, which isn't done yet. Make that first: the user ticks it done in the bar of the steps once the device made it, or tells you, and set_step sets it. Only where the user says in so many words that step ${chosen.at + 1} goes first all the same, give those words as anyway.`
      : `The user didn't write "${anyway}" in the chat. Step ${chosen.at + 1} waits for ${before.map(stepWords).join(" and ")}, which isn't done yet.`,
  );
}

/** The steps as set_step returns them after a change. */
function stepsNow(document: Document): {
  readonly next: number | null;
  readonly steps: readonly {
    readonly step: number;
    readonly device: string | null;
    readonly does: string;
    readonly state: string;
  }[];
  readonly mat: string;
} {
  const all = projectSteps(document);
  const next = nextStep(all);
  return {
    next: next ? next.at + 1 : null,
    steps: all.map((each) => ({
      step: each.at + 1,
      device: deviceName(each.device) || null,
      does: each.role,
      state: each.state,
    })),
    mat: document.workflow?.mat ?? "adhesive-12",
  };
}

/** What open_in_xtool and open_step_in_xtool did about the alignment marks, as the agent reads it. */
function marksPlacedText(marks: MarksPlacedNote): string {
  return marks.result === "no-room"
    ? `No alignment marks: they don't fit on the plate beside the design, which has lines cut after the print. Move the design ${marks.by} mm further in and open it again, or cut around the print with cut_scan after printing.`
    : `${marks.again ? "The alignment marks moved with the design" : "Alignment marks were added"} (add_alignment_marks), as the plate's lines are cut after the print by the X1 or the C1: the O1 prints them beside the design and leaves the cut lines out. Tell the user so. After printing, align_to_marks lays the cut lines onto the print where it lies in the X1 or the C1, before their step opens.`;
}

/**
 * How many ids of its objects a plate lists among the others: the thousands of L made
 * list_plates 119 KB, more than an agent takes; list_plates with the plate lists all.
 */
export const LISTED_PLATE_OBJECTS = 200;

/**
 * A plate as list_plates gives it: counted from 1, with its name where it has one, x
 * and y of its top left corner on the canvas in mm, the ids of its objects and how
 * long a laser runs it, in seconds.
 */
function plateEntry(document: Document, plate: PlateSummary, all = false) {
  const artboard = plateArtboard(document, plate.at);
  const objects = plateObjects(document, plate.at);
  const cut = !all && objects.length > LISTED_PLATE_OBJECTS;
  const back = backOf(document, plate.at) ?? backAt(document, plate.at);
  const blank = back ? blankOf(document, back) : null;
  const sheet = plateSheets(document, solidParts(document)).get(plate.at);
  return {
    plate: plate.at + 1,
    ...(plate.name ? { name: plate.name } : {}),
    x: plateLeft(document, plate.at),
    y: plateTop(document, plate.at),
    width: artboard.width,
    height: artboard.height,
    ...(plate.machine ? { machine: plate.machine } : {}),
    ...(ownPlateMachine(document, plate.at) ? { own: true } : {}),
    ...(plate.side && back
      ? {
          side: plate.side,
          flip: back.flip,
          align: back.align,
          ...(blank ? { blank } : {}),
        }
      : {}),
    objects: cut ? objects.slice(0, LISTED_PLATE_OBJECTS) : objects,
    ...(cut
      ? {
          objectCount: objects.length,
          more: `the first ${LISTED_PLATE_OBJECTS} of ${objects.length} objects: list_plates with plate ${plate.at + 1} lists all`,
        }
      : {}),
    ...(sheet === undefined ? {} : { sheet }),
    ...(plate.seconds === null ? {} : { seconds: Math.round(plate.seconds) }),
  };
}

/**
 * A plate as a tool that changes the plates answers it: how many objects it holds, not
 * their ids, which list_plates gives; the ids of hundreds made each switch of the plate
 * 2 kB of an answer.
 */
function plateBrief(document: Document, plate: PlateSummary) {
  const { objects, ...entry } = plateEntry(document, plate, true);
  return { ...entry, objectCount: objects.length };
}

/**
 * A plate of two sides as set_plate_back gives it back: the front and the back plate,
 * counted from 1, where each lies, how the blank turns over and is found, the blank in
 * mm from the corner of the front's plate, the line that it turns over about, and the
 * front's parts as they lie on the back's plate turned over, by their boxes on the canvas.
 */
function backEntry(document: Document, front: number) {
  const back = backOf(document, front) as PlateBack;
  const blank = blankOf(document, back);
  const turned = turnedFront(document, back.plate);
  return {
    front: front + 1,
    back: back.plate + 1,
    flip: back.flip,
    align: back.align,
    blank,
    ...(back.blank ? {} : { margin: back.margin ?? DEFAULT_BLANK_MARGIN }),
    axis: blank ? axisOf(blank, back.flip) : null,
    backCorner: {
      x: plateLeft(document, back.plate),
      y: plateTop(document, back.plate),
    },
    turnedParts: (turned?.outlines ?? []).map((points) => {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return {
        x,
        y,
        width: Math.round((Math.max(...xs) - x) * 100) / 100,
        height: Math.round((Math.max(...ys) - y) * 100) / 100,
      };
    }),
  };
}

/** How far round a job, in mm, a holder that no area keeps free is looked at: the check finds exactly how near a part is. */
const HOLDER_REACH = 25;

/** The holders of the bed that no area keeps free and that lie near the box of an object of a job, by their numbers. */
function holdersNear(document: Document, ids: readonly Id[]): number[] {
  const jobs = ids.flatMap((id) => {
    const box = boxOf(document.objects[id] as DrawObject);
    return box ? [box] : [];
  });
  const holders = canvasBed(document)?.holders ?? [];
  return freeHolders(document).filter((number) => {
    const loop = (holders[number - 1] as BedShape)[0] as readonly Point[];
    const xs = loop.map(([x]) => x);
    const ys = loop.map(([, y]) => y);
    const [left, right] = [Math.min(...xs), Math.max(...xs)];
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    return jobs.some(
      ({ x, y, width, height }) =>
        x <= right + HOLDER_REACH &&
        x + width >= left - HOLDER_REACH &&
        y <= bottom + HOLDER_REACH &&
        y + height >= top - HOLDER_REACH,
    );
  });
}

/**
 * Refuses a job for xTool Studio while one of its parts lies on an area kept free or on a
 * holder that the photo of the bed found, such as a clamp, or nearer to it than the gap:
 * the user had to point at parts on the clamps time and again. A holder that the job
 * stays away from, and a part of another job, hold nothing up: 35 false holders along the
 * edge of the bed kept a sign in the middle of its board from xTool Studio.
 */
async function noPartsOnHolders(
  workspace: Workspace,
  ids: readonly Id[],
): Promise<void> {
  const document = workspace.history.document;
  const open = holdersNear(document, ids);
  // Without an area kept free or a holder near it, no part lies on one: the whole check,
  // seconds for a large drawing, has nothing to find.
  if (open.length === 0 && !Object.values(document.objects).some(isReserved)) {
    return;
  }
  // Each open holder as the area that would keep it free, only for this check.
  const kept =
    open.length === 0
      ? document
      : applyAll(
          document,
          keepHoldersFreeEdit(document, open, (document.layers[0] as Layer).id)
            .operations,
        ).document;
  const check = await (workspace.work ?? inlineWork).run("check", {
    document: leanDocument(kept),
    machines: workspace.machines?.() ?? [],
    gap: undefined,
    accepted: false,
  });
  // The objects of the job and their groups, as a part is named by the first of its group.
  const partOf = (id: Id) => (document.objects[id] as DrawObject).group ?? id;
  const job = new Set(ids.map(partOf));
  // The parts of the job on the areas of the drawing, and those on a holder that no area
  // keeps free yet: each place names the part first, then the area.
  const on = check.findings
    .filter(({ kind }) => kind === "reserved")
    .flatMap(({ places }) => places.map(({ ids }) => ids as [Id, Id]))
    .filter(([part]) => job.has(partOf(part)))
    .map(([part, area]) => ({
      name: (document.objects[part] as DrawObject).name,
      holder: document.objects[area]
        ? null
        : (kept.objects[area] as DrawObject).name.toLowerCase(),
    }));
  const held = on.filter(({ holder }) => holder !== null);
  if (held.length > 0) {
    throw new DocumentError(
      `The photo of the bed found holders that hold the material down, such as clamps, and parts lie on one or nearer to it than ${HOLDER_MARGIN + check.gap} mm: ${held.map(({ name, holder }) => `${name} on ${holder}`).join(", ")}. Keep the holders free with reserve_area and holders: true, then move those parts off, as nest_objects does, which lays no part there. Where the photo or the user says that one is no holder, such as the edge of the bed, take it away with set_material_zone and not_holders.`,
    );
  }
  if (on.length > 0) {
    throw new DocumentError(
      `Parts lie on an area kept free, such as a clamp, or nearer to it than ${check.gap} mm: ${[...new Set(on.map(({ name }) => name))].join(", ")}. Move them off first, as nest_objects does, and check_document again; where the user says it is right so, acknowledge_findings lets it stand.`,
    );
  }
}

/**
 * What the check calls an error on what goes to xTool Studio: the objects of a plate, or
 * these of them, such as one beyond the working area. Said with the answer that it is
 * open, before the user stands at the machine, where the check of the chat came only once
 * the agent was done. Nothing where the check finds none, or where they let it stand.
 */
async function beforeStart(
  workspace: Workspace,
  at: number,
  ids?: readonly string[],
): Promise<{ readonly beforeStart?: object }> {
  const plate = plateDocument(workspace.history.document, at);
  const { findings } = await (workspace.work ?? inlineWork).run("findings", {
    document: leanDocument(plate),
    machines: workspace.machines?.() ?? [],
    gap: undefined,
    cell: workspace.bedCell?.(),
  });
  const errors = findings.flatMap((finding) => {
    const about = finding.ids.filter((id) => !ids || ids.includes(id));
    const { kind, machine, process, material } = finding;
    return finding.severity === "error" && about.length > 0
      ? [
          {
            kind,
            ...definedOf({ machine, process, material }),
            objects: namesOf(plate, about),
          },
        ]
      : [];
  });
  return errors.length === 0
    ? {}
    : {
        beforeStart: {
          errors,
          say: "The check calls this an error on what just opened. Tell the user before they start the machine, fix it, or have them say that it is meant so, and open it again: check_document gives the places.",
        },
      };
}

/**
 * What open_in_xtool and open_step_in_xtool say where nothing opened, so that the agent
 * neither guesses why nor tries again by itself.
 */
const NOT_OPENED =
  "Nothing opened: the user cancelled a question of the window, such as where to save a drawing that has no file yet, or a message there told them why. Say so in one sentence, and call this again only once the user asks for it.";

/** What open_in_xtool, open_step_in_xtool and save_xtool_files say of layers without values. */
const WITHOUT_VALUES =
  "It hands nothing over while a layer that a laser runs has no power and speed, as xTool Studio would start there with 1 % at 20 mm/s: set_material gives them, else update_layer; where the user said in so many words that they set them in xTool Studio, give those words, quoted, as without_values.";

/** The words of the user that let a job go without values. */
const withoutValuesInput = z
  .string()
  .optional()
  .describe(
    "The user's own words that they set the power and the speed in xTool Studio themselves, quoted, where a layer has none",
  );

/**
 * Refuses a job for xTool Studio with work of a laser that has no power and speed, on a
 * machine by its id, unless the user said that they set them there, which `words`
 * quotes: it went out with 1 % at 20 mm/s before, and nobody heard of it. Whether the
 * user said so, for the window, which asks them otherwise.
 */
function valuesThere(
  workspace: Workspace,
  ids: readonly Id[] | undefined,
  machine: string | undefined,
  words: string | undefined,
): boolean {
  const document = workspace.history.document;
  const missing = workWithoutValues(
    document,
    ownWork(document, modulesHere(workspace), libraryOf(workspace)),
    ids,
    machine,
  );
  if (missing.length === 0) {
    return false;
  }
  if (words !== undefined && workspace.said?.(words)) {
    return true;
  }
  const { material } = document;
  throw new DocumentError(
    [
      `These layers have no power and speed, so xTool Studio would start there with 1 % at 20 mm/s, which hardly marks anything: ${missing.map((work) => `${work.name} (${work.process}, ${work.ids.length} object(s))`).join(", ")}.`,
      material
        ? `The drawing's material, ${material.name}, gave them none: set_material with it again gives each layer its values, where the library has them for the process; else ask the user for them and set them with update_layer and laser.`
        : "The drawing names no material: ask the user which one lies on the bed (list_materials has those of the library), and set_material gives each layer its values.",
      words === undefined
        ? "Only where the user says in so many words that they set them in xTool Studio, give those words as without_values."
        : `The user didn't write "${words}" in the chat.`,
    ].join(" "),
  );
}

/**
 * Refuses a job of a laser that would cut vinyl, which the check calls an error that
 * nobody lets stand: these objects, on a machine by its id.
 */
function noVinylOnLaser(
  document: Document,
  ids: readonly string[],
  machine: string | undefined,
): void {
  const vinyl = isLaserMachine(machine)
    ? ids.filter((id) => {
        const layer = layerHolding(document, id);
        const object = document.objects[id] as DrawObject;
        return (
          layer.visible &&
          cutsVinyl(layer) &&
          object.helper !== true &&
          (object.process ?? layer.process) !== "none"
        );
      })
    : [];
  if (vinyl.length > 0) {
    throw new DocumentError(
      `A laser would cut the vinyl ${namesOf(document, vinyl)}, so nothing was opened: ${NO_VINYL}`,
    );
  }
}

export const PLATE_TOOLS: readonly Tool[] = [
  tool({
    name: "list_plates",
    title: "List the plates",
    description:
      "Lists the plates of the drawing: sheets in rows of three on the canvas, the first the artboard itself, the second and third to its right, the fourth under the first, and so on, a space between them, each a job of its own for the laser and a file of its own for xTool Studio, each as large as the working area of its machine: the artboard's, or its own (set_plate_machine). An object lies on the plate under the middle of its box. Returns the plate that the window shows (shown), where the user looks and the tools work unless told otherwise, which show_plate changes; and each plate, counted from 1, with its name where the user or name_plate gave it one, x and y of its top left corner on the canvas in mm, where a place on that plate lies (x + 20 is 20 mm from its left edge), its width and height in mm, its machine (own true where it has one of its own), for a plate of two sides (set_plate_back) its side (front or back), how its blank turns over (flip), how it is found (align) and the blank in mm from the corner of the front's plate, the ids of its objects (the first 200 of a plate of more, with objectCount; with plate, that plate alone with all) and how long the laser runs it, in seconds, but for a plate that the O1 prints or the C1 cuts, whose time estimate_price gives.",
    input: {
      plate: plateInput
        .optional()
        .describe(
          "Only this plate, by its number counted from 1 or its name, with the ids of all its objects",
        ),
    },
    readOnly: true,
    run: (workspace, { plate }) => {
      const document = workspace.history.document;
      const plates = plateSummaries(document);
      const only =
        plate === undefined ? undefined : plateNamed(document, plate);
      return {
        shown: shownPlate(workspace) + 1,
        plates: plates
          .filter((each) => only === undefined || each.at === only)
          .map((each) => plateEntry(document, each, plate !== undefined)),
      };
    },
  }),
  tool({
    name: "show_plate",
    title: "Show a plate",
    description:
      "Shows a plate of the drawing, as the user's click on it in the bar of the plates does, so that the user watches where you work: the window glides to it and marks it, the phone too, and the photo of the bed moves under it, as the material for it lies in the laser. It becomes the plate that the tools take where they name none: capture_bed and the scans lay their photo under it, open_in_xtool opens it, render_preview shows it and add_icon puts its icon into its middle. Name the plate by its number, counted from 1, or by its name, as the user or name_plate gave it. Show a plate when the user asks for one, and on your own before you work on a plate other than the one shown, such as before you put parts on it, look at it, photograph its material or open it in xTool Studio; list_plates and get_document say which plate shows. A plate that the drawing doesn't take is refused with the plates that it does; add_plate adds one, and the drafts of variants are no plates. Returns the plate, with its name where it has one, x and y of its top left corner on the canvas in mm, how many objects it holds (objectCount; list_plates with the plate lists their ids) and how long the laser runs it, and how many plates the drawing takes.",
    input: {
      plate: plateInput.describe(
        "The plate: its number, counted from 1, or its name",
      ),
    },
    readOnly: false,
    run: (workspace, { plate }) => {
      if (!workspace.showPlate) {
        throw new DocumentError(
          "This client shows no plate: only the window of Promptline does.",
        );
      }
      const at = plateNamed(workspace.history.document, plate);
      showPlateIn(workspace, at);
      const document = workspace.history.document;
      return {
        ...plateBrief(document, plateSummaries(document)[at] as PlateSummary),
        plates: platesOf(document),
      };
    },
  }),
  tool({
    name: "set_laser_modules",
    title: "Choose the laser modules",
    description:
      "Chooses the module of the X1 that cuts, that scores and that engraves (areas and pictures), as a setting that holds for every project, as the user's settings sheet does: 55@co2 (CO2 of 55 W, which xTool Studio takes unless told), 20@blue (the diode of 20 W), 30@red (fiber of 30 W), 5@uv (UV of 5 W) or 60@red (MOPA of 60 W). The drawing takes it at once as one step: each layer of those processes runs on it, a module of a layer's own given up, with the values of the drawing's material for it where Promptline knows them (for the diode, those of xTool's own project of the X1 for plywood of 3 mm). Layers whose material has no values for the module keep theirs: kept names them, and you tell the user to check them in xTool Studio or with a test grid, or set them with update_layer. unsuited names the layers whose module xTool Studio recommends nothing for on the drawing's material, such as the fiber or the MOPA on plywood, or the diode on acrylic: tell the user, and offer the CO2 or another module. The files for xTool Studio name the module of each object; open_in_xtool opens the drawing in it again. Without any module, returns the modules as they are.",
    input: {
      cut: z.enum(LASER_MODULES).optional().describe("The module that cuts"),
      score: z
        .enum(LASER_MODULES)
        .optional()
        .describe("The module that scores"),
      engrave: z
        .enum(LASER_MODULES)
        .optional()
        .describe("The module that engraves areas and pictures"),
    },
    readOnly: false,
    run: (workspace, given) => {
      const changes = Object.fromEntries(
        Object.entries(given).filter(([, module]) => module !== undefined),
      ) as Partial<ProcessModules>;
      const kinds = MODULE_KINDS.filter((kind) => changes[kind] !== undefined);
      if (kinds.length === 0) {
        return {
          modules: modulesIn(workspace),
          layers: [],
          kept: [],
          unsuited: [],
        };
      }
      if (!workspace.modules) {
        throw new DocumentError(
          "The settings of the modules aren't available here.",
        );
      }
      const modules = workspace.modules.set(changes);
      const document = workspace.history.document;
      const made = modulesEdit(
        document,
        kinds,
        modulesOn(document.artboard, modules),
        libraryOf(workspace),
      );
      if (made.operations.length > 0) {
        step(workspace, made.label, made.operations);
      }
      const named = (id: string) => {
        const layer = document.layers.find((each) => each.id === id) as Layer;
        return { id, name: layer.name, process: layer.process };
      };
      return {
        modules,
        layers: made.layers.map(named),
        kept: made.kept.map(named),
        unsuited: made.unsuited.map(named),
      };
    },
  }),
  tool({
    name: "name_plate",
    title: "Name a plate",
    description: `Gives a plate, counted from 1, a name of its own besides its number, so that the user tells the plates apart, such as the material or the person it is for: the window shows it in the bar of the plates and over the plate as Plate 2 · Oak, the phone over the plate, and the files for xTool Studio carry it. Name a plate when the user asks, or when the plates differ in what they are for and the user would mix them up; an empty name takes the name away. At most ${MAX_PLATE_NAME} characters on one line. The name stays with its plate as nesting fills and empties the plates, and goes with a plate that is removed. Returns the names of all the plates, "" for a plate without one.`,
    input: {
      plate: plateInput.describe(
        "The plate, by its number counted from 1 or the name that it has",
      ),
      name: z
        .string()
        .max(MAX_PLATE_NAME * 2)
        .describe(
          `The name, at most ${MAX_PLATE_NAME} characters; "" takes it away`,
        ),
    },
    readOnly: false,
    run: (workspace, { plate, name }) => {
      const document = workspace.history.document;
      const plates = platesOf(document);
      const edit = namePlateEdit(document, plateNamed(document, plate), name);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const after = workspace.history.document;
      return {
        names: Array.from({ length: plates }, (_, at) =>
          plateNameOf(after, at),
        ),
      };
    },
  }),
  tool({
    name: "add_plate",
    title: "Add a plate",
    description:
      "Adds an empty plate after the last one, in its row of three or at the start of the next row (list_plates gives where each lies), for parts that don't fit onto the others; nest_objects adds the plates that it fills by itself. Not while the drawing has variants, whose drafts lie where the plates would. Returns how many plates the drawing takes.",
    input: {},
    readOnly: false,
    run: (workspace) => {
      const edit = addPlateEdit(workspace.history.document);
      if (!edit) {
        throw new DocumentError(
          "No plate can be added: the drawing takes the most plates already, or has variants, whose drafts lie where a plate would.",
        );
      }
      step(workspace, edit.label, edit.operations);
      return { plates: platesOf(workspace.history.document) };
    },
  }),
  tool({
    name: "remove_plate",
    title: "Remove an empty plate",
    description:
      "Removes an empty plate, counted from 1; the plates after it move one place to the left with what lies on them. A plate that holds objects stays: move or delete them first. Returns how many plates the drawing takes.",
    input: {
      plate: plateInput.describe(
        "The plate, by its number counted from 1 or its name",
      ),
    },
    readOnly: false,
    run: (workspace, { plate }) => {
      const { document } = workspace.history;
      const at = plateNamed(document, plate);
      const edit = removePlateEdit(document, at);
      if (!edit) {
        throw new DocumentError(
          `Plate ${at + 1} can't be removed: only an empty plate of a drawing of several goes.`,
        );
      }
      step(workspace, edit.label, edit.operations);
      return { plates: platesOf(workspace.history.document) };
    },
  }),
  tool({
    name: "set_plate_machine",
    title: "Make a plate on another machine",
    description:
      "Makes a plate after the first on a machine of its own, as each plate is a job of its own: x1 (the X1, 615 × 320 mm), c1 (the C1, 304.8 × 304.8 mm), o1 (the O1, 330 × 420 mm) or o1-small (the O1 on its small board, 330 × 122 mm); \"\" makes it on the artboard's machine again, which set_artboard chooses and which every plate without one of its own follows, the first plate always. So one project holds the parts that the X1 cuts and the prints of the O1 together, such as a box of wood and its printed lid. The plate takes the working area of its machine: the check, the processes that it offers, the nesting, the file for xTool Studio and open_in_xtool go by it, and the window shows it so. Where a machine makes the places of the plates larger or smaller, every plate moves with what lies on it, as one step; the photo of the bed under the plate goes where it came from another device. A back is made on its front's machine, which you choose instead; the O1 engraves no plate of two sides. Use it when the user wants parts of one project on another machine, rather than a second project. Returns the plates, each with its machine, its size and how many objects it holds (objectCount; list_plates lists their ids).",
    input: {
      plate: plateInput.describe(
        "The plate: its number, counted from 1, or its name",
      ),
      machine: z
        .enum(["", ...PLATE_MACHINES])
        .describe(
          'The machine: x1, c1, o1 or o1-small; "" for the artboard\'s',
        ),
    },
    readOnly: false,
    run: (workspace, { plate, machine }) => {
      const at = plateNamed(workspace.history.document, plate);
      const edit = plateMachineEdit(workspace.history.document, at, machine);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const document = workspace.history.document;
      return {
        changed: edit !== null,
        plates: plateSummaries(document).map((each) =>
          plateBrief(document, each),
        ),
      };
    },
  }),
  tool({
    name: "set_plate_back",
    title: "Engrave a plate on both sides",
    description: `Engraves a plate on both sides, as two jobs, such as a puzzle box with pictures on both faces of its parts: the plate holds the front, and a new plate right after it the back, made on the same machine, which you then draw the back onto with the usual tools. The window shows on the back's plate the front turned over, its blank, the line that it turns over about and the outlines of its parts, as the back lies in the laser once turned, so put each engraving of the back onto the outline of its part there; turnedParts gives their boxes on the canvas. The front's job engraves and scores the front and finds the blank: with align jig it cuts the blank out of the sheet last, and the sheet, which stays where it lies, holds the blank turned over in its hole; with frame it scores four corners round the blank onto what it lies on. The back's job engraves the back and cuts the front's parts out, turned over, as they can only come out once both sides are done; never draw them again on the back. The blank is the box of what the front makes with a margin round it (5 mm unless given), or the one given, in mm from the corner of the front's plate. flip sideways turns it about its upright middle line (left becomes right), upside-down about its level one. The file for xTool Studio and open_in_xtool give the two jobs as two plates in their order, and make_assembly_guide puts a step to turn the blank over at its start. The check warns of engravings of the back off the blank. Called again for a plate of two sides, it changes how it turns over, how it is found or its blank; remove makes it a plate of one side again, its back's plate going where it is empty. Refused on the O1, which turns nothing over, on the C1 with a jig, whose blade cuts no blank to hold, for a plate that is a back itself, and while the drawing has variants. Returns the front and the back plate, the blank, the axis, the corner of the back's plate and the front's parts there turned over.`,
    input: {
      plate: plateInput.describe(
        "The plate of the front: its number, counted from 1, or its name",
      ),
      flip: z
        .enum(SIDE_FLIPS)
        .optional()
        .describe(
          "How the blank turns over: sideways (about its upright middle line, which the user does unless told) or upside-down",
        ),
      align: z
        .enum(SIDE_ALIGNS)
        .optional()
        .describe(
          "How the back's job finds the blank: jig (the front's job cuts the blank out last and the sheet holds it, unless given, but on the C1) or frame (it scores four corners round it, the C1's)",
        ),
      margin: z
        .number()
        .min(0)
        .max(MAX_BLANK_MARGIN)
        .optional()
        .describe(
          "The margin round what the front makes, in mm, 5 unless given",
        ),
      blank: z
        .object({
          x: z.number().min(0),
          y: z.number().min(0),
          width: z.number().positive(),
          height: z.number().positive(),
        })
        .nullable()
        .optional()
        .describe(
          "The blank in mm from the corner of the front's plate, such as a board of its own size; null for the box of what the front makes again",
        ),
      remove: z
        .boolean()
        .optional()
        .describe(
          "Makes the plate one of one side again; its back's plate goes where it is empty",
        ),
    },
    readOnly: false,
    run: (workspace, { plate, remove, ...wish }) => {
      const document = workspace.history.document;
      const at = plateNamed(document, plate);
      if (remove) {
        const edit = oneSideEdit(document, at);
        if (!edit) {
          throw new DocumentError(
            backAt(document, at)
              ? `Plate ${at + 1} is the back of plate ${at}: give the front, plate ${at}.`
              : `Plate ${at + 1} has one side already.`,
          );
        }
        step(workspace, edit.label, edit.operations);
        return { plates: platesOf(workspace.history.document) };
      }
      const edit = backEdit(document, at, wish);
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      const after = workspace.history.document;
      if (blankOf(after, backOf(after, at) as PlateBack) === null) {
        return {
          ...backEntry(after, at),
          note: "The front makes nothing yet, so the blank follows once it does: draw the front, or give the blank.",
        };
      }
      return backEntry(after, at);
    },
  }),
  tool({
    name: "open_in_xtool",
    title: "Open a plate in xTool Studio",
    description:
      'Opens the drawing in xTool Studio, where the user starts the laser: one plate at a time, the one that the window shows unless another is named, as each is a job of its own; for the next plate, open it after the user lasered this one. With ids, only those objects open, such as one part of a job, named after the first of them; they lie on one plate, on layers that show. The file goes beside the project, named as it is; a project without a file asks the user first where to save it, and opens nothing where they cancel. The same design opens its file again, as xTool Studio or the user left it. A changed one goes into a new file, such as "Box (2)", which opens in a new tab, as xTool Studio never reads a file again that it has open; then tell the user, once, that they may close the tab of the state before: note says which. On a plate of the O1 whose print has lines cut after it by the X1 or the C1 (a layer that cuts or scores, or the contour of a sticker), it first adds the three alignment marks of add_alignment_marks as one step, which the O1 prints and align_to_marks finds after; marks says so. Promptline sends no job to the machine itself. It opens nothing while a part of it lies on a holder that the photo of the bed found, such as a clamp, or on an area kept free, or nearer to either than the gap, or where a laser would cut vinyl. ' +
      `${WITHOUT_VALUES} Returns whether xTool Studio opened it, which plate, the tab of xTool Studio that shows it, a note where it is a new tab beside the one before, and beforeStart: the errors of the check on it, to tell the user before they start.`,
    input: {
      plate: plateInput
        .optional()
        .describe(
          "The plate, by its number counted from 1 or its name; the one that the window shows unless given",
        ),
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "Only these objects, groups or layers of one plate, such as a part of a job, which opens on the plate that they lie on",
        ),
      print: z
        .number()
        .int()
        .min(1)
        .max(8)
        .optional()
        .describe(
          'On a plate of the O1 whose pictures have print passes (list_print_passes): only this print, counted from 1, each a project of its own on the same place, named as "Box – Print 2 (White)", its inks set so that the user changes nothing in xTool Studio; without it every print opens, each in a tab of its own, in the order they print. On a plate that several devices make, each print is a step of its own, which open_step_in_xtool opens',
        ),
      without_values: withoutValuesInput,
    },
    readOnly: false,
    run: async (
      workspace,
      { plate, ids: refs, print, without_values: words },
    ) => {
      const open = workspace.openInXtool;
      if (!open) {
        throw new DocumentError(
          "This client opens nothing in xTool Studio: only the window of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const plates = platesOf(document);
      const ids = refs && idsOf(document, refs);
      const hidden = (ids ?? []).filter(
        (id) => !layerHolding(document, id).visible,
      );
      if (hidden.length > 0) {
        throw new DocumentError(
          `${namesOf(document, hidden)} lie(s) on a hidden layer, which xTool Studio doesn't get: show the layer first with update_layer and visible true, or leave them out.`,
        );
      }
      const lying = [
        ...new Set((ids ?? []).map((id) => plateOf(document, id))),
      ];
      const named =
        plate === undefined ? undefined : plateNamed(document, plate);
      if (
        lying.length > 1 ||
        (named !== undefined && ids && lying[0] !== named)
      ) {
        throw new DocumentError(
          `The objects lie on plate(s) ${lying.map((at) => at + 1).join(", ")}: each plate is a job of its own, so open the objects of one plate at a time, and name no other plate with them.`,
        );
      }
      const at = lying[0] ?? named ?? shownPlate(workspace);
      // A plate that several devices make opens step by step, each on its device.
      const made = projectSteps(document).filter((each) => each.plate === at);
      if (!ids && new Set(made.map((each) => each.device)).size > 1) {
        throw new DocumentError(
          `Plate ${at + 1} is made on several devices: ${made.map(stepWords).join(", then ")}. Open each step on its own with open_step_in_xtool, the first first; list_steps names them.`,
        );
      }
      const job = ids ?? plateObjects(document, at);
      const machine = machineOf(
        plateArtboard(document, at),
        workspace.machines?.(),
      )?.id;
      noVinylOnLaser(document, job, machine);
      const anyway = valuesThere(workspace, job, machine, words);
      await noPartsOnHolders(workspace, job);
      showPlateIn(workspace, at);
      const [went, wrong] = await Promise.all([
        open(at, ids, print === undefined ? undefined : print - 1, anyway),
        beforeStart(workspace, at, ids),
      ]);
      return {
        opened: went !== null,
        plate: at + 1,
        plates,
        ...(ids ? { objects: ids.length } : {}),
        ...(print ? { print } : {}),
        ...(went ? { tab: went.tab } : {}),
        ...(went?.tabs ? { tabs: went.tabs } : {}),
        ...(went ? wrong : { why: NOT_OPENED }),
        ...(went?.earlier
          ? {
              note: `xTool Studio only brings the tab of a file that it has open to the front, as it was, so this state went into a new file, which opened in a new tab, "${went.tab}". Tell the user once that the new state is in the tab "${went.tab}", and that they may close the tab "${went.earlier}" with the state before, where it is still open.`,
            }
          : {}),
        ...(went?.marks ? { marks: marksPlacedText(went.marks) } : {}),
      };
    },
  }),
  // A project made on several devices, step by step
  // (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
  tool({
    name: "list_steps",
    title: "List the steps of a project on several devices",
    description:
      "Lists the steps of the drawing in the order that the user makes them, as the bar of the steps in the window shows them: plate by plate, on each plate first what the O1 prints, then what the X1 or the C1 cuts of the same material. Each layer goes to its device by its process: on a plate of the O1, what it engraves or prints and cuts the O1 prints, and what it cuts or scores the plate's cutter cuts, the X1 unless set_step names the C1; on a plate of the X1 or the C1, what it prints and cuts the O1 prints first. Each step is one job of xTool Studio on one device, which open_step_in_xtool opens, with its state: open, opened (in xTool Studio) or done, which the user ticks once the device made it, or set_step sets. Returns whether the drawing takes several devices, the step that comes next, each step (its number, its title as the bar shows it, plate, device, what it does, how many objects, its state, the step whose material it takes after, and of a print how high its ink stands in mm), the mat of the C1, and the offset kept for each pair of devices (measure_device_offset).",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const document = workspace.history.document;
      const all = projectSteps(document);
      const offsets = workspace.deviceOffsets?.get() ?? {};
      const next = nextStep(all);
      return {
        severalDevices: onSeveralDevices(all),
        next: next ? next.at + 1 : null,
        steps: all.map((each) => ({
          step: each.at + 1,
          plate: each.plate + 1,
          device: deviceName(each.device) || null,
          machine: each.device || null,
          does: each.role,
          objects: each.ids.length,
          state: each.state,
          ...(each.after === undefined ? {} : { after: each.after + 1 }),
          // Its name as the bar of the steps shows it, with its pass and its plate.
          title: stepTitle(textOf("en"), each, document),
          ...(each.height === undefined ? {} : { printHeight: each.height }),
        })),
        mat: document.workflow?.mat ?? "adhesive-12",
        offsets: OFFSET_PAIRS.map((pair) => ({
          pair,
          devices: pairName(pair),
          offset: offsetFor(offsets, pair),
        })),
      };
    },
  }),
  tool({
    name: "set_step",
    title: "Set a step of a project on several devices",
    description:
      "Sets what the bar of the steps sets in the window, all of a call as one step of the history, or nothing where any of it is refused: how far the user got with a step (state open, opened or done), the device that cuts what the O1 printed on the step's plate (cutter x1 or c1; only on a plate of the O1), and the mat of the C1 that it cuts on (mat adhesive-12, which holds material up to 3 mm, or electrostatic, up to 2 mm; no step needed). A step goes opened or done only after the steps before it on the same material are done, as the O1 prints before the X1 cuts the print out; where the user said in so many words that it is done all the same, give those words, quoted, as anyway. Returns the steps after it, as list_steps does.",
    input: {
      step: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("The step, counted from 1, as list_steps numbers it"),
      state: z.enum(["open", "opened", "done"]).optional(),
      cutter: z
        .enum(STEP_CUTTERS)
        .optional()
        .describe(
          "The device that cuts what the O1 printed on the step's plate",
        ),
      mat: z.enum(C1_MATS).optional().describe("The mat of the C1"),
      anyway: z
        .string()
        .optional()
        .describe(
          "The user's own words that a step is opened or done before the steps before it, quoted",
        ),
    },
    readOnly: false,
    run: (workspace, { step: number, state, cutter, mat, anyway }) => {
      if (state === undefined && cutter === undefined && mat === undefined) {
        throw new DocumentError(
          "Give a state, a cutter or a mat: set_step changes nothing else.",
        );
      }
      // Each change on the drawing after those before it, and none of them made where one
      // is refused.
      let document = workspace.history.document;
      const edits: Exclude<ReturnType<typeof matEdit>, null>[] = [];
      const make = (edit: ReturnType<typeof matEdit>) => {
        if (edit) {
          document = applyAll(document, edit.operations).document;
          edits.push(edit);
        }
      };
      if (mat !== undefined) {
        make(matEdit(document, mat));
      }
      if (state !== undefined || cutter !== undefined) {
        const chosen = stepNumbered(document, number);
        if (cutter !== undefined) {
          const machine = plateArtboard(document, chosen.plate).machine;
          if (!isO1(machine) || machine === "o1-rotary") {
            throw new DocumentError(
              `Plate ${chosen.plate + 1} is no plate of the O1 on its board, so the plate's own machine makes what it holds: a cutter goes only with a print of the O1. set_plate_machine makes it a plate of the O1.`,
            );
          }
          make(cutterEdit(document, chosen.plate, cutter));
        }
        if (state !== undefined) {
          // The same step after a new cutter, which names it anew in its place.
          const all = projectSteps(document);
          const now = all[chosen.at] as DeviceStep;
          if (state !== "open") {
            waitedFor(workspace, all, now, anyway);
          }
          make(stepStateEdit(document, now, state));
        }
      }
      // Named after the last, as how far the user got says the most.
      const last = edits.at(-1);
      if (last) {
        step(
          workspace,
          last.label,
          edits.flatMap((edit) => edit.operations),
        );
      }
      return stepsNow(workspace.history.document);
    },
  }),
  tool({
    name: "open_step_in_xtool",
    title: "Open a step in xTool Studio",
    description:
      "Opens one step of a project made on several devices in xTool Studio, as its button on the bar of the steps does: only the objects of that step, on the working area of its device, such as the print of the O1 alone, then the cut of the X1 alone, which the offset kept for the pair of devices moves (measure_device_offset), so that the cut lands on the print. It marks the step opened. It refuses a step whose material goes through a step before it that isn't done, as the X1 cuts out what the O1 printed only once it is printed: the user ticks the step before done in the window, or says so and set_step sets it; where the user said in so many words that it opens all the same, give those words, quoted, as anyway. The file goes beside the project, named after the plate and the step; Promptline starts no job, the user starts it in xTool Studio. " +
      `${WITHOUT_VALUES} Returns whether it opened, the step, its device, the tab of xTool Studio that shows it, a note where it is a new tab beside the one of the state before, and beforeStart, as open_in_xtool does.`,
    input: {
      step: z
        .number()
        .int()
        .min(1)
        .describe("The step, counted from 1, as list_steps numbers it"),
      anyway: z
        .string()
        .optional()
        .describe(
          "The user's own words that the step opens before the steps before it, quoted",
        ),
      without_values: withoutValuesInput,
    },
    readOnly: false,
    run: async (workspace, { step: number, anyway, without_values: words }) => {
      const open = workspace.openStep;
      if (!open) {
        throw new DocumentError(
          "This client opens nothing in xTool Studio: only the window of Promptline does.",
        );
      }
      const document = workspace.history.document;
      const chosen = stepNumbered(document, number);
      if (!chosen.device) {
        throw new DocumentError(
          `Plate ${chosen.plate + 1} names no machine, so step ${number} goes to no device: set_plate_machine names one.`,
        );
      }
      waitedFor(workspace, projectSteps(document), chosen, anyway);
      noVinylOnLaser(document, chosen.ids, chosen.device);
      const valueless = valuesThere(
        workspace,
        chosen.ids,
        chosen.device,
        words,
      );
      await noPartsOnHolders(workspace, chosen.ids);
      showPlateIn(workspace, chosen.plate);
      const [went, wrong] = await Promise.all([
        open(chosen.key, valueless),
        beforeStart(workspace, chosen.plate, chosen.ids),
      ]);
      return {
        opened: went !== null,
        step: number,
        device: deviceName(chosen.device) || chosen.device,
        ...(went ? { tab: went.tab, ...wrong } : { why: NOT_OPENED }),
        ...(went?.earlier
          ? {
              note: `This state of the step went into a new file, which opened in a new tab of xTool Studio, "${went.tab}". Tell the user once that it is in the tab "${went.tab}", and that they may close the tab "${went.earlier}" with the state before.`,
            }
          : {}),
        ...(went?.marks ? { marks: marksPlacedText(went.marks) } : {}),
      };
    },
  }),
  tool({
    name: "measure_device_offset",
    title: "Measure the offset between two devices",
    description:
      'Measures once where the X1 or the C1 cuts a print of the O1, as the sheet Offset between Devices does, and keeps it for the pair (o1>x1 or o1>c1), so that the jobs of the second device after a print move by it. The test has three parts, one call each: open "print" opens in xTool Studio what the O1 prints on paper or card on its large board, two scales of 29 numbered line groups, in X and in Y, and three crosses; open "cut" opens what the second device makes once the user laid the print into it as they lay their prints, a line beside each printed one, each group at an offset of its own, and a cross on each printed cross, moved by the offset kept already; then the user tells the numbers of the line groups with the greatest overlap, in X and in Y, which groupX and groupY take, each an integer between 1 and 29, and the offset kept becomes what they say. A group at the end means the offset may be larger still: make the test again, which starts from the offset kept and makes it finer. forget forgets the pair\'s offset. Without any of them, it says the offset kept. Promptline starts no job and contacts no device. Returns the pair, the offset kept in mm and what was opened or read.',
    input: {
      pair: z.enum(OFFSET_PAIRS),
      open: z
        .enum(["print", "cut"])
        .optional()
        .describe("The part of the test to open in xTool Studio"),
      groupX: z.number().int().min(1).max(GROUPS).optional(),
      groupY: z.number().int().min(1).max(GROUPS).optional(),
      forget: z.boolean().optional(),
    },
    readOnly: false,
    run: async (workspace, { pair, open, groupX, groupY, forget }) => {
      const offsets = workspace.deviceOffsets;
      if (!offsets) {
        throw new DocumentError(
          "This client keeps no offset between devices: only the window of Promptline does.",
        );
      }
      const asked = [
        open !== undefined,
        groupX !== undefined || groupY !== undefined,
        forget === true,
      ].filter(Boolean).length;
      if (asked > 1) {
        throw new DocumentError(
          "Open a part of the test, read its groups, or forget the offset, one at a time.",
        );
      }
      if (open) {
        if (!workspace.openOffsetTest) {
          throw new DocumentError(
            "This client opens nothing in xTool Studio: only the window of Promptline does.",
          );
        }
        const went = await workspace.openOffsetTest(pair, open);
        if ("refused" in went) {
          throw new DocumentError(
            `xTool Studio didn't open the test: ${went.refused}`,
          );
        }
        return {
          pair,
          offset: offsetFor(offsets.get(), pair),
          opened: open,
          file: went.file,
        };
      }
      if (forget) {
        offsets.set(offsetsWith(offsets.get(), pair, null));
        return { pair, offset: null, forgotten: true };
      }
      if (groupX !== undefined || groupY !== undefined) {
        if (groupX === undefined || groupY === undefined) {
          throw new DocumentError(
            "Give the group of greatest overlap in X and in Y both, as the user read them off the test.",
          );
        }
        const reading = offsetReading(
          groupX,
          groupY,
          offsetFor(offsets.get(), pair),
        ) as NonNullable<ReturnType<typeof offsetReading>>;
        offsets.set(offsetsWith(offsets.get(), pair, reading.offset));
        return {
          pair,
          offset: reading.offset,
          ...(reading.edge
            ? {
                note: "A group at the end matched, so the offset may be larger still: make the test again, which starts from the offset kept.",
              }
            : {}),
        };
      }
      return { pair, offset: offsetFor(offsets.get(), pair) };
    },
  }),
];

export const XTOOL_FILE_TOOLS: readonly Tool[] = [
  tool({
    name: "save_xtool_files",
    title: "Save the files for xTool Studio",
    description: `Saves the drawing for xTool Studio, a file for each plate that holds something, in a folder that the user chooses in a dialog, and shows it. ${WITHOUT_VALUES} Returns how many files were saved, or that the user cancelled.`,
    input: { without_values: withoutValuesInput },
    readOnly: true,
    run: async (workspace, { without_values: words }) => {
      if (!workspace.saveXtool) {
        throw new DocumentError(
          "This client saves no files for xTool Studio: only the window of Promptline does.",
        );
      }
      const document = workspace.history.document;
      // Plate by plate, as each may be made on a machine of its own.
      const said = Array.from({ length: platesOf(document) }, (_, at) =>
        valuesThere(
          workspace,
          plateObjects(document, at),
          machineOf(plateArtboard(document, at), workspace.machines?.())?.id,
          words,
        ),
      ).some(Boolean);
      const saved = await workspace.saveXtool(said);
      return saved === null ? { cancelled: true } : { saved };
    },
  }),
];
