/**
 * The tools for the user's library of materials: its materials, their presets, samples and
 * prices, and the material of the document.
 */

import { z } from "zod";
import { kerfOfMaterial, kerfPlan } from "../../shared/document/kerf-apply.ts";
import {
  builtIn,
  chosenMaterial,
  MATERIAL_PROCESSES,
  MAX_MATERIAL_NAME,
  MAX_MATERIAL_PRICE,
  MAX_PRESET_NAME,
  MAX_SHEET_SIDE,
  MAX_THICKNESS,
  type MaterialProcess,
  matchingPreset,
  materialLabel,
  materialPriceFrom,
  ownPresetNamed,
  type ProcessPreset,
  presetEdit,
  presetNamed,
  presetsOf,
  renamedPreset,
  startOfMaterial,
  withoutPreset,
  withoutSample,
  withPreset,
} from "../../shared/document/material-library.ts";
import {
  chooseMaterialEdit,
  LASER_MODULES,
  type Laser,
  MATERIALS,
  type Material,
  type MaterialPrice,
  MODULE_NAMES,
  moduleOf,
  withMaterialKerf,
} from "../../shared/document/materials.ts";
import {
  canvasBed,
  DocumentError,
  type Process,
} from "../../shared/document/model.ts";
import { testCellOf } from "../../shared/document/test-grid.ts";
import type { Result } from "../../shared/results/result.ts";
import {
  laserInput,
  libraryOf,
  materialById,
  materialFor,
  modulesHere,
  promptlinesMaterial,
} from "./material-help.ts";
import { provenEntries } from "./result-entry.ts";
import { layerNamed, mm, step } from "./tool-help.ts";
import {
  askToDelete,
  type MaterialLibrary,
  type Tool,
  tool,
  type Workspace,
} from "./workspace.ts";

/** The user's library of materials to change; a DocumentError where the client has none. */
function changingLibrary(workspace: Workspace): MaterialLibrary {
  if (!workspace.materials) {
    throw new DocumentError(
      "This client has no library of materials: only Promptline keeps one.",
    );
  }
  return workspace.materials;
}

/** A material as the agent hears of it: its values, its presets and how many example photos it has. */
function materialEntry(material: Material, results: readonly Result[]) {
  const proven = provenEntries(
    results.filter((result) => result.material.id === material.id),
  );
  return {
    id: material.id,
    name: material.name,
    // As every picker of the window names it, with its thickness where the name lacks it.
    label: {
      en: materialLabel(material, "en"),
      de: materialLabel(material, "de"),
    },
    own: !builtIn(material.id),
    thickness: material.thickness,
    ...(material.kerf ? { kerf: material.kerf } : {}),
    // Whether a kerf test or the user told the kerf; else it is an estimate.
    ...(material.kerfMeasured ? { kerfMeasured: true } : {}),
    // The kerf that the user measured for a module, in place of the other there.
    ...(material.kerfs ? { kerfs: material.kerfs } : {}),
    processes: Object.fromEntries(
      MATERIAL_PROCESSES.flatMap((process) => {
        // The standard values, then every preset of the user's, whichever module it is for.
        const presets: ProcessPreset[] = [
          ...presetsOf(material, process).filter(({ name }) => name === null),
          ...(material.presets?.[process] ?? []),
        ];
        return presets.length === 0
          ? []
          : [
              [
                process,
                presets.map(({ id, name, laser, module, kerf }) => ({
                  preset: name ?? "standard",
                  id,
                  ...laser,
                  ...(module ? { module } : {}),
                  ...(kerf ? { kerf } : {}),
                })),
              ],
            ];
      }),
    ),
    // The standard values for the other modules than the CO2, where it has them.
    ...(material.modules ? { modules: material.modules } : {}),
    // What came out good on it last, by the user's own word.
    ...(proven.length > 0 ? { proven } : {}),
    samples: material.samples?.length ?? 0,
    // What the user pays for it, which quote_price reckons with; null for none given.
    price: material.price ?? null,
  };
}

