/**
 * A scan that Promptline starts on the O1 or the C1, step by step, as the window shows
 * it while the device works: what runs, and how many of all its steps are done.
 */

/** What a scan does: check the device, go home, measure the height, scan, fetch, stitch. */
export type ScanStep =
  | "check"
  | "home"
  | "measure"
  | "scan"
  | "fetch"
  | "stitch";

/** How far a scan is: the step that runs, and how many of all its steps are done. */
export interface ScanProgress {
  readonly step: ScanStep;
  readonly done: number;
  readonly of: number;
}

/** The devices that scan for Promptline. */
export type ScanDevice = "o1" | "c1";
