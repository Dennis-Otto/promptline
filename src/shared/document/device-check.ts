/**
 * The checks across devices of a project made on several, as xTool Studio checks its
 * combinations of devices: a print of the O1 that stands too high for the laser that
 * cuts it after (a warning above 2.5 mm) or for the C1's blade (an error above 3 mm);
 * material thicker than the mat of the C1 holds (3 mm on the adhesive mat of 12 inches,
 * 2 mm on the electrostatic one) or than the O1 measures (216 mm); and a step made
 * before the step that its material goes through first. Plain functions over the steps,
 * which the check of the design adds to its findings.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import { isO1 } from "./machines.ts";
import type { C1Mat, Document, Id } from "./model.ts";
import { type DeviceStep, waitingFor } from "./steps.ts";

/**
 * How high a print of the O1 may stand under a laser that cuts it after, in mm, above
 * which xTool Studio warns (`printThicknessWarnings` of the O1 and a laser, `thresholdMm`).
 */
export const LASER_PRINT_HEIGHT = 2.5;

/**
 * How high a print of the O1 may stand under the blade of the C1, in mm, above which
 * xTool Studio refuses (`mandatoryPrintThicknessLimit` of the O1 and the C1, `printLimitMm`).
 */
export const C1_PRINT_HEIGHT = 3;

/**
 * How thick the material may be that the C1 cuts on each of its mats, in mm, as xTool
 * Studio holds the cut after a print of the O1 to it (`cutLimitMmByBaseplate`).
 */
export const C1_MAT_THICKNESS: Readonly<Record<C1Mat, number>> = {
  "adhesive-12": 3,
  electrostatic: 2,
};

/** How high the O1 measures what lies under it, in mm: "Exceeds max height (216mm)", says xTool Studio. */
export const O1_MATERIAL_HEIGHT = 216;

/** One finding across devices: its kind, its objects, the device it is about and the size in mm that it goes beyond. */
export interface DeviceFinding {
  readonly kind: "print-height" | "print-limit" | "too-thick" | "step-order";
  /** The key of the step that it is about, which keys the finding, so that it may stand. */
  readonly step: string;
  readonly ids: readonly Id[];
  /** The device that it is about, by the id of its machine. */
  readonly device: string;
  /** The limit in mm that it goes beyond; none for the order of the steps. */
  readonly size?: number;
}

/**
 * The findings across the devices of the steps: of each step that cuts a print, how high
 * the prints before it on the same material stand; of each step of the C1 or the O1,
 * how thick the material is that the drawing names, or the thickest of its parts, by
 * their objects in `sheets`, where they are cut from another sheet; and of each step
 * opened or done, the steps before it on the same material that aren't done.
 */
export function deviceFindings(
  document: Document,
  all: readonly DeviceStep[],
  material: number | null,
  sheets: ReadonlyMap<Id, number> = new Map(),
): DeviceFinding[] {
  const found: DeviceFinding[] = [];
  const mat = document.workflow?.mat ?? "adhesive-12";
  for (const step of all) {
    if (!isO1(step.device)) {
      const printed = printedHeight(all, step);
      const limit = step.device === "c1" ? C1_PRINT_HEIGHT : LASER_PRINT_HEIGHT;
      if (printed > limit + 1e-9) {
        found.push({
          kind: step.device === "c1" ? "print-limit" : "print-height",
          step: step.key,
          ids: step.ids,
          device: step.device,
          size: limit,
        });
      }
    }
    const most =
      step.device === "c1"
        ? C1_MAT_THICKNESS[mat]
        : isO1(step.device)
          ? O1_MATERIAL_HEIGHT
          : undefined;
    if (most !== undefined && thickestOf(step.ids, material, sheets) > most) {
      found.push({
        kind: "too-thick",
        step: step.key,
        ids: step.ids,
        device: step.device,
        size: most,
      });
    }
    if (step.state !== "open" && waitingFor(all, step).length > 0) {
      found.push({
        kind: "step-order",
        step: step.key,
        ids: step.ids,
        device: step.device,
      });
    }
  }
  return found;
}

/** How thick the thickest of some objects is, in mm; 0 where nothing says it. */
function thickestOf(
  ids: readonly Id[],
  material: number | null,
  sheets: ReadonlyMap<Id, number>,
): number {
  return ids.reduce(
    (most, id) => Math.max(most, sheets.get(id) ?? material ?? 0),
    0,
  );
}

/** How high the prints before a step on the same material stand together, in mm: each pass lies on the last. */
function printedHeight(all: readonly DeviceStep[], step: DeviceStep): number {
  let height = 0;
  let at = step.after;
  while (at !== undefined) {
    const earlier = all[at] as DeviceStep;
    height += earlier.height ?? 0;
    at = earlier.after;
  }
  return height;
}
