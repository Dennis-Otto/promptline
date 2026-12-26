/**
 * The work of a laser for which nothing in the drawing says how strong it burns: neither
 * its layer nor the material of the drawing has a power and a speed for it. xTool Studio
 * gives such objects the values of a new one, 1 % of the power at 20 mm/s, which mark
 * nothing or little, and the user finds that out on the workpiece; so the hand-over to
 * xTool Studio names this work first. A plain function, for the tests.
 */
import { isO1, machineOf } from "./machines.ts";
import { type OwnWork, ownWorkKey } from "./material-library.ts";
import { laserOn, moduleKind } from "./materials.ts";
import type { Document, DrawObject, Id, Process } from "./model.ts";

/** What a laser does: every process but none and those of a printer. */
export type LaserProcess = Extract<
  Process,
  "cut" | "score" | "engrave-vector" | "engrave-raster"
>;

/** The objects of a layer with one process of a laser that have no values for it. */
export interface WorkWithoutValues {
  readonly layer: Id;
  /** The name of the layer. */
  readonly name: string;
  readonly process: LaserProcess;
  readonly ids: readonly Id[];
}

/**
 * The work of a drawing that has no values, layer by layer as they lie: of the objects
 * given, else of all that show, on the machine of its artboard unless another is given.
 * `own` has the values of the objects with a process of their own. None on a machine
 * that is no laser, as the O1 prints and the C1 cuts with a knife.
 */
export function workWithoutValues(
  document: Document,
  own: OwnWork = {},
  ids?: readonly Id[],
  machine: string | undefined = machineOf(document.artboard)?.id,
): WorkWithoutValues[] {
  if (machine === "c1" || isO1(machine)) {
    return [];
  }
  const asked = ids && new Set(ids);
  return document.layers.flatMap((layer) => {
    const work = new Map<LaserProcess, Id[]>();
    for (const id of layer.visible ? layer.objects : []) {
      const object = document.objects[id] as DrawObject;
      const process = object.process ?? layer.process;
      if (
        object.helper !== true &&
        (asked?.has(id) ?? true) &&
        moduleKind(process) &&
        !(laserOn(layer, process) ?? own[ownWorkKey(layer.id, process)])
      ) {
        const laser = process as LaserProcess;
        work.set(laser, [...(work.get(laser) ?? []), id]);
      }
    }
    return [...work].map(([process, those]) => ({
      layer: layer.id,
      name: layer.name,
      process,
      ids: those,
    }));
  });
}