/** The price of a material as a call gives it: by the sheet of a size, the m² or the piece; null takes it away. */
const priceInput = z
  .union([
    z.object({
      per: z.literal("sheet"),
      amount: z
        .number()
        .min(0.01)
        .max(MAX_MATERIAL_PRICE)
        .describe("What a sheet costs, in the currency of the quote"),
      width: z
        .number()
        .min(1)
        .max(MAX_SHEET_SIDE)
        .describe("The width of the sheet in mm"),
      height: z
        .number()
        .min(1)
        .max(MAX_SHEET_SIDE)
        .describe("The height of the sheet in mm"),
    }),
    z.object({
      per: z.enum(["m2", "piece"]),
      amount: z
        .number()
        .min(0.01)
        .max(MAX_MATERIAL_PRICE)
        .describe("What a m² or a piece costs, in the currency of the quote"),
    }),
    z.null(),
  ])
  .describe(
    "What the user pays for the material, which quote_price reckons with: per sheet with its width and height in mm, per m², or per piece for a blank bought one at a time, such as a slate coaster or a tumbler; null takes the price away",
  );

/** The standard values of the processes of a material, as a call gives them; null takes a process away. */
const processValues = z
  .object(
    Object.fromEntries(
      MATERIAL_PROCESSES.map((each) => [
        each,
        laserInput.nullable().optional(),
      ]),
    ) as Record<
      MaterialProcess,
      z.ZodOptional<z.ZodNullable<typeof laserInput>>
    >,
  )
  .describe(
    "The standard values of each process: cut, score, engrave-vector and engrave-raster, each power, speed and passes; null takes a process away",
  );

/** The standard values of a material with those of a call in their place, null taking a process away. */
function patchedLaser(
  laser: Material["laser"],
  given: Partial<Record<MaterialProcess, Laser | null | undefined>> = {},
): Material["laser"] {
  const next: Partial<Record<Process, Laser>> = { ...laser };
  for (const process of MATERIAL_PROCESSES) {
    const value = given[process];
    if (value === null) {
      delete next[process];
    } else if (value) {
      next[process] = value;
    }
  }
  return next;
}

