/**
 * The materials as the tools of several subjects need them: the one of a call or of the
 * document, the modules of the laser, and a new layer with the values of the material.
 */

import { z } from "zod";
import {
  chosenMaterial,
  valuesOfProcess,
} from "../../shared/document/material-library.ts";
import {
  BEAMS,
  DEFAULT_MODULES,
  MATERIALS,
  type Material,
  materialOf,
  type ProcessModules,
} from "../../shared/document/materials.ts";
import {
  DocumentError,
  type Layer,
  type Process,
} from "../../shared/document/model.ts";
import { modulesOn } from "../../shared/document/x1-rotary.ts";
import type { Workspace } from "./workspace.ts";

/** The materials of the workspace: those of the user's library, else Promptline's. */
export function libraryOf(workspace: Workspace): readonly Material[] {
  return workspace.materials?.list() ?? MATERIALS;
}

/**
 * A material of the library by its id, or by its name in English or German, as the agent
 * may give it; a DocumentError that names the materials there are where it has none, so
 * that the agent takes one of them at its next call rather than guessing again.
 */
export function materialById(workspace: Workspace, id: string): Material {
  const library = libraryOf(workspace);
  const wanted = id.trim().toLowerCase();
  const material =
    materialOf(id, library) ??
    library.find(
      (each) =>
        each.name.en.toLowerCase() === wanted ||
        each.name.de.toLowerCase() === wanted,
    );
  if (!material) {
    // One of Promptline's that the library hides, as it was deleted from it.
    const hidden = promptlinesMaterial(id);
    const alike = hidden
      ? library.filter((each) => each.thickness === hidden.thickness)
      : [];
    throw new DocumentError(
      [
        `The library has no material ${id}.`,
        ...(hidden
          ? [
              `It is Promptline's ${hidden.id} (${hidden.name.en}), deleted from the user's library: where the user says that this is their material, or asked for it, bring back it alone with restore_materials and ids: ["${hidden.id}"], which leaves every other material as it is; else tell the user so and ask.`,
              ...(alike.length > 0
                ? [
                    `As thick, ${hidden.thickness} mm: ${alike.map((each) => `${each.id} (${each.name.en})`).join(", ")}.`,
                  ]
                : []),
            ]
          : []),
        `Its materials: ${library
          .map((each) => `${each.id} (${each.name.en})`)
          .join(", ")}.`,
      ].join(" "),
    );
  }
  return material;
}

/** One of Promptline's materials by its id or its name in either language, deleted from the library or not; undefined for none. */
export function promptlinesMaterial(id: string): Material | undefined {
  const wanted = id.trim().toLowerCase();
  return MATERIALS.find(
    (each) =>
      each.id === wanted ||
      each.name.en.toLowerCase() === wanted ||
      each.name.de.toLowerCase() === wanted,
  );
}

/**
 * The material that a call names, else the one of the document; a DocumentError where
 * there is none, or the library lacks it.
 */
export function materialFor(
  workspace: Workspace,
  id: string | undefined,
): Material {
  if (id) {
    return materialById(workspace, id);
  }
  const chosen = chosenMaterial(
    workspace.history.document,
    libraryOf(workspace),
  );
  if (!chosen) {
    throw new DocumentError(
      "The drawing has no material yet: name one, or set it with set_material first.",
    );
  }
  if (!chosen.material) {
    throw new DocumentError(
      `The material of the drawing, ${chosen.name}, isn't in the user's library on this computer.`,
    );
  }
  return chosen.material;
}

/** A new layer of a process, with what the drawing's material says for it, as set_material sets it. */
export function newLayer(
  workspace: Workspace,
  id: string,
  name: string,
  process: Process,
): Layer {
  return {
    id,
    name,
    visible: true,
    locked: false,
    process,
    objects: [],
    ...valuesOfProcess(
      workspace.history.document,
      null,
      process,
      modulesHere(workspace),
      libraryOf(workspace),
    ),
  };
}

/** The modules of the X1 for each kind of work, as the settings choose them. */
export function modulesIn(workspace: Workspace): ProcessModules {
  return workspace.modules?.get() ?? DEFAULT_MODULES;
}

/** The modules that run the layers of the drawing where they name none, as those of the settings work on it. */
export function modulesHere(workspace: Workspace): ProcessModules {
  return modulesOn(workspace.history.document.artboard, modulesIn(workspace));
}

/** The values of the laser of a process, as a call gives them. */
export const laserInput = z.object({
  power: z.number().min(1).max(100).describe("The power in %"),
  speed: z.number().min(0.1).max(1000).describe("The speed in mm/s"),
  passes: z.number().int().min(1).max(50),
  lines: z
    .number()
    .int()
    .min(1)
    .max(800)
    .optional()
    .describe(
      "Lines per cm of an engraving on the X1, xTool Studio's density: of an area on every module, and of a picture on the CO2 or on the diode shining straight down",
    ),
  dpi: z
    .number()
    .int()
    .min(1)
    .max(1270)
    .optional()
    .describe(
      "Dots per inch of a picture on the X1's diode, fiber, UV or MOPA, where the galvo swings",
    ),
  dot: z
    .number()
    .int()
    .min(40)
    .max(3000)
    .optional()
    .describe(
      "How long the laser rests on each dot of such a picture, in µs, instead of a speed",
    ),
  beam: z
    .enum(BEAMS)
    .optional()
    .describe(
      "How the X1's galvo guides a module other than the CO2 where it engraves: swing for small patterns, vertical (straight down) for large areas; a picture on the diode shining vertical goes by speed and lines like an area",
    ),
});

/**
 * The thickness that a call names, itself or by a material of the library; undefined
 * where it names neither, and a DocumentError for a material that the library lacks.
 */
export function thicknessGiven(
  workspace: Workspace,
  thickness: number | undefined,
  material: string | undefined,
): number | undefined {
  return (
    thickness ??
    (material ? materialById(workspace, material).thickness : undefined)
  );
}

/** The thickness of the drawing's material, which a photo of it lies at; undefined for none. */
export function drawingThickness(workspace: Workspace): number | undefined {
  return chosenMaterial(workspace.history.document, libraryOf(workspace))
    ?.material?.thickness;
}

/** The thickness that a call can't do without; a DocumentError where nothing names it. */
export function neededThickness(thickness: number | undefined): number {
  if (thickness === undefined) {
    throw new DocumentError(
      "Give the thickness of the material in mm, or a material preset that has one.",
    );
  }
  return thickness;
}

/** Why vinyl never goes under a laser, and what to do instead. */
export const NO_VINYL =
  "it is PVC, which gives off chlorine. Move it to a plate of the C1, or make its plate one (set_plate_machine with machine c1), and tell the user why.";
