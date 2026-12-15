/**
 * The job of one step of a project on several devices, as xTool Studio opens it: the
 * objects of the step alone, on the working area of its device, and where the material
 * came from a print of the O1, moved by the offset kept for the pair, so that the cut
 * lands on the print. Plain functions, so that the window, the chat and the tests open
 * the same job.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import {
  type Offset,
  type Offsets,
  offsetFor,
  pairOf,
} from "./device-offset.ts";
import { MACHINES } from "./machines.ts";
import {
  type Document,
  type Process,
  plateArtboard,
  withOnly,
} from "./model.ts";
import { applyAll } from "./operations.ts";
import { movedBy, plateDocument } from "./plates.ts";
import { type DeviceStep, printBefore, projectSteps } from "./steps.ts";

/** The offset that a step's job moves by: the one kept for the print before it and its device; null for none. */
export function stepOffset(
  document: Document,
  step: DeviceStep,
  offsets: Offsets,
): Offset | null {
  const before = printBefore(projectSteps(document), step);
  return before ? offsetFor(offsets, pairOf(before.device, step.device)) : null;
}

/**
 * The job of a step: its plate alone with the step's objects on it, on the working area
 * of the step's device where that is another than the plate's, moved by the offset of
 * the print before it. A step that makes all of its plate on the plate's machine is
 * the plate's job, as Open in xTool Studio opens it, both sides of a plate included.
 * The job keeps no workflow: how far the user got changes nothing that is made, so the
 * same job opens its file again.
 */
export function stepDocument(
  document: Document,
  step: DeviceStep,
  offsets: Offsets = {},
): Document {
  const own = plateArtboard(document, step.plate);
  const mine = projectSteps(document).filter(
    (each) => each.plate === step.plate,
  );
  if (mine.length === 1 && own.machine === step.device) {
    return withoutWorkflow(plateDocument(document, step.plate));
  }
  const alone = plateDocument(withOnly(document, step.ids), step.plate);
  const machine = MACHINES.find((each) => each.id === step.device);
  const on: Document =
    machine && machine.id !== own.machine
      ? {
          ...alone,
          artboard: {
            width: machine.width,
            height: machine.height,
            machine: machine.id,
          },
        }
      : alone;
  // What the O1 printed and cuts, the device after it cuts out along its outline.
  const printed = printBefore(projectSteps(document), step);
  const cutOut: Document = printed ? asCuts(on) : on;
  const offset = stepOffset(document, step, offsets);
  return withoutWorkflow(
    offset && (offset.x !== 0 || offset.y !== 0)
      ? applyAll(
          cutOut,
          movedBy(cutOut, Object.keys(cutOut.objects), offset.x, offset.y),
        ).document
      : cutOut,
  );
}

/** A job without the workflow of its drawing. */
function withoutWorkflow(job: Document): Document {
  const { workflow: _states, ...made } = job;
  return made;
}

/** A job with what it prints and cuts made a cut of its outline, as the device after the O1 cuts it out. */
function asCuts(job: Document): Document {
  const cut = (process: Process | null) =>
    process === "print-and-cut" ? "cut" : process;
  return {
    ...job,
    layers: job.layers.map((layer) => ({
      ...layer,
      process: cut(layer.process) as Process,
    })),
    objects: Object.fromEntries(
      Object.entries(job.objects).map(([id, object]) => [
        id,
        object.process === "print-and-cut"
          ? { ...object, process: "cut" as const }
          : object,
      ]),
    ),
  };
}
