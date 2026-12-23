/**
 * The tools that test a material and set the kerf of a fit.
 */

import { z } from "zod";
import { kerfOfMaterial, kerfPlan } from "../../shared/document/kerf-apply.ts";
import {
  kerfTestEdit,
  materialKerfTest,
} from "../../shared/document/kerf-test.ts";
import { chosenMaterial } from "../../shared/document/material-library.ts";
import {
  LASER_MODULES,
  type Material,
  materialKerf,
} from "../../shared/document/materials.ts";
import { DocumentError, MAX_KERF } from "../../shared/document/model.ts";
import {
  MAX_TEST_SIDE,
  materialGrid,
  TEST_PROCESSES,
  type TestCell,
  testCellOf,
  testGridEdit,
} from "../../shared/document/test-grid.ts";
import { FONT_FAMILY } from "../../shared/document/text.ts";
import { textOf } from "../../shared/i18n.ts";
import { libraryOf, materialById, modulesHere } from "./material-help.ts";
import { fontFor, mm, outlineOf, shownPlate, step, then } from "./tool-help.ts";
import { type Tool, tool, type Workspace } from "./workspace.ts";

/**
 * The material that a test is of: the one that a call names, else the drawing's where
 * the library has it, else none, for a test of no material.
 */
function testMaterial(
  workspace: Workspace,
  id: string | undefined,
): Material | null {
  return id
    ? materialById(workspace, id)
    : (chosenMaterial(workspace.history.document, libraryOf(workspace))
        ?.material ?? null);
}

/** The language of the user's words on what a tool makes, such as the labels of a test. */
const language = z.enum(["en", "de"]).optional();

/** A range of values that a test tries: from one to another in so many steps. */
const testRange = (low: number, high: number, what: string) =>
  z
    .object({
      from: z.number().min(low).max(high),
      to: z.number().min(low).max(high),
      steps: z.number().int().min(1).max(MAX_TEST_SIDE),
    })
    .describe(
      `${what}: from one value to another, ${low} to ${high}, in 1 to ${MAX_TEST_SIDE} steps`,
    );

