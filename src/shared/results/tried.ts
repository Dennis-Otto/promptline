/**
 * What of a job a word of the user is about: "too dark" after a run that cut and
 * engraved means the engraving. Plain functions, so that the window, the chat and the
 * tools of an agent find the same.
 */
import type { WorkValues } from "../orders/job-values.ts";
import { type WorkKind, workKind } from "./result.ts";

/** The groups of processes by which somebody speaks of a job. */
export const TOLD_WORKS = ["cut", "score", "engrave", "print"] as const;
export type ToldWork = (typeof TOLD_WORKS)[number];

/** The group of each kind of work: the lines of the C1's pens and foils count as scored ones. */
const GROUPS: Readonly<Record<WorkKind, ToldWork>> = {
  cut: "cut",
  knife: "cut",
  score: "score",
  line: "score",
  engrave: "engrave",
  mark: "engrave",
  print: "print",
};

/** The group of a work. */
export const toldWork = (work: WorkValues, device: string): ToldWork =>
  GROUPS[workKind(work, device)];
