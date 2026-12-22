/**
 * The steps of a slider of the adjustments of an engraved picture, let go: each is
 * engraved on top of the step before once that is done, so that none is lost while the
 * dots are made.
 */

/** What came of engraving a step: a step, a picture that changed while its dots were made, or nothing. */
export type Engraved = "made" | "moved" | "nothing";

/**
 * How often a step is engraved again on the picture as it is now, where it changed
 * each time while the dots were made, before the step gives up.
 */
export const MOVED_TRIES = 3;

/**
 * Engraves the steps one after the other, the last one only where the slider moves on
 * meanwhile. The document of a step can reach the page only while the next is being
 * engraved, as the main process answers the step and sends its document apart, so the
 * picture changes under the next: that one is engraved again on the picture as it is
 * then, so that the value let go last stays. Where nothing comes of the last step, the
 * page shows the picture as it is again; where one fails, the next is engraved all the
 * same, and the promise says why once none waits.
 */
export function sliderSteps<Step>(
  engrave: (step: Step) => Promise<Engraved>,
  nothing: () => void,
): (step: Step) => Promise<void> {
  let next: Step | null = null;
  let busy = false;
  return async (step) => {
    next = step;
    if (busy) {
      return;
    }
    busy = true;
    let moved = 0;
    const failed: unknown[] = [];
    while (next !== null) {
      const taken: Step = next;
      next = null;
      const engraved = await engrave(taken).catch((error: unknown) => {
        failed.push(error);
        return "nothing" as const;
      });
      moved = engraved === "moved" ? moved + 1 : 0;
      if (next !== null) {
        moved = 0;
      } else if (engraved === "moved" && moved < MOVED_TRIES) {
        next = taken;
      } else if (engraved !== "made") {
        nothing();
      }
    }
    busy = false;
    if (failed.length > 0) {
      throw failed[0];
    }
  };
}