export const MATERIAL_TOOLS: readonly Tool[] = [
  tool({
    name: "list_materials",
    title: "List the materials",
    description:
      "The materials of the user's library, which set_material takes: Promptline's, as the user edited them, and the user's own (own: true), each with its id, its name in English and German, its label as every material picker of the window shows it (the name, with the thickness after it where the name lacks it), its thickness and kerf in mm, kerfMeasured where a kerf test or the user told the kerf, which is an estimate without it, kerfs with the kerf measured for a laser module, which counts there in place of kerf, and for each process (cut, score, engrave-vector, engrave-raster) its presets, first the standard values, then the user's own such as Dark, each with power in %, speed in mm/s and passes, for the CO2 of 55 W or the module that a preset names, which alone runs it; under modules the standard values for another module, such as 20@blue, where it has them; proven, the values that came out good last by the user's own word (list_results has the others): take those before the standard values; and how many example photos the recognition of a photo of the bed compares with. Also the material of the drawing, and whether the library has it.",
    input: {},
    readOnly: true,
    run: (workspace) => {
      const library = libraryOf(workspace);
      const document = workspace.history.document;
      const chosen = chosenMaterial(document, library);
      const own = chosen?.material;
      const results = workspace.results?.book.list() ?? [];
      return {
        materials: library.map((material) => materialEntry(material, results)),
        drawing: chosen
          ? {
              id: chosen.id,
              name: chosen.name,
              inLibrary: !!own,
              // The preset that each layer's values are, or null for values of its own.
              layers: own
                ? document.layers.map((layer) => {
                    const preset = matchingPreset(
                      own,
                      layer,
                      moduleOf(layer, modulesHere(workspace)),
                    );
                    return {
                      id: layer.id,
                      process: layer.process,
                      preset: preset ? (preset.name ?? "standard") : null,
                    };
                  })
                : [],
            }
          : null,
      };
    },
  }),
  tool({
    name: "set_material",
    title: "Set the material",
    description: `Sets the material of the drawing, of the user's library as list_materials lists it, and what the laser does on each layer for it, by the process of the layer: the standard power, speed and passes for the module of the X1 that runs the layer (set_laser_modules chooses them: the CO2 of 55 W unless the user chose another; the diode of 20 W has values where Promptline knows them), and on each layer to cut the kerf of the material on that module, which every export makes up for, so that joints such as the fingers of a box fit; the export to xTool Studio gives them its objects. Promptline's materials: ${MATERIALS.map((each) => `${each.id} (${each.name.en})`).join(", ")}; the user's own begin with own-. They are starting values: a test grid of the material tells the best, and apply_preset takes a preset of the user's. The cells of a material test and the layers of an inlay keep theirs, and the comb of a kerf test takes no kerf. Where no layer has a process that the material has values for, it sets the material alone, as the window's pickers do, so that the drawing still names it. Returns the layers set, none in that case.`,
    input: {
      material: z
        .string()
        .describe("The id of a material, as list_materials names it"),
    },
    readOnly: false,
    run: (workspace, { material }) => {
      const made = chooseMaterialEdit(
        workspace.history.document,
        materialById(workspace, material),
        "en",
        modulesHere(workspace),
      );
      step(workspace, made.label, made.operations);
      return { layers: made.layers };
    },
  }),
  tool({
    name: "add_material",
    title: "Add a material",
    description:
      "Adds a material of the user's own to the library, which holds for every project: its name, its thickness, its kerf where it is cut, and the standard values of its processes; from takes those of another material first, which the values given then change. Returns its id, such as own-oak-4-mm.",
    input: {
      name: z.string().min(1).max(MAX_MATERIAL_NAME),
      thickness: mm("The thickness").positive().max(MAX_THICKNESS),
      kerf: mm("The width that a cut burns away, 0 for none")
        .min(0)
        .max(2)
        .optional(),
      laser: processValues.optional(),
      from: z
        .string()
        .optional()
        .describe("The id of a material whose values it starts from"),
      price: priceInput.optional(),
    },
    readOnly: false,
    run: (workspace, { name, thickness, kerf, laser, from, price }) => {
      const library = changingLibrary(workspace);
      const base = from ? startOfMaterial(materialById(workspace, from)) : null;
      const values = patchedLaser(base?.laser ?? {}, laser);
      if (Object.keys(values).length === 0) {
        throw new DocumentError(
          "A new material needs the values of one process at least, or a material to start from.",
        );
      }
      const given = kerf ?? base?.kerf;
      const made = library.add(name, {
        thickness,
        laser: values,
        ...(given ? { kerf: given } : {}),
      });
      if (price) {
        library.save({
          ...made,
          price: materialPriceFrom(price) as MaterialPrice,
        });
      }
      return { id: made.id, name: made.name.en };
    },
  }),
  tool({
    name: "update_material",
    title: "Change a material",
    description:
      "Changes a material of the library: its name, its thickness, its kerf, the standard values of its processes, null taking a process away, or its price, which quote_price reckons with: per sheet of a size, per m² or per piece, null taking it away. A kerf given counts as measured, as the slot of make_kerf_test that fits tells it or the user names it, so give one only from them, and with module for the laser module that cut the test, as each burns away another width: it is kept for that module alone (kerfs), and null takes it away again; without module it counts for every module that has none of its own (kerfMeasured). Where the drawing is of the material, the answer says what apply_kerf would bring to it. A material of Promptline's keeps the user's change, until restore_materials brings it back as it came.",
    input: {
      id: z.string(),
      name: z.string().min(1).max(MAX_MATERIAL_NAME).optional(),
      thickness: mm("The thickness").positive().max(MAX_THICKNESS).optional(),
      kerf: mm(
        "The width that a cut burns away, 0 for none; null with module takes the kerf of that module away",
      )
        .min(0)
        .max(2)
        .nullable()
        .optional(),
      module: z
        .enum(LASER_MODULES)
        .optional()
        .describe(
          "The laser module whose kerf it is, as make_kerf_test returns it",
        ),
      laser: processValues.optional(),
      price: priceInput.optional(),
    },
    readOnly: false,
    run: (workspace, { id, name, thickness, kerf, module, laser, price }) => {
      if (module !== undefined && kerf === undefined) {
        throw new DocumentError(
          "module says whose kerf it is: give the kerf with it.",
        );
      }
      const library = changingLibrary(workspace);
      const before = materialById(workspace, id);
      const { price: had, ...material } =
        kerf === undefined ? before : withMaterialKerf(before, kerf, module);
      const priced = price === undefined ? had : materialPriceFrom(price);
      library.save({
        ...material,
        ...(name === undefined ? {} : { name: { en: name, de: name } }),
        ...(thickness === undefined ? {} : { thickness }),
        laser: patchedLaser(material.laser, laser),
        ...(priced ? { price: priced } : {}),
      });
      // What of the drawing of this material would take the new kerf.
      const document = workspace.history.document;
      const plan =
        kerf !== undefined &&
        chosenMaterial(document, libraryOf(workspace))?.id === material.id
          ? kerfPlan(document, kerfOfMaterial(material, modulesHere(workspace)))
          : null;
      return {
        id,
        // The price in the answer only where the call changed it.
        ...(price === undefined ? {} : { price: priced ?? null }),
        ...(plan && plan.changes.length > 0
          ? {
              design: {
                changes: plan.changes,
                hint: `The drawing is of this material: apply_kerf brings what changes lists to ${plan.kerfs.join(" and ")} mm in one step; offer it to the user, or do it where they asked for it.`,
              },
            }
          : {}),
      };
    },
  }),
  tool({
    name: "remove_material",
    title: "Delete a material",
    description:
      "Deletes a material from the user's library: one of the user's own goes for good, with its presets and example photos, once the user agreed in a window; one of Promptline's is hidden until restore_materials brings it back. A drawing that names it keeps its values and its name.",
    input: { id: z.string() },
    readOnly: false,
    run: (workspace, { id: ref }) => {
      const library = changingLibrary(workspace);
      const { id, name } = materialById(workspace, ref);
      const remove = () => {
        library.remove(id);
        return { removed: id };
      };
      return builtIn(id)
        ? remove()
        : askToDelete(workspace, name.en).then(remove);
    },
  }),
  tool({
    name: "restore_materials",
    title: "Restore Promptline's materials",
    description:
      "Brings Promptline's materials back as they came. With ids, those alone, such as one that was deleted and that the user works with: every other stays as the user changed or deleted it. Without ids, all: those deleted, and those changed, without the presets and example photos that the user added to them, so only where the user asked for that. The user's own materials stay.",
    input: {
      ids: z
        .array(z.string())
        .min(1)
        .optional()
        .describe(
          "The ids or the names of Promptline's materials to bring back, such as acrylic-3",
        ),
    },
    readOnly: false,
    run: (workspace, { ids: refs }) => {
      const library = changingLibrary(workspace);
      const ids = refs?.map((ref) => {
        const material = promptlinesMaterial(ref);
        if (!material) {
          throw new DocumentError(
            `${ref} is none of Promptline's materials: ${MATERIALS.map(({ id }) => id).join(", ")}.`,
          );
        }
        return material.id;
      });
      library.restore(ids);
      return {
        ...(ids ? { restored: ids } : {}),
        materials: libraryOf(workspace).length,
      };
    },
  }),
  tool({
    name: "save_preset",
    title: "Save a layer's values as a preset",
    description:
      "Keeps what the laser does on a layer, or on a cell of a material test, its power, speed and passes, for an engraving its lines, dots and beam too, and for a cut its kerf, as a preset of the process under a name, such as Dark, for the module of the X1 that runs the layer, in place of a preset of the same name for that module: of the material named, else the one that the cell's test tests, else the drawing's. The layers panel then offers it for every layer of that process on that module.",
    input: {
      layer: z
        .string()
        .optional()
        .describe("The id or the name of the layer, where no cell is named"),
      cell: z
        .string()
        .optional()
        .describe(
          "The id of a cell of a material test, as make_material_test returns them",
        ),
      name: z.string().min(1).max(MAX_PRESET_NAME),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the test's or the drawing's"),
    },
    readOnly: false,
    run: (workspace, { layer: ref, cell, name, material: id }) => {
      const library = changingLibrary(workspace);
      const document = workspace.history.document;
      const found = cell ? testCellOf(document, cell) : null;
      if (cell && !found) {
        throw new DocumentError(
          `${cell} is no cell of a material test: name a square or a circle of a grid that make_material_test made.`,
        );
      }
      if (!(found || ref)) {
        throw new DocumentError(
          "Name the layer whose values to keep, or the cell of a material test.",
        );
      }
      const material = materialFor(workspace, id ?? found?.material?.id);
      const layer = found ? found.layer : layerNamed(document, ref as string);
      if (!(MATERIAL_PROCESSES as readonly Process[]).includes(layer.process)) {
        throw new DocumentError(
          `The layer ${layer.name} has no process of the laser; a preset is of cut, score, engrave-vector or engrave-raster.`,
        );
      }
      if (!layer.laser) {
        throw new DocumentError(
          `The layer ${layer.name} has no values of the laser to keep: set them first.`,
        );
      }
      const module = moduleOf(layer, modulesHere(workspace));
      const made = withPreset(
        material,
        layer.process,
        name,
        layer.laser,
        layer.kerf,
        module,
      );
      library.save(made.material);
      return {
        material: material.id,
        process: layer.process,
        module,
        preset: { id: made.preset.id, name: made.preset.name },
      };
    },
  }),
  tool({
    name: "apply_preset",
    title: "Apply a preset to layers",
    description:
      "Sets layers to a preset of their process, by its name, such as Dark, or standard for the material's own values, of the drawing's material unless another is named, and only one for the module that runs the layer: all that the laser does on them, in place of their values, and for a cut the kerf where the preset has one; as one step.",
    input: {
      layers: z
        .array(z.string())
        .min(1)
        .describe("The ids or the names of the layers"),
      preset: z.string().min(1),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the drawing's"),
    },
    readOnly: false,
    run: (workspace, { layers, preset: name, material: id }) => {
      const material = materialFor(workspace, id);
      const document = workspace.history.document;
      const operations = layers.flatMap((ref) => {
        const layer = layerNamed(document, ref);
        const module = moduleOf(layer, modulesHere(workspace));
        const preset = presetNamed(material, layer.process, name, module);
        const other = ownPresetNamed(material, layer.process, name)?.module;
        if (!preset && other) {
          throw new DocumentError(
            `The preset ${name} of ${material.name.en} is for the ${MODULE_NAMES[other]}, and the ${MODULE_NAMES[module]} runs ${layer.name}, which its power doesn't suit: make_material_test finds the values for it.`,
          );
        }
        if (!preset) {
          throw new DocumentError(
            `${material.name.en} has no preset ${name} for ${layer.process}, the process of ${layer.name}: list_materials names its presets.`,
          );
        }
        return presetEdit(
          document,
          layer.id,
          material,
          preset.id,
          modulesHere(workspace),
        ).operations;
      });
      step(
        workspace,
        `Apply the preset ${name} of ${material.name.en}`,
        operations,
      );
      return { layers: operations.length };
    },
  }),
  tool({
    name: "rename_preset",
    title: "Rename a preset",
    description:
      "Gives a preset of the user's another name, which no other preset of its process has, or with remove deletes it; of the drawing's material unless another is named.",
    input: {
      process: z.enum(MATERIAL_PROCESSES),
      preset: z.string().min(1).describe("Its name or id"),
      name: z
        .string()
        .min(1)
        .max(MAX_PRESET_NAME)
        .optional()
        .describe("The new name"),
      remove: z.boolean().optional().describe("Deletes the preset"),
      material: z
        .string()
        .optional()
        .describe("The id of the material, else the drawing's"),
    },
    readOnly: false,
    run: (
      workspace,
      { process: chosen, preset: ref, name, remove, material: id },
    ) => {
      const library = changingLibrary(workspace);
      const material = materialFor(workspace, id);
      const preset = ownPresetNamed(material, chosen, ref);
      if (!preset) {
        throw new DocumentError(
          `${material.name.en} has no preset ${ref} of the user's for ${chosen}.`,
        );
      }
      if (remove) {
        library.save(withoutPreset(material, chosen, preset.id));
        return { removed: preset.name };
      }
      if (name === undefined) {
        throw new DocumentError("Give the new name, or remove: true.");
      }
      library.save(renamedPreset(material, chosen, preset.id, name));
      return { renamed: preset.name, name };
    },
  }),
  tool({
    name: "add_material_sample",
    title: "Keep an example photo of a material",
    description:
      "Keeps an example photo of a material of the library, which the recognition of a photo of the bed compares with from then on, so that it suggests the user's own material: from the photo of the bed under the drawing, the rectangle given in mm on the artboard, else the zone where material was found, else the whole photo; or from a picture file that the user sent with a message of the chat, its middle. A photo of the bed under the fill light is the better example. Returns how many the material has. With remove, it deletes the example photo of that number instead, counted from 1 in the order that the library shows them, the oldest first, as its button in the library does; list_materials says how many a material has.",
    input: {
      material: z.string().describe("The id of the material"),
      file: z
        .string()
        .optional()
        .describe("The path of a PNG, JPEG or WebP sent with the chat"),
      x: mm("The left edge of the part of the bed photo").optional(),
      y: mm("The top edge").optional(),
      width: mm("The width").positive().optional(),
      height: mm("The height").positive().optional(),
      remove: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          "The number of an example photo to delete, from 1, the oldest first",
        ),
    },
    readOnly: false,
    run: (workspace, { material, file, x, y, width, height, remove }) => {
      const library = changingLibrary(workspace);
      if (remove !== undefined) {
        if ([file, x, y, width, height].some((each) => each !== undefined)) {
          throw new DocumentError(
            "remove deletes an example photo: name no file or part of the bed with it.",
          );
        }
        const kept = materialById(workspace, material);
        const samples = kept.samples ?? [];
        const sample = samples[remove - 1];
        if (!sample) {
          throw new DocumentError(
            samples.length === 0
              ? `${material} has no example photo to delete.`
              : `${material} has ${samples.length} example photo(s): remove takes a number from 1 to ${samples.length}.`,
          );
        }
        const left = library.save(withoutSample(kept, sample.id));
        return { material: kept.id, samples: left.samples?.length ?? 0 };
      }
      const { id } = materialById(workspace, material);
      let made: Material;
      if (file) {
        if (!workspace.attachment) {
          throw new DocumentError(
            "This client has no files of the chat: only Promptline's chat sends them.",
          );
        }
        made = library.sampleFromFile(id, workspace.attachment(file));
      } else {
        const marked =
          x !== undefined &&
          y !== undefined &&
          width !== undefined &&
          height !== undefined
            ? { x, y, width, height }
            : null;
        if (
          !marked &&
          [x, y, width, height].some((each) => each !== undefined)
        ) {
          throw new DocumentError(
            "Give the part of the bed photo by x, y, width and height together, or none of them.",
          );
        }
        made = library.sampleFromBed(
          id,
          canvasBed(workspace.history.document),
          marked,
        );
      }
      // The material has the example photo just kept, at least.
      return {
        material: id,
        samples: (made.samples as readonly unknown[]).length,
      };
    },
  }),
];
