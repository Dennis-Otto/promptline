/**
 * What becomes of the values that a result suggests once the user says *Next time like
 * this*: the material keeps them for that process and that module of the X1, in the
 * preset whose values ran, else as its standard values; and the drawing that is open
 * takes them, where the user asks for that as well. Plain functions, so that the window,
 * the main process and the tests share them.
 */
import {
  type C1Tool,
  c1Default,
  c1SettingsOf,
  c1ToolOf,
} from "../document/c1-tools.ts";
import {
  chosenMaterial,
  type ProcessPreset,
  presetsOf,
  sameValues,
  withPreset,
} from "../document/material-library.ts";
import {
  DEFAULT_MODULE,
  keepsLaser,
  type Laser,
  type LaserModule,
  type Material,
  materialLaser,
  moduleOf,
  ownLayers,
  type ProcessModules,
} from "../document/materials.ts";
import type { Document, Layer, Process } from "../document/model.ts";
import type { Operation } from "../document/operations.ts";
import type { WorkValues } from "../orders/job-values.ts";
import { type Result, workModule } from "./result.ts";

/** What of a material keeps the values of a work. */
export interface Keeping {
  readonly process: Process;
  readonly module: LaserModule;
  /** The name of the user's preset; null for the standard values of the material. */
  readonly preset: string | null;
  /** The values there now; undefined where the material has none for the process yet. */
  readonly before?: Laser;
}

/**
 * Where a material keeps the values of a work: the user's own preset where those are the
 * ones that ran, as *Dark* of an engraving, else its standard values. Null for a work
 * that no material keeps values of, such as a print or the blade of the C1.
 */
export function keepingOf(
  material: Material,
  work: WorkValues,
  device: string,
): Keeping | null {
  const { process, laser } = work;
  const module = workModule(work, device);
  if (!(module && laser)) {
    return null;
  }
  const ran: ProcessPreset | undefined = presetsOf(
    material,
    process,
    module,
  ).find((preset) => sameValues(preset.laser, laser, process, module));
  const before = ran?.laser ?? materialLaser(material, process, module);
  return {
    process,
    module,
    preset: ran?.name ?? null,
    ...(before ? { before } : {}),
  };
}

/** The material with values for a work, where it keeps them (keepingOf). */
export function withKept(
  material: Material,
  { process, module, preset }: Keeping,
  laser: Laser,
): Material {
  if (preset !== null) {
    const kerf = material.presets?.[process]?.find(
      (each) => each.name === preset,
    )?.kerf;
    return withPreset(material, process, preset, laser, kerf, module).material;
  }
  return module === DEFAULT_MODULE
    ? { ...material, laser: { ...material.laser, [process]: laser } }
    : {
        ...material,
        modules: {
          ...material.modules,
          [module]: { ...material.modules?.[module], [process]: laser },
        },
      };
}

/** Whether a material has the values of a work already, as its standard values or a preset. */
export function keepsAlready(
  material: Material,
  work: WorkValues,
  device: string,
): boolean {
  const module = workModule(work, device);
  const { process, laser } = work;
  return (
    !!module &&
    !!laser &&
    presetsOf(material, process, module).some((preset) =>
      sameValues(preset.laser, laser, process, module),
    )
  );
}

/** The pressure of the C1's tool on a layer, also where xTool Studio's holds. */
const pressureOf = (layer: Layer, tool: C1Tool) =>
  c1SettingsOf(layer).pressure ?? c1Default(tool, "pressure");

/** Values that a drawing takes in place of those that ran. */
export interface DrawingChange {
  readonly result: Pick<Result, "work" | "device" | "material">;
  readonly next: Pick<WorkValues, "laser" | "c1">;
}

/** The layers of a drawing that have the values of a work: the same process, module or tool, and values. */
function layersOf(
  document: Document,
  { work, device, material }: DrawingChange["result"],
  modules: ProcessModules,
): Layer[] {
  const chosen = chosenMaterial(document, []);
  if (chosen && chosen.id !== material.id) {
    return [];
  }
  const module = workModule(work, device);
  const own = ownLayers(document);
  const { process, laser, c1 } = work;
  return document.layers.filter(
    (layer) =>
      layer.process === process &&
      !keepsLaser(own.get(layer.id), layer) &&
      (c1
        ? c1ToolOf(layer) === c1.tool &&
          pressureOf(layer, c1.tool as C1Tool) === c1.pressure
        : !!(module && laser && layer.laser) &&
          moduleOf(layer, modules) === module &&
          sameValues(layer.laser as Laser, laser as Laser, process, module)),
  );
}

/**
 * The step that gives the open drawing the values that come after those that ran, each
 * to the layers that have them still. Null where the drawing has none, or is of another
 * material.
 */
export function drawingEdit(
  document: Document,
  changes: readonly DrawingChange[],
  modules: ProcessModules,
): { readonly label: string; readonly operations: Operation[] } | null {
  const taken = changes.flatMap(({ result, next }) =>
    layersOf(document, result, modules).map((layer) => ({ layer, next })),
  );
  return taken.length === 0
    ? null
    : {
        label: `Set the values that suit ${taken.map(({ layer }) => layer.name).join(", ")} better`,
        operations: taken.map(({ layer, next }) => ({
          type: "update-layer",
          id: layer.id,
          patch: next.c1
            ? { c1: { ...layer.c1, ...next.c1 } }
            : { laser: next.laser },
        })),
      };
}
