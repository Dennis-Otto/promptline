/**
 * The tools for how the user's jobs came out: what a material's values are proven for,
 * what the user says of a job, and the values that the material takes from it.
 */

import { z } from "zod";
import {
  chosenMaterial,
  MATERIAL_PROCESSES,
  type MaterialProcess,
} from "../../shared/document/material-library.ts";
import {
  DEFAULT_MODULE,
  LASER_MODULES,
  type Laser,
} from "../../shared/document/materials.ts";
import { DocumentError } from "../../shared/document/model.ts";
import type { Run } from "../../shared/orders/book.ts";
import {
  doneText,
  jobDevice,
  jobValues,
  valuesText,
  type WorkValues,
} from "../../shared/orders/job-values.ts";
import { lastRan } from "../../shared/orders/runs.ts";
import { drawingEdit } from "../../shared/results/keep.ts";
import { worksToTell } from "../../shared/results/page.ts";
import {
  type Kept,
  MAX_RESULT_NOTE,
  VERDICTS,
} from "../../shared/results/result.ts";
import { TOLD_WORKS, toldWork } from "../../shared/results/tried.ts";
import type { ResultBook } from "../results/result-book.ts";
import {
  laserInput,
  libraryOf,
  materialById,
  materialFor,
  modulesHere,
} from "./material-help.ts";
import { outcomeEntry, provenEntries, resultEntry } from "./result-entry.ts";
import { step } from "./tool-help.ts";
import { askToDelete, type Tool, tool, type Workspace } from "./workspace.ts";

/** How many results an answer lists unless told. */
const LISTED = 20;

/** The results of the app; a DocumentError for a client without them. */
function resultsOf(workspace: Workspace): ResultBook {
  if (!workspace.results) {
    throw new DocumentError("This client keeps no results.");
  }
  return workspace.results.book;
}

/** The run that an answer is about: the one named, or the one that ran last of the order named or of the project that shows; undefined for none. */
function runOf(
  workspace: Workspace,
  order: string | undefined,
  run: string | undefined,
): Run | undefined {
  const orders = workspace.orders;
  if (!orders) {
    return undefined;
  }
  const of =
    order === undefined
      ? orders.book.orderOf(orders.projectFile())
      : orders.book.find(order);
  const found =
    of && (run ? of.runs.find(({ id }) => id === run) : lastRan(of));
  if (!found && (order !== undefined || run !== undefined)) {
    throw new DocumentError(
      "No file of this order ran yet, or it has no such file: get_order names them, and mark_run says that one ran.",
    );
  }
  return found;
}

