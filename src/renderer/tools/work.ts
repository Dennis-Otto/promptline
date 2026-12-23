/**
 * What the machine does with the selected objects: cut them out, score or engrave them.
 * An object goes with its layer, which has the power and the speed, so whoever chooses
 * another process moves it onto a layer of that process, or onto a new one where the
 * drawing has none. As plain functions, so that the tests run them without a page.
 */
import { CUT_STYLE } from "../../shared/document/folding.ts";
import { isO1, machineOf } from "../../shared/document/machines.ts";
import {
  DEFAULT_STYLE,
  type Document,
  type DrawObject,
  type Id,
  type Layer,
  layerHolding,
  PROCESSES,
  type Process,
  processLayer,
  processOf,
} from "../../shared/document/model.ts";
import type { LayerPatch } from "../../shared/document/operations.ts";
import { running } from "../../shared/document/running.ts";
import { PROCESS_WORDS } from "../layers.ts";
import type { Edit } from "./shapes.ts";

/** What the machine does with the selection, and what else it could do with it. */
export interface Work {
  /** What it does with every object of the selection, or null where that differs. */
  readonly process: Process | null;
  /** What it can do with them, in the order of the list; with one alone, there is nothing to choose. */
  readonly choices: readonly Process[];
  /** The one layer that all of them lie on, which has the power and the speed; null for several. */
  readonly layer: Layer | null;
}

/** What a laser and a cutter do with a shape, the gentlest first. */
const OF_SHAPES: readonly Process[] = ["engrave-vector", "score", "cut"];

/**
 * What the machine does with objects: null without any, for those that only help to
 * draw, and inside a crystal, where the layer has its points alone. A picture is engraved
 * in raster, whatever else is chosen for shapes; a printer prints, unless the drawing has
 * a step on another machine, whose layers it then has as well.
 */
export function workOf(document: Document, ids: readonly Id[]): Work | null {
  const made = ids.filter((id) => document.objects[id]?.helper !== true);
  const machine = machineOf(document.artboard);
  if (made.length === 0 || machine?.crystal) {
    return null;
  }
  const now = new Set(made.map((id) => processOf(document, id)));
  const layers = new Set(made.map((id) => layerHolding(document, id)));
  const pictures = made.some((id) => document.objects[id]?.kind === "image");
  const drawn = new Set(document.layers.map((layer) => layer.process));
  const offered = new Set<Process>([
    ...(isO1(machine?.id) || pictures ? [] : OF_SHAPES),
    ...(pictures && !isO1(machine?.id) ? (["engrave-raster"] as const) : []),
    ...(isO1(machine?.id) || drawn.has("print-and-cut")
      ? (["print-and-cut"] as const)
      : []),
    ...now,
  ]);
  return {
    process: now.size === 1 ? ([...now][0] as Process) : null,
    choices: [
      ...OF_SHAPES,
      ...PROCESSES.filter((process) => !OF_SHAPES.includes(process)),
    ].filter((process) => offered.has(process)),
    layer: layers.size === 1 ? ([...layers][0] as Layer) : null,
  };
}

/** The colour of an outline that says nothing but whether it is cut: black, or the red of cutting. */
function outlined(object: DrawObject, process: Process): DrawObject["style"] {
  const { style } = object;
  const from = process === "cut" ? DEFAULT_STYLE : CUT_STYLE;
  const to = process === "cut" ? CUT_STYLE : DEFAULT_STYLE;
  return style.fill === null && !style.gradient && style.stroke === from.stroke
    ? { ...style, stroke: to.stroke }
    : style;
}

/**
 * The step that has the machine do something else with objects: each goes onto the top of
 * the open layer that does it, in the order in which they lie, or stays where its own
 * layer does it already. Without such a layer, a new one comes on top, under the name and
 * with the values that the material gives it. Null where all of them do it already.
 */
export function workEdit(
  document: Document,
  ids: readonly Id[],
  process: Process,
  name: string,
  values: LayerPatch = {},
): Edit | null {
  const chosen = new Set(ids);
  const steps = running(document);
  let onto: Id | null = null;
  const target = (): Id => {
    if (onto === null) {
      const { layer, added } = processLayer(document, process, name);
      if (added) {
        steps.run({
          type: "add-layer",
          layer: { ...layer, ...values },
          index: document.layers.length,
        });
      }
      onto = layer.id;
    }
    return onto;
  };
  const changed: Id[] = [];
  for (const layer of document.layers) {
    for (const id of layer.objects) {
      if (!chosen.has(id) || processOf(document, id) === process) {
        continue;
      }
      changed.push(id);
      if (layer.process !== process) {
        const to = target();
        steps.run({ type: "move-object", id, layer: to, index: steps.end(to) });
      }
      const object = document.objects[id] as DrawObject;
      const style = outlined(object, process);
      if (object.process !== null || style !== object.style) {
        steps.run({
          type: "update-object",
          id,
          patch: {
            ...(object.process === null ? {} : { process: null }),
            ...(style === object.style ? {} : { style }),
          },
        });
      }
    }
  }
  const [first] = changed;
  if (first === undefined) {
    return null;
  }
  const what =
    changed.length === 1
      ? (document.objects[first] as DrawObject).name
      : `${changed.length} objects`;
  return {
    label: `Set the process of ${what} to ${PROCESS_WORDS[process]}`,
    operations: steps.operations,
  };
}
