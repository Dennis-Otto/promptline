/**
 * Which device makes what on a plate, where one piece of material goes through several:
 * the O1 prints, the X1 or the C1 cuts and scores, each layer by its process, also on
 * one plate, not only on plates of their own. A plate of the O1 prints what it engraves
 * and what it prints and cuts, which the O1 calls its print, and sends what it cuts or
 * scores to its cutter, the X1 unless the workflow names the C1. A plate of the X1
 * sends what it prints and cuts to the O1 first, and cuts it out along its outline
 * after. The C1 prints and cuts by itself, with its own ink, and a plate of two sides,
 * round a cup or of no machine of xTool stays on its machine. Plain functions over the
 * model alone, so that the check, the steps and the jobs route alike without importing
 * each other.
 * docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md
 */
import {
  backAt,
  type Document,
  type Process,
  plateArtboard,
  type StepCutter,
} from "./model.ts";

/** What one device makes of an object: the device, by the id of its machine, and the process that it applies. */
export interface Made {
  /** Undefined where the plate names no machine. */
  readonly device: string | undefined;
  readonly process: Process;
}

/** The device that cuts what the O1 printed on a plate, counted from 0: the X1 unless the workflow names the C1. */
export function cutterOf(document: Document, at: number): StepCutter {
  return document.workflow?.cutters?.[at] === "c1" ? "c1" : "x1";
}

/**
 * The devices that make an object of a process on a plate, counted from 0, in their
 * order, each with the process that it applies: on a plate of the O1 on either board,
 * the cutter what it cuts or scores, the O1 all else; on a plate of the X1, the O1 then
 * the X1 what it prints and cuts, the X1 cutting it; else the plate's own machine alone.
 */
export function madeBy(
  document: Document,
  at: number,
  process: Process,
): readonly Made[] {
  const machine = plateArtboard(document, at).machine;
  // Both sides of a plate stay on its machine, as the blank turns over there.
  const alone = [{ device: machine, process }];
  if (backAt(document, at) || backAt(document, at + 1)) {
    return alone;
  }
  if (machine === "o1" || machine === "o1-small") {
    return process === "cut" || process === "score"
      ? [{ device: cutterOf(document, at), process }]
      : alone;
  }
  return machine === "x1" && process === "print-and-cut"
    ? [
        { device: "o1", process },
        { device: "x1", process: "cut" },
      ]
    : alone;
}