export const KERF_TOOLS: readonly Tool[] = [
  tool({
    name: "make_material_test",
    title: "Make a material test",
    description:
      "Lays out a material test as one step, as xTool Studio's material test array does: a cell of each power with each speed, each on a layer of its own whose laser has those values, so that the export to xTool Studio and the SVG keep them; the powers down the side and the speeds along the top as engraved labels, under the material's name. An engraving fills squares, a score draws them, a cut cuts circles. Unless given, the ranges go from half to one and a half times the standard values of the material, the drawing's unless named, in 5 steps each; without a material, wide ranges. Promptline never lasers it: the user does in xTool Studio and names the best cell, whose values save_preset keeps by its cell id. Without x and y, it lies in the largest free area of the plate that the window shows, else on a new plate. Returns the group, its plate, counted from 1, and each cell with its id, power, speed and passes.",
    input: {
      process: z
        .enum(TEST_PROCESSES)
        .describe("What the cells test: engrave-vector, score or cut"),
      material: z
        .string()
        .optional()
        .describe(
          "The id of a material of the library, as list_materials names it, else the drawing's",
        ),
      power: testRange(1, 100, "The power in %").optional(),
      speed: testRange(0.1, 1000, "The speed in mm/s").optional(),
      passes: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .describe(
          "How often the laser runs over each cell, as the material's standard unless given",
        ),
      cell: mm("The side of a cell, 10 unless given")
        .min(2)
        .max(100)
        .optional(),
      gap: mm("The space between the cells, 4 unless given")
        .min(0)
        .max(50)
        .optional(),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      title: z
        .string()
        .max(60)
        .optional()
        .describe("A title over the grid, the material's name unless given"),
      language: language.describe(
        "The language of the user, for the labels and their decimal mark; en unless given",
      ),
    },
    readOnly: false,
    run: (
      workspace,
      { process: chosen, material: id, language: locale = "en", ...rest },
    ) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const text = textOf(locale);
          const made = testGridEdit(
            workspace.history.document,
            materialGrid({
              ...rest,
              process: chosen,
              material: testMaterial(workspace, id),
              locale,
              powerLabel: text("grid.axisPower"),
              speedLabel: text("grid.axisSpeed"),
              decimal: locale === "de" ? "," : ".",
            }),
            (words, size) => outlineOf(font, words, size, {}),
            shownPlate(workspace),
          );
          step(workspace, made.label, made.operations);
          const document = workspace.history.document;
          return {
            group: made.group,
            plate: made.plate + 1,
            cells: made.cells.map((id) => {
              const { laser } = testCellOf(document, id) as TestCell;
              return { id, ...laser };
            }),
          };
        },
      ),
  }),
  tool({
    name: "make_kerf_test",
    title: "Make a kerf test",
    description:
      "Lays out a kerf test as one step: a comb with a row of slots open at its top and a tab to push into them, cut on a layer of their own without a kerf, with the material's values to cut. Each slot is narrower than the tab by twice the kerf that its engraved number says, 0.05 to 0.35 mm a step of 0.05 mm apart unless given: the narrowest slot that the cut tab still goes into, tight, tells the kerf of the material on the laser module that cut it, which update_material then keeps with that number and that module, and apply_kerf brings the design to. Of the drawing's material unless named, cut by the module of the settings unless another is given; where Promptline knows no power and speed of the material for it, needs says so, and never make them up. Promptline never lasers it: the user cuts it in xTool Studio. Without x and y, it lies in the largest free area of the plate that the window shows, else on a new plate. Returns the group, its plate, counted from 1, the comb, the tab, the kerfs of the slots and the module.",
    input: {
      material: z
        .string()
        .optional()
        .describe(
          "The id of a material of the library to cut, as list_materials names it, else the drawing's",
        ),
      module: z
        .enum(LASER_MODULES)
        .optional()
        .describe(
          "The laser module of the X1 that cuts the test, whose kerf it tells, else the one of the settings",
        ),
      from: mm("The kerf of the widest slot").min(0).max(2).optional(),
      to: mm("The kerf of the narrowest slot").min(0).max(2).optional(),
      step: mm("The step from one slot's kerf to the next")
        .positive()
        .max(1)
        .optional(),
      tab: mm("The width of the tab, 6 unless given")
        .positive()
        .max(50)
        .optional(),
      depth: mm("How deep the slots go, 10 unless given")
        .min(3)
        .max(50)
        .optional(),
      x: mm("The left edge").optional(),
      y: mm("The top edge").optional(),
      language: language.describe(
        "The language of the user, for the words on the comb and the decimal mark; en unless given",
      ),
    },
    readOnly: false,
    run: (workspace, { material: id, language: locale = "en", ...rest }) =>
      then(
        fontFor(workspace, workspace.history.document, FONT_FAMILY),
        (font) => {
          const modules = modulesHere(workspace);
          const material = testMaterial(workspace, id);
          const test = materialKerfTest({
            ...rest,
            modules,
            material,
            locale,
            unit: textOf(locale)("kerf.unit"),
            decimal: locale === "de" ? "," : ".",
          });
          if (typeof test === "string") {
            throw new DocumentError(test);
          }
          const made = kerfTestEdit(
            workspace.history.document,
            test,
            (words, size) => outlineOf(font, words, size, {}),
            shownPlate(workspace),
          );
          step(workspace, made.label, made.operations);
          return {
            group: made.group,
            plate: made.plate + 1,
            comb: made.comb,
            tab: made.tab,
            kerfs: test.kerfs,
            module: test.module ?? modules.cut,
            ...(test.material ? { material: test.material.id } : {}),
            ...(material && !test.laser
              ? {
                  needs: `${material.name.en} has no power and speed to cut on this module: have the user set them on the layer of the test, as a test grid to cut of make_material_test shows them, before they cut it.`,
                }
              : {}),
          };
        },
      ),
  }),
  tool({
    name: "apply_kerf",
    title: "Bring the design to the kerf",
    description:
      "Brings the design to the kerf of its material, as once a kerf test told it, so that its joints fit: each box of add_finger_box and each kit of add_mechanism that makes up for a kerf of its own is drawn again from its numbers with it, each panel and part where it lies, nested or turned; each layer to cut with a kerf, which the export makes up for, takes it, and so does a parameter named kerf or Fuge that is a number, with every field that follows it. The holes and pins of a press fit take it with their groups. Kerf tests, inlays and groups without a kerf of their own stay as they are, and so do a box or a kit whose paths were changed since its numbers drew them, and a kit whose numbers don't take the kerf, each with why. The kerf is that of the drawing's material in the user's library unless given, for each part and layer the one of the laser module that cuts it, as update_material keeps it from the slot of make_kerf_test that fits. One step that undo takes back. Returns the kerf (kerfs where the modules have several), each change with its kerf before (from) and after (to), and what stayed (left).",
    input: {
      kerf: mm(
        "The kerf, 0 for none; that of the drawing's material unless given",
      )
        .min(0)
        .max(MAX_KERF)
        .optional(),
    },
    readOnly: false,
    run: (workspace, { kerf }) => {
      const document = workspace.history.document;
      const material = chosenMaterial(document, libraryOf(workspace));
      const own = material?.material;
      // A kerf that the material doesn't know is no kerf of 0 mm, unless it was measured so.
      if (
        kerf === undefined &&
        !(own && (own.kerf || own.kerfMeasured || own.kerfs))
      ) {
        throw new DocumentError(
          "The drawing has no material of the library with a kerf: give the kerf, or have the user cut a kerf test of make_kerf_test and keep the slot that fits with update_material.",
        );
      }
      const modules = modulesHere(workspace);
      const plan = kerfPlan(
        document,
        kerf ?? kerfOfMaterial(own as Material, modules),
      );
      if (plan.operations.length > 0) {
        step(workspace, plan.label, plan.operations);
      }
      // Where nothing changes, the kerf of the module that cuts, which the design has.
      const [first, ...others] = plan.kerfs;
      return {
        kerf: first ?? materialKerf(own as Material, modules.cut) ?? 0,
        ...(others.length > 0 ? { kerfs: plan.kerfs } : {}),
        ...(material ? { material: material.id } : {}),
        changed: plan.changes,
        left: plan.left,
      };
    },
  }),
];