export const RESULT_TOOLS: readonly Tool[] = [
  tool({
    name: "list_results",
    title: "List how jobs came out",
    description:
      "How the user's jobs came out on a material, the newest first: the values that ran, the verdict (weak: too little, such as too light or not cut through; good; strong: too much, such as too dark or burnt edges), the note, and what the material took from it. proven has for each process the values that came out good last: prefer them to the standard values of a material and to a guess, and say so. Without material, those of the drawing's.",
    input: {
      material: z
        .string()
        .optional()
        .describe("The id of a material, as list_materials names it"),
      limit: z.number().int().min(1).max(200).default(LISTED),
    },
    readOnly: true,
    run: (workspace, { material, limit }) => {
      const book = resultsOf(workspace);
      const { id, name } = materialFor(workspace, material);
      const results = book.list(id);
      return {
        material: id,
        name: name.en,
        count: results.length,
        proven: provenEntries(results),
        results: results.slice(0, limit).map((each) => resultEntry(each)),
      };
    },
  }),
  tool({
    name: "add_result",
    title: "Keep how a job came out",
    description:
      "Keeps how a job came out, as the user says it: weak for too little (too light, not cut through, too pale), good, or strong for too much (too dark, burnt edges). It is of the file that ran last for the order of the project that shows, or of order and run; without one, of the drawing and its values; with values, of those that the user names. process says which of them the user means, which only good can do without. The answer has a suggestion for the next time by rules of thumb, with the reason: tell the user the values before and after and ask; nothing changes until keep_values. Where materialTestTellsMore stands, offer make_material_test.",
    input: {
      verdict: z.enum(VERDICTS),
      process: z
        .enum(TOLD_WORKS)
        .optional()
        .describe(
          "What the user speaks of: the cut, the scored lines, the engraving or the print",
        ),
      order: z
        .string()
        .max(80)
        .optional()
        .describe("The number of an order, whose file ran"),
      run: z
        .string()
        .max(80)
        .optional()
        .describe("The id of the file that ran, as get_order names it"),
      material: z
        .string()
        .optional()
        .describe(
          "The id of the material; else the one of the file that ran, or the drawing's",
        ),
      values: z
        .object({
          process: z.enum(MATERIAL_PROCESSES),
          module: z.enum(LASER_MODULES).default(DEFAULT_MODULE),
          laser: laserInput,
        })
        .optional()
        .describe("The values that ran, where the user names them"),
      note: z.string().max(MAX_RESULT_NOTE).default(""),
    },
    readOnly: false,
    run: (
      workspace,
      { verdict, process, order, run, values, note, ...asked },
    ) => {
      const results = resultsOf(workspace);
      const { document } = workspace.history;
      const of = values ? undefined : runOf(workspace, order, run);
      const chosen = chosenMaterial(document, libraryOf(workspace));
      const material = asked.material
        ? materialById(workspace, asked.material)
        : (of?.material ?? chosen);
      if (!material) {
        throw new DocumentError(
          "Nobody said which material it was: ask the user, and name it with material.",
        );
      }
      const device = values ? "X1" : (of?.device ?? jobDevice(document));
      const works: WorkValues[] = values
        ? [
            {
              layer: "",
              process: values.process satisfies MaterialProcess,
              module: values.module,
              laser: values.laser as Laser,
            },
          ]
        : worksToTell(
            of?.values ?? jobValues(document, modulesHere(workspace)),
          );
      const told = works.filter(
        (work) => !process || toldWork(work, device) === process,
      );
      if (told.length === 0) {
        throw new DocumentError(
          `That job has no such work: it has ${works.map((work) => doneText(work, device, "en")).join(", ") || "none that anybody knows the values of"}.`,
        );
      }
      if (told.length > 1 && verdict !== "good") {
        throw new DocumentError(
          `Several works ran, each with values of its own: ${told.map((work) => `${doneText(work, device, "en")} (${work.layer}: ${valuesText(work, "en")})`).join("; ")}. Ask the user which one they mean and name its process${process ? ", or its values" : ""}.`,
        );
      }
      const outcomes = results.add({
        material: {
          id: material.id,
          name:
            typeof material.name === "string"
              ? material.name
              : material.name.en,
        },
        device,
        note,
        ...(of ? { run: of.id } : {}),
        answers: told.map((work) => ({ work, verdict, next: false })),
      });
      return { results: outcomes.map(outcomeEntry) };
    },
  }),
  tool({
    name: "keep_values",
    title: "Take the suggested values for next time",
    description:
      "Gives the material the values that a result of add_result suggests, or, of a good one, those that ran, as its standard values for that process and module, or in the user's preset whose values ran. Only once the user agreed to these values. With drawing: true, the layers of the open drawing that have the values of that job take the new ones too, in one step that undo takes back; only where the user wants that as well.",
    input: {
      result: z.string().max(80).describe("The id of the result"),
      drawing: z.boolean().default(false),
    },
    readOnly: false,
    run: (workspace, { result: id, drawing }) => {
      const results = resultsOf(workspace);
      const { suggestion } = results.outcome(results.find(id));
      const c1 = suggestion?.c1;
      // The blade of the C1: no material keeps its pressure, the drawing alone takes it.
      const result = c1 ? results.find(id) : results.keep(id).result;
      const edit = drawing
        ? drawingEdit(
            workspace.history.document,
            [
              {
                result,
                next: c1 ? { c1 } : { laser: (result.kept as Kept).laser },
              },
            ],
            modulesHere(workspace),
          )
        : null;
      if (c1 && !edit) {
        throw new DocumentError(
          "A material keeps only values of the laser. With drawing: true, the layers of the drawing that ran with the tool take the new pressure; it has none.",
        );
      }
      if (edit) {
        step(workspace, edit.label, edit.operations);
      }
      return {
        ...resultEntry(result),
        ...(drawing ? { drawingLayers: edit?.operations.length ?? 0 } : {}),
      };
    },
  }),
  tool({
    name: "delete_result",
    title: "Delete a result",
    description:
      "Deletes one result of list_results, such as one said by mistake, for good, once the user agreed in a window. The values of the material stay as they are.",
    input: { result: z.string().max(80).describe("The id of the result") },
    readOnly: false,
    run: async (workspace, { result }) => {
      const results = resultsOf(workspace);
      const { id, material, at } = results.find(result);
      await askToDelete(workspace, `${material.name}, ${at.slice(0, 10)}`);
      results.remove(id);
      return { deleted: id };
    },
  }),
];
